# Self-hosting

The software requires Node.js 24, npm and PostgreSQL 17. For a demo without external providers, run `npm ci`, `npm run build` and `npm start` without creating an `.env` file.

## Local instance

Copy `.env.example` to `.env`. Set `DEMO_MODE=false`, `POSTGRES_USER`, `POSTGRES_PASSWORD` and `DATABASE_URL` for your local database. Generate a unique `BETTER_AUTH_SECRET` of at least 32 characters. In development, `EMAIL_TRANSPORT=log` displays the code in the server log; `MEDIA_STORE=disk` keeps uploads local.

Run `npm run db:up`, `npm run db:migrate`, `npm run build` and `npm start`. The default address is `http://localhost:4321`.

## Public deployment

- Set `NODE_ENV=production`, `DEMO_MODE=false`, your own `PUBLIC_BASE_URL` and `SHORT_BASE_URL`, and the confirmed short domain in `PRODUCTION_SHORT_DOMAINS`. Configure HTTPS at a reverse proxy and keep PostgreSQL private.
- Create separate app and migration database roles. The migration role needs DDL; the app role needs only its operational permissions. Back up and test restoration before migration. Do not run integration tests against production.
- Use your own SMTP account and domain, with the corresponding sender authentication records. Configure your own Turnstile site and secret. Optional Google OAuth requires an authorized callback at `<PUBLIC_BASE_URL>/api/auth/callback/google`.
- Persist the local media directory, or configure an independent R2 bucket using `MEDIA_STORE=r2`, `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`. Do not expose uploads or backup files directly.
- Replace the example notices in `locales/es-419/legal.json` with the operator's own policies, review the consent notices and set version dates in `src/modules/legal.ts`. Implement and validate the privacy and moderation obligations of your jurisdiction before accepting real users. Set `LEGAL_DOCS_CONFIGURED=true` only when this is done; development placeholders are not legal notices.
- Publish the corresponding source code of your deployed version and set `SOURCE_REPOSITORY_URL` to its HTTPS location. The application displays this link on its pages. See [LICENSE](../LICENSE) for the terms.
- Monitor `/healthz` and `/readyz`, maintain protected backups and document the rollback procedure. Use the application's service account only for runtime access.

## Optional Wallet providers

Each installation needs its own Apple developer enrollment, Pass Type ID, Team ID, pass certificate and private key. Configure `APPLE_PASS_TYPE_ID`, `APPLE_TEAM_ID`, `APPLE_PASS_CERT_FILE` and `APPLE_PASS_KEY_FILE`. The bundled Apple Inc. Root and Worldwide Developer Relations G4 certificates are public trust certificates distributed by Apple. [Apple PKI](https://www.apple.com/certificateauthority/)

For Google, create your own issuer and service account, enable the API, grant the issuer permission and configure `GOOGLE_WALLET_ISSUER_ID` and `GOOGLE_WALLET_SERVICE_ACCOUNT_FILE`. Request publishing access from Google as needed. Neither provider requires the original operator's identity or secrets.

Keep `.env`, `secrets/`, private signing keys and backups out of source control. Automatic pass updates and revocation across devices are not complete yet; see the roadmap.
