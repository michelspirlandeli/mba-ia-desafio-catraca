FROM node:24-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./

FROM base AS prod-deps
RUN npm ci --omit=dev --no-audit --no-fund

# Tipos, lint e testes: leva as dependências de desenvolvimento.
FROM base AS gates
RUN npm ci --no-audit --no-fund
COPY . .
CMD ["node", "scripts/checks.mjs"]

FROM base AS app
ENV NODE_ENV=production
COPY --from=prod-deps /app/node_modules ./node_modules
COPY migrations ./migrations
COPY src ./src
USER node
EXPOSE 3000
CMD ["node", "src/server.ts"]
