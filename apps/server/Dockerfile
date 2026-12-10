# Build context: repository root.  docker build -f apps/server/Dockerfile .
FROM node:24-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile --filter @playground/server... \
  && pnpm --filter @playground/server build \
  && pnpm --filter @playground/server deploy --prod --legacy /out \
  && cp -r apps/server/dist apps/server/drizzle /out/

FROM node:24-alpine
ENV NODE_ENV=production MIGRATIONS_DIR=/app/drizzle
WORKDIR /app
COPY --from=build /out .
USER node
EXPOSE 4000
CMD ["node", "dist/main.js"]
