# Testing and acceptance report

## Completed checks

The Node acceptance suite runs against a fresh SQLite database through the same Fetch API request handlers as the hosted Worker.

| Scenario | Verification |
| --- | --- |
| Public site | Loads sample publications and directory, serves notice PDF, filters public fields |
| Registration and security | Issues secure session, rejects cross-origin changes and unauthorized roles |
| Membership workflow | Checks access restrictions and lets office staff approve an existing record with an attachment |
| Certificate | Creates downloadable PDF and verification record, enforces account access, verifies revocation |
| Grievances and appointments | Protects internal remarks and updates existing office cases |
| Content and reporting | Restricts a draft attachment, publishes a notice, records versions, exports Excel, CSV and PDF |
| Authentication | Enforces staff two-factor sign-in, rejects reused authenticator codes, checks advocate password reset |
| Production initialization | Excludes preview fixtures, provisions the first administrator once, encrypts uploaded files and verifies downloads |

Additional regression tests confirm that the former open preview-admin endpoint is disabled, old preview sessions cannot access the admin API, and advocate accounts cannot create staff accounts. These access changes were verified through automated API tests.

The original Chrome preview checks covered homepage rendering, navigation, notice filtering and the sample office dashboard. The desktop layout was visually inspected. Automated checks verify selected access-control and validation rules. They do not constitute an independent security assessment.

The upload checks cover the submitter, a second advocate, signed-out visitors, and office staff. They verify that private credentials are limited to permitted office users and that notices can be read by advocates and visitors.

## Pending institutional acceptance

- Approved domain, identity, contact information, public records, governing policies, role delegations and authorized signatures.
- Test and acceptance sign-off for real email, SMS, gateway payments, verification, refunds and provider reconciliation.
- Full device, browser and screen reader matrix, independent accessibility review, PDF Unicode and tagged-PDF requirements.
- Institution-approved security review, load targets, monitoring, retention and a production backup restore drill.

## Member access and capacity

The acceptance suite covers administrator-only onboarding, sign-in by user ID, password changes with an immutable login identity, chat isolation, pagination, pause/resume and checkout settings.

The local HTTP benchmark uses an isolated SQLite database with 10,000 synthetic member accounts. Each round sends four bursts against the Node server. The workload combines authenticated member chat reads and writes with administrator member-index and inbox reads.

| Concurrent requests per burst | Total requests | Errors | 95th-percentile response time | Requests/sec |
| --- | ---: | ---: | ---: | ---: |
| 100 | 400 | 0 | 120 ms | 1,118 |
| 250 | 1,000 | 0 | 153 ms | 1,773 |
| 500 | 2,000 | 0 | 210 ms | 2,118 |
| 1,000 | 4,000 | 0 | 600 ms | 1,634 |
| 2,000 | 8,000 | 0 | 1,143 ms | 2,020 |

Run `npm run test:load -- 100 250 500 1000 2000` to reproduce. The benchmark server and client share the same machine. The results cover short localhost bursts and exclude simultaneous sign-ins, uploads, gateway traffic and sustained production load. Production capacity should be measured on the deployment host against agreed response-time targets.
