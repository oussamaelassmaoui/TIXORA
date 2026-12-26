<?php
namespace App\Services;

use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

final class ImageUploads
{
    public const MAX_BYTES = 400 * 1024;
    private const MAX_SIDE = 1920;
    private const DIR = 'event-covers/';
    private const TYPES = ['image/jpeg'=>'jpg','image/png'=>'png','image/webp'=>'webp'];

    /** JSON metadata preserves booleans, nested translation fields and numbers in a multipart POST. */
    public static function metadata(Request $r, array $fields, bool $required = false): void
    {
        $multipart = str_starts_with(strtolower((string)$r->header('Content-Type')), 'multipart/form-data;');
        abort_if($required && !$multipart, 415, 'Multipart form data required.');
        if (!$multipart) {
            foreach ($fields as $field) abort_if($r->filled($field) || $r->hasFile($field), 422, 'Upload images using multipart/form-data.');
            return;
        }
        $meta = $r->input('metadata');
        abort_unless(is_string($meta) && strlen($meta) <= 65536, 422, 'Invalid image form metadata.');
        try { $data = json_decode($meta, true, 32, JSON_THROW_ON_ERROR); }
        catch (\JsonException) { abort(422, 'Invalid image form metadata.'); }
        abort_unless(is_array($data) && !array_is_list($data), 422, 'Invalid image form metadata.');
        // Do not accept arbitrary file fields or image paths supplied inside metadata.
        abort_if(array_diff(array_keys($r->allFiles()), $fields) || array_intersect(array_keys($data), $fields) || isset($data['_method']), 422, 'Unexpected image field.');
        // Match Laravel's TrimStrings / ConvertEmptyStringsToNull behavior for decoded metadata.
        array_walk_recursive($data, static function (&$value): void {
            if (is_string($value)) { $value=trim($value); if ($value==='') $value=null; }
        });
        $r->request->replace($data);
    }

    public static function validated(Request $r, string $field, int $maxSide = self::MAX_SIDE): ?UploadedFile
    {
        $file = $r->file($field);
        if ($file === null && !$r->has($field)) return null;
        if (!$file instanceof UploadedFile || !$file->isValid() || $file->getSize() < 1 || $file->getSize() > self::MAX_BYTES) {
            throw ValidationException::withMessages([$field=>'Image invalide ou trop volumineuse (400 Kio maximum).']);
        }
        $info = @getimagesize($file->getPathname());
        $mime = $file->getMimeType();
        if (!$info || !isset(self::TYPES[$mime]) || $info['mime'] !== $mime || $info[0]<1 || $info[1]<1 || $info[0]>$maxSide || $info[1]>$maxSide) {
            throw ValidationException::withMessages([$field=>'Format ou dimensions invalides (JPG, PNG, WebP).']);
        }
        return $file;
    }

    public static function store(UploadedFile $file, array &$created): string
    {
        $ext = self::TYPES[$file->getMimeType()];
        do {
            $name = bin2hex(random_bytes(16)).'.'.$ext;
            $path = self::DIR.$name;
        } while (Storage::disk('public')->exists($path) || Storage::disk('local')->exists($path));
        $created[] = $path; // only newly generated files are eligible for failure cleanup
        $stream = fopen($file->getPathname(), 'rb');
        abort_unless(is_resource($stream),500,'Image storage failed.');
        try { abort_unless(Storage::disk('public')->put($path, $stream),500,'Image storage failed.'); }
        finally { fclose($stream); }
        return '/api/covers/'.$name;
    }

    public static function cleanupFailed(array $created): void
    {
        foreach ($created as $path) {
            // If DB state is uncertain, retain the file; never risk deleting a committed reference.
            try {
                $url = '/api/covers/'.basename($path);
                if (DB::table('events')->where('image',$url)->exists() ||
                    DB::table('organizer_profiles')->where('logo',$url)->orWhere('cover',$url)->exists()) continue;
                Storage::disk('public')->delete($path);
            } catch (\Throwable $e) { report($e); }
        }
    }

    public static function location(string $name): ?array
    {
        if (!preg_match('/^[a-f0-9]{32}\.(jpg|png|webp)$/D',$name)) return null;
        $path=self::DIR.$name;
        // Original uploads are on the private local disk. New uploads are on public.
        foreach (['local','public'] as $disk) if (Storage::disk($disk)->exists($path)) return [$disk,$path];
        return null;
    }

    /** Read-only compatibility for historic inline raster data; never fetch external URLs. */
    public static function legacyData(?string $value): ?string
    {
        if (!$value || strlen($value)>2800000) return null;
        $encoded = preg_replace('#^data:image/(?:jpeg|png|webp);base64,#D','',$value);
        if (!$encoded || !preg_match('#^[A-Za-z0-9+/]+={0,2}$#D',$encoded)) return null;
        $raw=base64_decode($encoded,true);
        if ($raw===false || strlen($raw)>2000000) return null;
        $info=@getimagesizefromstring($raw);
        if (!$info || !isset(self::TYPES[$info['mime']]) || $info[0]<1 || $info[1]<1 || $info[0]>5000 || $info[1]>5000) return null;
        return 'data:'.$info['mime'].';base64,'.base64_encode($raw);
    }

    public static function display(?string $value): ?string
    {
        if (!$value) return null;
        if (preg_match('#^/api/covers/[a-f0-9]{32}\.(jpg|png|webp)$#D',$value) ||
            preg_match('#^/images/(?:music|festival|conference|art|hero)\.jpg$#D',$value) ||
            $value==='/images/eventora-fallback.svg') return $value;
        return self::legacyData($value);
    }
}
