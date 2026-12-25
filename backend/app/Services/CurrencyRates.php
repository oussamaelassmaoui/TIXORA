<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

final class CurrencyRates
{
    public const CODES = ['EUR','USD','GBP','CHF','CAD','AUD','NZD','SAR','AED','QAR','KWD','DZD','TND','EGP','TRY','JPY','CNY','INR','KRW','BRL','MXN','SEK','NOK','DKK','PLN','CZK','HUF','RON','RUB','UAH','ZAR','IDR','MYR','THB','XOF','XAF','ILS','PKR','BDT','VND'];
    private const KEY = 'tixora:currency:mad:v1';
    private const DAY = 86400;
    private const MAX_AGE = 7 * self::DAY;
    private const ENDPOINT = 'https://api.frankfurter.dev/v2/rates';

    public function snapshot(): array
    {
        // A persistent shared cache, independent of the selected app cache driver.
        // Existing Laravel cache/cache_locks tables; no new migration.
        $cache = Cache::store('database');
        $now = now('UTC')->timestamp;
        try {
            $stored = $cache->get(self::KEY);
            if (($stored['checkedAt'] ?? 0) > $now - self::DAY || $cache->get(self::KEY.':retry')) {
                return $this->present($stored, $now);
            }
            $lock = $cache->lock(self::KEY.':lock', 20);
            if (!$lock->get()) {
                return $this->present($stored, $now);
            }
            try {
                // Another request may have refreshed before we acquired the lock.
                $stored = $cache->get(self::KEY);
                if (($stored['checkedAt'] ?? 0) > $now - self::DAY || $cache->get(self::KEY.':retry')) {
                    return $this->present($stored, $now);
                }
                // Reserve a cooldown before the network call, including if a worker crashes.
                $cache->put(self::KEY.':retry', true, now()->addHour());
                $rows = Http::acceptJson()->connectTimeout(3)->timeout(8)
                    ->withOptions(['allow_redirects'=>false])
                    ->get(self::ENDPOINT, ['base'=>'MAD','quotes'=>implode(',', self::CODES)])
                    ->throw()->json();
                $rates = $this->sanitize($rows, $now);
                if (!$rates) {
                    return $this->present($stored, $now);
                }
                $stored = ['checkedAt'=>$now,'rates'=>$rates];
                $cache->put(self::KEY, $stored, now()->addDays(7));
                return $this->present($stored, $now);
            } finally {
                $lock->release();
            }
        } catch (\Throwable $e) {
            Log::warning('TIXORA currency rates unavailable', ['exception'=>get_class($e)]);
            return $this->present($stored ?? null, $now);
        }
    }

    // The source is external and may return incomplete or malformed data.
    private function sanitize(mixed $rows, int $now): array
    {
        $rates = [];
        if (!is_array($rows) || !array_is_list($rows)) return $rates;
        foreach ($rows as $row) {
            if (!is_array($row) || ($row['base'] ?? null) !== 'MAD') continue;
            $quote = $row['quote'] ?? null;
            $rate = $row['rate'] ?? null;
            $date = $row['date'] ?? null;
            if (!is_string($quote) || !in_array($quote,self::CODES,true) ||
                (!is_int($rate) && !is_float($rate)) || !is_finite($rate) || $rate <= 0 || $rate > 1e9 ||
                !$this->validDate($date,$now)) continue;
            if (!isset($rates[$quote]) || $date > $rates[$quote]['date']) {
                $rates[$quote] = ['rate'=>$rate, 'date'=>$date];
            }
        }
        return $rates;
    }

    private function validDate(mixed $date,int $now): bool
    {
        if (!is_string($date) || !preg_match('/^\d{4}-\d{2}-\d{2}$/D',$date)) return false;
        $stamp = strtotime($date.'T00:00:00Z');
        return $stamp !== false && gmdate('Y-m-d',$stamp) === $date &&
            $stamp <= $now && $stamp >= strtotime(gmdate('Y-m-d',$now).'T00:00:00Z') - self::MAX_AGE;
    }

    private function present(?array $stored, int $now): array
    {
        $checkedAt = $stored['checkedAt'] ?? 0;
        $rates = [];
        if ($checkedAt > 0 && $checkedAt <= $now && $checkedAt >= $now - self::MAX_AGE) {
            foreach ($stored['rates'] ?? [] as $code=>$value) {
                if ($this->validDate($value['date'] ?? null,$now)) $rates[$code]=$value;
            }
        }
        return [
            'base'=>'MAD',
            'source'=>'Frankfurter',
            'checkedAt'=>$rates ? $checkedAt : null,
            'stale'=>!$rates || $checkedAt <= $now-self::DAY,
            'rates'=>(object)$rates,
        ];
    }
}
