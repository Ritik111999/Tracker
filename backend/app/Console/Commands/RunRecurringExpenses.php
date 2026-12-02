<?php

namespace App\Console\Commands;

use App\Services\RecurringExpenseService;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Throwable;

class RunRecurringExpenses extends Command
{
    protected $signature = 'goasplit:run-recurring
                            {--until= : Run everything due on or before this date/time}
                            {--dry-run : List due recurring expenses without creating any}';

    protected $description = 'Create expense entries for recurring expenses that are due';

    public function handle(RecurringExpenseService $recurring): int
    {
        try {
            $until = $this->option('until') ? Carbon::parse($this->option('until')) : now();
        } catch (Throwable) {
            $this->error('The --until option must be a valid date or date/time.');

            return self::FAILURE;
        }

        if ($this->option('dry-run')) {
            $due = \App\Models\RecurringExpense::query()
                ->where('is_active', true)
                ->where('next_run_at', '<=', $until)
                ->where(function ($query) {
                    $query->whereNull('ends_on')->orWhere('ends_on', '>=', now()->toDateString());
                })
                ->with('trip:id,name')
                ->orderBy('next_run_at')
                ->get();

            if ($due->isEmpty()) {
                $this->info('No recurring expenses are due.');

                return self::SUCCESS;
            }

            $this->table(
                ['ID', 'Trip', 'Title', 'Frequency', 'Next run'],
                $due->map(fn ($item) => [
                    $item->id,
                    $item->trip?->name ?? '—',
                    $item->title,
                    $item->frequency.' ×'.$item->interval,
                    $item->next_run_at->toIso8601String(),
                ])->all()
            );
            $this->info($due->count().' recurring expense(s) are due.');

            return self::SUCCESS;
        }

        $stats = $recurring->runDue($until);

        $this->info(sprintf(
            'Recurring expenses processed: %d created, %d skipped, %d failed.',
            $stats['created'],
            $stats['skipped'],
            $stats['failed'],
        ));

        return $stats['failed'] > 0 ? self::FAILURE : self::SUCCESS;
    }
}
