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
# npm is not needed again, and its own packages often have known problems.
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force \
  && rm -r /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx
COPY db ./db
COPY lib ./lib
COPY scripts ./scripts
USER node

# The site itself.
FROM base AS app
# heif-dec reads iPhone photos. Debian ships its licences in /usr/share/doc.
RUN apt-get update \
  && apt-get install -y --no-install-recommends libheif-examples libheif-plugin-libde265 \
  && rm -r /var/lib/apt/lists/* /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx
# Photos are kept here. A new volume takes over the owner, so the site can write to it.
RUN mkdir /photos && chown node:node /photos
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 PHOTOS_DIR=/photos
# Keeps the photo library to its well-tested formats, and its memory from piling up.
ENV VIPS_BLOCK_UNTRUSTED=1 MALLOC_ARENA_MAX=2
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
