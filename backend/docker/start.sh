#!/usr/bin/env bash
set -euo pipefail

PORT="${PORT:-10000}"

# Bind Apache to Render's dynamically assigned PORT.
sed -ri "s/^Listen [0-9]+$/Listen ${PORT}/" /etc/apache2/ports.conf
sed -ri "s/<VirtualHost \*:[0-9]+>/<VirtualHost *:${PORT}>/" /etc/apache2/sites-available/000-default.conf

cd /var/www/html

mkdir -p \
  storage/app/public \
  storage/app/private \
  storage/framework/cache/data \
  storage/framework/sessions \
  storage/framework/views \
  storage/logs \
  bootstrap/cache

chown -R www-data:www-data storage bootstrap/cache

if [ ! -L public/storage ]; then
  php artisan storage:link || true
fi

# Retry migrations briefly in case external managed Postgres is waking up.
for attempt in 1 2 3; do
  if php artisan migrate --force --no-interaction; then
    break
  fi
  if [ "$attempt" -eq 3 ]; then
    echo "Database migration failed after 3 attempts." >&2
    exit 1
  fi
  echo "Waiting for database before retrying migrations (attempt ${attempt}/3)..."
  sleep 3
done

if [ -n "${APP_KEY:-}" ]; then
  php artisan optimize:clear || true
  php artisan config:cache
  php artisan route:cache
  php artisan view:cache
fi

exec apache2-foreground
