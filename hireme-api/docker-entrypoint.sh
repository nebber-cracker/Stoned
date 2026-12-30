#!/bin/sh
set -e

echo "==> Preparing CHMSU HireMe Laravel backend (Nginx + PHP-FPM)..."

# Ensure runtime storage directories exist and are writable by www-data
mkdir -p storage/app/public storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache

# Ensure public/storage symlink is removed so all /storage/* requests flow
# through StorageController for authorization and DB-backed restoration.
rm -rf /var/www/html/public/storage

# Cache Laravel config, routes, and views for fast PHP-FPM worker execution
php artisan config:cache || true
php artisan route:cache || true
php artisan view:cache || true

chown -R www-data:www-data storage bootstrap/cache

# Run database migrations in background so port binding is never blocked!
echo "==> Triggering background database migrations..."
(
    php artisan migrate --force || true
    echo "==> Background migrations completed!"
) &

PORT="${PORT:-8000}"

# Template active Render PORT into Nginx config and validate syntax
sed "s/\${PORT}/${PORT}/g" /var/www/html/docker/nginx.conf.template > /etc/nginx/nginx.conf
nginx -t

echo "==> Starting Nginx + PHP-FPM on 0.0.0.0:${PORT}..."
exec /usr/bin/supervisord -c /etc/supervisor/conf.d/supervisord.conf
