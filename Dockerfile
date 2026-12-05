FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* bun.lock* ./
RUN npm ci || npm install

COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV DATA_DIR=/app/data
ENV ATTACHMENTS_DIR=/app/storage/attachments

# Create non-root user and persistent data directories outside webroot
RUN addgroup -S kojaqom && adduser -S kojaqom -G kojaqom \
  && mkdir -p /app/data/backups /app/storage/attachments \
  && chown -R kojaqom:kojaqom /app

COPY --from=builder --chown=kojaqom:kojaqom /app/package.json ./
COPY --from=builder --chown=kojaqom:kojaqom /app/node_modules ./node_modules
COPY --from=builder --chown=kojaqom:kojaqom /app/dist ./dist
COPY --from=builder --chown=kojaqom:kojaqom /app/public ./public
COPY --from=builder --chown=kojaqom:kojaqom /app/server ./server
COPY --from=builder --chown=kojaqom:kojaqom /app/scripts ./scripts
COPY --from=builder --chown=kojaqom:kojaqom /app/docs ./docs
COPY --from=builder --chown=kojaqom:kojaqom /app/server.ts ./server.ts
COPY --from=builder --chown=kojaqom:kojaqom /app/tsconfig.json ./tsconfig.json

USER kojaqom
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1

CMD ["npx", "tsx", "server.ts"]
