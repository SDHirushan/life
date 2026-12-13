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
  const page = await browser.newPage({viewport:{width:1400, height:890}, hasTouch:true, isMobile:true});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  // Keep all plans in a temporary browser profile and all requests local.
  await page.route(/^https?:/, route => route.abort());
  await page.clock.setFixedTime(new Date(2026, 0, 15, 12));
  await page.goto(pathToFileURL(path.join(__dirname, '..', 'index.html')).href);
  return page;
}

test('the shared trail preserves the year, month and quest progress across levels', async t => {
  const page = await openPlanner(t);
  const stops = page.locator('#map .hq-marker');
  const months = page.locator('#map [data-kind=month]');
  const current = page.locator('#map [aria-current=true]');
  const calendarStop = page.locator('#hq-canvas [aria-current=true]');

  async function createYear(year) {
    await page.click('#add-year');
    await page.fill('#roadmap-year-number', String(year));
    await page.click('#roadmap-year-form [type=submit]');
  }

  assert.ok(await page.isVisible('#empty-roadmap'));
  await createYear(2027);
  assert.equal(await months.count(), 12);
  await createYear(2026);
  assert.equal(await stops.count(), 26);
  await page.click('#overview');
  assert.equal(await stops.count(), 2);
  await stops.first().click();
  assert.equal(await page.textContent('#dream-year'), '2026');
  await page.click('#dream-explore');
  assert.equal(await months.count(), 12);
  await page.setViewportSize({width:390, height:844});
  // Check the end stops too. A marker can exist but be clipped or faded out.
  await page.waitForFunction(() => {
    const map = document.getElementById('map');
    const bounds = map.getBoundingClientRect();
    return [...map.querySelectorAll('.hq-marker')].every(button => {
      const box = button.getBoundingClientRect();
      return box.top >= bounds.top && box.bottom <= bounds.bottom &&
        box.left >= bounds.left && box.right <= bounds.right && button.style.opacity === '1';
    });
  });

  await months.nth(1).tap();
  assert.equal(await page.textContent('#dream-year'), 'February 2026');
  await page.click('#dream-explore');
  assert.ok(await page.isVisible('#hq-canvas .battle-weather'));
  await calendarStop.tap();
  await page.click('#dream-explore');
  // February 2026 starts on Sunday, so its first calendar row has one day.
  assert.equal(await page.locator('#hq-canvas .hq-marker').count(), 1);
  assert.ok(await page.isHidden('#hq-overview'));
  await calendarStop.tap();
  assert.equal(await page.textContent('#dream-year'), '1 February 2026');
  await page.click('#dream-edit');
  await page.fill('#hq-new-task', 'Practice');
  await page.click('#hq-add-task');
  await page.check('.hq-task input[type=checkbox]');
  await page.click('#hq-editor-close');
  await page.click('#hq-back');
  await page.click('#hq-exit');
  assert.match(await current.getAttribute('aria-label'), /February, 2026, 1 of 1 quest/);
  assert.equal(await page.textContent('#percent'), '100%');
  await page.reload();
  assert.match(await current.getAttribute('aria-label'), /Year 2026, 12 months, 1 of 1 quest/);
  assert.match(await months.nth(1).getAttribute('aria-label'), /1 of 1 quest/);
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
  await page.click('#dream-close');
  const road = await pathData();
  const stop = await selected();
  assert.match(await background(), /battlefield-trail\.png/);
  assert.ok(await page.isVisible('#map .battle-weather'));

  await page.click('#map-theme-open');
  await page.check('[name=scenery][value=forest]');
  assert.notEqual(await pathData(), road);
  assert.match(await background(), /mission-trail\.png/);
  assert.equal(await selected(), stop);
  assert.ok(await page.isHidden('.battle-weather'));
  await page.reload();
  assert.match(await background(), /mission-trail\.png/);

  await page.click('#map-theme-open');
  await page.check('[name=scenery][value=battlefield]');
  assert.equal(await pathData(), road);
  await page.uncheck('#map-effects');
  await page.reload();
  assert.ok(await page.isHidden('.battle-weather'));
  await page.click('#map-theme-open');
  await page.check('#map-effects');
  await page.click('#map-theme .close');
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForSelector('.battle-weather', {state:'hidden'});
  assert.ok(await page.isDisabled('#map-effects'));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForSelector('.battle-weather', {state:'visible'});
});
