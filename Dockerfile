FROM node:24-bookworm-slim

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/
RUN npm ci --include=dev

COPY prisma.config.ts ./
COPY backend ./backend
COPY frontend ./frontend
COPY deploy/vps/entrypoint.sh ./deploy/vps/entrypoint.sh

# Generation selects the PostgreSQL schema. No database is contacted during the image build.
RUN DATABASE_URL=postgresql://build:build@localhost/caremch npm run db:generate \
    && NODE_ENV=production npm run build

ENV NODE_ENV=production
EXPOSE 4000
USER node
CMD ["sh", "deploy/vps/entrypoint.sh"]
