# Placement Desk Simplification

## Goal

Make Placement Desk usable by a staff member who has never seen it before. They should be able to open the app, find a worker, understand what needs attention, and make an update without learning the dashboard or stepping through a wizard. Simplify the existing workflow rather than adding a customer directory.

## What Will Change

### 1. Make the work list the home screen

- Replace the dashboard at `/` with **Work list**. Keep `/cases` working as a link to the same screen. Make **Search** and **Add placement** the first things staff see; keep the full reminder inbox reachable through **All reminders**.
- Show one row per placement: worker name, placement number, next action, and due date if known. On phones, show the same information in stacked rows without sideways scrolling. If a worker has multiple placements, the placement number distinguishes them.
- Default to **All placements**, with urgent work first. Use the existing reminder priority and show only the highest-priority reminder for each placement. **Needs attention** narrows the list to placements with an outstanding reminder. Marking a reminder as seen does not remove it; resolving the underlying issue does. For other rows, say **Nothing flagged**, not **All done**.
- Search by worker name, passport or reference, placement number, or LMS ID. Keep the detailed spreadsheet view, filters, and CSV export under **More options**. Preserve search and filters when staff open a placement and return to the list. Give no-match results a **Clear search and filters** action.

### 2. Replace the four-step creation wizard with one form

- On `/cases/new`, show **Worker name** and **Who’s hiring?**, with **Individual** and **Company** as explicit choices. Keep **Passport or reference** optional. If it matches an existing worker, preserve the current choice to reuse that worker or confirm a separate identity.
- **Save placement** creates the record and opens it immediately. There is no mandatory review step. Staff can add employer details, approvals, visa dates, and travel information afterward. Unknown values stay blank.
- Keep **Fill from a photo** as a secondary link, not a choice staff must make before starting. The existing photo review and confirmation still apply. If a save fails, explain why and keep the form inputs.

### 3. Make each placement actionable

- Lead with the most urgent outstanding item: what happened, what staff should do, and when it’s due. Link directly to the relevant section. For example, **Visa expiry unknown → Enter expiry date** and **Departure time passed → Confirm flown or missed**. Never infer a flight outcome from a passed departure time.
- Keep three clearly labeled sections visible even when nothing is flagged: **Approvals and paperwork** for CV or interview, contract, and manual LMS updates; **Visa** for issue and expiry dates; and **Travel** for booking, rebooking, and confirmed outcomes. Keep identity details, notes, history, and cancel or reopen actions under **More details**.
- Replace the edit wizard with focused editors. `/cases/:caseId/edit` opens a section chooser; links with `?section=paperwork`, `?section=visa`, `?section=travel`, or `?section=details` open that section directly. Each editor saves only the changed fields through the existing validation and history logic, leaving unrelated details and bookings untouched.

### 4. Keep demo tools out of daily work

- Move time simulation and reset into a collapsed **Demo tools** section. Keep **Fictional data only** visible, clearly indicate when simulated time is active, and preserve reset confirmation.
- Replace spreadsheet shorthand such as **R-NAME** with plain labels such as **Recruiter**. Keep official LMS status values unchanged. Update the README walkthrough to start with finding and updating a placement.

### 5. Add the confirmed paperwork and travel workflow

- Record contract signing as approval, without changing the meaning of the existing receipt date. Staff can record receipt independently and copy only LMS ID and status.
- For individual placements, save fictional CV/video files in browser-local IndexedDB and record the video recipient and sent date. Company placements use interview date and outcome instead. No files are uploaded to a server or sent to recipients.
- Save the visa stamp and approval date separately from issue and expiry. Once visa approval and a departure date are recorded, show the countdown on the compact work list and placement. Alert at 5 days (Info), 4–2 days (Warning), and 1 day through departure day (Critical). Keep booking outcomes explicit.
- Provide separate fictional placements for each countdown day, a visa just stamped without a flight, a flight waiting for the visa stamp, and paperwork, interview, rebooking, and departure outcomes. Document where to find them in the README. Preserve existing stored placements unless the user chooses to reset.

## Verification

- Test that search, filters, and CSV export still work; urgent placements sort correctly; and marking a reminder as seen does not clear it from **Needs attention**.
- Test one-step creation for both employer types, duplicate-worker handling, failed saves, and reload. Verify that focused edits don’t change unrelated fields, rebooking preserves history, date-only tickets stay date-only, and departure still requires explicit confirmation.
- Run `npm test`, `npm run build`, `npm run test:e2e`, and `npm run test:production`. Check existing bookmarks, photo intake, keyboard navigation, and phone layouts down to 320 px.
- Ask two first-time users to find a worker, explain the next action, add a placement, and update a visa or flight without coaching. Fix any point where they get stuck before calling the simplification done.

## Boundaries

Keep existing records, URLs, and browser-local storage. The confirmed follow-up changes flight reminder thresholds, not visa expiry rules. No new backend, customer directory, or real personal data.
