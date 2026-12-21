# Deploy the web image

The live site does not use this: it is the app on a Cloudflare Worker, see [cloudflare/README.md](../cloudflare/README.md). The Docker image below is an alternative way to serve the same build and is not deployed today. The app is guest-only (V3.0): there is no API, database or server-side state, so the image is all there is.

| Image | What | Built from |
|---|---|---|
| `ghcr.io/nikshith-nooka/fashion-fusion-web` | Nginx (unprivileged, port 8080) serving the Vite build (app, service worker, models, catalogue photos); `/api/` answers 404 | `Dockerfile`, `deploy/nginx.conf.template` |

## Run it locally

```bash
docker compose up -d --build   # http://localhost:8080 (HTTP_PORT in .env)
docker compose down
```

To run a published image instead of building: `IMAGE_TAG=<commit sha> docker compose up -d --no-build` (after `docker login ghcr.io` if the package is private).

### What Nginx does

- **Caching.** `/assets/*` (file names carry a content hash) are `public, max-age=31536000, immutable`. Everything else, including `index.html`, `sw.js`, `manifest.webmanifest`, the models and the catalogue photos, is `no-cache`: the browser revalidates (a 304 when nothing changed), so a deploy shows up at once and the service worker's update check never gets a stale `sw.js`.
- **SPA fallback** for page routes only (`/wardrobe`, `/shop/123`). A missing *file* (any path with an extension) is a real 404, so the service worker can never cache `index.html` as a model or photo. Unlike the Worker, Nginx does not keep a list of app routes, so an unknown page such as `/login` gets the app's not-found screen with status 200.
- **Compression.** Text files are gzipped at build time and served with `gzip_static` (the 26 MB ONNX runtime WASM goes out as 6.6 MB).
- **MIME types.** `.mjs` is added as JavaScript: the stock list has no entry for it, and the browser refuses the ONNX runtime module as `application/octet-stream` (the wardrobe photo reader then fails). `.webmanifest` is added too.
- **Security headers:** a CSP that allows only this origin, the inline theme script by its SHA-256 hash (computed from the built `index.html` during the image build), `'wasm-unsafe-eval'` for the ONNX runtime, inline styles (framer-motion), and `data:` and `blob:` images (wardrobe photos from IndexedDB); plus `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `frame-ancestors 'none'` and HSTS (browsers apply it only over HTTPS).

## CI/CD

| Workflow | When | Permissions | What |
|---|---|---|---|
| `ci.yml` | PRs, pushes to main and dev | `contents: read` | Type check, unit tests, build, `npm audit`; the e2e journeys against the build |
| `images.yml` | PRs, pushes to main and dev | build: `contents: read`; push: `contents: read`, `packages: write` | Builds the image, prints its size, scans it with Trivy (pinned image, `--severity CRITICAL,HIGH --ignore-unfixed --exit-code 1`). On main only, a second job loads the exact scanned image and pushes it to GHCR as `:<commit sha>` and `:latest` |
| `deploy.yml` | after `Images` succeeds for a push to main | check: none; deploy: `contents: read` | Skipped (with a notice, not a failure) until the `FLY_API_TOKEN` secret exists; then `flyctl deploy` of the web app with the image of that commit |
| `dependabot.yml` | weekly | | npm, GitHub Actions and the Dockerfile; minor and patch bumps grouped into one PR each |

## Fly.io (not set up)

`deploy/fly.web.toml` is one public app running the web image. Steps for the owner (nothing here has been run against Fly): `fly apps create fashion-fusion-web` (change `app` in the toml if the name is taken), `fly deploy -c deploy/fly.web.toml`, then `fly tokens create deploy -a fashion-fusion-web` as the `FLY_API_TOKEN` repository secret for automatic deploys from main.

## Rollback

Every main commit has an image tagged with its sha: `fly deploy -c deploy/fly.web.toml --image ghcr.io/nikshith-nooka/fashion-fusion-web:<previous sha>`, or locally `IMAGE_TAG=<previous sha> docker compose up -d --no-build`. Users' devices pick up the rolled-back app through the usual "A new version is ready" prompt. There is no server-side data to restore: everything people add is in their own browser.
