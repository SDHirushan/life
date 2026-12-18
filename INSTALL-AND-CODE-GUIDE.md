# Life Quest — Maps and private accounts

## Sign in

Sign in with your email and password. Choose **Create account** if you are new and follow the email confirmation link if prompted. **Forgot password?** sends a link to choose a new password. On a shared device, use **Menu → Account → Sign out** before leaving.

Life Quest loads the account's existing Supabase snapshot after verifying the session. A new account starts with an empty roadmap. A network or verification failure keeps the planner locked. Use **Try again** to reconnect.

Changes save automatically. **Menu → Account** shows the signed-in email and save status. If saving fails, keep the tab open, reconnect and choose **Save now**. If a different device has saved a newer version, copy any edits you need before you choose **Reload saved version**. Closing the tab can lose unsaved edits.

Older versions stored unassigned plans and photos directly in the browser. Life Quest leaves those files untouched. It cannot determine their owner, so it never imports them into a signed-in account. If you need to recover older work that was never backed up, preserve the original browser profile until ownership can be established.

## Plan your day

The map starts at today's stop. Your browser's local date determines which mission appears. The top bar shows today's next unfinished quest and the number completed. Simply loading the map leaves your saved years unchanged.

- **Today** opens the Daily Mission. Set a mission name, add quests or tap **Complete**. Opening a day or week plan adds its year if missing.
- Tick or untick quests on the day map. Use **+ Add quest** in the checklist to add another. High priority appears first, followed by Medium and Low. Existing quests default to Medium. The editor preserves the order you added them in.
- **+ Add** offers **Quest**, **Mission** and **Year**. Check the date before adding a task or setting that day's mission. **Year** creates a year from 1900 through 2200 with all twelve months.
- Choose **Year**, **Month**, **Week** or **Day** above the map. The arrows move one period at a time. Tap the date to jump directly to a day. The Week switch shows Monday through Sunday across month boundaries. Weekly mission records still belong to their month. Use **Home** on mobile or the Life Quest logo on desktop to return to today.
- Choose **Day counter**, set a date and optionally add a label. The counter shows days left, zero on the date itself or days since. It follows your local calendar even while browsing other dates. Tap the counter to edit or remove it. It saves to your account.
- **Stats** shows the selected month's heatmap and weekly totals, plus monthly completion rates for the year. Only quests assigned to individual dates count. The best day has the most completed quests, with ties decided by completion rate and then earliest date. Tap a month to inspect it or a date to jump to its map.
- **Menu** opens the sidebar. Choose **This week** for nearby days, open the parent month or week map, or select a saved year. Use **⋮** beside a year for **Edit** or **Delete**. Confirming deletion removes that year's plans and photos. The Daily Review journal keeps its entries.
- Drag, swipe or scroll along the trail. A crown marks a year, a sunrise marks a month, a summit marks a week and a compass marks a day. The Viking travels with the selected stop where space allows. Completed missions show a flag and check mark. Device reduced motion settings stop the Viking animation.
- Tap a stop to open its plan. Choose **Explore months** from a year, **Explore weeks** from a month or **Explore days** from a week. Expand **More options** for objectives, descriptions, notes, photos and Google Calendar.
- On the year map, **Menu → World view** shows all saved years, or all twelve months if you have one year. **Find me** returns to the selected stop.
- **Menu → Theme** switches all four maps between **Battlefield** and **Forest**. Battlefield is the default. Turn off **Rain, smoke and embers** to keep the image still. The map also honors the device's reduced motion setting. The menu includes the day and night switch.
- Add quests and check them off as you finish. Open **Details** for a description and photos. Earlier extra milestones appear as quests with their original photos.
- The percentage in **Menu** counts completed quests out of all quests added to the roadmap. A marker's quest count includes the plans beneath it. Empty calendar periods add nothing to the total. Independently completed years, months, weeks and days appear below it.
- **Review** beside the map opens the selected date. **Daily Review** in Menu opens today. Write a **Quick review** or expand **Detailed review**. Quick edits keep the other three answers intact.

## Add and view photos

1. Sign in to the account that owns the photos.
2. Tap the camera beside a year, month, week or day. You can also use **More options → Photos** inside a plan.
3. Choose **Add photos** and select one or more pictures. Each stop holds up to 10 photos. New uploads are saved as JPEG images with a maximum long edge of 1800 pixels.
4. Use the arrows beside the date to change stops. The arrows below the picture change photos within the current stop. **Delete photo** removes the displayed picture after confirmation.

## Run the app

Serve this directory over HTTPS or on localhost. Keep the files together, including the two map images and the Supabase browser SDK under `vendor/`. The app needs network access to Supabase. No build step is required.

The bundled Supabase SDK is the unmodified `dist/umd/supabase.js` from `@supabase/supabase-js@2.120.0` under its accompanying MIT license. The SDK persists the authentication session. The planner keeps private working data in memory. After [Supabase verifies the user](https://supabase.com/docs/reference/javascript/auth-getuser), `cloud-sync.js` loads the account through `account-data.js` and starts the scripts in `#planner-scripts` in order. A session change discards the page's private state.

## Check the app locally

Run `node --test tests/planner.test.cjs`. With Playwright and Chromium installed, run `node --test tests/trail.browser.cjs tests/stats.test.cjs`. Set `CHROMIUM_PATH` to use a specific Chromium executable. The browser suite uses the bundled SDK with an isolated HTTP fixture for Auth, PostgREST and Storage. Tests never sign in to production.

## Configure a new Supabase project

1. Enable email sign-in and configure the Site URL and [allowed redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) for your deployment and any local testing origins.
2. Run `supabase-setup.sql` once in the SQL editor for a new project. Existing installations with the owner policies and private bucket can keep the same schema.
3. Set the project URL and publishable key in `cloud-config.js`. Keep service-role keys, secret keys and database passwords out of the web app.
4. Verify [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security) on `public.lifequest_snapshots`. Only authenticated users can read, create or update their own row. The app also filters reads and updates by the verified ID. Updates must match the previously loaded `updated_at` value.
5. Verify the `lifequest-photos` bucket is private. The [Storage policies](https://supabase.com/docs/guides/storage/security/access-control) must restrict all four object operations to the user's UUID as the first folder. Check for other permissive policies when sharing a Supabase project.

## Photo storage

Photos load on demand from Supabase Storage. New images use a random path within the owner’s folder. Existing v1 snapshots retain these logical gallery keys.

| Stop | Legacy gallery namespace | Gallery key prefix |
| --- | --- | --- |
| Year | `lifequest-hierarchy-photos-v1` / `photos` | `year-gallery:YYYY:` |
| Month | `lifequest-month-vision-images` / `images` | `gallery:YYYY_M:` (January is 0) |
| Week | `lifequest-hierarchy-photos-v1` / `photos` | `gallery:week:YYYY-MM-NN:` |
| Day | `lifequest-hierarchy-photos-v1` / `photos` | `gallery:day:YYYY-MM-DD:` |
| Quest | `lifequest-hierarchy-photos-v1` / `photos` | `gallery:goal:ID:` |

The weekly number is the calendar row within the selected month. The app removes storage objects only after the snapshot update succeeds.
