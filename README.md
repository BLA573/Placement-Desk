# Placement Desk

A working **fictional-data recruitment operations prototype**. Start with a work list to find a worker and see what needs attention. Add placements in one step, then update approvals, contracts, LMS status, visa dates, or flights as information becomes available.

The interface keeps the supplied desktop/mobile design direction: white surfaces, cool-gray backgrounds, blue primary actions, red/amber deadline indicators, and fixed bottom navigation on mobile. The work list uses the full workspace width and shows all matching placements in one scrollable list. The paged spreadsheet view is still available under **More options**.

The follow-up polish uses [unslop by Damir Sokolovsky (@heydamir)](https://github.com/heydamir/unslop), licensed CC BY 4.0. It keeps that design direction while simplifying headings, removing decorative metric icons, aligning countdown figures, improving text contrast, and standardizing spacing.

## Run locally

Requires Node.js 24.x and npm, matching the Vercel build runtime.

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`. No API keys or accounts are needed. First launch seeds 60 fictional placements. Data stays in the current browser and origin; another device, port, browser, or incognito window has a separate dataset.

## Verify

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e -- --workers=2
npm run test:production
```

To use an already installed Chromium instead of downloading Playwright's browser:

```sh
CHROME_PATH=/usr/bin/chromium npm run test:e2e -- --workers=2
CHROME_PATH=/usr/bin/chromium npm run test:production
```

Tests freeze the business clock for repeatability. Unit and component tests cover business rules, work-list ordering and search, identity reuse, focused forms, storage errors, and CSV safety. Browser tests cover one-step creation, paperwork files and fields, countdown escalation, filtered export, refresh, explicit departure, rebooking, reset, mobile navigation, and photo intake.

The touch tests cover flight scheduling, paperwork, filters, and reminders in portrait and landscape, down to 320 px wide. To run the same checks in WebKit, install it with `npx playwright install webkit` and run `npm run test:e2e -- --browser=webkit tests/mobile.spec.ts` without `CHROME_PATH` set.

## Presentation guide

1. Open **Work list**. Search for **Liya 08** and select **Process** to open the missing visa expiry field directly. Select **View** (or the worker's name) to open the full record. Rows without a pending task offer **Edit** to choose what to update. Use **Back to work list** to return to the same search.
2. Choose **Add placement**. Enter a fictional worker name, select **Individual** or **Company**, and save. Afterward, use **Approvals and paperwork**, **Visa**, or **Travel** to update just that part of the record.
3. Open **Reminders** from the main navigation and select **Mark as seen**. The issue still appears under **Needs attention** until it is resolved. Use **More options** beside the work list filters for detailed filters, the spreadsheet view, or CSV export.
4. For the photo flow, use **Add placement → Fill from a photo → Try fictional photos**. Check the suggestions against their source before saving. **Add documents** in a placement’s **Visa** section can read a later visa for that worker.
5. For a past flight, explicitly confirm the outcome; use **Change flight** to rebook. **More details** contains previous bookings and activity history.
6. Open **Demo tools** to advance the clock, or choose **Reset** if you want to replace local edits with fresh fictional records. A fresh Work list starts with five critical placements, followed by warnings and informational items; severities still change as deadlines approach. Simulated time remains visible when the tools are closed. Choose **Real time** when finished.

For a usability check, ask two people new to the app to find a worker, explain the next action, add a fictional placement, and update a visa or flight without coaching. Note where either person gets stuck.

### Fictional scenarios

Search by the placement number in **Work list**. Untouched examples refresh to the current Addis Ababa date, with five Critical rows alongside Warning and Info examples. This also refreshes older unedited examples already in the browser. Added or edited placements, notes, files, and reminder history stay intact and may show their own Critical alerts. Use **Demo tools → +1 day** to keep the example dates fixed as the simulated clock advances. **Reset** replaces all local edits and files; you do not need it to refresh the examples.

| Placement | What to show |
| --- | --- |
| `#007` Mahi 07 | 5 days left (Info). Fictional CV and video are downloadable, with a video recipient and sent date. Contract signing and receipt are separate dates. |
| `#006` Sara 06 | 4 days left (Warning). Contract signed and approved, but receipt is still pending. |
| `#015` Eden 15 and `#004` Ruth 04 | 3 and 2 calendar days left (Warning), with exact departure times entered. Ruth has a recorded company interview result. |
| `#003` Meron 03 and `#002` Selam 02 | 1 day left and today (Critical). A date-only flight does not become past due until the next local day. |
| `#017` Mahi 17 | Visa stamped and approved today. Add a flight date to enable the countdown. |
| `#018` Liya 18 | Flight date already entered, but the countdown waits for the confirmed visa stamp and approval. |
| `#005` Eden 05 and `#008` Liya 08 | Contract still needs signing on `#005`; visa expiry and LMS status are not yet recorded on `#008`. |
| `#009` Almaz 09, `#010` Rahel 10, `#011` Hana 11, `#012` Selam 12 | Past flight awaiting confirmation, flown, missed and awaiting rebooking, and cancelled. |

To show the escalation, find `#007` in the Work list and use **Demo tools → +1 day**. The **Flight** column counts down by departure-airport calendar days: **Info** at 5, **Warning** at 4–2, and **Critical** at 1 and on departure day. After departure passes, confirm the actual outcome. Visa expiry is tracked separately.

For a local presentation backup, run `npm run build` and `npm run preview`. Keep the server running during the demo. A prerecorded walkthrough has not been generated automatically.

The production smoke test starts a preview on port 4174, opens bookmarked placement and edit URLs, creates and reloads a fictional placement, and checks the bundled photo reader. It verifies that private source files are not served and shuts down its own server afterward.

## Important limitations

- **Fictional data only.** Do not enter real passports, medical results, or client documents.
- **No shared staff workspace, authentication, central backups, or secure audit trail.** Local storage can be read by scripts on this origin and erased by the browser.
- **No outgoing reminders or closed-browser scheduler.** Values recalculate on load, edit, visibility changes, simulated time changes, and each minute in real-time mode.
- **No LMS integration.** Copy only the ID and status from the external system. External cancellation/missed labels do not automatically change internal outcomes.
- **Paperwork files are local only.** Individual placements can store one fictional CV (up to 10 MiB) and one fictional video (up to 100 MiB) in IndexedDB, subject to browser quota. Use **View** to download them; recording who received a video does not send it. Company placements record an interview date and outcome instead. Files are not shared, backed up, or included in CSV exports.
- **No assumed visa validity.** Selection age, visa age, and expiry are different. Explicit expiry is required; demo policy treats the visa as valid through its entered expiry day in Africa/Addis_Ababa.
- **Past departure ≠ flown/missed.** Staff explicitly confirm outcomes. Actual departure time is not invented.
- Dates use Gregorian calendar; departure timezone follows the departure airport. Fictional outgoing bookings start at ADD, not the destination airport.
- **On-device photo intake:** English-labeled fictional passport and visa photos (JPG/PNG, up to four at 12 MB each). The Tesseract.js worker, WebAssembly core, and English model are served by this app on demand. No cloud OCR, API key, or file upload endpoint. Passport and visa photo previews are memory-only and are released on skip, replacement, or leaving the screen.
- Intake suggests worker name, passport number, and explicitly printed visa expiry, never visa validity from a duration or an external approval. Unreadable, unsupported, ambiguous, or conflicting information needs review or manual entry. English/Latin-script layouts only; not document authentication. PDFs, tickets, contracts, medical workflows, invoicing, XLSX migration, and external portals are not supported by this reader.
- **If a photo doesn't fill the form:** A country heading or a paired English/French label need not occupy its own line. If the first reading is inconclusive, the reader tries a sparse layout on the same device. **Document type unclear** can offer a type choice when both a name and passport number were read; this requires review and does not import an expiry. **No readable text** means to retake one upright, well-lit page. For **Reader unavailable**, refresh and use **Try fictional photos** to distinguish a browser/engine problem from a photo-layout problem. Use only fictional images when troubleshooting.

## Deploy to Vercel

1. Run `npm ci` and the verification commands above. Review the files before committing and pushing; Vercel's Git integration only sees pushed commits.
2. [Import this repository into Vercel](https://vercel.com/new/import?s=https%3A%2F%2Fgithub.com%2FBLA573%2FPlacement-Desk) or use the already-linked project. Leave the root at the repository root. The configuration uses **Vite**, Node.js **24.x**, `npm ci --include=dev`, and `npm run build`, and serves only `dist`. No environment variables are required.
3. Test a preview before promoting it. Open `/cases/case-1/edit?section=visa` directly, save and reload a fictional placement, and try **Add placement → Fill from a photo → Try fictional photos**. For an accessible preview, run the same smoke checks with its URL:

   ```sh
   SMOKE_URL=https://your-preview.vercel.app npm run test:production
   ```

4. Promote the verified preview in Vercel. If necessary, roll back to the last known-good deployment. Preview and production domains have separate local records. Upgrading leaves stored contract receipt dates and visa issue dates intact; signing and stamp dates start blank for existing records. CV/video attachments and the new fields are only visible in versions that support them.

The build checks that `dist` contains only the app shell, generated bundles, and local OCR files. `.vercelignore` limits Vercel CLI uploads to build inputs, and `.gitignore` excludes the private screenshot and archive from Git. This deployment is a **fictional-data demo**, not a workspace for real personal data.

## Architecture

- `src/domain`: schemas, repository boundary, fictional seed data, injected-clock rules, mutations, and CSV export.
- `src/store.tsx`: validated persistence, application clock, cross-tab refresh, acknowledgements, and atomic mutation/history saves.
- `src/pages`: work list and optional TanStack table, quick creation, focused editors, placement profile, and reminders.
- `src/components`: layout and local accessible shadcn-style button primitive.

Before real-data work, confirm the company's workflow and expiry policy, then add secure shared storage, permissioned accounts, verified migration, server-side notifications, backups, privacy review, and a reconciled pilot.
