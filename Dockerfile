# syntax=docker/dockerfile:1
# The web image: the Vite build (app, service worker, models, catalogue photos) served by unprivileged Nginx, which also proxies
# /api to the API. Build from the repository root: docker build -t fashion-fusion-web .
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build
# Precompressed copies for gzip_static: Nginx sends them with no CPU per request. The 25 MB ONNX runtime WASM shrinks to about
# a quarter. Model weights (.onnx) and photos barely compress, so they are left as they are.
RUN find dist -type f \( -name '*.js' -o -name '*.mjs' -o -name '*.css' -o -name '*.wasm' -o -name '*.json' -o -name '*.svg' \
      -o -name '*.html' -o -name '*.webmanifest' -o -name '*.txt' \) -size +1k -exec gzip -9 -k {} +
# CSP hashes of the inline <script> blocks in index.html (the theme script), so the CSP needs no 'unsafe-inline' for scripts
# and keeps working when index.html changes.
RUN node --input-type=module <<'JS'
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const html = readFileSync('dist/index.html', 'utf8');
const hashes = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`);
writeFileSync('csp-hashes.conf', `set $csp_script_hashes "${hashes.join(' ')}";\n`);
JS

FROM nginxinc/nginx-unprivileged:1.31-alpine
# Alpine fixes published after the base image was built (Trivy fails the build on fixable HIGH and CRITICAL findings).
USER root
RUN apk upgrade --no-cache
USER 101
# Templates in /etc/nginx/templates get ${API_UPSTREAM} and the other env values filled in at start (see deploy/nginx.conf.template).
ENV API_UPSTREAM=http://api:4000 TRUSTED_PROXY=127.0.0.1 TRUSTED_PROXY6=::1
COPY deploy/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/csp-hashes.conf /etc/nginx/csp-hashes.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=5s --retries=3 CMD wget -q --spider http://127.0.0.1:8080/ || exit 1
