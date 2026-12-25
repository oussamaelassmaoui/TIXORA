<?php
// Optional, narrowly scoped local compatibility patch for EVENTORA's locked Laravel 12.77.0.
if (PHP_VERSION_ID < 80600 || PHP_VERSION_ID >= 90000) {
    fwrite(STDOUT, "This patch is intended only for PHP 8.6+ (before PHP 9). No change.\n");
    exit(0);
}

$root = dirname(__DIR__);
$installed = $root.'/vendor/composer/installed.json';
if (!is_file($installed)) {
    fwrite(STDERR, "Run composer install first.\n");
    exit(1);
}
$metadata = json_decode(file_get_contents($installed), true, 512, JSON_THROW_ON_ERROR);
$version = null;
foreach ($metadata['packages'] ?? $metadata as $package) {
    if (($package['name'] ?? '') === 'laravel/framework') $version = $package['version'];
}
if ($version !== 'v12.77.0' && $version !== '12.77.0') {
    fwrite(STDERR, "Laravel version not verified for this patch: ".($version ?? 'unknown').". No change.\n");
    exit(1);
}

$base = $root.'/vendor/laravel/framework/src/Illuminate/';
$container = $base.'Container/Container.php';
$session = $base.'Session/DatabaseSessionHandler.php';
if (!is_file($container) || !is_file($session)) {
    fwrite(STDERR, "Vendor files missing. No change.\n");
    exit(1);
}
$originalContainer = file_get_contents($container);
$originalSession = file_get_contents($session);
$old = '$this->buildStack[] = spl_object_hash($concrete);';
$new = '$this->buildStack[] = \'closure:\'.spl_object_id($concrete);';
if (substr_count($originalContainer,$old)===1) {
    $nextContainer=str_replace($old,$new,$originalContainer);
} elseif (str_contains($originalContainer,$new)) {
    $nextContainer=$originalContainer;
} else {
    fwrite(STDERR,"Unrecognized Container.php; inspect manually. No change.\n"); exit(1);
}
if (!str_contains($originalSession,'class DatabaseSessionHandler') ||
    !str_contains($originalSession,'function expired(') ||
    !str_contains($originalSession,'function getQuery(')) {
    fwrite(STDERR,"Unrecognized DatabaseSessionHandler.php. No change.\n"); exit(1);
}
$methods='';
if (!preg_match('/function\s+create_sid\s*\(/i',$originalSession)) {
    $methods .= <<<'PHP'

    public function create_sid(): string
    {
        return bin2hex(random_bytes(20));
    }

PHP;
}
if (!preg_match('/function\s+validateId\s*\(/i',$originalSession)) {
    $methods .= <<<'PHP'

    public function validateId(string $id): bool
    {
        $session = $this->getQuery()->find($id);

        return $session !== null && isset($session->last_activity, $session->payload)
            && ! $this->expired($session);
    }

PHP;
}
$end=strrpos($originalSession,'}');
if ($end===false) { fwrite(STDERR,"Invalid session source. No change.\n"); exit(1); }
$nextSession=$methods===''?$originalSession:substr($originalSession,0,$end).$methods.substr($originalSession,$end);
foreach ([[$container,$originalContainer,$nextContainer],[$session,$originalSession,$nextSession]] as [$file,$before,$after]) {
    if ($before===$after) continue;
    $backup=$file.'.eventora-original';
    if (!is_file($backup) && file_put_contents($backup,$before,LOCK_EX)===false) {
        fwrite(STDERR,"Cannot back up ".$file."\n");exit(1);
    }
    if (file_put_contents($file,$after,LOCK_EX)===false) {
        fwrite(STDERR,"Cannot patch ".$file."\n");exit(1);
    }
    fwrite(STDOUT,"Patched: ".basename($file)."\n");
}
fwrite(STDOUT,"Local patch complete. Run php artisan test to check your installation.\n");
