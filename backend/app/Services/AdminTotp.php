<?php
namespace App\Services;

use App\Models\User;
use Laravel\Sanctum\PersonalAccessToken;

// RFC 6238: HMAC-SHA1, six digits, 30-second steps.
// The secret is 160 random bits, displayed only by the local enrollment command.
final class AdminTotp
{
    private const ALPHABET='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    public static function generate(): string {
        $out='';$bytes=random_bytes(20);$bits=0;$buffer=0;
        foreach(str_split($bytes) as $byte){
            $buffer=($buffer<<8)|ord($byte);$bits+=8;
            while($bits>=5){$bits-=5;$out.=self::ALPHABET[($buffer>>$bits)&31];}
            $buffer&=(1<<$bits)-1;
        }
        return $out;
    }
    private static function decode(string $secret): string {
        if(!preg_match('/^[A-Z2-7]+$/D',$secret))throw new \InvalidArgumentException('Invalid TOTP secret');
        $bytes='';$bits=0;$buffer=0;
        foreach(str_split($secret) as $char){
            $buffer=($buffer<<5)|strpos(self::ALPHABET,$char);$bits+=5;
            if($bits>=8){$bits-=8;$bytes.=chr(($buffer>>$bits)&255);$buffer&=(1<<$bits)-1;}
        }
        return $bytes;
    }
    public static function codeAt(string $secret,int $step): string {
        $digest=hash_hmac('sha1',pack('N2',intdiv($step,4294967296),$step%4294967296),self::decode($secret),true);
        $offset=ord($digest[19])&15;
        $number=unpack('N',substr($digest,$offset,4))[1]&0x7fffffff;
        return str_pad((string)($number%1000000),6,'0',STR_PAD_LEFT);
    }
    public static function match(string $secret,string $code,?int $last=null,?int $timestamp=null): ?int {
        if(!preg_match('/^[0-9]{6}$/D',$code))return null;
        $step=intdiv($timestamp??time(),30);
        foreach([$step,$step-1,$step+1] as $candidate){
            if($candidate>=0&&($last===null||$candidate>$last)&&hash_equals(self::codeAt($secret,$candidate),$code))return $candidate;
        }
        return null;
    }
    public static function permits(User $user): bool {
        if($user->role!=='admin')return true;
        if(!$user->admin_totp_secret)return !config('eventora.admin_totp_required');
        $token=$user->currentAccessToken();
        return $token instanceof PersonalAccessToken && in_array('tixora:totp', (array)$token->abilities,true);
    }
}
