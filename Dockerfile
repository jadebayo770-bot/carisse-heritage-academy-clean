# ---------------------------------------------------------------------------
# School Management System — production image
# Stage 1 builds the React frontend and generates the Prisma client.
# Stage 2 runs the Express API, which also serves the built frontend.
# ---------------------------------------------------------------------------

FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NODE_ENV=development

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src
COPY server ./server
RUN npx prisma generate && npm run build

# ---------------------------------------------------------------------------
FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

# openssl is required by Prisma; curl is used by the health check.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY server ./server
COPY scripts ./scripts
RUN mkdir -p backups && chown -R node:node /app

USER node
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD curl -fsS "http://127.0.0.1:${PORT:-4000}/api/health" || exit 1

# Apply pending database migrations on start, then launch the server.
# Run the seed separately once (see docker-compose.yml / docs/DEPLOYMENT.md).
CMD ["sh", "-c", "npx prisma migrate deploy && exec node server/src/index.js"]
