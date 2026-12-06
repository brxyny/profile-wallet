# Profile Wallet

An open-source, self-hostable digital business card and networking platform. Share a permanent profile without requiring the recipient to install an app or sign up.

- Professional profiles with QR codes, vCard downloads, optional photos and customizable links.
- Voluntary contact exchange, a private inbox, notes and CSV/vCard export.
- Apple Wallet and Google Wallet issuance with your own provider credentials.
- Email-code authentication, optional Google OAuth, and configurable profile privacy.

Created as a free initiative by PoloCreativo. Licensed under [AGPL-3.0-only](LICENSE).

## Try the demo

Requires Node.js 24 and npm. No provider credentials or database are needed for the demo.

```sh
npm ci
npm run build
npm start
```

Open http://localhost:4321.

## Self-host a real instance

Requires PostgreSQL 17 (Docker Compose is included). Copy `.env.example` to `.env`, configure your own database credentials and authentication secret, and set `DEMO_MODE=false`.

```sh
npm run db:up
npm run db:migrate
npm run build
npm start
```

See the [self-hosting guide](docs/SELF_HOSTING.md) for installation, configuration and production requirements, including independent Wallet credentials and legal notices. Never use the original service's credentials or production user data.

## Contribute

- [Contributing](CONTRIBUTING.md)
- [Roadmap](docs/ROADMAP.md)
- [Security](SECURITY.md)

```sh
npm run build
npm run check
npm test
```

Database integration tests create a separate database ending in `_test`. Never run them against a production database.

**Status:** release candidate. Wallet issuance is implemented; synchronization of installed passes and other public-launch features remain on the roadmap.
