<?php
namespace App\Services;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Log;

/** VAPID-authenticated, empty-body Web Push. Notifications contain no personal information. */
final class CustomerWebPush {
 private static function path(): string {return storage_path('app/private/tixora-vapid.pem');}
 public static function b64(string $bytes): string {return rtrim(strtr(base64_encode($bytes),'+/','-_'),'=');}
 public static function generate(): bool {
  // Exclusive create: never overwrite a key used by existing subscriptions.
  if(!function_exists('openssl_pkey_new')||is_file(self::path()))return false;
  $key=openssl_pkey_new(['private_key_type'=>OPENSSL_KEYTYPE_EC,'curve_name'=>'prime256v1']);
  if(!$key||!openssl_pkey_export($key,$pem))return false;
  $dir=dirname(self::path());
  if(!is_dir($dir)&&!mkdir($dir,0700,true))return false;
  $old=umask(0077);try{$file=fopen(self::path(),'x');}finally{umask($old);}
  if(!$file)return false;
  try{if(fwrite($file,$pem)!==strlen($pem))throw new \RuntimeException('Key write failed');}
  finally{fclose($file);}
  chmod(self::path(),0600);return true;
 }
 private static function key(): ?\OpenSSLAsymmetricKey {
  if(!function_exists('openssl_pkey_get_private')||!is_readable(self::path()))return null;
  $key=openssl_pkey_get_private(file_get_contents(self::path())?:'');return $key?:null;
 }
 public static function publicKey(): ?string {
  $key=self::key();if(!$key)return null;
  $detail=openssl_pkey_get_details($key);$ec=$detail['ec']??[];
  if(($ec['curve_name']??'')!=='prime256v1'||!isset($ec['x'],$ec['y']))return null;
  return self::b64("\x04".str_pad($ec['x'],32,"\0",STR_PAD_LEFT).str_pad($ec['y'],32,"\0",STR_PAD_LEFT));
 }
 // Exact allowlist and path prefixes; do not accept arbitrary callback URLs or redirects.
 public static function origin(string $endpoint): ?string {
  if(strlen($endpoint)>2048||preg_match('/[\x00-\x20\x7f\\\\]/',$endpoint))return null;
  $p=parse_url($endpoint);
  if(!is_array($p)||($p['scheme']??'')!=='https'||isset($p['user'])||isset($p['pass'])||isset($p['port'])||isset($p['fragment'])||isset($p['query']))return null;
  $host=$p['host']??'';$path=$p['path']??'';
  $valid=($host==='fcm.googleapis.com'&&preg_match('#^/(?:fcm/send|wp)/[A-Za-z0-9_:.~-]+$#D',$path))
     ||($host==='updates.push.services.mozilla.com'&&preg_match('#^/wpush/v[12]/[A-Za-z0-9_:.~-]+$#D',$path))
     ||($host==='web.push.apple.com'&&preg_match('#^/Q[A-Za-z0-9_:.~-]+$#D',$path)); // Unknown endpoints deliberately unsupported.
  return $valid?'https://'.$host:null;
 }
 public static function joseSignature(string $der): string {
  // OpenSSL emits DER; ES256 uses two fixed-width 32-byte unsigned integers.
  if(strlen($der)<8||ord($der[0])!==48||ord($der[1])!==strlen($der)-2)throw new \RuntimeException('Invalid ECDSA signature');
  $pos=2;$out='';
  for($i=0;$i<2;$i++){
   if($pos+2>strlen($der)||ord($der[$pos++])!==2)throw new \RuntimeException('Invalid ECDSA integer');
   $len=ord($der[$pos++]);if($len<1||$len>33||$pos+$len>strlen($der))throw new \RuntimeException('Invalid ECDSA length');
   $value=ltrim(substr($der,$pos,$len),"\0");$pos+=$len;
   if(strlen($value)>32)throw new \RuntimeException('Invalid ECDSA width');
   $out.=str_pad($value,32,"\0",STR_PAD_LEFT);
  }
  if($pos!==strlen($der))throw new \RuntimeException('Invalid ECDSA ending');return $out;
 }
 private static function send(string $endpoint): int {
  $origin=self::origin($endpoint);$key=self::key();$public=self::publicKey();
  if(!$origin||!$key||!$public)throw new \RuntimeException('Push unavailable');
  $subject=(string)config('app.url');
  if(!filter_var($subject,FILTER_VALIDATE_URL)||!str_starts_with($subject,'https://'))throw new \RuntimeException('HTTPS APP_URL required');
  $jwt=self::b64(json_encode(['typ'=>'JWT','alg'=>'ES256'],JSON_THROW_ON_ERROR)).'.'.self::b64(json_encode(['aud'=>$origin,'exp'=>time()+3600,'sub'=>$subject],JSON_THROW_ON_ERROR));
  if(!openssl_sign($jwt,$signature,$key,OPENSSL_ALGO_SHA256))throw new \RuntimeException('Push signing failed');
  $jwt.='.'.self::b64(self::joseSignature($signature));
  return Http::withOptions(['allow_redirects'=>false])->connectTimeout(3)->timeout(6)
   ->withHeaders(['Authorization'=>'vapid t='.$jwt.', k='.$public,'TTL'=>'300','Urgency'=>'normal','Topic'=>'tixora-activity'])
   ->withBody('','application/octet-stream')->post($endpoint)->status();
 }
 public static function drain(): void {
  if(!self::publicKey())return;
  // Expired/revoked sessions cannot receive future alerts. Cascade removes only push queue rows.
  DB::table('customer_push_subscriptions')->whereNotIn('session_hash',DB::table('customer_sessions')->where('expires_at','>',time())->select('token_hash'))->delete();
  $rows=DB::table('customer_push_deliveries as d')->join('customer_push_subscriptions as s','s.id','=','d.subscription_id')
   ->join('customer_notifications as n','n.id','=','d.notification_id')
   ->whereNull('n.read_at')->whereNull('n.dismissed_at')->where('n.created_at','>=',now()->subDay())
   ->whereNull('d.sent_at')->where('d.attempts','<',4)->where('d.available_at','<=',now())
   ->orderBy('d.id')->limit(40)->get(['d.id','d.subscription_id','d.attempts','s.endpoint','s.session_hash']);
  foreach($rows->groupBy('subscription_id')->take(8) as $batch){
   $row=$batch->first();
   if(!DB::table('customer_sessions')->where('token_hash',$row->session_hash)->where('expires_at','>',time())->exists())continue;
   try{$status=self::send(Crypt::decryptString($row->endpoint));}
   catch(\Throwable $e){$status=0;Log::warning('TIXORA push transport unavailable',['exception'=>get_class($e)]);}
   if(in_array($status,[404,410],true)){DB::table('customer_push_subscriptions')->where('id',$row->subscription_id)->where('session_hash',$row->session_hash)->delete();continue;}
   if($status>=200&&$status<300){DB::table('customer_push_deliveries')->whereIn('id',$batch->pluck('id'))->update(['sent_at'=>now()]);continue;}
   foreach($batch as $delivery)DB::table('customer_push_deliveries')->where('id',$delivery->id)->update(['attempts'=>$delivery->attempts+1,'available_at'=>now()->addMinutes(5*($delivery->attempts+1))]);
  }
 }
}
