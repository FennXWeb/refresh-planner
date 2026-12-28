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

## How progress works

- Task completion includes all tasks.
- An aisle counts as complete after it has assigned work and every assignment there is complete. All configured aisles count toward the total. Store-wide tasks do not change aisle progress.
- On-time rate measures completed, dated tasks finished on or before the due date. Open and undated tasks are excluded.
- The countdown uses calendar days until the latest due date in the plan, including completed tasks. Dates use the device's local timezone.

## Local data

The hosted app downloads static files from GitHub Pages. Like any hosting provider, the host receives requests for those files. The app does not send entered information, attachments or backups to a server. There is no analytics, sync or remote font service. The production content security policy blocks outbound fetch connections and form submissions.

Work is stored in IndexedDB in the current browser profile and site origin. It is separate from other devices and profiles. It is not an encrypted vault. Other pages on the same origin, people with access to that profile, and privileged browser extensions may have access. Browser data can be lost through private browsing, clearing site data or storage eviction.

Use **Local only** or the plan menu to export a local backup. Backups are unencrypted JSON files that include photos. Choose an approved local destination without cloud sync. Restoring creates a separate plan and leaves existing plans intact. Printed copies, exported files and PDFs remain outside the app's control. Deleting a plan removes its data from the app, including its associated photos.

## Development

Use Node.js 24 and npm. Run `npm ci`, then `npm run dev` for local development. Use synthetic examples for testing. Run `npm test` for model tests and `npm run build` for type checking and a production build. Use `npm run preview` to test the production policy. The development server uses a separate live-reload connection.

Source lives on `main`. GitHub Pages serves the root of `gh-pages`, which contains only the contents of the generated `dist` directory. Deploy a new build by replacing the static files in that branch with the latest build output. Never commit backups, screenshots, store details or test files containing real data. Third-party license notices are included with the site.
