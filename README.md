# GoaSplit — Group Trip Expense Tracker (Android + Laravel API)

GoaSplit is a mobile-first group travel expense tracking, bill-splitting, receipt OCR, UPI settlement, and trip budgeting application built with **React Native (Android)** and **Laravel REST API**.

## Architecture

- **`backend/`**: Laravel 13 REST API (`Sanctum` token auth, integer-minor-unit ledger & split engine, debt simplification, OCR.space integration, Dompdf PDF & CSV exports, shared trip fund, deposits, refunds, budgets, notifications, audit activity logs, idempotency middleware).
- **`mobile/`**: React Native 0.88 TypeScript Android application (`React Navigation`, `TanStack Query` + persistent cache, offline mutation queue with idempotency keys, camera/gallery/document receipt scanning & cropping, all 7 split methods, multi-payer + fund splitting, UPI deep links + QR fallback, SVG analytics charts, CSV/PDF download & share, light/dark themes).

## Backend Setup (`backend/`)

1. Requirements: PHP >= 8.4 (per Composer vendor lock), Composer, SQLite or MySQL 8.
2. Configure environment variables in `backend/.env` (copy from `backend/.env.example`):
   - `APP_KEY`, `DB_CONNECTION` (`mysql` or `sqlite`), `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`
   - `OCR_SPACE_API_KEY`, `OCR_SPACE_API_URL=https://api.ocr.space/parse/image`, `OCR_SPACE_ENGINE=2`, `OCR_SPACE_TIMEOUT=30`
   - `MAIL_MAILER` / SMTP settings for password resets & invitations
   - `QUEUE_CONNECTION=database`
3. Install, migrate, and run API + queue worker:
   ```bash
   cd backend
   composer install
   php artisan key:generate
   php artisan migrate
   php artisan serve --host=0.0.0.0 --port=8000
   php artisan queue:work
   php artisan schedule:work
   ```

## Android App Setup & Build (`mobile/`)

1. Requirements: Node >= 22.11, JDK 17+, Android SDK (`compileSdk 37`, `targetSdk 36`, `minSdk 24`).
2. Configure API origin in `mobile/src/config.ts`:
   - Android Emulator defaults to `http://10.0.2.2:8000/api/v1` (cleartext allowed in debug builds via `mobile/android/app/src/debug/AndroidManifest.xml`).
   - For physical Android devices over USB, run `adb reverse tcp:8000 tcp:8000` or point `API_ORIGIN` to your HTTPS production domain.
3. Install & run verification:
   ```bash
   cd mobile
   npm install
   npx tsc --noEmit
   npm run lint
   npm test
   ```
4. Build Android APK:
   ```bash
   cd mobile/android
   ./gradlew assembleDebug
   # Release APK:
   ./gradlew assembleRelease
   ```
5. Launch on Android Emulator:
   ```bash
   cd mobile
   npm run android
   ```
