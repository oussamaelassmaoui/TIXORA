<?php
namespace App\Jobs;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;

// Compatibility only: consume V22 notifications already queued, without sending mail.
class SendWaitlistEmail implements ShouldQueue, ShouldBeUnique {
 use Dispatchable, InteractsWithQueue, Queueable;
 public int $tries=1; public int $timeout=60; public int $uniqueFor=120;
 public function __construct(public int $id){}
 public function uniqueId(): string {return (string)$this->id;}
 public function handle(): void {}
}
