// Uses the same isolated account fixture as tests/trail.browser.cjs.
const test = require('node:test');
const assert = require('node:assert/strict');
const {configure, signIn, users, blank} = require('./supabase-fixture.cjs');

test('stats count only daily quests and browse local months without saving', async t => {
  let chromium;
  try { ({chromium} = require('playwright')); }
  catch (error) {
    if (error.code !== 'MODULE_NOT_FOUND') throw error;
    return t.skip('Install Playwright to run the browser test.');
  }
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  t.after(() => browser.close());
  const context = await browser.newContext({timezoneId:'Asia/Colombo', viewport:{width:390,height:844}, isMobile:true, hasTouch:true});
  const state = await configure(context);
  const payload = blank();
  const plan = (done,total) => ({tasks:Array.from({length:total}, (_,i) => ({text:String(i), done:i < done}))});
  payload.locals['lifequest-user-hierarchy-v1'] = JSON.stringify({
    'day:2024-01-31':plan(0,2),
    'day:2024-02-01':plan(3,5),
    'day:2024-02-04':plan(1,1),
    'day:2024-02-05':plan(3,3),
    'day:2024-02-06':{done:true},
    'day:2024-02-29':plan(3,3),
    'day:2024-03-01':plan(1,2),
    'week:2024-02-01':plan(10,10)
  });
  const user_id = users[0].id;
  state.rows.set(user_id,{user_id,payload,updated_at:'2024-02-15T00:00:00Z'});
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.setFixedTime(new Date('2024-02-29T00:05:00+05:30'));
  await page.goto('https://quest.test/index.html');
  await signIn(page);
  await page.tap('#nav-stats');
  assert.equal(await page.locator('#stats-heatmap button').count(),29);
  assert.equal(await page.getAttribute('#stats-heatmap [aria-current=date]','data-date'),'2024-02-29');
  assert.equal(await page.getAttribute('#stats-heatmap [data-date="2024-02-06"]','data-level'),null);
  assert.equal(await page.getAttribute('#stats-heatmap [data-date="2024-02-29"]','data-level'),'4');
  assert.match(await page.textContent('#stats-summary'), /10 of 12.*83%/);
  assert.match(await page.textContent('#stats-best'), /5 Feb.*3 completed/);
  assert.deepEqual(await page.locator('#stats-week b').allTextContents(),['4/6','3/3','–','–','3/3']);
  assert.deepEqual((await page.locator('#stats-year b').allTextContents()).slice(0,4),['0','83','50','–']);
  await page.tap('#stats-year [data-month="2"]');
  assert.equal(await page.inputValue('#stats-month'),'2024-03');
  await page.tap('#stats-prev');
  assert.equal(await page.inputValue('#stats-month'),'2024-02');
  await page.fill('#stats-month','1900-01');
  assert.ok(await page.isDisabled('#stats-prev'));
  assert.match(await page.textContent('#stats-best'),/No completed/);
  await page.fill('#stats-month','2200-12');
  assert.ok(await page.isDisabled('#stats-next'));
  await page.fill('#stats-month','2024-01');
  await page.tap('#stats-heatmap [data-date="2024-01-31"]');
  assert.ok(await page.isHidden('#stats-dialog'));
  assert.equal(await page.textContent('#period-date'),'31 Jan 2024');
  await page.tap('#nav-stats');
  assert.equal(await page.inputValue('#stats-month'),'2024-01');
  assert.equal(await page.getAttribute('#stats-heatmap [data-date="2024-01-31"]','data-level'),'0');
  await page.click('#stats-close');
  assert.ok(!state.requests.some(r => r.endpoint.startsWith('/rest/') && r.method !== 'GET'));
  assert.deepEqual(errors,[]);
});
