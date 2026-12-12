# Trạm MKT Portal setup

The portal is an Apps Script web app in `src/OperationsPortal.html` and `src/OperationsWeb.js`. It reuses Trạm's existing **Marketing Dashboard - Trạm & Fluent with Annie** spreadsheet for `CRM_Input` and `Revenue_Input`, reads scheduled content from the existing automation CMS, adds a `Work` and `Expense_Input` tab, and creates a separate Google Calendar named **Trạm MKT - Lịch công việc**.

## One-time setup

1. Push the files in `src/` to the existing bound Apps Script project. Keep its existing content CMS Script Properties.
2. In Apps Script Project Settings → Script Properties, set:
   - `PORTAL_SPREADSHEET_ID`: ID of the existing Marketing Dashboard spreadsheet.
   - `GOOGLE_CLIENT_ID`: OAuth 2.0 Web client ID for Google Identity Services.
   - `ADMIN_EMAILS`: comma-separated Admin Google accounts. The existing `ADMIN_EMAIL` property is also accepted.
   - `STAFF_EMAILS`: comma-separated employee Google accounts.
3. Configure the Google OAuth consent screen and add the deployed web app origin to the OAuth client's authorized JavaScript origins. Do not put a client secret in this project.
4. Run `setupPortal()` once as the Apps Script project owner and authorize the requested spreadsheet, Calendar, and external-request scopes. This creates the Work, Expense_Input, and PortalMembers tabs and the Trạm work calendar. It appends CRM assignment/contact columns to `CRM_Input` without replacing existing columns.
5. Deploy as a Web app, executing as the deploying account. Allow signed-in Google users to open the app; the server checks the Google ID token against the OAuth client ID and Admin/Staff allowlists on every request.
6. Keep the backing spreadsheet private to the project owner and trusted Admins. Staff should use the web app and must not be added as spreadsheet editors. Add staff emails and display names to Script Properties and `PortalMembers`.

## Access rules

- Admins can view and record finance entries. Revenue reads `Revenue_Input`; costs are kept in `Expense_Input`.
- Staff can access work items and CRM rows assigned to their Google account. They cannot call the finance endpoints successfully.
- Calendar reads and writes are limited to the separate Trạm work calendar. Do not place personal or financial details in event titles or descriptions.
- Sessions expire after four hours. Removing an allowlisted email blocks subsequent server calls.
- Finance records are in the private spreadsheet. Sheet protection is a convenience only; the security boundary is the private spreadsheet plus server-side role checks.

## Current limitations

- Google Calendar events are live after setup and deployment. Events created by the app appear in the dedicated Trạm work calendar.
- Content rows are read from the existing CMS Content sheet. Publishing remains controlled by the existing approval workflow.
- CRM and expense tabs may be empty; migrate or enter real data only after access settings are reviewed.
- Admin assignment of a work item uses the assignee's email. Staff assignments are forced to the signed-in user's email.
