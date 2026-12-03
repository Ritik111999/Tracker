<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\OcrScan;
use App\Models\PersonalExpense;
use App\Models\Trip;
use App\Models\User;
use App\Services\DepositService;
use App\Services\ExpenseService;
use App\Services\FundService;
use App\Services\SettlementService;
use App\Services\TripService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class GoaDemoSeeder extends Seeder
{
    public function run(
        TripService $trips,
        ExpenseService $expenses,
        SettlementService $settlements,
        FundService $funds,
        DepositService $deposits,
    ): void {
        if (app()->environment('production')) {
            return;
        }

        if (Trip::where('name', 'Goa Trip 2026')->exists()) {
            return;
        }

        $password = Hash::make('password123');

        $friends = [
            ['name' => 'Test User', 'email' => 'test@example.com', 'mobile' => '+919820011001', 'upi_id' => 'testuser@okaxis'],
            ['name' => 'Aarav Mehta', 'email' => 'aarav@goasplit.test', 'mobile' => '+919820011002', 'upi_id' => 'aarav@okhdfcbank'],
            ['name' => 'Diya Nair', 'email' => 'diya@goasplit.test', 'mobile' => '+919820011003', 'upi_id' => 'diya@okicici'],
            ['name' => 'Kabir Rao', 'email' => 'kabir@goasplit.test', 'mobile' => '+919820011004', 'upi_id' => 'kabir@ybl'],
            ['name' => 'Meera Joshi', 'email' => 'meera@goasplit.test', 'mobile' => '+919820011005', 'upi_id' => 'meera@oksbi'],
        ];

        $users = [];
        foreach ($friends as $friend) {
            $users[] = User::firstOrCreate(
                ['email' => $friend['email']],
                [
                    'name' => $friend['name'],
                    'password' => $password,
                    'mobile' => $friend['mobile'],
                    'upi_id' => $friend['upi_id'],
                    'preferred_currency' => 'INR',
                    'timezone' => 'Asia/Kolkata',
                ]
            );
        }

        $owner = $users[0];

        $trip = $trips->create($owner, [
            'name' => 'Goa Trip 2026',
            'destination' => 'North & South Goa',
            'description' => 'Beach shacks, scooter rides, water sports & sunsets.',
            'start_date' => now()->subDays(1)->toDateString(),
            'end_date' => now()->addDays(4)->toDateString(),
            'currency' => 'INR',
            'timezone' => 'Asia/Kolkata',
            'planned_budget_minor' => 5000000, // ₹50,000
            'per_person_budget_minor' => 1000000, // ₹10,000
        ]);

        // Add the 4 other friends as members
        $members = [$trip->members()->where('user_id', $owner->id)->firstOrFail()];
        foreach (array_slice($users, 1) as $idx => $friendUser) {
            $members[] = $trip->members()->create([
                'user_id' => $friendUser->id,
                'display_name' => $friendUser->name,
                'email' => $friendUser->email,
                'role' => $idx === 0 ? 'admin' : 'member',
                'status' => 'active',
                'is_placeholder' => false,
                'joined_at' => now(),
                'invited_by' => $owner->id,
            ]);
        }

        $allParticipants = array_map(fn ($m) => ['member_id' => $m->id], $members);
        $cat = fn (string $slug) => Category::whereNull('trip_id')->where('slug', $slug)->value('id');

        // Shared trip fund contributions (₹5,000 each -> ₹25,000 pool)
        $fund = $funds->ensureFund($trip, $owner);
        foreach ($members as $member) {
            $funds->contribute($trip, $owner, $member, 500000, 'Initial trip pool contribution');
        }

        // 1. Hotel booking: ₹12,000 (multiple payers: Owner ₹7,000 + Aarav ₹5,000, equal split)
        $expenses->create($trip, $owner, [
            'title' => 'Hotel booking',
            'merchant_name' => 'Casa Anjuna Resort',
            'category_id' => $cat('accommodation'),
            'amount_minor' => 1200000,
            'currency' => 'INR',
            'transaction_date' => now()->subDays(1)->toDateString(),
            'payment_method' => 'upi',
            'split_method' => 'equal',
            'participants' => $allParticipants,
            'payers' => [
                ['payer_type' => 'member', 'member_id' => $members[0]->id, 'amount_minor' => 700000],
                ['payer_type' => 'member', 'member_id' => $members[1]->id, 'amount_minor' => 500000],
            ],
        ]);

        // 2. Fuel: ₹3,000 (equal split, paid by Kabir)
        $expenses->create($trip, $users[3], [
            'title' => 'Fuel',
            'merchant_name' => 'IndianOil Mapusa',
            'category_id' => $cat('petrol-diesel') ?? $cat('fuel'),
            'amount_minor' => 300000,
            'currency' => 'INR',
            'transaction_date' => now()->toDateString(),
            'payment_method' => 'cash',
            'split_method' => 'equal',
            'participants' => $allParticipants,
            'payers' => [
                ['payer_type' => 'member', 'member_id' => $members[3]->id, 'amount_minor' => 300000],
            ],
        ]);

        // 3. Restaurant: ₹2,500 (unequal exact split)
        $expenses->create($trip, $owner, [
            'title' => 'Restaurant',
            'merchant_name' => 'Thalassa Vagator',
            'category_id' => $cat('dinner') ?? $cat('food'),
            'amount_minor' => 250000,
            'currency' => 'INR',
            'transaction_date' => now()->toDateString(),
            'payment_method' => 'credit_card',
            'split_method' => 'exact',
            'participants' => [
                ['member_id' => $members[0]->id, 'amount_minor' => 70000],
                ['member_id' => $members[1]->id, 'amount_minor' => 60000],
                ['member_id' => $members[2]->id, 'amount_minor' => 45000],
                ['member_id' => $members[3]->id, 'amount_minor' => 40000],
                ['member_id' => $members[4]->id, 'amount_minor' => 35000],
            ],
            'payers' => [
                ['payer_type' => 'member', 'member_id' => $members[0]->id, 'amount_minor' => 250000],
            ],
        ]);

        // 4. Bike rental: ₹2,000 (paid from trip fund, equal split)
        $expenses->create($trip, $owner, [
            'title' => 'Bike rental',
            'merchant_name' => 'Baga Scooters',
            'category_id' => $cat('bike-rental'),
            'amount_minor' => 200000,
            'currency' => 'INR',
            'transaction_date' => now()->toDateString(),
            'payment_method' => 'cash',
            'split_method' => 'equal',
            'participants' => $allParticipants,
            'payers' => [
                ['payer_type' => 'fund', 'amount_minor' => 200000],
            ],
        ]);

        // 5. Water sports: ₹5,000 (excluded Meera)
        $expenses->create($trip, $users[1], [
            'title' => 'Water sports',
            'merchant_name' => 'Calangute Parasailing',
            'category_id' => $cat('water-sports'),
            'amount_minor' => 500000,
            'currency' => 'INR',
            'transaction_date' => now()->toDateString(),
            'payment_method' => 'upi',
            'split_method' => 'equal',
            'participants' => array_map(fn ($m) => ['member_id' => $m->id], array_slice($members, 0, 4)),
            'payers' => [
                ['payer_type' => 'member', 'member_id' => $members[1]->id, 'amount_minor' => 500000],
            ],
        ]);

        // 6. Snacks: ₹750 (equal split)
        $expenses->create($trip, $users[2], [
            'title' => 'Snacks',
            'merchant_name' => 'Artjuna Cafe',
            'category_id' => $cat('snacks'),
            'amount_minor' => 75000,
            'currency' => 'INR',
            'transaction_date' => now()->toDateString(),
            'payment_method' => 'upi',
            'split_method' => 'equal',
            'participants' => $allParticipants,
            'payers' => [
                ['payer_type' => 'member', 'member_id' => $members[2]->id, 'amount_minor' => 75000],
            ],
        ]);

        // 7. Parking: ₹200
        $expenses->create($trip, $users[4], [
            'title' => 'Parking',
            'category_id' => $cat('parking'),
            'amount_minor' => 20000,
            'currency' => 'INR',
            'transaction_date' => now()->toDateString(),
            'payment_method' => 'cash',
            'split_method' => 'equal',
            'participants' => $allParticipants,
            'payers' => [
                ['payer_type' => 'member', 'member_id' => $members[4]->id, 'amount_minor' => 20000],
            ],
        ]);

        // 8. Club entry: ₹4,000 (shares split, excluded Diya)
        $expenses->create($trip, $owner, [
            'title' => 'Club entry',
            'merchant_name' => 'Tito\'s Lane',
            'category_id' => $cat('club-nightlife'),
            'amount_minor' => 400000,
            'currency' => 'INR',
            'transaction_date' => now()->toDateString(),
            'payment_method' => 'upi',
            'split_method' => 'shares',
            'participants' => [
                ['member_id' => $members[0]->id, 'shares' => 2],
                ['member_id' => $members[1]->id, 'shares' => 2],
                ['member_id' => $members[3]->id, 'shares' => 1],
                ['member_id' => $members[4]->id, 'shares' => 1],
            ],
            'payers' => [
                ['payer_type' => 'member', 'member_id' => $members[0]->id, 'amount_minor' => 400000],
            ],
        ]);

        // 9. Refundable bike deposit: ₹2,000
        $deposits->create($trip, $owner, [
            'title' => 'Refundable bike deposit',
            'amount_minor' => 200000,
            'currency' => 'INR',
            'paid_by_member_id' => $members[0]->id,
            'deposit_date' => now()->toDateString(),
            'notes' => 'Returned upon scooter drop-off',
        ]);

        // 10. Partial settlement (confirmed)
        $partial = $settlements->create($trip, $users[3], [
            'from_member_id' => $members[3]->id,
            'to_member_id' => $members[0]->id,
            'amount_minor' => 100000,
            'currency' => 'INR',
            'payment_method' => 'upi',
            'payment_date' => now()->toDateString(),
            'transaction_reference' => 'UPI40991234',
            'notes' => 'Partial advance settlement',
        ]);
        $settlements->confirm($trip, $partial, $owner);

        // 11. Personal expense (private to Test User)
        PersonalExpense::create([
            'trip_id' => $trip->id,
            'user_id' => $owner->id,
            'title' => 'Personal beach sunglasses',
            'amount_minor' => 85000,
            'currency' => 'INR',
            'exchange_rate_scaled' => 1000000000,
            'base_amount_minor' => 85000,
            'category_id' => $cat('shopping'),
            'merchant_name' => 'Anjuna Flea Market',
            'transaction_date' => now()->toDateString(),
            'payment_method' => 'upi',
        ]);

        // 12. Pending OCR scan sample
        OcrScan::create([
            'trip_id' => $trip->id,
            'user_id' => $owner->id,
            'image_hash' => hash('sha256', 'goa-demo-pending-receipt'),
            'file_path' => 'receipts/demo/pending-shack-bill.jpg',
            'original_name' => 'shack-bill-pending.jpg',
            'mime_type' => 'image/jpeg',
            'size_bytes' => 142000,
            'status' => OcrScan::STATUS_PENDING,
            'provider' => 'ocr_space',
            'engine' => 2,
            'language' => 'eng',
            'attempts' => 0,
        ]);
    }
}
