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

class StorageDiskConfigTest extends TestCase
{
    use BuildsTrips, RefreshDatabase;

    public function test_avatar_upload_uses_configured_public_disk(): void
    {
        Storage::fake('public_s3');
        config()->set('filesystems.public_disk', 'public_s3');

        [, , $users] = $this->makeTripWithMembers();
        $user = $users[0];

        $this->actingAs($user)
            ->patchJson('/api/v1/auth/profile', [
                'name' => $user->name,
                'avatar' => UploadedFile::fake()->image('avatar.png', 200, 200),
            ])
            ->assertOk();

        $user->refresh();
        $this->assertNotNull($user->avatar_path);
        Storage::disk('public_s3')->assertExists($user->avatar_path);
    }

    public function test_ocr_scan_supports_non_local_private_disk_via_temp_file(): void
    {
        Storage::fake('s3');
        config()->set('filesystems.private_disk', 's3');
        // Keep the faked Storage instance cached while forcing ProcessOcrScan's non-local branch.
        config()->set('filesystems.disks.s3.driver', 's3');
        config()->set('goasplit.ocr.enabled', true);
        config()->set('goasplit.ocr.api_key', 'test-ocr-key');
        config()->set('goasplit.ocr.api_url', 'https://api.ocr.space/parse/image');

        Http::fake([
            'api.ocr.space/*' => Http::response([
                'OCRExitCode' => 1,
                'IsErroredOnProcessing' => false,
                'ParsedResults' => [[
                    'FileParseExitCode' => 1,
                    'ParsedText' => "BEACH CAFE\nGrand Total 450.00\n",
                ]],
            ], 200),
        ]);

        [$trip, , $users] = $this->makeTripWithMembers();

        $response = $this->actingAs($users[0])
            ->postJson('/api/v1/trips/'.$trip->id.'/ocr-scans', [
                'file' => UploadedFile::fake()->image('receipt.jpg', 400, 600),
            ])
            ->assertStatus(202);

        $scan = OcrScan::with('receipt')->findOrFail($response->json('data.id'));
        $this->assertSame('s3', $scan->receipt?->disk);
        Storage::disk('s3')->assertExists($scan->file_path);

        (new ProcessOcrScan($scan->id))->handle(
            app(OcrScanService::class),
            app(OcrSpaceService::class),
        );

        $scan->refresh();
        $this->assertSame(OcrScan::STATUS_COMPLETED, $scan->status);
        $this->assertSame(45000, $scan->parsed['grand_total_minor'] ?? null);
    }
}
