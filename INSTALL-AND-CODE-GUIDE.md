# Life Quest — Maps, photos and cloud backup

## Plan your day

- **Today** opens the editor for the current local date, including from the week and day maps. If the current year is missing, Life Quest adds it to the roadmap.
- Drag, swipe or scroll along the trail. A crown marks a year, a sunrise marks a month, a summit marks a week and a compass marks a day. Completed stops show a check mark.
- **World view** shows the years on your roadmap. With just one year, it shows the twelve months. Tap a year and choose **Explore months** to zoom out to that year. **Find me** returns to the selected stop.
- **Theme** below the roadmap switches all four maps between **Battlefield** and **Forest**. Battlefield is the default. Turn off **Rain, smoke and embers** to keep the image still. The map also honors the device's reduced motion setting.
- Use **⋮** beside a year for **Edit** or **Delete**. Confirming deletion removes that year's plans and their local photos. The separate Daily Review journal keeps its entries.
- Tap a map stop and choose **Edit**. Years, months, weeks and days share one editor. Changes save in the browser. Expand **More options** for Google Calendar.
- Add quests and check them off as you finish. Open **Details** for a description and photos. Earlier extra milestones appear as quests with their original photos.
- The percentage counts completed quests out of all quests added to the roadmap. A marker's quest count includes the plans beneath it. Empty calendar periods add nothing to the total. Independently completed years, months, weeks and days appear below it.
- **Daily Review** opens on today's date from the roadmap or the selected date from a day plan. Write a **Quick review** or expand **Detailed review**. Quick edits keep the other three answers intact.

## Add and view photos

1. Select **Sign in** or use **Sign in for photos** inside a vision.
2. Tap a year, month, week or day on the map. The camera beside a week or day also opens that stop’s gallery.
3. Choose **Add photos** and select one or more pictures. Each stop holds up to 10 photos. New uploads are saved as JPEG images with a maximum long edge of 1800 pixels.
4. Use the arrows beside the date to change stops. The arrows below the picture change photos within the current stop. **Delete photo** removes the displayed picture after confirmation.

Choose **Explore weeks** from a month or **Explore days** from a week. Selecting a week in the list takes you directly to its days. The pencil opens the plan editor. **Month photos** opens the monthly gallery.

## Run the app

Keep the project files together, including `assets/battlefield-trail.png` and `assets/mission-trail.png`. Serve the folder with a static web server or use the existing hosted site. No build step is required. Use the same browser profile and URL to keep access to local data.

Keep the script order in `index.html`. The cloud scripts initialize authentication. `milestone-model.js` normalizes quests and counts completed work. `map-theme.js` sets the scenery and lighting before `trail.js` draws the corresponding route at all four levels. `app.js` supplies the roadmap, local plans and photo storage. `dream-gallery.js` handles the shared viewer and `viewer-layout.js` runs the shared editor. `roadmap-manager.js`, `month-visions.js` and `hierarchy.js` connect the map controls.

Planning works locally. Photo controls require a signed-in session. Signing out hides photos and leaves browser copies in place. Use **Save to Cloud** to back up changes.

## Check the app locally

Run `node --test tests/planner.test.cjs` for the planner tests. With Playwright and Chromium installed, run `node --test tests/trail.browser.cjs` to check map navigation and saved progress in a temporary browser profile. Set `CHROMIUM_PATH` to use a specific Chromium executable.

## Cloud setup for sign-in and backups

1. Create a Supabase project at https://supabase.com/dashboard.
2. Open Supabase **SQL Editor** and execute **supabase-setup.sql once**. This creates a single per-user snapshot table, enables Row Level Security (RLS), and creates a private photo bucket with access limited to each signed-in user.
3. Find your project URL and the **publishable key** in Supabase API settings. In `cloud-config.js`, replace the placeholders:

```js
window.LIFEQUEST_CLOUD_CONFIG = {
  url: 'https://YOUR-PROJECT.supabase.co',
  publishableKey: 'YOUR-PUBLISHABLE-KEY'
};
```

Never put a Supabase secret key, `service_role` key, or database password in HTML/JS.

4. Open Life Quest and click **Sign in**. Create an account if needed, confirm your email if prompted, and sign in. Open **Cloud** to save or restore your data.
5. Synchronization is **manual in this version**. Save after changing data; restore on the other device **before editing there** to avoid overwriting newer work. The Restore action is destructive to the local browser's current data, with a confirmation prompt.
6. Use VS Code Live Server (or a hosted HTTPS page) for reliable cloud usage. **`file:///...` and `http://localhost:5500` are different storage origins:** data saved under one will not be visible under the other. Cloud backup (from the original origin) or exporting browser data is necessary when changing origins.
7. Large images may exceed your Supabase project's individual upload/bucket limits. The cloud UI reports errors rather than claiming a backup succeeded.

## Photo storage

The shared viewer reads the original single photos and the newer galleries. No migration is required.

| Stop | IndexedDB database and store | Gallery key prefix |
| --- | --- | --- |
| Year | `lifequest-hierarchy-photos-v1` / `photos` | `year-gallery:YYYY:` |
| Month | `lifequest-month-vision-images` / `images` | `gallery:YYYY_M:` (January is 0) |
| Week | `lifequest-hierarchy-photos-v1` / `photos` | `gallery:week:YYYY-MM-NN:` |
| Day | `lifequest-hierarchy-photos-v1` / `photos` | `gallery:day:YYYY-MM-DD:` |
| Quest | `lifequest-hierarchy-photos-v1` / `photos` | `gallery:goal:ID:` |

The weekly number is the calendar row within the selected month. Cloud backup includes the existing IndexedDB stores and Life Quest data in localStorage.
