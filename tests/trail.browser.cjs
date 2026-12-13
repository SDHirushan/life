// Optional browser regression test. Run with node --test tests/trail.browser.cjs
// in an environment with Playwright and Chromium installed.
const test = require('node:test');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const {chromium} = require('playwright');

async function openPlanner(t) {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width:1400, height:890}, hasTouch:true, isMobile:true, timezoneId:'Asia/Colombo'});
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  // Keep all plans in a temporary browser profile and all requests local.
  await page.route(/^https?:/, route => route.abort());
  await page.clock.setFixedTime(new Date('2026-01-15T12:00:00+05:30'));
  await page.goto(pathToFileURL(path.join(__dirname, '..', 'index.html')).href);
  return page;
}

async function menuAction(page, selector) {
  await page.click('#menu-open');
  await page.click(selector);
  assert.ok(await page.isHidden('#menu'));
}

async function createYear(page, year) {
  await page.click('#add-year');
  await page.fill('#roadmap-year-number', String(year));
  await page.click('#roadmap-year-form [type=submit]');
}

test('launch previews today without creating plans and the daily checklist survives reload', async t => {
  const page = await openPlanner(t);
  const today = page.locator('#hq-canvas .hq-marker');
  assert.deepEqual(await page.locator('header button').allTextContents(), ['Today', '+ Add', '☰ Menu']);
  assert.ok(await page.isHidden('#menu'));
  assert.equal(await today.count(), 1);
  assert.match(await today.getAttribute('aria-label'), /Thursday, 15 Jan, Today/);
  for (const [width, height] of [[1400,890], [390,844], [320,568], [844,390]]) {
    await page.setViewportSize({width, height});
    await page.waitForFunction(() => {
      const map = document.querySelector('#hq-canvas').getBoundingClientRect();
      const dial = document.querySelector('#hq-canvas .hq-dial').getBoundingClientRect();
      return Math.abs(dial.y + dial.height / 2 - map.y - map.height / 2) < 2;
    });
    const map = await page.locator('#hq-canvas').boundingBox();
    assert.equal(map.width, width);
    assert.ok(map.height >= height * .87);
    assert.equal(await page.evaluate(() => document.body.scrollWidth), width);
    assert.ok(await page.isVisible('#hq-canvas .hq-camera'));
  }
  assert.equal(await page.evaluate(() => localStorage.getItem('lifequest-user-roadmap-v1')), null);
  assert.equal(await page.evaluate(() => localStorage.getItem('lifequest-user-hierarchy-v1')), null);
  await page.setViewportSize({width:390,height:844});
  await page.tap('#today');
  assert.equal(await page.textContent('#hq-level'), 'Daily Mission');
  assert.equal(await page.textContent('#hq-heading'), '15 January 2026');
  assert.equal(await page.locator('.chapter-row').count(), 1);
  for (const id of ['hq-desc','hq-notes','hq-journal','hq-calendar','hq-photo-view','hq-advance']) {
    assert.ok(await page.isHidden('#' + id));
  }
  await page.fill('#hq-title', 'Morning routine');
  for (const task of ['Walk', 'Read']) {
    await page.fill('#hq-new-task', task);
    await page.click('#hq-add-task');
  }
  await page.check('[aria-label="Complete Walk"]');
  assert.equal(await page.textContent('#quest-count'), '1 of 2 complete');
  assert.equal(await page.textContent('#daily-name'), 'Read');
  assert.equal(await page.textContent('#daily-count'), '1/2');
  assert.equal(await page.locator('#daily-bar').evaluate(bar => bar.style.width), '50%');
  await page.click('#plan-more summary');
  await page.fill('#hq-notes', 'Before breakfast');
  assert.match(await page.getAttribute('#hq-calendar', 'href'), /day\/2026\/1\/15$/);
  await page.click('#hq-journal');
  assert.equal(await page.inputValue('#review-date'), '2026-01-15');
  await page.click('#review-close');
  await page.click('#hq-done');
  assert.equal(await page.textContent('#quest-count'), '1 of 2 complete');
  await page.click('#hq-editor-close');
  await page.reload();
  assert.match(await today.getAttribute('aria-label'), /Morning routine, 15 Jan, Today, Completed/);
  assert.equal(await page.textContent('#daily-count'), '✓ 1/2');
  await today.tap();
  assert.equal(await page.inputValue('#hq-title'), 'Morning routine');
  assert.ok(await page.isHidden('#hq-notes'));
  assert.equal(await page.inputValue('#hq-notes'), 'Before breakfast');
  assert.ok(await page.isChecked('[aria-label="Complete Walk"]'));
  await page.click('#hq-done');
  await page.click('#hq-editor-close');
  await menuAction(page, '#hq-crumbs button:has-text("This week")');
  assert.equal(await today.count(), 7);
  await page.click('#today');
  assert.equal(await page.locator('.chapter-row').count(), 1);
  assert.equal(await page.locator('.hq-task').count(), 2);
});

test('legacy years import without taking focus and the home map follows local midnight', async t => {
  const page = await openPlanner(t);
  await page.evaluate(() => {
    localStorage.removeItem('lifequest-user-roadmap-migrated-v1');
    localStorage.setItem('lifequest-custom-milestones-v1', JSON.stringify([
      {year:2024, name:'First year', id:'first'},
      {year:2025, name:'Second year', id:'second'}
    ]));
  });
  await page.clock.setFixedTime(new Date('2026-12-31T23:59:00+05:30'));
  await page.reload();
  await page.waitForFunction(() => localStorage.getItem('lifequest-user-roadmap-migrated-v1') === 'true');
  assert.deepEqual(await page.locator('.chapter small').allTextContents(), ['2024','2025']);
  const current = page.locator('#hq-canvas [aria-current=true]');
  assert.match(await current.getAttribute('aria-label'), /31 Dec, Today/);
  await page.clock.setFixedTime(new Date('2027-01-01T00:01:00+05:30'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  assert.match(await current.getAttribute('aria-label'), /01 Jan, Today/);
  assert.equal(await page.locator('.chapter').count(), 2);
  await page.click('#today');
  assert.equal(await page.textContent('#hq-heading'), '1 January 2027');
  assert.deepEqual(await page.locator('.chapter small').allTextContents(), ['2024','2025','2027']);
});

test('the shared trail preserves the year, month and quest progress across levels', async t => {
  const page = await openPlanner(t);
  const stops = page.locator('#map .hq-marker');
  const months = page.locator('#map [data-kind=month]');
  const current = page.locator('#map [aria-current=true]');
  const calendarStop = page.locator('#hq-canvas [aria-current=true]');

  await createYear(page, 2027);
  assert.equal(await months.count(), 12);
  await createYear(page, 2026);
  assert.equal(await stops.count(), 26);
  await menuAction(page, '#overview');
  assert.equal(await stops.count(), 2);
  await stops.first().click();
  assert.equal(await page.textContent('#hq-heading'), '2026');
  await page.click('#hq-advance');
  assert.equal(await months.count(), 12);
  await page.setViewportSize({width:390, height:844});
  // Check the end stops too. A marker can exist but be clipped or faded out.
  await page.waitForFunction(() => {
    const map = document.getElementById('map');
    const bounds = map.getBoundingClientRect();
    return [...map.querySelectorAll('.hq-marker')].every(button => {
      const box = button.getBoundingClientRect();
      return box.top >= bounds.top && box.bottom <= bounds.bottom &&
        box.left >= bounds.left && box.right <= bounds.right && button.parentElement.style.opacity === '1';
    });
  });

  await months.nth(1).tap();
  assert.equal(await page.textContent('#hq-heading'), 'February 2026');
  await page.click('#hq-advance');
  assert.ok(await page.isVisible('#hq-canvas .battle-weather'));
  await calendarStop.tap();
  assert.equal(await page.textContent('#hq-level'), 'week plan');
  await page.click('#hq-advance');
  // February 2026 starts on Sunday, so its first calendar row has one day.
  assert.equal(await page.locator('#hq-canvas .hq-marker').count(), 1);
  assert.ok(await page.isHidden('#hq-overview'));
  await calendarStop.tap();
  assert.equal(await page.textContent('#hq-heading'), '1 February 2026');
  await page.fill('#hq-new-task', 'Practice');
  await page.click('#hq-add-task');
  await page.check('.hq-task input[type=checkbox]');
  await page.click('#hq-editor-close');
  await menuAction(page, '#hq-crumbs button:has-text("February weeks")');
  assert.match(await calendarStop.getAttribute('aria-label'), /1 of 1 quest/);
  await menuAction(page, '#hq-crumbs button:has-text("2026 months")');
  assert.match(await current.getAttribute('aria-label'), /February, 2026, 1 of 1 quest/);
  assert.equal(await page.textContent('#percent'), '100%');
  await page.reload();
  assert.match(await calendarStop.getAttribute('aria-label'), /15 Jan, Today/);
  assert.equal(await page.textContent('#daily-count'), '0 quests');
  await menuAction(page, '#chapters .chapter.active');
  assert.match(await current.getAttribute('aria-label'), /Year 2026, 12 months, 1 of 1 quest/);
  assert.match(await months.nth(1).getAttribute('aria-label'), /1 of 1 quest/);
});

test('camera buttons open separate galleries and signed-out photos stay private', async t => {
  const page = await openPlanner(t);
  await page.setViewportSize({width:390,height:844});
  async function camera(selector, level) {
    await page.locator(selector).first().tap();
    assert.equal(await page.textContent('#dream-label'), level + ' photos');
    assert.ok(await page.isHidden('#hq-editor-dialog'));
    assert.ok(await page.isHidden('#dream-photo'));
    assert.ok(await page.isVisible('#dream-sign-in'));
  }
  await camera('#hq-canvas .hq-camera', 'Day');
  await page.click('#dream-sign-in');
  assert.ok(await page.isVisible('#lifequest-cloud-dialog'));
  await page.click('#lqc-close');
  await page.click('#dream-close');
  assert.equal(await page.locator('#chapters button').count(), 0);
  await createYear(page, 2026);
  await camera('[data-kind=year] + .hq-camera', 'Year');
  await page.click('#dream-explore');
  await camera('[data-kind=month] + .hq-camera', 'Month');
  await page.click('#dream-next');
  assert.equal(await page.textContent('#dream-year'), 'February 2026');
  await page.click('#dream-explore');
  await camera('[data-kind=week] + .hq-camera', 'Week');
  await page.click('#dream-edit');
  assert.equal(await page.textContent('#hq-level'), 'week plan');
  await page.click('#plan-more summary');
  await page.click('#hq-photo-view');
  assert.equal(await page.textContent('#dream-label'), 'Week photos');
  await page.click('#dream-close');
  assert.ok(await page.isVisible('#hq-editor-dialog'));
});

test('the menu keeps settings and year management available on small screens', async t => {
  const page = await openPlanner(t);
  await page.setViewportSize({width:320,height:568});
  await page.click('#menu-open');
  for (const id of ['help','theme-toggle','map-theme-open','lifequest-cloud-open','review-open']) {
    assert.ok(await page.isVisible('#menu #' + id));
  }
  await page.keyboard.press('Escape');
  assert.ok(await page.isHidden('#menu'));
  await menuAction(page, '#theme-toggle');
  assert.ok(await page.locator('html.night-mode').count());
  await menuAction(page, '#help');
  await page.click('#close-help');
  await menuAction(page, '#lifequest-cloud-open');
  await page.click('#lqc-close');
  await createYear(page, 2030);
  await createYear(page, 2020);
  await createYear(page, 2020);
  assert.match(await page.textContent('#roadmap-year-error'), /already/);
  await page.click('#roadmap-year-close');
  await page.click('#menu-open');
  assert.deepEqual(await page.locator('.chapter small').allTextContents(), ['2020','2030']);
  await page.click('[aria-label="Options for 2030"]');
  await page.click('#year-edit');
  await page.fill('#hq-title','Later');
  await page.click('#hq-editor-close');
  await page.click('#menu-open');
  await page.waitForSelector('.chapter:has-text("Later")');
  await page.click('[aria-label="Options for 2020"]');
  page.once('dialog', dialog => dialog.accept());
  await page.click('#year-delete');
  assert.deepEqual(await page.locator('.chapter small').allTextContents(), ['2030']);
  await page.reload();
  assert.ok(await page.locator('html.night-mode').count());
  assert.deepEqual(await page.locator('.chapter small').allTextContents(), ['2030']);
  assert.match(await page.getAttribute('#hq-canvas [aria-current=true]', 'aria-label'), /15 Jan, Today/);
});

test('map themes retain the selected stop, use matching routes and respect reduced motion', async t => {
  const page = await openPlanner(t);
  const pathData = () => page.getAttribute('#map .hq-route-light', 'd');
  const selected = () => page.getAttribute('#map [aria-current=true]', 'aria-label');
  const background = () => page.locator('#map .hq-landscape').evaluate(
    panel => getComputedStyle(panel, '::before').backgroundImage
  );
  await page.evaluate(() => window.LQRoadmap.addYear({year:2026}));
  await page.locator('#map [data-kind=month]').first().click();
  await page.click('#hq-editor-close');
  const road = await pathData();
  const stop = await selected();
  assert.match(await background(), /battlefield-trail\.png/);
  assert.ok(await page.isVisible('#map .battle-weather'));

  await menuAction(page, '#map-theme-open');
  await page.check('[name=scenery][value=forest]');
  assert.notEqual(await pathData(), road);
  assert.match(await background(), /mission-trail\.png/);
  assert.equal(await selected(), stop);
  assert.ok(await page.isHidden('.battle-weather'));
  await page.reload();
  await menuAction(page, '#chapters .chapter.active');
  assert.match(await background(), /mission-trail\.png/);

  await menuAction(page, '#map-theme-open');
  await page.check('[name=scenery][value=battlefield]');
  assert.equal(await pathData(), road);
  await page.uncheck('#map-effects');
  await page.reload();
  assert.ok(await page.isHidden('.battle-weather'));
  await menuAction(page, '#map-theme-open');
  await page.check('#map-effects');
  await page.click('#map-theme .close');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForSelector('.battle-weather', {state:'hidden'});
  assert.ok(await page.isDisabled('#map-effects'));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForSelector('.battle-weather', {state:'visible'});
});
