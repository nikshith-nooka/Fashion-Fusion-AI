# Deploy with the account server

The live site does not use this: it is the web app alone on Cloudflare, see [cloudflare/README.md](../cloudflare/README.md). The setup below adds the API and is not deployed today.

Two images, both built from this repository:

| Image | What it is | Built from |
|---|---|---|
| `ghcr.io/nikshith-nooka/fashion-fusion-web` | Nginx (unprivileged, port 8080) serving the Vite build (app, service worker, models, catalogue photos) and proxying `/api` to the API | `Dockerfile`, `deploy/nginx.conf.template` |
| `ghcr.io/nikshith-nooka/fashion-fusion-api` | The Fastify API on Node 22, as the `node` user, production dependencies only, with a `HEALTHCHECK` on `/api/health` | `server/Dockerfile` |

The browser only ever talks to Nginx, so the app and the API share one origin and its cookies, as in development.

## Run it locally (production-like)

```bash
cp .env.example .env                  # then set MONGO_ROOT_PASSWORD and REDIS_PASSWORD (openssl rand -hex 24)
docker compose up -d --build          # Nginx, API, MongoDB, Redis
open http://localhost:8080            # HTTP_PORT in .env
curl http://localhost:8080/api/health # {"ok":true,"data":{"status":"ok","mongo":"up","redis":"up",...}}
docker compose logs -f api            # pino JSON logs
docker compose down                   # keeps the data; add -v to delete the volumes
```

`docker-compose.yml` publishes only Nginx, on 127.0.0.1. MongoDB and Redis have passwords and no published ports. Data lives in three named volumes: `mongo-data`, `redis-data` and `uploads` (wardrobe photos). Every service has a healthcheck and `restart: unless-stopped`; the API waits for healthy MongoDB and Redis, and Nginx waits for a healthy API. No SMTP server is included, so email stays off unless you set `SMTP_HOST` (development has Mailpit in `docker-compose.dev.yml`).

To run published images instead of building: `IMAGE_TAG=<commit sha> docker compose up -d --no-build` (after `docker login ghcr.io` if the packages are private).

### What Nginx does

- **Caching.** `/assets/*` (file names carry a content hash) are `public, max-age=31536000, immutable`. Everything else, including `index.html`, `sw.js`, `manifest.webmanifest`, the models and the catalogue photos, is `no-cache`: the browser revalidates (a 304 when nothing changed), so a deploy shows up at once and the service worker's update check never gets a stale `sw.js`. The service worker keeps its own offline copies as before.
- **SPA fallback** for page routes only (`/wardrobe`, `/shop/123`). A missing *file* (any path with an extension) is a real 404, so the service worker can never cache `index.html` as a model or photo.
- **Compression.** Text files are gzipped at build time and served with `gzip_static` (the 26 MB ONNX runtime WASM goes out as 6.6 MB); API JSON is gzipped on the fly.
- **MIME types.** `.mjs` is added as JavaScript: the stock list has no entry for it, and the browser refuses the ONNX runtime module as `application/octet-stream` (the wardrobe photo reader then fails). `.webmanifest` is added too.
- **Security headers** on the app (the API keeps its own helmet headers): a CSP that allows only this origin, the inline theme script by its SHA-256 hash (computed from the built `index.html` during the image build, so it follows changes to that script), `'wasm-unsafe-eval'` for the ONNX runtime, inline styles (framer-motion), and `data:` and `blob:` images (wardrobe photos from IndexedDB); plus `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `frame-ancestors 'none'` and HSTS (browsers apply it only over HTTPS).
- **Body size** 8 MB, the API's largest body (a sync batch); photos are capped lower by `MAX_UPLOAD_MB`.
- **Client IP.** Nginx replaces `X-Forwarded-For` with the address it sees, and the API runs with `TRUST_PROXY=true`, so rate limits and the audit log use the real client and a client can't pretend to be someone else. On Fly, Nginx takes the address from Fly's `Fly-Client-IP` header (`TRUSTED_PROXY=0.0.0.0/0` there, loopback elsewhere).

Checked on a local run: sign up, save a look, add a wardrobe photo (read on the device, stored on the `uploads` volume, pulled onto a second browser profile), reload, offline navigation from the service worker, `/api/health`, no CSP violations in the console, a 7 MB body reaches the API and a 9 MB one gets 413 from Nginx, and a forged `Fly-Client-IP` is ignored.

## Environment variables

Every variable is listed with a comment in [`.env.example`](../.env.example) (production) and [`server/.env.example`](../server/.env.example) (development). `.env` is git-ignored; never commit it. Secrets come from `.env` locally and from `fly secrets set` on Fly; plain settings for Fly are in `deploy/fly.*.toml` under `[env]`.

| Variable | Where | Notes |
|---|---|---|
| `MONGO_ROOT_PASSWORD`, `REDIS_PASSWORD`, `MONGO_ROOT_USER` | compose | Compose builds `MONGO_URL` and `REDIS_URL` from them |
| `HTTP_PORT`, `IMAGE_TAG` | compose | Port on 127.0.0.1; image tag to build or pull |
| `MONGO_URL` | Fly secret | Atlas URI, `mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/fashion_fusion` |
| `REDIS_URL` | Fly secret | Upstash URL from `fly redis status` |
| `APP_ORIGIN` | both | The public URL of the web app (CORS, CSRF Origin check, email links) |
| `TRUST_PROXY`, `NODE_ENV`, `UPLOAD_DIR`, `STORAGE_DRIVER` | set for you | `true`, `production`, `/data/uploads`, `local` |
| `COOKIE_SECURE` | both | Blank means on in production. Browsers accept secure cookies on `http://localhost` |
| `SMTP_*`, `MAIL_FROM` | optional, secret | Without `SMTP_HOST`, password reset and verification emails are off and the app says so |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_TIMEOUT_MS` | optional, secret | Cloud AI; without a key FusionBot answers on the device |
| `S3_*` | optional | Use a bucket instead of the volume (`STORAGE_DRIVER=s3`) |

## CI/CD

| Workflow | When | Permissions | What |
|---|---|---|---|
| `ci.yml` | PRs, pushes to main and dev | `contents: read` | Client and server type check, tests, build, `npm audit` (unchanged) |
| `images.yml` | PRs, pushes to main and dev | build: `contents: read`; push: `contents: read`, `packages: write` | Builds both images, prints their size, scans them with Trivy (pinned image, `--severity CRITICAL,HIGH --ignore-unfixed --exit-code 1`). On main only, a second job loads the exact scanned image and pushes it to GHCR as `:<commit sha>` and `:latest` |
| `deploy.yml` | after `Images` succeeds for a push to main | check: none; deploy: `contents: read` | Skipped (with a notice, not a failure) until the `FLY_API_TOKEN` secret exists; then `flyctl deploy` of the API and the web front with the images of that commit |
| `dependabot.yml` | weekly | | npm (root and `server/`), GitHub Actions and Dockerfiles; minor and patch bumps grouped into one PR each |

The Trivy results are printed in the job log rather than uploaded as SARIF to code scanning: that would need `security-events: write`, which is not available to PRs from forks anyway, and the failing job already blocks a vulnerable image. Both runtime stages run `apk upgrade`, so Alpine fixes published after a base image was built are included. The API image also drops npm and corepack, which removed every finding it had (all were in npm's own bundled packages). The web image uses nginx mainline (1.31): the stable 1.30 image ships an nginx with CRITICAL fixes that are only in a newer package from nginx.org, and `apk upgrade` can't replace that package. Measured on 15 December 2026: no fixable HIGH or CRITICAL findings in either image. Image sizes (`docker image inspect`): web 97 MB (most of it the 47 MB of models and 14 MB of catalogue photos), API 89 MB.

## Fly.io

**Two apps, one per image**: `fashion-fusion-web` (public, Nginx) and `fashion-fusion-api` (private, only a Flycast address). This is the simpler working option because both apps run exactly the images that CI scans, that compose runs and that GHCR stores; a single app would need a third image with Nginx and Node plus a process supervisor. The API also stays off the internet, and Nginx reaches it at `fashion-fusion-api.flycast` over Fly's private network. MongoDB is Atlas (free M0), Redis is Upstash through `fly redis create`, and wardrobe photos are on a Fly volume mounted at `/data` on the API machine. A volume belongs to one machine, so the API runs as one machine; to scale it out, switch photos to a bucket (`STORAGE_DRIVER=s3`, e.g. Fly Tigris) first.

Steps for the owner (run with your own account; nothing here has been run against Fly):

1. **Install and log in:** install `flyctl`, then `fly auth login`.
2. **Create the apps.** `fly apps create fashion-fusion-api` and `fly apps create fashion-fusion-web`. If a name is taken, pick another and change `app` in `deploy/fly.*.toml`, `APP_ORIGIN` in `fly.api.toml` and `API_UPSTREAM` in `fly.web.toml`. Change `primary_region` (`iad`) if you want another region.
3. **Make the API private:** `fly ips allocate-v6 --private -a fashion-fusion-api` (the Flycast address). Do this before the first deploy, and check afterwards with `fly ips list -a fashion-fusion-api` that it has no public address (`fly ips release <ip>` if one was added).
4. **Volume for photos:** `fly volumes create ff_uploads --size 1 --region iad -a fashion-fusion-api`.
5. **MongoDB Atlas:** create a free M0 cluster, a database user with a long random password, and under Network Access allow `0.0.0.0/0` (Fly machines have no fixed outgoing address unless you pay for a static egress IP). Copy the `mongodb+srv://` connection string and add the database name: `.../fashion_fusion?retryWrites=true&w=majority`.
6. **Upstash Redis:** `fly redis create` (same region; answer **no** to eviction, because sessions and the email queue must not be evicted). `fly redis status <name>` shows the `redis://default:...@fly-<name>.upstash.io:6379` URL. If you turn on email, the BullMQ worker polls Redis continuously, which uses Upstash commands; check the plan's limits.
7. **Secrets:**
   ```bash
   fly secrets set -a fashion-fusion-api MONGO_URL='mongodb+srv://...' REDIS_URL='redis://default:...@fly-....upstash.io:6379'
   # optional:
   fly secrets set -a fashion-fusion-api SMTP_HOST=... SMTP_PORT=587 SMTP_USER=... SMTP_PASS=... MAIL_FROM='Fashion Fusion <no-reply@your-domain>'
   fly secrets set -a fashion-fusion-api GEMINI_API_KEY=...
   ```
8. **Images:** push to main once so `images.yml` publishes both images, then make the two packages public (GitHub, your profile, Packages, each package, Package settings, Change visibility). Fly pulls public images without credentials.
9. **First deploy:** `fly deploy -c deploy/fly.api.toml`, then `fly deploy -c deploy/fly.web.toml`. Then, once, give the volume to the API's user: `fly ssh console -a fashion-fusion-api -C "chown -R 1000:1000 /data"` (Fly mounts volumes as root, and the API runs as `node`, uid 1000; until then, photo uploads fail and everything else works).
10. **Automatic deploys:** `fly tokens create org` (one token for both apps), and add it as the `FLY_API_TOKEN` repository secret (GitHub, Settings, Secrets and variables, Actions). Every later push to main then builds, scans, pushes and deploys (not verified: no deploy has run). The deploy job uses a `production` environment, where you can add required reviewers.
11. **Check:** `curl https://fashion-fusion-web.fly.dev/api/health` and open the app.

`fly.toml` was not linted with `flyctl` (no Fly CLI was used); both files parse as TOML and use only documented keys.

## Backups

- **MongoDB.** Atlas M0 has no automatic backups. Run `mongodump` daily from somewhere with access, keep 7 daily and 4 weekly copies off-site, and test a restore now and then:
  ```bash
  mongodump --uri "$MONGO_URL" --archive=ff-$(date +%F).gz --gzip
  mongorestore --uri "$MONGO_URL" --archive=ff-2026-12-14.gz --gzip --drop
  ```
  Locally: `docker compose exec -T mongo mongodump -u fashion -p "$MONGO_ROOT_PASSWORD" --authenticationDatabase admin --archive --gzip > ff-$(date +%F).gz`.
- **Photos.** Fly takes a daily snapshot of each volume and keeps it for 5 days by default (`fly volumes snapshots list <volume id>`); take one by hand before risky changes with `fly volumes snapshots create <volume id>`, and restore by creating a volume from it (`fly volumes create ff_uploads --snapshot-id <id>`). Back photos up together with the database dump, because the database points at them. Locally: `docker run --rm -v fashion-fusion_uploads:/u:ro -v "$PWD":/b alpine tar czf /b/uploads-$(date +%F).tgz -C /u .`
- **Redis** holds only sessions, tokens, rate limits and the email queue. Losing it signs everyone out and nothing else, so it is not backed up.

## Monitoring

Built in:

- `GET /api/health`: MongoDB and Redis status, 503 when either is down. It is the API image's `HEALTHCHECK`, the compose healthcheck and the Fly health check, so Fly and Docker restart or stop routing to an unhealthy API.
- Structured JSON logs (pino) with a request id that matches each response's `x-request-id` header; cookies and the CSRF header are redacted. Read them with `fly logs -a fashion-fusion-api` (or `-a fashion-fusion-web` for Nginx access logs), or `docker compose logs -f api`.
- Fly's dashboard shows each machine's CPU, memory and health checks.

Suggestions, not set up: an external uptime check on `https://<web app>/api/health`, and shipping logs to a log service if you need to search further back than `fly logs` keeps.

## Rollback

Every main commit has images tagged with its sha. To go back, deploy the previous sha's images (find it in the package's page on GitHub, or with `fly releases -a fashion-fusion-api --image`):

```bash
fly deploy -c deploy/fly.api.toml --image ghcr.io/nikshith-nooka/fashion-fusion-api:<previous sha>
fly deploy -c deploy/fly.web.toml --image ghcr.io/nikshith-nooka/fashion-fusion-web:<previous sha>
```

Locally: `IMAGE_TAG=<previous sha> docker compose up -d --no-build`. Migrations are append-only and run when the API starts; an older API ignores the newer migrations it does not know, so check the migration list in `server/src/db.ts` before rolling back past a change to stored data. Users' devices pick up the rolled-back web app through the usual "A new version is ready" prompt.
