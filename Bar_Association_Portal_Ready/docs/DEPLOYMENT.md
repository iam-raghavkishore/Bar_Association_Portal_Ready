# Deployment and recovery

## Hosting

This source supports a Cloudflare Worker with D1 and R2, or a single Node.js 24 server with SQLite and a filesystem object store behind an HTTPS reverse proxy. Local administrators are configured through `npm run admin:setup`. Use the same data directory and environment as the app. The supplied stack uses the same SQL schema and request handlers in both environments. Obtain institutional approval for the chosen provider, jurisdiction, domain, retention, security controls and service scope.

For a Worker, build with `npm run build`, configure the `DB` and `BUCKET` bindings, and deploy `dist/server/index.js`. Provision a fresh production D1 database and apply the versioned SQL migrations in `drizzle/`. Set all production variables before the first API request. For the Node option, use `npm start` as the Node service command under a supervisor. Bind locally with `HOST=127.0.0.1`. Terminate TLS in the reverse proxy, strip incoming forwarding headers and set trusted `X-Forwarded-Proto` and `X-Real-IP` headers. Protect the SQLite and object directories with OS permissions and encrypted storage. Apply migrations by restarting the Node service after deploying new source.

| Configuration | Purpose |
| --- | --- |
| PORTAL_MODE=production | Disables preview sign-in and sample records |
| PORTAL_ORIGIN | Approved HTTPS origin without a trailing slash |
| PORTAL_ENCRYPTION_KEY | 64 hex characters from a cryptographically secure generator |
| PORTAL_PASSWORD_PEPPER | Recommended high-entropy secret configured before account creation |
| PORTAL_BOOTSTRAP_TOKEN | Temporary high-entropy secret of at least 32 characters for first admin |
| PORTAL_DATA_DIR, PORTAL_DB | Alternate local filesystem data and DB paths |
| PORTAL_TRUST_PROXY=1 | Designed for a trusted reverse proxy that overwrites X-Real-IP |
| MAIL_API_TOKEN, MAIL_FROM | Authorized Resend sender identity and API key |
| SMS_PROVIDER_URL, SMS_PROVIDER_TOKEN | Approved HTTPS adapter accepting JSON to, template and message |
| RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET | Merchant and webhook configuration after approval |

Use a secret manager. Keep both the encryption key and password pepper available at restore time. Neither is safe to rotate without a planned migration.

### Administrator initialization

Use an approved administrative client over HTTPS to submit a JSON body with `name`, `email` and `password` to `POST /api/auth/bootstrap`. Pass the configured secret in the `X-Bootstrap-Token` header. Save the returned authenticator key to a trusted authenticator app, remove the bootstrap secret and sign in from **Office sign-in**. This endpoint creates the first configured administrator. Preview fixture accounts are excluded and cannot sign in. The endpoint requires a configured bootstrap token in every environment. The local setup command performs the same one-time account creation directly against the local database.

Load institution-approved public content, configure the verification sender and verify real delivery through approved test accounts. Arrange security review, accessibility review, load testing, and acceptance by delegated office staff before using real files. If PDF output must support Indian scripts, install and approve a Unicode font embedding pipeline. The included PDF generator uses built-in Latin fonts.

### Razorpay

For a provider-hosted payment page, the Super Administrator sets its HTTPS URL under **Payment Setup**. The member portal links to the page and the provider handles checkout. Reconcile those transactions in the merchant dashboard. This link does not automatically create portal receipts or mark a membership as paid.

Existing provider-tracked payment records still use the legacy Razorpay webhook and refund handlers. For those records, configure the merchant credentials, webhook secret and HTTPS endpoint documented in the environment table above.

Razorpay references: [Payment Links](https://razorpay.com/docs/api/payments/payment-links/create-standard/), [webhook validation](https://razorpay.com/docs/webhooks/validate-test/), [link events](https://razorpay.com/docs/webhooks/payment-links/), [refunds](https://razorpay.com/docs/api/refunds/create-normal/).

## Backup and restore

1. Define the approved backup frequency, retention, off-site location, encryption key custody and recovery objectives. Schedule a full backup daily with the institutional job runner once the provider is approved. Alert on failed or missed backup runs.
2. For a consistent recovery point, stop writes during the snapshot. For Node, stop the service and copy the complete restricted data directory including the SQLite database, any sidecars, uploaded objects, and their metadata. For Worker hosting, export D1 and the corresponding R2 objects with custom metadata. Keep credentials and encryption keys in a separate recovery vault.
3. Encrypt the snapshot before moving it off-host using an institution-approved tool and recipients. Store hashes of encrypted backup files and record the source version and migration checkpoint. Restrict write and delete permissions for the backup location.
4. Restore to an isolated environment with outbound notifications and payments disabled. Verify database integrity, data counts, permissions, sample PDF and file downloads, and database-to-object consistency. Use restored credentials only in the isolated test environment.
5. Document the achieved recovery point and time. Before production recovery, establish an approved maintenance window, review the cause of failure, restore the verified snapshot and resume writes after sign-off. Confirm mail, SMS and gateway reconciliation before resuming those integrations.

## Monitoring and production readiness

Configure an independent HTTPS availability check, database and object-storage alerts, application error monitoring, provider alerts, rate-limit monitoring, and notification-delivery monitoring. Unexpected API failures emit route and operation logs. Audit records record actor, action, target and time. Send monitoring events to approved storage, review access regularly, and use an independently reviewed security incident and retention process. A live monitoring service, scheduled backups, and independent penetration testing are pending production infrastructure.
