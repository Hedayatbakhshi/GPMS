# GPMS backend — Laravel API (php:8.5-cli, latest stable)
FROM php:8.5-cli

# Extensions Laravel/Composer need
RUN apt-get update && apt-get install -y --no-install-recommends \
        libzip-dev \
        unzip \
        curl \
        mariadb-client \
    && docker-php-ext-install pdo_mysql zip \
    && rm -rf /var/lib/apt/lists/*

# Upload limits: avatars may be up to 10 MB. post_max_size must exceed
# upload_max_filesize to leave room for multipart form overhead.
RUN printf 'upload_max_filesize=10M\npost_max_size=12M\n' > /usr/local/etc/php/conf.d/gpms-uploads.ini

# Composer binary from the official image
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

WORKDIR /app

# Install PHP dependencies first (keeps this layer cached across rebuilds)
COPY composer.json composer.lock ./
RUN composer install --no-dev --prefer-dist --no-interaction --no-scripts

# App code (backend/.dockerignore keeps vendor/, .env etc. out of the context)
COPY . .

# Create .env from the template and generate the app key.
# DB_HOST is baked to "db" (the compose service name), DB_PORT to 3306
# (the MariaDB container's internal port) and the DB credentials to the
# least-privilege `gpms_app` user because Laravel loads .env with
# precedence over container env vars and the template defaults point
# nowhere inside the container.
#
# public/storage: the repo's committed symlink targets a host-absolute path
# (/home/.../backend/storage/app/public) and is therefore broken inside the
# container — delete it and let storage:link recreate one that points at
# /app/storage/app/public, so Laravel can serve uploaded files under /storage.
RUN cp .env.example .env \
    && sed -i 's|^DB_HOST=.*|DB_HOST=db|' .env \
    && sed -i 's|^DB_PORT=.*|DB_PORT=3306|' .env \
    && sed -i 's|^DB_USERNAME=.*|DB_USERNAME=gpms_app|' .env \
    && sed -i 's|^DB_PASSWORD=.*|DB_PASSWORD=change_me_app_pw|' .env \
    && php artisan key:generate \
    && rm -f public/storage \
    && php artisan storage:link \
    && php artisan config:cache \
    && composer dump-autoload --optimize --no-interaction

# Non-root runtime user (least privilege). The scheduler service keeps
# running as root (compose `user: root`) so it can write backup snapshots
# to the bind-mounted host directory.
RUN useradd --create-home --uid 1000 --shell /usr/sbin/nologin appuser \
    && chown -R appuser:appuser /app

EXPOSE 8000

# --no-reload is required for PHP_CLI_SERVER_WORKERS (set in .env) to take
# effect; without it artisan serve falls back to a single thread and parallel
# API requests queue behind each other (~500ms spikes). The container has no
# live file-mounts, so there's nothing to hot-reload anyway.
USER appuser
CMD ["php", "artisan", "serve", "--host=0.0.0.0", "--port=8000", "--no-reload"]
