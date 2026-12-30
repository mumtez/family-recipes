FROM node:26.15.1-trixie-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS build
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# Commands run by hand or before the site starts: migrations, sample data, the admin account.
FROM base AS tools
ENV NODE_ENV=production
COPY package.json package-lock.json .npmrc ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY db ./db
COPY lib ./lib
COPY scripts ./scripts
USER node

# The site itself.
FROM base AS app
# heif-dec reads iPhone photos. Debian ships its licences in /usr/share/doc.
RUN apt-get update \
  && apt-get install -y --no-install-recommends libheif-examples libheif-plugin-libde265 \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
