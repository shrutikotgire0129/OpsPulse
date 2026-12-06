#!/bin/sh
set -eu

: "${PORT:=10000}"
: "${API_PORT:=4000}"
: "${NODE_ENV:=production}"

export PORT API_PORT NODE_ENV

if [ -z "${DATABASE_URL:-}" ]; then
    echo "DATABASE_URL is required."
    exit 1
fi

if [ -z "${FRONTEND_URL:-}" ]; then
    echo "FRONTEND_URL is required."
    exit 1
fi

echo "Applying pending database migrations..."

corepack pnpm --dir /app/backend db:deploy

echo "Generating Nginx configuration..."

envsubst '${PORT}' \
    < /etc/nginx/templates/default.conf.template \
    > /etc/nginx/conf.d/default.conf

echo "Starting OpsPulse services..."

exec /usr/bin/supervisord -n \
    -c /etc/supervisor/conf.d/supervisord.conf
