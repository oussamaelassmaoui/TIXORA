<?php
namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class CurrencyRatesTest extends TestCase
{
    use RefreshDatabase;

    private function row(string $quote,mixed $rate,string $date='2026-12-23',string $base='MAD'): array {
        return compact('base','quote','rate','date');
    }

    public function test_public_snapshot_uses_single_cached_request_and_validates_provider_rows(): void {
        $this->travelTo(\Illuminate\Support\Carbon::parse('2026-12-23 10:00:00','UTC'));
        Http::preventStrayRequests();
        Http::fake(['https://api.frankfurter.dev/v2/rates*'=>Http::response([
            $this->row('EUR',0.09),$this->row('USD',0.1),$this->row('JPY',15),
            $this->row('GBP',-1),$this->row('SAR','0.4'),$this->row('CHF',0.08,'2026-12-24'),
            $this->row('TRY',3,'2026-12-01'),$this->row('CAD',0.14,'2026-02-31'),
            $this->row('MXN',2,'2026-12-23','USD'),$this->row('XXX',1),
        ])]);
        $this->getJson('/api/currency-rates')->assertOk()->assertJsonPath('base','MAD')
            ->assertJsonPath('rates.EUR.rate',0.09)->assertJsonPath('rates.USD.rate',0.1)
            ->assertJsonPath('rates.JPY.rate',15)->assertJsonMissingPath('rates.GBP')
            ->assertJsonMissingPath('rates.SAR')->assertJsonMissingPath('rates.CHF')
            ->assertJsonMissingPath('rates.TRY')->assertJsonMissingPath('rates.CAD')->assertJsonMissingPath('rates.MXN')
            ->assertJsonMissingPath('rates.XXX')->assertJsonPath('stale',false);
        $this->getJson('/api/currency-rates')->assertOk()->assertJsonPath('rates.EUR.rate',0.09);
        Http::assertSentCount(1);
        Http::assertSent(fn($r)=>str_starts_with($r->url(),'https://api.frankfurter.dev/v2/rates?')&&str_contains($r->url(),'base=MAD'));
        $this->assertDatabaseHas('cache',['key'=>config('cache.prefix').'tixora:currency:mad:v1']);
    }

    public function test_failure_backoff_last_known_rates_and_expiration(): void {
        $this->travelTo(\Illuminate\Support\Carbon::parse('2026-12-23 10:00:00','UTC'));
        Http::preventStrayRequests();
        Http::fake(['https://api.frankfurter.dev/v2/rates*'=>Http::sequence()
            ->push([$this->row('EUR',0.09)])
            ->push([],503)->push([],503)]);
        $this->getJson('/api/currency-rates')->assertOk()->assertJsonPath('stale',false);
        $this->travel(25)->hours();
        $this->getJson('/api/currency-rates')->assertOk()->assertJsonPath('stale',true)
            ->assertJsonPath('rates.EUR.rate',0.09);
        $this->getJson('/api/currency-rates')->assertOk()->assertJsonPath('rates.EUR.rate',0.09);
        Http::assertSentCount(2);
        $this->travel(8)->days();
        $this->getJson('/api/currency-rates')->assertOk()->assertJsonPath('checkedAt',null)
            ->assertJsonCount(0,'rates')->assertJsonPath('stale',true);
        Http::assertSentCount(3);
    }

    public function test_cold_failure_and_parallel_lock_fall_back_to_mad(): void {
        Http::preventStrayRequests();
        Http::fake(['https://api.frankfurter.dev/v2/rates*'=>Http::response([],503)]);
        $lock=Cache::store('database')->lock('tixora:currency:mad:v1:lock',20);
        $this->assertTrue($lock->get());
        try {
            $this->getJson('/api/currency-rates')->assertOk()->assertJsonCount(0,'rates');
            Http::assertNothingSent();
        } finally {$lock->release();}
        $this->getJson('/api/currency-rates')->assertOk()->assertJsonCount(0,'rates');
        $this->getJson('/api/currency-rates')->assertOk()->assertJsonCount(0,'rates');
        Http::assertSentCount(1);
    }
}
