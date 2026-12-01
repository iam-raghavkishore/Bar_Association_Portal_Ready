# Portal API

All paths start with `/api/`. Requests return JSON unless an endpoint returns a PDF, spreadsheet, image or attachment. Errors include `{"error":"message"}` and use standard HTTP statuses. Use same-origin JSON POST requests. Advocate, credential, and CMS uploads use multipart form data with the field `file`. Authentication uses a scoped, expiring HTTP-only cookie. This UI-oriented API has no public bearer-token access.

| Endpoint | Method | Access and purpose |
| --- | --- | --- |
| /public | GET | Public settings and published content. Advocate sessions receive notices only. |
| /public/notice/{id}.pdf | GET | Published or archived notice PDF |
| /public/download/{id}.pdf | GET | Approved attachment or sample form PDF |
| /directory?q=&category= | GET | Approved directory results |
| /directory/{id} | GET | Public advocate record |
| /session | GET | Current account and effective permissions |
| /auth/login | POST | member user ID or registered email in login, plus password. Office uses email, office=true and otp. |
| /auth/logout | POST | Revoke current session |
| /auth/recovery, /auth/reset | POST | Request or redeem a one-use advocate password reset |
| /auth/bootstrap | POST | Initial super administrator, enabled only by a configured secret with X-Bootstrap-Token |
| /enquiries | POST | Public name, email, subject and message |
| /track | POST | Public application reference and account email check |
| /verify | POST | Document number or QR verification code |
| /dashboard | GET | The signed-in advocate’s own file submissions |
| /uploads | POST | Submit a PDF, PNG or JPEG up to 3 MB. Ownership comes from the signed-in advocate. |
| /applications/{id} | GET | Application details and history for authorized office staff |
| /applications/{id}/acknowledgement.pdf | GET | Permitted office staff |
| /grievances/{id} | GET | Permitted office staff |
| /files/{id} | GET | Permission-checked file access |
| /certificates/{id}.pdf | GET | Authorized issued document download |
| /payments/gateway/webhook | POST | Raw-body HMAC signature, provider confirmation and idempotency |
| /auth/password | POST | Member changes password with current_password and password |
| /chat | GET, POST | Member’s own conversation. GET accepts before. POST accepts message. |
| /member-payment | GET | Configured hosted checkout URL for signed-in members |
| /admin/accounts | GET, POST | Super Administrator member index or creation. GET supports before and key. |
| /admin/accounts/{id}/status | POST | Super Administrator pauses or resumes access with enabled |
| /admin/accounts/{id}/password | POST | Super Administrator sets a temporary password and revokes sessions |
| /admin/chat | GET | Super Administrator inbox. GET supports before and key. |
| /admin/chat/{id} | GET, POST | Super Administrator conversation and reply |
| /admin/payment-link | GET, POST | Super Administrator reads or saves the HTTPS checkout URL |
| /admin | GET | Role-filtered dashboard and counters |
| /admin/applications/{id}/review | POST | Status, verification, assignment and decision |
| /admin/grievances/{id}/review | POST | Status, assignment, public message and internal remarks |
| /admin/appointments/{id}/review | POST | Status and office response |
| /admin/members, /admin/members/import | POST | Individual records and CSV batches |
| /admin/content, /admin/content/import | POST | Manage content and import notice drafts |
| /admin/content/{id}/history | GET | Version and publication history |
| /admin/documents/credentials | POST | Attach a private credential to the advocate identified by `user_id` |
| /admin/documents, /admin/documents/{id}/revoke | POST | Issue and revoke authorized PDF records |
| /admin/payments/{id}/refund | POST | Authorized full refund |
| /admin/reports/{kind}.{format}?from=&to= | GET | Date-filtered report export using pdf, csv or xlsx |
| /admin/settings | POST | Institutional details and service settings |
| /admin/staff, /admin/staff/{id}/status | POST | Super administrator office account management |
| /admin/roles | POST | Super administrator role permissions |

Role assignments are in `users.role`; configurable permission grants are in `role_permissions`. The authorization layer checks role, permissions, record ownership and staff assignment independently of the browser UI.
