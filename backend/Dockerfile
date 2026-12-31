FROM node:22-alpine AS base
WORKDIR /app
# lockfile + npm ci: the same dependency versions as CI and the hosted builds
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS builder
COPY . .
# Prisma 7: generate needs the config file
RUN npx prisma generate --config prisma.config.ts
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/assets ./assets
COPY --from=builder /app/content ./content
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY --from=builder /app/package.json ./
ENV NODE_ENV=production
EXPOSE 3000
CMD ["sh", "-c", "npx prisma migrate deploy --config prisma.config.ts && node dist/main"]
