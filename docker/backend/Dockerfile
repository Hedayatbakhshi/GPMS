# GPMS backend — Laravel API (php:8.5-cli, matches the host PHP the composer.lock was resolved with)
FROM php:8.5-cli

# Extensions Laravel/Composer need
RUN apt-get update && apt-get install -y --no-install-recommends \
        libzip-dev \
        unzip \
        curl \
        mariadb-client \
    && docker-php-ext-install pdo_mysql zip opcache \
    && rm -rf /var/lib/apt/lists/*

# opcache for the built-in server workers (code is baked + --no-reload, so
# validate_timestamps=0 is safe and skips every-request file stat checks).
RUN printf 'opcache.enable_cli=1\nopcache.memory_consumption=128\nopcache.interned_strings_buffer=16\nopcache.max_accelerated_files=10000\nopcache.validate_timestamps=0\n' > /usr/local/etc/php/conf.d/opcache.ini

# Composer binary from the official image
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /app

# Install PHP dependencies first (keeps this layer cached across rebuilds)
COPY composer.json composer.lock ./
RUN composer install --no-dev --prefer-dist --no-interaction --no-scripts

# App code (backend/.dockerignore keeps vendor/, .env etc. out of the context)
COPY . .

# Create .env from the template and generate the app key.
# DB_HOST is baked to "db" (the compose service name) and DB_PORT to 3306
# (the MariaDB container's internal port) because Laravel loads .env with
# precedence over container env vars and the template defaults to 127.0.0.1:3307,
# which points nowhere inside the container.
RUN cp .env.example .env \
    && sed -i 's|^DB_HOST=.*|DB_HOST=db|' .env \
    && sed -i 's|^DB_PORT=.*|DB_PORT=3306|' .env \
    && php artisan key:generate \
    && php artisan config:cache \
    && composer dump-autoload --optimize --no-interaction

EXPOSE 8000

# --no-reload is required for PHP_CLI_SERVER_WORKERS (set in .env) to take
# effect; without it artisan serve falls back to a single thread and parallel
# API requests queue behind each other (~500ms spikes). The container has no
# live file-mounts, so there's nothing to hot-reload anyway.
CMD ["php", "artisan", "serve", "--host=0.0.0.0", "--port=8000", "--no-reload"]
