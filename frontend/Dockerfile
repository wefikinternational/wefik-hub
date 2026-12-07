FROM node:22-alpine AS base
WORKDIR /app
# lockfile + npm ci: the same dependency versions as CI and the hosted builds
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS builder
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# baked into the client bundle and the CSP at build time
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./
# next.config carries the API rewrite and the security headers (CSP); public/ holds static files
COPY --from=builder /app/next.config.ts ./next.config.ts
COPY --from=builder /app/public ./public
EXPOSE 3001
CMD ["npm", "start"]
