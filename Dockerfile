# syntax=docker/dockerfile:1

# 1) Install every dependency once. The layer is cached while the lockfile is unchanged.
FROM node:24-alpine AS deps
WORKDIR /app
# CI and Docker builds must not try to install git hooks.
ENV HUSKY=0
COPY package.json package-lock.json ./
RUN npm ci

# 2) Generate the Prisma client and compile TypeScript.
FROM node:24-alpine AS build
WORKDIR /app
ENV HUSKY=0
# `prisma.config.ts` resolves DIRECT_URL for every Prisma command. `generate`
# never opens a connection, so this placeholder is enough and no secret is baked
# into the image.
ENV DIRECT_URL=postgresql://build:build@localhost:5432/build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate && npm run build

# 3) Runtime image: production dependencies and compiled JavaScript only.
FROM node:24-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4000
COPY package.json package-lock.json ./
# No postinstall step is needed at runtime (the Prisma client is generated in the
# build stage) and `prepare` would call Husky, which is a dev dependency.
# --omit=optional keeps test tooling out: better-auth lists vitest as an optional
# peer, so --omit=dev alone would still install vitest, vite and picomatch (M0-10).
RUN npm ci --omit=dev --omit=optional --ignore-scripts && npm cache clean --force
COPY --from=build /app/dist ./dist
# Adds back the one optional package the server needs: sharp's image program for
# Alpine, for the photo on quotation PDFs (M9-12).
RUN npm run image-program && npm cache clean --force
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -q -O - "http://127.0.0.1:${PORT}/api/v1/health" || exit 1
CMD ["node", "dist/main.js"]
