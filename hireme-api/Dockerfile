FROM php:8.3-fpm

ENV DEBIAN_FRONTEND=noninteractive
ENV COMPOSER_ALLOW_SUPERUSER=1
ENV COMPOSER_MEMORY_LIMIT=-1

# Install required system packages, Nginx, and Supervisor
RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    unzip \
    zip \
    curl \
    nginx \
    supervisor \
    libpq-dev \
    libzip-dev \
    libpng-dev \
    libjpeg-dev \
    libfreetype6-dev \
    libicu-dev \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install -j$(nproc) \
        pdo \
        pdo_mysql \
        pdo_pgsql \
        pgsql \
        bcmath \
        zip \
        gd \
        intl \
        opcache \
    && apt-get clean && rm -rf /var/lib/apt/lists/*

# Install Composer
COPY --from=composer:2.7 /usr/bin/composer /usr/bin/composer

WORKDIR /var/www/html

# Copy all build files to temporary staging area
COPY . /tmp/app/

# Normalize directory structure: handles both root repo context and subfolder context
RUN if [ -f "/tmp/app/hireme-api/composer.json" ]; then \
        echo "==> Detected repository root context. Deploying hireme-api..." && \
        cp -a /tmp/app/hireme-api/. /var/www/html/; \
    else \
        echo "==> Detected subfolder context. Deploying directly..." && \
        cp -a /tmp/app/. /var/www/html/; \
    fi && rm -rf /tmp/app

# Verify composer.json is present
RUN test -f /var/www/html/composer.json || (echo "ERROR: composer.json not found in /var/www/html" && ls -la /var/www/html && exit 1)

# Install Composer dependencies (with auto-fallback to composer update if lockfile mismatches)
RUN composer install --prefer-dist --no-dev --optimize-autoloader --no-interaction --no-scripts --ignore-platform-reqs \
    || composer update --prefer-dist --no-dev --optimize-autoloader --no-interaction --no-scripts --ignore-platform-reqs

# Configure PHP, PHP-FPM, and Supervisor for production concurrency
RUN cp /var/www/html/docker/php.ini /usr/local/etc/php/conf.d/99-production.ini \
    && cp /var/www/html/docker/php-fpm.conf /usr/local/etc/php-fpm.d/zz-render.conf \
    && cp /var/www/html/docker/supervisord.conf /etc/supervisor/conf.d/supervisord.conf \
    && rm -f /etc/nginx/sites-enabled/default /etc/nginx/conf.d/default.conf

# Prepare storage directories and permissions for www-data workers
RUN mkdir -p storage/app/public storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache \
    && chown -R www-data:www-data storage bootstrap/cache \
    && chmod -R 775 storage bootstrap/cache

ENV PORT=8000
EXPOSE 8000

RUN sed -i 's/\r$//' /var/www/html/docker-entrypoint.sh \
    && chmod +x /var/www/html/docker-entrypoint.sh

CMD ["/var/www/html/docker-entrypoint.sh"]
