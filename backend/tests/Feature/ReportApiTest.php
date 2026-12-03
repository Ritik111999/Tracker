<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Feature\Concerns\BuildsTrips;
use Tests\TestCase;

class ReportApiTest extends TestCase
{
    use BuildsTrips, RefreshDatabase;

    public function test_report_endpoints_return_totals_breakdowns_and_exports(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner] = $users;
        [$ownerMember, $friendMember] = $members;

        $this->createEqualExpense($trip, $owner, $ownerMember, [$ownerMember, $friendMember]);

        $summary = $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/reports/summary')
            ->assertOk();

        $summary->assertJsonPath('currency', 'INR')
            ->assertJsonPath('expense_count', 1)
            ->assertJsonPath('gross_spend_minor', 100000)
            ->assertJsonPath('net_spend_minor', 100000)
            ->assertJsonPath('active_members', 2)
            ->assertJsonPath('largest_expense.title', 'Beach shack dinner')
            ->assertJsonPath('by_category.0.count', 1);

        $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/reports/categories')
            ->assertOk()
            ->assertJsonPath('categories.0.name', 'Uncategorised')
            ->assertJsonPath('categories.0.net_minor', 100000);

        $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/reports/daily')
            ->assertOk()
            ->assertJsonCount(5, 'days')
            ->assertJsonPath('days.1.date', '2026-12-30')
            ->assertJsonPath('days.1.spend_minor', 100000);

        $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/reports/monthly')
            ->assertOk()
            ->assertJsonPath('months.0.month', '2026-12')
            ->assertJsonPath('months.0.net_minor', 100000);

        $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/reports/members')
            ->assertOk()
            ->assertJsonCount(2, 'members')
            ->assertJsonPath('members.0.total_consumption_minor', 50000);

        $csv = $this->actingAs($owner)
            ->get('/api/v1/trips/'.$trip->id.'/reports/export.csv');
        $csv->assertOk();
        $this->assertStringContainsString('Beach shack dinner', $csv->streamedContent());

        $pdf = $this->actingAs($owner)
            ->get('/api/v1/trips/'.$trip->id.'/reports/export.pdf');
        $pdf->assertOk();
        $this->assertSame('application/pdf', $pdf->headers->get('Content-Type'));
    }

    public function test_reports_are_not_visible_to_strangers(): void
    {
        [$trip] = $this->makeTripWithMembers();

        $this->actingAs(\App\Models\User::factory()->create())
            ->getJson('/api/v1/trips/'.$trip->id.'/reports/summary')
            ->assertForbidden();
    }

    public function test_csv_export_neutralizes_spreadsheet_formula_injection(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner] = $users;
        [$ownerMember, $friendMember] = $members;

        $this->createEqualExpense($trip, $owner, $ownerMember, [$ownerMember, $friendMember], 10000, "=CMD|' /C calc'!A0");

        $csv = $this->actingAs($owner)
            ->get('/api/v1/trips/'.$trip->id.'/reports/export.csv')
            ->assertOk()
            ->streamedContent();

        $this->assertStringContainsString("'=CMD", $csv);
    }
}
