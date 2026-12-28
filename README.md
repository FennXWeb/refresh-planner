# Refresh

[Open the planner](https://fennxweb.github.io/refresh-planner/)

An independent, browser-based tool for planning Walmart refresh work. It is not affiliated with or endorsed by Walmart. The app does not establish approval under any employer's data policies. Use only information, devices, storage locations and printers you are authorized to use.

## Getting started

1. Open **Sample plan** to try the editable example or create a blank plan. Each plan has separate aisles, tasks and photos.
2. In **Locations**, create a letter zone or a specialty zone for a backroom, sales floor or service area. Assign a unique letter code. To create several aisles, enter a range such as `1–12, 15`. Set **Features per aisle** and choose the exact **Feature numbers**. For just `L1-200`, set the count to `1` and select `200`. Numbers can skip ahead, such as `200` and `500`. Use the pencil beside an existing aisle to adjust it individually. Sections run from 1 to 99 and features from 100 to 9900 in hundreds.
3. Choose **New task**. Enter instructions, a priority, a task type, an assignee and a due date as needed. Add photos from your device. The browser creates local JPEG copies up to 1,800 pixels on the long side.
4. Choose locations. **All basic aisles** excludes specialty zones. Use **Add matches** to combine filtered groups, or expand individual aisles for specific sections and features. Leave a task store-wide if it has no specific aisle.
5. Open a task to check off individual aisles, edit the task, see attachments or finish the entire task. **Tasks** supports searching, sorting and combining filters.
6. Use **Printouts** to select tasks and preview signature boxes for the associate and manager. Photos are optional. Print or save a PDF using the browser's print dialog.

## Walk a zone

Open **Tour** and choose a zone, or open a zone in **Locations** and choose **Tour this zone**. Type next to any section or feature. Notes save automatically in this browser. The clipboard button opens a task with the location and note filled in for review.

**Next aisle** marks the current aisle as walked and takes you to the next unvisited one. **Previous** and **Jump to aisle** let you revisit a location without marking anything complete. Each zone shows its own percentage of aisles walked. **All zones** counts walked aisles across the whole plan. These percentages are separate from task completion.

To stop for the day, tap the section or feature where you want to continue, then choose **Save & exit**. Wait for the save confirmation before closing the app. This saves your place without marking the current aisle complete. If you have finished that aisle, choose **Next aisle** before saving.

On the same device and browser, open the plan and tap **Resume** on the overview to return to your most recent unfinished tour. The bookmarked field is highlighted. You can also go to **Tour** to pick a different zone. Each zone remembers its own progress, even across days. JSON plan backups include these bookmarks.

**Finish tour** shows a summary. Walking a zone again resets the visited count and keeps the notes.

Use **All notes** to search the plan or **Review notes** to see one zone. Open a note to edit it, or clear its text to remove it. If you renumber an aisle, the notes move with it.

## Import and export

Open **Data** (the two arrows on a phone) or **Import / export data** in the plan menu.

- **Current plan** or **All plans** downloads a JSON backup with tasks, locations, photos, notes and walkthrough progress. To restore, select **Import**, choose the file, review the preview and confirm. Each imported plan is a separate copy. Earlier single-plan backups are supported.
- **Tour notes** downloads a CSV for one zone or the entire active plan. Select **Include empty sections and features** for a fillable sheet. Keep the two column names `Location` and `Note`. Use exact labels such as `L1-2` and `L1-200`, one per row.
- To import a CSV, open the plan with the matching aisles and select **Import**. Review the changes first. Empty or unchanged notes are skipped. Existing text is protected unless you explicitly choose to replace it. Duplicate or unknown locations must be corrected before import. CSV files contain notes only.

## How progress works

- Task completion includes all tasks.
- An aisle counts as complete after it has assigned work and every assignment there is complete. All configured aisles count toward the total. Store-wide tasks do not change aisle progress.
- On-time rate measures completed, dated tasks finished on or before the due date. Open and undated tasks are excluded.
- The countdown uses calendar days until the latest due date in the plan, including completed tasks. Dates use the device's local timezone.

## Opening from the iPhone Home Screen

Open the planner in Safari and choose **Share → Add to Home Screen**. If you already use the Home Screen app, keep it installed. After saving your work, close the old version from the app switcher and reopen it online once to get the automatic updater.

The planner checks for a new release when opened, brought back to the foreground or reconnected. After the first successful check it can reopen from its local copy while offline, as long as the browser retains the app files. It checks the new files before switching versions. Open forms, active note entry, pending saves and print selections delay the switch until you finish. An update returns you to the overview of your current plan.

Tap the shield (**Local only**) to see the release date or choose **Check for updates**. A ready update takes effect after you close the panel and finish any pending work. Clearing website data can erase your plans. Keep local backups using **Data**.

## Local data

GitHub Pages serves the app files. The update worker requests a public version file and static app files from this site's planner directory. Its checks use a timestamp and release number. They do not read or transmit planner data. The production page blocks outbound fetch connections and form submissions. There is no analytics, sync or remote font service.

Work is stored in IndexedDB in the current browser profile and site origin. It is separate from other devices and profiles. It is not an encrypted vault. Other pages on the same origin, people with access to that profile, and privileged browser extensions may have access. Browser data can be lost through private browsing, clearing site data or storage eviction.

Exports are unencrypted. Choose an approved local destination without cloud sync. Printed copies, exported files and PDFs remain outside the app's control. Deleting a plan removes its data from the app, including its associated photos.

## Development

Use Node.js 24 and npm. Run `npm ci`, then `npm run dev` for local development. Use synthetic examples for testing. Run `npm test` for model tests and `npm run build` for type checking and a production build. Use `npm run preview` to test the production policy. The development server uses a separate live-reload connection.

Source lives on `main`. GitHub Pages serves the root of `gh-pages`. Use `npm run build` for every release, including rollbacks. The postbuild script stamps the new release time and writes `dist/release.json` with file checksums. Publish the complete contents of `dist` together, including `.nojekyll` and `sw.js`. Keep the preceding build's hashed assets available for older cached pages. Never commit backups, screenshots, store details or test files containing real data. Third-party license notices are included with the site.
