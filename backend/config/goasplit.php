<?php

return [
    'defaults' => [
        'currency' => 'INR',
        'timezone' => 'Asia/Kolkata',
    ],

    'supported_currencies' => [
        'INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'THB', 'JPY', 'AUD', 'CAD',
        'LKR', 'IDR', 'MYR', 'NZD', 'CHF', 'ZAR', 'HKD', 'PHP', 'VND', 'KRW',
    ],

    'minor_units' => [
        'BIF' => 0, 'CLP' => 0, 'DJF' => 0, 'GNF' => 0, 'ISK' => 0, 'JPY' => 0,
        'KMF' => 0, 'KRW' => 0, 'PYG' => 0, 'RWF' => 0, 'UGX' => 0, 'UYI' => 0,
        'VND' => 0, 'VUV' => 0, 'XAF' => 0, 'XOF' => 0, 'XPF' => 0,
        'BHD' => 3, 'IQD' => 3, 'JOD' => 3, 'KWD' => 3, 'LYD' => 3, 'OMR' => 3, 'TND' => 3,
        'CLF' => 4,
    ],

    'max_expense_minor' => 100_000_000_000_000, // ₹1,000,000,000,000

    'budget_thresholds' => [50, 75, 90, 100],

    'ocr' => [
        'enabled' => (bool) env('OCR_SPACE_ENABLED', false),
        'api_key' => env('OCR_SPACE_API_KEY'),
        'api_url' => env('OCR_SPACE_API_URL', 'https://api.ocr.space/parse/image'),
        'engine' => (int) env('OCR_SPACE_ENGINE', 2),
        'timeout' => (int) env('OCR_SPACE_TIMEOUT', 30),
        'max_size_mb' => (int) env('OCR_SPACE_MAX_SIZE_MB', 10),
        'rate_per_minute' => (int) env('OCR_SPACE_RATE_PER_MINUTE', 6),
        'daily_limit' => (int) env('OCR_SPACE_DAILY_LIMIT', 100),
        'platform_daily_multiplier' => (int) env('OCR_SPACE_PLATFORM_DAILY_MULTIPLIER', 20),
        'retain_text_days' => (int) env('OCR_RETAIN_TEXT_DAYS', 90),
        'queue' => env('OCR_QUEUE', 'default'),
    ],

    'reminders' => [
        'days_before_trip_end' => (int) env('REMINDER_DAYS_BEFORE_END', 3),
        'days_after_trip_end' => (int) env('REMINDER_DAYS_AFTER_END', 14),
        'pending_settlement_hours' => (int) env('REMINDER_PENDING_SETTLEMENT_HOURS', 24),
    ],

    'app_reset_url' => env('APP_RESET_URL', 'goasplit://reset-password'),
    'app_invite_url' => env('APP_INVITE_URL', 'goasplit://join'),

    'uploads' => [
        'max_receipt_mb' => 10,
        'max_avatar_mb' => 4,
        'max_cover_mb' => 6,
    ],

    'payment_methods' => ['cash', 'upi', 'debit_card', 'credit_card', 'bank_transfer', 'other'],

    'default_categories' => [
        ['name' => 'Food & dining', 'slug' => 'food-dining', 'icon' => 'utensils', 'color' => '#F59E0B'],
        ['name' => 'Accommodation', 'slug' => 'accommodation', 'icon' => 'bed-double', 'color' => '#6366F1'],
        ['name' => 'Transport', 'slug' => 'transport', 'icon' => 'car', 'color' => '#0EA5E9'],
        ['name' => 'Activities', 'slug' => 'activities', 'icon' => 'ticket', 'color' => '#8B5CF6'],
        ['name' => 'Shopping', 'slug' => 'shopping', 'icon' => 'shopping-bag', 'color' => '#EC4899'],
        ['name' => 'Groceries', 'slug' => 'groceries', 'icon' => 'shopping-cart', 'color' => '#22C55E'],
        ['name' => 'Drinks & nightlife', 'slug' => 'drinks-nightlife', 'icon' => 'martini', 'color' => '#F97316'],
        ['name' => 'Tickets & entry', 'slug' => 'tickets-entry', 'icon' => 'ticket-check', 'color' => '#14B8A6'],
        ['name' => 'Health', 'slug' => 'health', 'icon' => 'heart-pulse', 'color' => '#EF4444'],
        ['name' => 'Tips & fees', 'slug' => 'tips-fees', 'icon' => 'hand-coins', 'color' => '#EAB308'],
        ['name' => 'Utilities', 'slug' => 'utilities', 'icon' => 'plug', 'color' => '#64748B'],
        ['name' => 'Other', 'slug' => 'other', 'icon' => 'receipt', 'color' => '#0F766E'],
    ],

    'seed_demo' => (bool) env('SEED_DEMO_DATA', false),
];
