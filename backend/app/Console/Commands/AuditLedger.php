<?php

namespace App\Console\Commands;

use App\Models\Trip;
use App\Services\LedgerIntegrityService;
use Illuminate\Console\Command;

class AuditLedger extends Command
{
    protected $signature = 'goasplit:audit-ledger
                            {--trip= : Only audit this trip ID}
                            {--json : Output the full audit report as JSON}';

    protected $description = 'Verify that every trip ledger is internally consistent and zero-sum';

    public function handle(LedgerIntegrityService $audit): int
    {
        $query = Trip::query()->orderBy('id');

        if ($tripId = $this->option('trip')) {
            $query->whereKey((int) $tripId);
            if (! $query->exists()) {
                $this->error('Trip not found: '.$tripId);

                return self::FAILURE;
            }
        }

        $reports = [];
        $failures = 0;

        foreach ($query->cursor() as $trip) {
            $report = $audit->auditTrip($trip);
            $reports[] = $report;

            if (! $report['balanced']) {
                $failures++;
            }
        }

        if ($this->option('json')) {
            $this->line(json_encode([
                'trips' => count($reports),
                'unbalanced' => $failures,
                'reports' => $reports,
            ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
        } else {
            $rows = array_map(fn (array $report) => [
                $report['trip_id'],
                $report['trip_uuid'],
                $report['checked_expenses'],
                $report['checked_settlements'],
                $report['checked_fund_transactions'],
                $report['balanced'] ? 'OK' : count($report['issues']).' issue(s)',
            ], $reports);

            if ($rows !== []) {
                $this->table(
                    ['Trip', 'UUID', 'Expenses', 'Settlements', 'Fund txns', 'Result'],
                    $rows,
                );
            }

            foreach ($reports as $report) {
                foreach ($report['issues'] as $issue) {
                    $this->warn(sprintf(
                        'Trip %d: %s (expense %s) %s',
                        $report['trip_id'],
                        $issue['code'],
                        $issue['expense_id'] ?? '—',
                        json_encode($issue['details'], JSON_UNESCAPED_SLASHES),
                    ));
                }
            }

            if ($failures > 0) {
                $this->error(sprintf('%d of %d trip(s) failed the ledger audit.', $failures, count($reports)));
            } else {
                $this->info(sprintf('All %d trip(s) passed the ledger audit.', count($reports)));
            }
        }

        return $failures > 0 ? self::FAILURE : self::SUCCESS;
    }
}
