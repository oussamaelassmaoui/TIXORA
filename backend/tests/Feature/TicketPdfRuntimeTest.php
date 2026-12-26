<?php
namespace Tests\Feature;
use App\Services\TicketPdf;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

class TicketPdfRuntimeTest extends TestCase
{
    public function test_missing_renderer_has_safe_diagnostics_without_database_access(): void
    {
        config(['eventora.pdf_renderer'=>base_path('missing-renderer-fixture.mjs')]);
        Log::spy();
        try {
            app(TicketPdf::class)->selfTest();
            $this->fail('Expected a renderer failure');
        } catch (\RuntimeException $e) {
            $this->assertMatchesRegularExpression('/^Ticket PDF unavailable \(reference [a-f0-9]{32}\)$/',$e->getMessage());
            $this->assertStringNotContainsString('missing-renderer-fixture',$e->getMessage());
        }
        Log::shouldHaveReceived('error')->with('TIXORA PDF generation failed',\Mockery::on(fn($context)=>
            $context['stage']==='renderer_path'&&preg_match('/^[a-f0-9]{32}$/',$context['reference'])===1
            &&!array_key_exists('payload',$context)&&!array_key_exists('command',$context)))->once();
    }
    public function test_packaged_renderer_runs_with_node_without_a_database(): void
    {
        config(['eventora.pdf_renderer'=>resource_path('ticket-pdf/render-ticket.mjs')]);
        $this->assertGreaterThan(1000,app(TicketPdf::class)->selfTest());
    }
}
