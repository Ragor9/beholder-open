# Guildboard (Next.js) — imagem de produção, saída "standalone".
FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN useradd --system --uid 1001 guildboard
COPY --from=build --chown=guildboard /app/.next/standalone ./
COPY --from=build --chown=guildboard /app/.next/static ./.next/static
COPY --from=build --chown=guildboard /app/public ./public
# migrações aplicadas na primeira conexão (src/db/index.ts)
COPY --from=build --chown=guildboard /app/drizzle ./drizzle
USER guildboard
EXPOSE 3000
CMD ["node", "server.js"]
