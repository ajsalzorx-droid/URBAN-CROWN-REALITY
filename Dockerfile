FROM node:24-alpine AS deps
# Prisma's migration engine needs OpenSSL
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS migrate
COPY prisma.config.ts ./
COPY scripts ./scripts
COPY prisma ./prisma
USER node
CMD ["node", "scripts/migrate.mjs"]

FROM deps AS build
COPY . .
RUN npm run build

FROM node:24-alpine AS app
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /app/public ./public
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
