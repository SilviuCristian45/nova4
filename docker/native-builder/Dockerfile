# syntax=docker/dockerfile:1
# Builds a self-contained Debian/Ubuntu (glibc) native runtime bundle for RepLog
# so a 1 GB RAM Linux VPS needs ZERO Docker and ZERO compilation on the server.
# Built on PC via: npm run vps:native:build
# Pass --build-arg NODE_IMAGE=node:22-bullseye-slim for Ubuntu 20.04 (glibc 2.31).

ARG NODE_IMAGE=node:24-bookworm-slim

FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY packages/shared/package.json ./packages/shared/package.json
RUN npm ci && mkdir -p apps/api/node_modules apps/web/node_modules packages/shared/node_modules

FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api
COPY apps/web ./apps/web
COPY --from=deps /app/packages/shared/node_modules ./packages/shared/node_modules
COPY --from=deps /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=deps /app/apps/web/node_modules ./apps/web/node_modules
ARG INTERNAL_API_URL=http://127.0.0.1:4000
ENV INTERNAL_API_URL=$INTERNAL_API_URL \
    NEXT_TELEMETRY_DISABLED=1
RUN npm run build:shared && npm run build:api && npm run build:web

FROM ${NODE_IMAGE} AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY packages/shared/package.json ./packages/shared/package.json
# Install only API + shared production dependencies (Next.js standalone bundles its own minimal node_modules).
RUN npm ci --omit=dev --workspace=@replog/shared --workspace=@replog/api \
    && mkdir -p apps/api/node_modules packages/shared/node_modules

FROM ${NODE_IMAGE} AS packager
WORKDIR /out
ARG TARGETPLATFORM=linux/amd64
ARG GIT_COMMIT=unknown
RUN mkdir -p /bundle/packages/shared /bundle/apps/api /bundle/apps/web/.next /bundle/scripts

COPY --from=prod-deps /app/package.json /bundle/package.json
COPY --from=prod-deps /app/node_modules /bundle/node_modules
COPY --from=prod-deps /app/packages/shared/package.json /bundle/packages/shared/package.json
COPY --from=prod-deps /app/packages/shared/node_modules /bundle/packages/shared/node_modules
COPY --from=build /app/packages/shared/dist /bundle/packages/shared/dist

COPY --from=prod-deps /app/apps/api/package.json /bundle/apps/api/package.json
COPY --from=prod-deps /app/apps/api/node_modules /bundle/apps/api/node_modules
COPY --from=build /app/apps/api/dist /bundle/apps/api/dist

COPY --from=build /app/apps/web/.next/standalone /bundle/apps/web/.next/standalone
COPY --from=build /app/apps/web/.next/static /bundle/apps/web/.next/standalone/apps/web/.next/static
COPY --from=build /app/apps/web/public /bundle/apps/web/.next/standalone/apps/web/public

COPY scripts/install.sh /bundle/scripts/install.sh
COPY scripts/replog-ctl.sh /bundle/scripts/replog-ctl.sh
COPY scripts/add-user.sh /bundle/scripts/add-user.sh
COPY scripts/add-admin.sh /bundle/scripts/add-admin.sh
COPY scripts/reset-password.sh /bundle/scripts/reset-password.sh

RUN printf '{"platform":"%s","gitCommit":"%s","builtAt":"%s"}\n' \
      "$TARGETPLATFORM" "$GIT_COMMIT" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
      > /bundle/bundle-meta.json \
    && sed -i 's/\r$//' /bundle/scripts/*.sh \
    && chmod +x /bundle/scripts/*.sh \
    && tar -czf /out/replog-native-bundle.tar.gz -C /bundle .
