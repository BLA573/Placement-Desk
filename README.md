# Placement Desk

A working **fictional-data recruitment operations prototype**. Start with a work list to find a worker and see what needs attention. Add placements in one step, then update approvals, contracts, LMS status, visa dates, or flights as information becomes available.

The interface keeps the supplied desktop/mobile design direction: white surfaces, cool-gray backgrounds, blue primary actions, red/amber deadline indicators, and fixed bottom navigation on mobile. The work list uses the same reminder rules and saved records as before. The spreadsheet view is still available under **More options**.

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

Tests freeze the business clock for repeatability. Unit and component tests cover business rules, work-list ordering and search, identity reuse, focused forms, storage errors, and CSV safety. Browser tests cover one-step creation, section-specific updates, filtered export, refresh, explicit departure, rebooking, reset, mobile navigation, and photo intake.

## Presentation guide

1. Open **Work list**. Search for **Demo Liya 08** and open her record. The **Next action** panel leads directly to the missing visa expiry field. Use **Back to work list** to return to the same search.
2. Choose **Add placement**. Enter a fictional worker name, select **Individual** or **Company**, and save. Afterward, use **Approvals and paperwork**, **Visa**, or **Travel** to update just that part of the record.
3. Open **All reminders** and select **Mark as seen**. The issue still appears under **Needs attention** until it is resolved. Use **More options** on the work list for detailed filters, the spreadsheet view, or CSV export.
4. For the photo flow, use **Add placement → Fill from a photo → Try fictional photos**. Check the suggestions against their source before saving. **Add documents** in a placement’s **Visa** section can read a later visa for that worker.
5. For a past flight, explicitly confirm the outcome; use **Change flight** to rebook. **More details** contains previous bookings and activity history.
6. Open **Demo tools** to advance the clock or reset the fictional records. Simulated time remains visibly labeled when the tools are closed. Choose **Real time** when finished. Refresh to demonstrate that edits stay saved.

For a usability check, ask two people new to the app to find a worker, explain the next action, add a fictional placement, and update a visa or flight without coaching. Note where either person gets stuck.

For a local presentation backup, run `npm run build` and `npm run preview`. Keep the server running during the demo. A prerecorded walkthrough has not been generated automatically.

The production smoke test starts a preview on port 4174, opens bookmarked placement and edit URLs, creates and reloads a fictional placement, and checks the bundled photo reader. It verifies that private source files are not served and shuts down its own server afterward.

## Important limitations

- **Fictional data only.** Do not enter real passports, medical results, or client documents.
- **No shared staff workspace, authentication, central backups, or secure audit trail.** Local storage can be read by scripts on this origin and erased by the browser.
- **No outgoing reminders or closed-browser scheduler.** Values recalculate on load, edit, visibility changes, simulated time changes, and each minute in real-time mode.
- **No LMS integration.** Status labels are reported facts, not an assumed sequence; external cancellation/missed labels do not automatically change internal outcomes.
- **No assumed visa validity.** Selection age, visa age, and expiry are different. Explicit expiry is required; demo policy treats the visa as valid through its entered expiry day in Africa/Addis_Ababa.
- **Past departure ≠ flown/missed.** Staff explicitly confirm outcomes. Actual departure time is not invented.
- Dates use Gregorian calendar; departure timezone follows the departure airport. Fictional outgoing bookings start at ADD, not the destination airport.
- **On-device photo intake:** English-labeled fictional passport and visa photos (JPG/PNG, up to four at 12 MB each). The Tesseract.js worker, WebAssembly core, and English model are served by this app on demand. No cloud OCR, API key, file upload endpoint, or document storage. The demo photos are generated images read by the same OCR path as chosen files. Memory-only previews are released on skip, replacement, or leaving the screen.
- Intake suggests worker name, passport number, and explicitly printed visa expiry, never visa validity from a duration or an external approval. Unreadable, unsupported, ambiguous, or conflicting information needs review or manual entry. English/Latin-script layouts only; not document authentication. PDFs, tickets, contracts, medical workflows, invoicing, XLSX migration, and external portals are not supported by this reader.
- **If a photo doesn't fill the form:** A country heading or a paired English/French label need not occupy its own line. If the first reading is inconclusive, the reader tries a sparse layout on the same device. **Document type unclear** can offer a type choice when both a name and passport number were read; this requires review and does not import an expiry. **No readable text** means to retake one upright, well-lit page. For **Reader unavailable**, refresh and use **Try fictional photos** to distinguish a browser/engine problem from a photo-layout problem. Use only fictional images when troubleshooting.

## Deploy to Vercel

1. Run `npm ci` and the verification commands above. Review the files before committing and pushing; Vercel's Git integration only sees pushed commits.
2. [Import this repository into Vercel](https://vercel.com/new/import?s=https%3A%2F%2Fgithub.com%2FBLA573%2FPlacement-Desk) or use the already-linked project. Leave the root at the repository root. The configuration uses **Vite**, Node.js **24.x**, `npm ci --include=dev`, and `npm run build`, and serves only `dist`. No environment variables are required.
3. Test a preview before promoting it. Open `/cases/case-1/edit?section=visa` directly, save and reload a fictional placement, and try **Add placement → Fill from a photo → Try fictional photos**. For an accessible preview, run the same smoke checks with its URL:

   ```sh
   SMOKE_URL=https://your-preview.vercel.app npm run test:production
   ```

4. Promote the verified preview in Vercel. If necessary, roll back to the last known-good deployment. This release does not migrate browser data; preview and production domains have separate local records.

The build checks that `dist` contains only the app shell, generated bundles, and local OCR files. `.vercelignore` limits Vercel CLI uploads to build inputs, and `.gitignore` excludes the private screenshot and archive from Git. This deployment is a **fictional-data demo**, not a workspace for real personal data.

## Architecture

- `src/domain`: schemas, repository boundary, fictional seed data, injected-clock rules, mutations, and CSV export.
- `src/store.tsx`: validated persistence, application clock, cross-tab refresh, acknowledgements, and atomic mutation/history saves.
- `src/pages`: work list and optional TanStack table, quick creation, focused editors, placement profile, and reminders.
- `src/components`: layout and local accessible shadcn-style button primitive.

Before real-data work, confirm the company's workflow and expiry policy, then add secure shared storage, permissioned accounts, verified migration, server-side notifications, backups, privacy review, and a reconciled pilot.
