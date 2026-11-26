# Placement Desk

A working **fictional-data recruitment operations prototype**: spreadsheet-style cases, CV/interview requirements, manual contract/LMS updates, visa deadlines, ticket countdowns, reminder acknowledgement, rebooking, and activity history.

The interface follows the supplied desktop/mobile design references: white surfaces, cool-gray backgrounds, blue primary actions, red/amber deadline indicators, and fixed bottom navigation on mobile. Dashboard numbers still come from the saved cases, not the reference screenshots. Business rules and existing browser data are unchanged by the visual redesign.

The follow-up polish uses [unslop by Damir Sokolovsky (@heydamir)](https://github.com/heydamir/unslop), licensed CC BY 4.0. It keeps that design direction while simplifying headings, removing decorative metric icons, aligning countdown figures, improving text contrast, and standardizing spacing.

## Run locally

Requires Node.js 22.12+ (Node 24 recommended) and npm.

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
npm run test:e2e
CHROME_PATH=/usr/bin/chromium npm run test:production
```

To use an already installed Chromium instead of downloading Playwright's browser:

```sh
CHROME_PATH=/usr/bin/chromium npm run test:e2e
```

Tests freeze the business clock for repeatability. The unit/component suite covers calendar boundaries, workflow routes, expiry and departure bands, acknowledgement/escalation, rebooking, identity reuse, storage errors, CSV safety, and guided forms. Browser tests cover creation through explicit departure, company route, export, refresh, reset/recovery, simulated time, and mobile navigation.

## Presentation guide

1. Open **Today**: a prioritized action list replaces manual row-checking.
2. Open **Cases**: search/filter the familiar records; change LMS status manually and show the history.
3. Choose **New case**: individual employer uses CV approval; company uses an interview.
4. For the photo flow, use **New case → Start with documents → Try fictional photos**. Compare the suggestions with their source, select an employer type, and create the case. Later, **Add documents** on its profile can read a visa for that worker. The manual form still accepts explicit expiry and date-only departures.
5. Use **+1 hour / +1 day** to demonstrate reminders. The simulated clock is paused and visibly labeled; choose **Real time** afterward.
6. Acknowledge a reminder: it stays active because seen does not mean fixed.
7. Open a past or missed booking: explicitly confirm the outcome or use **Change / rebook**. Previous bookings remain visible.
8. Refresh to demonstrate saving. **Reset** restores fictional examples after confirmation.

For a local presentation backup, run `npm run build` and `npm run preview`. Keep the server running during the demo. A prerecorded walkthrough has not been generated automatically.

The production smoke test starts a preview on port 4174, opens direct case URLs, creates and reloads a fictional case, checks that bundled OCR reads the sample photos, and verifies the source spreadsheet image is not served. It shuts down its own server after testing.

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

## Deploy

[Import this repository into Vercel](https://vercel.com/new/import?s=https%3A%2F%2Fgithub.com%2FBLA573%2FPlacement-Desk). Use the **Vite** preset and leave the root at the repository root. The included configuration builds with `npm run build`, publishes only `dist`, and supports direct case URLs. No environment variables are needed. After deployment, open **New case → Start with documents → Try fictional photos** to check the hosted reader before sharing the production link.

The Vite development server also denies access to the sensitive source screenshot. The screenshot is excluded from app imports and build output, and is listed in `.gitignore`; ignore rules are not a substitute for reviewing files before publishing.

## Architecture

- `src/domain`: schemas, repository boundary, fictional seed data, injected-clock rules, mutations, and CSV export.
- `src/store.tsx`: validated persistence, application clock, cross-tab refresh, acknowledgements, and atomic mutation/history saves.
- `src/pages`: dashboard, TanStack cases table, guided forms, profile, and reminders.
- `src/components`: layout and local accessible shadcn-style button primitive.

Before real-data work, confirm the company's workflow and expiry policy, then add secure shared storage, permissioned accounts, verified migration, server-side notifications, backups, privacy review, and a reconciled pilot.
