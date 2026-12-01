# Office and advocate manual

## Office setup

1. Sign in through **Office sign-in** using the office email, password and a six-digit authenticator code. For initial local setup, run `npm run admin:setup` in the project terminal and enroll the generated key in an authenticator app. The first administrator then creates additional authorized office accounts.
2. In **Settings**, enter the approved association and court names, logo, introduction, address, hours, contact details, website links, document signatory, and fee amounts. The supported extra application fields are `parent_name`, `dob`, `gender`, `enrollment_date`, `permanent_address` and `present_address`.
3. Configure President, Secretary, and Staff permissions. Create individual accounts and share each one-time setup key privately so the account holder can enroll it in an authenticator app. The super administrator manages roles and can revoke access immediately.
4. Use **Content & Files** to add About sections, office bearer profiles, committees, events, gallery images, forms, FAQs, links, policies, and internal archive records. Use **Notices** and **Meetings** for their dedicated registers. Set a notice to **Published** to make it available to visitors and signed-in advocates. Office-only attendance is excluded from public records.
5. Save content as a draft or send it for review. Publishers can publish, schedule in IST, unpublish, or archive it. Notice archives remain searchable. Document versions and changes are recorded. Draft and internal attachments require office permissions. The website checks a scheduled publication on each request.

## Membership and cases

- **Advocate Files** shows submissions with the advocate’s name and email. Staff need application review permission to open or download them.
- **Applications** shows existing requests and status. Open a record to review uploaded documents, note enrollment verification, assign a staff member, request corrections, reject with a reason, or approve a verified application.
- For new membership, only select the public-directory option when the name and reference numbers have been approved for public display. Association membership is separate from statutory enrollment.
- **Member Accounts** is available to Super Administrators. Register members here and share the user ID and temporary password privately. On the index, uploads, outgoing member messages and password updates move a member toward the top. **Pause** blocks access and revokes active sessions. **Resume** allows a fresh sign-in. Use **Set temporary password** for a forgotten password or an imported account.
- **Members** contains directory and membership records. Authorized staff can edit membership details. Only a Super Administrator can import or create a member.
- **Member Messages** lists member conversations by most recent message. Open a conversation to reply. An open conversation refreshes every 12 seconds while visible.
- **Payment Setup** accepts an HTTPS hosted checkout URL. Save an empty value to remove the checkout. Manage transactions made through this link in the payment provider dashboard.
- **Grievances** supports assignment, applicant messages and separate internal remarks. Require more information before soliciting a clarification. Enter a resolution when resolving a case. Staff can review the saved history.
- **Appointments** shows incoming requests and office responses. The office dashboard records the outcome.
- **Issued Documents → Upload credential** stores enrollment certificates, IDs, or other supporting files against a member record. Staff need document permission to open or download them.
- **Issued Documents** also generates PDF copies with verification codes and QR links. Revoke incorrect records with a reason and issue a corrected record when authorized. Electronic output does not apply a digital signature.
- **Payments** shows fee status and receipts after gateway confirmation. Authorized staff can request full refunds when the gateway is configured. Uncertain gateway requests require reconciliation against the recorded reference.
- **Reports** exports date-filtered Excel, CSV or PDF files. The Activity report includes monthly and annual totals. Exported files are subject to the association's approved handling policy.
- **Audit Log** records privileged operations. Filter by action, actor or record reference.

## Advocate sign-in

1. Obtain your user ID and temporary password from the office. Sign in with your user ID or registered email. Use **My Account** to change your password.
2. Use **Notices** to read published notices and download their public attachments.
3. Use **My Uploads** to submit a PDF, PNG, or JPEG up to 3 MB. The table shows submissions from your account. Authorized office staff can open them from **Advocate Files**.
4. Use **Message Admin** to send a private message to the administrator.
5. Use **Payments** to open the approved checkout when the office has configured it.
