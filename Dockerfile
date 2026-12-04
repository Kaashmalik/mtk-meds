# MTK Meds counter / admin / marketplace app (apps/pos) — production image.
# Build:  docker build -t mtk-meds --build-arg NEXT_PUBLIC_MTK_ENTITLEMENT_PUBLIC_JWK="$(cat entitlement-public.jwk)" .
# Run:    docker run --env-file .env.production.local -p 3100:3100 -v mtk-data:/data mtk-meds
# Migrations are a separate deploy step (`pnpm db:migrate`), never run by the web process.

FROM node:22-bookworm-slim AS build
WORKDIR /src
RUN corepack enable && corepack prepare pnpm@12.18.0 --activate
COPY . .
RUN pnpm install --frozen-lockfile
# Public key that tills use to check signed entitlements offline; baked into the client bundle.
ARG NEXT_PUBLIC_MTK_ENTITLEMENT_PUBLIC_JWK
ENV NEXT_PUBLIC_MTK_ENTITLEMENT_PUBLIC_JWK=$NEXT_PUBLIC_MTK_ENTITLEMENT_PUBLIC_JWK \
    NEXT_OUTPUT=standalone \
    NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @mtk/pos build \
 && cp -r apps/pos/public apps/pos/.next/standalone/apps/pos/public \
 && cp -r apps/pos/.next/static apps/pos/.next/standalone/apps/pos/.next/static \
 && rm -f apps/pos/.next/standalone/apps/pos/.env apps/pos/.next/standalone/apps/pos/.env.production

FROM node:22-bookworm-slim AS run
ENV NODE_ENV=production \
    PORT=3100 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1 \
    MTK_EXPORT_DIR=/data/exports \
    MTK_RX_DIR=/data/rx \n    DATABASE_CA_CERT_FILE=/app/supabase/certs/supabase-root-2021.crt
WORKDIR /app
COPY --from=build --chown=node:node /src/apps/pos/.next/standalone ./
# Supabase's public root CA, so database TLS is verified.
COPY --from=build /src/supabase/certs ./supabase/certs
# Private files (exports, prescriptions, payment proofs) live on a mounted, encrypted volume.
RUN mkdir -p /data && chown node:node /data && chmod 700 /data
VOLUME ["/data"]
USER node
EXPOSE 3100
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3100)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/pos/server.js"]
