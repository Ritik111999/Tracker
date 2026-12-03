FROM php:8.4-apache

ENV APACHE_DOCUMENT_ROOT=/var/www/html/public

RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    unzip \
    libpq-dev \
    libpng-dev \
    libjpeg62-turbo-dev \
    libfreetype6-dev \
    libwebp-dev \
    libzip-dev \
    libonig-dev \
    libxml2-dev \
  && docker-php-ext-configure gd --with-freetype --with-jpeg --with-webp \
  && docker-php-ext-install -j"$(nproc)" pdo pdo_pgsql pgsql gd zip bcmath opcache \
  && a2enmod rewrite \
  && rm -rf /var/lib/apt/lists/*

# Serve Laravel from /public and allow .htaccess overrides.
RUN sed -ri -e 's!/var/www/html!${APACHE_DOCUMENT_ROOT}!g' /etc/apache2/sites-available/*.conf \
  && sed -ri -e 's!/var/www/!${APACHE_DOCUMENT_ROOT}!g' /etc/apache2/apache2.conf /etc/apache2/conf-available/*.conf \
  && sed -ri -e 's/AllowOverride None/AllowOverride All/g' /etc/apache2/apache2.conf \
  && { \
       echo 'upload_max_filesize=12M'; \
       echo 'post_max_size=14M'; \
       echo 'memory_limit=256M'; \
       echo 'opcache.enable=1'; \
       echo 'opcache.validate_timestamps=0'; \
     } > /usr/local/etc/php/conf.d/tracker.ini

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /var/www/html

COPY composer.json composer.lock ./
RUN composer install --no-dev --prefer-dist --no-interaction --no-scripts --optimize-autoloader

COPY . .

RUN chmod +x docker/start.sh \
  && mkdir -p storage/app/public storage/app/private storage/framework/{cache,sessions,views} storage/logs bootstrap/cache \
  && chown -R www-data:www-data storage bootstrap/cache \
  && php artisan package:discover --ansi || true

EXPOSE 10000

CMD ["./docker/start.sh"]
