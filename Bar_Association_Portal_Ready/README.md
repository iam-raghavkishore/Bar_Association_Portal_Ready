# Bar Association Portal

A database-backed website and office portal for an Indian court bar association. The owner-only hosted preview uses clearly marked sample records. The institutional name, approved information, office profiles, notices and service settings can be replaced from the office dashboard.

## Run it locally

Install Node.js 24 or later. From the project folder in PowerShell, run `npm.cmd run admin:setup` once if your data directory has no real administrator. Add the private setup key to an authenticator app. Run `npm.cmd start`, keep the terminal open, and visit [http://localhost:3000](http://localhost:3000). No dependency installation is required.

Sign in through **Office sign-in** with your email, password and authenticator code. Open **Member Accounts** to register a member and issue their user ID and temporary password. The member signs in and updates their password under **My Account**.

The PowerShell commands use `.data/` by default. If upgrading, stop the old portal, back up its data directory, and point the new launch at that directory or copy it into the new project before starting. The Windows double-click launcher uses `%LOCALAPPDATA%\BarAssociationPortal` by default and continues using that location when upgraded. Use the same launcher or set `PORTAL_DATA_DIR` consistently.

Run `npm run test:load -- 500 1000 2000` for the local capacity test and see [Testing and acceptance report](docs/TESTING.md) for the measured results.

Run `npm test` for the automated acceptance tests and `npm run build` to produce the Worker entrypoint under `dist/server/`. The hosted Worker uses the same request handlers with Cloudflare D1 and R2 bindings. SQL migrations live in `drizzle/`. Local source is organized by authentication, office CMS, application workflows, payments and export formats.

## Project documentation

- [Office and advocate manual](docs/OFFICE-MANUAL.md)
- [API reference](docs/API.md)
- [Deployment, backups and production configuration](docs/DEPLOYMENT.md)
- [Testing and acceptance report](docs/TESTING.md)

Production requires a fresh database, an approved HTTPS origin, a first office administrator and institutional review of public content.
