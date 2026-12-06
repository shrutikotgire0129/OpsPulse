
FROM node:24-bookworm-slim

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"

RUN corepack enable \
    && corepack prepare pnpm@12.21.0 --activate \
    && apt-get update \
    && apt-get install -y --no-install-recommends \
       nginx \
       supervisor \
       gettext-base \
       ca-certificates \
       libstdc++6 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY frontend/package.json ./frontend/package.json
COPY backend/package.json ./backend/package.json

RUN pnpm install --frozen-lockfile

COPY . .

ENV NODE_ENV=production

RUN DATABASE_URL="postgresql://build:build@127.0.0.1:5432/opspulse" \
    pnpm --filter @opspulse/backend build \
    && pnpm --filter @opspulse/frontend build

COPY deployment/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY deployment/supervisord.conf /etc/supervisor/conf.d/supervisord.conf
COPY deployment/start-container.sh /usr/local/bin/start-container.sh

RUN chmod +x /usr/local/bin/start-container.sh \
    && mkdir -p /var/log/supervisor \
    && rm -f /etc/nginx/sites-enabled/default

EXPOSE 10000

ENTRYPOINT ["/usr/local/bin/start-container.sh"]
