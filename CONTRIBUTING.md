# Contributing

Thanks for taking a look. Issues and small pull requests are welcome.

## Set up

Node 22.12 or newer. The README's "Run it" and "Testing" sections have every command:

```bash
npm install && npm run dev
```

## Before you open a pull request

- `npm run lint`, `npm test` and `npm run build` pass.
- For a change to a user journey, `npm run e2e` passes (build the app first).
- Add or update a test for the behaviour you change. A bug fix comes with a test that fails without it.
- Keep commits small, one concern each, with conventional messages (`feat:`, `fix:`, `test:`, `docs:`, `ci:`, `chore:`).
- Keep the docs honest: the catalogue has no prices, sizes or stock, shop links are Myntra searches, and numbers in the README are measured.
- Never commit `.env` files, secrets, `node_modules`, `dist`, the optional chat model or `ml/data`.

Security problems go through [SECURITY.md](SECURITY.md), not public issues.
