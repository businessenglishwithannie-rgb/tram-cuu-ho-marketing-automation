# Trạm MKT Portal setup

The portal is an Apps Script web app in `src/OperationsPortal.html` and `src/OperationsWeb.js`. It uses the existing spreadsheet for CRM, work items, and finance. Google Calendar events are stored in a separate calendar named **Trạm MKT - Lịch công việc**.

## One-time setup

1. Push the files in `src/` to the existing bound Apps Script project. Keep the existing spreadsheet and Script Properties.
2. In Apps Script Project Settings → Script Properties, set:
   - `GOOGLE_CLIENT_ID`: OAuth 2.0 Web client ID for Google Identity Services.
   - `ADMIN_EMAILS`: comma-separated Admin Google accounts. The existing `ADMIN_EMAIL` property is also accepted.
   - `STAFF_EMAILS`: comma-separated employee Google accounts.
3. Configure the Google OAuth consent screen and add the deployed web app origin to the OAuth client's authorized JavaScript origins. Do not put a client secret in this project.
4. Run `setupPortal()` once as the project owner and authorize the requested spreadsheet, Calendar, and external-request scopes. This creates the Work, CRM, Finance, and PortalMembers sheets plus the Trạm work calendar.
5. Deploy as a Web app, executing as the deploying account. Allow signed-in Google users to open the app; the server checks the Google ID token against the OAuth client ID and the Admin/Staff allowlists on every request.
6. Keep the spreadsheet private to the project owner and trusted Admins. Staff should use the web app and must not be added as spreadsheet editors. Add or revoke employee emails in `STAFF_EMAILS` or the `PortalMembers` sheet.

## Access rules

- Admins can see and record finance entries.
- Staff can access work items and CRM rows assigned to their Google account. They cannot call the finance endpoints successfully.
- Calendar reads and writes are limited to the separate Trạm work calendar. Do not place personal or financial details in event titles or descriptions.
- Sessions expire after four hours. Removing an allowlisted email blocks subsequent server calls.
- Finance records are stored in the Finance sheet. Sheet protection is a convenience only; the security boundary is the private spreadsheet plus server-side role checks.

## Current limitations

- Calendar creation is live after setup and deployment. Events created by the app appear in the Trạm work calendar.
- Content rows are read from the existing CMS Content sheet. Publishing remains controlled by the existing approval workflow.
- CRM and Finance sheets start empty; migrate or enter real data only after access settings are reviewed.
- Admin assignment of a work item uses the assignee's email. Staff assignments are forced to the signed-in user's email.
