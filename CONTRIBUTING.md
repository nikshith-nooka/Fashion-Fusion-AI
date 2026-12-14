# Contributing

Thanks for taking a look. Issues and small pull requests are welcome.

## Set up

Node 22 (Node 20+ for the app alone) and, for the server and end-to-end tests, Docker. The README's "Run it" and "Testing" sections have every command:

```bash
npm install && npm run dev                          # the app alone, device accounts and guests
docker compose -f docker-compose.dev.yml up -d      # MongoDB, Redis, Mailpit for the server
npm --prefix server install && npm --prefix server run dev
```

## Before you open a pull request

- `npm run lint`, `npm test` and `npm run build` pass; for server changes, `npm --prefix server run lint` and `npm --prefix server test`.
- For a change to a user journey, `npm run e2e` passes (build the app and the server first).
- Add or update a test for the behaviour you change. A bug fix comes with a test that fails without it.
- Keep commits small, one concern each, with conventional messages (`feat:`, `fix:`, `test:`, `docs:`, `ci:`, `chore:`).
- Keep the docs honest: the catalogue has no prices, sizes or stock, shop links are Myntra searches, and numbers in the README are measured.
- Never commit `.env` files, secrets, `node_modules`, `dist`, uploads, the optional chat model or `ml/data`.

Security problems go through [SECURITY.md](SECURITY.md), not public issues.
