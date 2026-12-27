#!/bin/sh
set -e
# Local convenience: generate the application key once and keep it in the storage volume.
if [ -z "$APP_KEY" ]; then
  [ -f storage/app.key ] || (umask 027; echo "base64:$(head -c 32 /dev/urandom | base64)" > storage/app.key; chown root:www-data storage/app.key)
  export APP_KEY="$(cat storage/app.key)"
fi
mkdir -p storage/app/private
chown -R www-data:www-data storage/app/private storage/framework storage/logs
if [ "$1" = "php-fpm" ]; then
  php artisan migrate --force
  exec "$@"
fi
# Worker and scheduler run as the same user as the API so both can read the files.
exec setpriv --reuid=www-data --regid=www-data --init-groups "$@"
