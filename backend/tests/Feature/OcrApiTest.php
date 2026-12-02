<?php

namespace Tests\Feature;

use App\Jobs\ProcessOcrScan;
use App\Models\OcrScan;
use App\Services\OcrScanService;
use App\Services\OcrSpaceService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\Feature\Concerns\BuildsTrips;
use Tests\TestCase;

class OcrApiTest extends TestCase
{
    use BuildsTrips, RefreshDatabase;

    private const RECEIPT_TEXT = <<<'TEXT'
SUNSET BEACH SHACK
GSTIN: 27AABCS1429B1Z1
Bill No: SBS/2026/0421
Date: 18/12/2026  8:42 PM
Beach Shack Burger 2 x 350.00 700.00
Kingfisher Pint 4 x 250.00 1000.00
Masala Fries 1 x 180.00 180.00
Sub Total 1880.00
CGST 5% 94.00
SGST 5% 94.00
Service Charge 10% 188.00
Round Off -0.40
Grand Total 2255.60
Amount Paid 2255.60
Cash Tendered 2500.00
Change Due 244.40
TEXT;

    public function test_ocr_status_reports_manual_entry_when_not_configured(): void
    {
        [$trip, , $users] = $this->makeTripWithMembers();

        $this->actingAs($users[0])
            ->getJson('/api/v1/ocr/status')
            ->assertOk()
            ->assertJsonPath('enabled', false)
            ->assertJsonPath('manual_entry_available', true);

        $this->actingAs($users[0])
            ->postJson('/api/v1/trips/'.$trip->id.'/ocr-scans', [
                'file' => UploadedFile::fake()->image('receipt.jpg', 600, 800),
            ])
            ->assertStatus(503)
            ->assertJsonPath('code', 'not_configured')
            ->assertJsonPath('ocr_available', false);
    }

    public function test_a_receipt_is_scanned_parsed_and_reused_from_the_hash_cache(): void
    {
        Storage::fake('local');
        config()->set('goasplit.ocr.enabled', true);
        config()->set('goasplit.ocr.api_key', 'test-ocr-key');
        config()->set('goasplit.ocr.api_url', 'https://api.ocr.space/parse/image');

        Http::fake([
            'api.ocr.space/*' => Http::response([
                'OCRExitCode' => 1,
                'IsErroredOnProcessing' => false,
                'ParsedResults' => [
                    ['FileParseExitCode' => 1, 'ParsedText' => self::RECEIPT_TEXT],
                ],
            ]),
        ]);

        [$trip, , $users] = $this->makeTripWithMembers();
        $owner = $users[0];
        $fake = UploadedFile::fake()->image('receipt.jpg', 600, 800);
        $upload = fn () => new UploadedFile($fake->getRealPath(), 'receipt.jpg', 'image/jpeg', null, true);

        $created = $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/ocr-scans', ['file' => $upload()]);

        $created->assertStatus(202)
            ->assertJsonPath('data.status', 'pending');

        $scanId = $created->json('data.id');

        (new ProcessOcrScan($scanId))->handle(
            app(OcrScanService::class),
            app(OcrSpaceService::class),
        );

        $scan = OcrScan::findOrFail($scanId);
        $this->assertSame(OcrScan::STATUS_COMPLETED, $scan->status);
        $this->assertSame(225560, $scan->parsed['grand_total_minor']);
        $this->assertSame('SUNSET BEACH SHACK', $scan->parsed['merchant_name']);
        $this->assertGreaterThanOrEqual(90, $scan->confidence);
        Http::assertSentCount(1);

        $show = $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/ocr-scans/'.$scanId)
            ->assertOk()
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.parsed.grand_total_minor', 225560);

        $this->assertNotNull($show->json('data.parsed.receipt_date'));

        $second = $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/ocr-scans', [
                'file' => $upload(),
            ]);

        $second->assertOk()
            ->assertJsonPath('data.cached', true)
            ->assertJsonPath('data.cached_from_scan_id', $scanId)
            ->assertJsonPath('data.status', 'completed');

        Http::assertSentCount(1);
    }

    public function test_an_unreadable_receipt_can_still_be_uploaded_for_manual_entry(): void
    {
        Storage::fake('local');
        [$trip, , $users] = $this->makeTripWithMembers();

        $receipt = $this->actingAs($users[0])
            ->postJson('/api/v1/trips/'.$trip->id.'/receipts', [
                'file' => UploadedFile::fake()->image('receipt.jpg', 600, 800),
            ]);

        $receipt->assertCreated()
            ->assertJsonPath('data.original_name', 'receipt.jpg');

        $this->actingAs($users[0])
            ->getJson('/api/v1/trips/'.$trip->id.'/expenses')
            ->assertOk();
    }
}
