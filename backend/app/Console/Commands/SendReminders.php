<?php

namespace App\Console\Commands;

use App\Models\Trip;
use App\Services\ReminderService;
use Illuminate\Console\Command;

class SendReminders extends Command
{
    protected $signature = 'goasplit:send-reminders
                            {--trip= : Only send reminders for this trip ID}
                            {--dry-run : Count reminders without creating notifications}';

    protected $description = 'Notify members about outstanding balances and unconfirmed settlements';

    public function handle(ReminderService $reminders): int
    {
        $trip = null;
        if ($tripId = $this->option('trip')) {
            $trip = Trip::find((int) $tripId);
            if (! $trip) {
                $this->error('Trip not found: '.$tripId);

                return self::FAILURE;
            }
        }

        $stats = $reminders->sendDue($trip, (bool) $this->option('dry-run'));

        $this->info(sprintf(
            '%s: scanned %d trip(s), %d reminder(s), %d already sent today.',
            $this->option('dry-run') ? 'Dry run' : 'Reminders sent',
            $stats['trips_scanned'],
            $stats['reminders'],
            $stats['skipped'],
        ));

        return self::SUCCESS;
    }
}
