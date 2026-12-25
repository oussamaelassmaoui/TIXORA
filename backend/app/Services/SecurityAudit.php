<?php
namespace App\Services;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

final class SecurityAudit
{
    public static function record(?int $actor,string $action,int $status,?string $target=null): void {
        // No request bodies, URLs, passwords, emails, IPs, QR codes or tokens.
        try{
            DB::table('tixora_security_audit')->insert(['actor_id'=>$actor,'action'=>$action,'target_id'=>$target,'status'=>$status,'created_at'=>now()]);
        }catch(\Throwable $e){
            Log::warning('TIXORA security audit write failed',['action'=>$action,'exception'=>get_class($e)]);
        }
    }
}
