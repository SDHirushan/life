// Optional browser regression test. Run with node --test tests/trail.browser.cjs
// in an environment with Playwright and Chromium installed.
const test = require('node:test');
const assert = require('node:assert/strict');
const {configure,signIn,saved,users,blank,session} = require('./supabase-fixture.cjs');
const {chromium} = require('playwright');

async function openPlanner(t, login = true) {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  t.after(() => browser.close());
  const context = await browser.newContext({viewport:{width:1400, height:890}, hasTouch:true, isMobile:true, timezoneId:'Asia/Colombo'});
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  // Keep all plans in a temporary browser profile and all requests local.
  page.fixture = await configure(page.context());
  await page.clock.setFixedTime(new Date('2026-01-15T12:00:00+05:30'));
  await page.goto('https://quest.test/index.html');
  if (login) await signIn(page);
  return page;
}

async function reloadPlanner(page) {
  await saved(page);
  await page.reload();
  await page.waitForSelector('#today');
}

async function menuAction(page, selector) {
  await page.click('#menu-open');
  await page.click(selector);
  assert.ok(await page.isHidden('#menu'));
}

async function createYear(page, year) {
  await page.click('#add-open');
  await page.click('#add-year');
  await page.fill('#roadmap-year-number', String(year));
  await page.click('#roadmap-year-form [type=submit]');
}

async function signOut(page) {
  await menuAction(page, '#lifequest-cloud-open');
  await page.click('#lqc-signout');
  await page.waitForSelector('#auth-form');
}

test('private plans, reviews, preferences and gallery blobs follow only their verified account', async t => {
  const page = await openPlanner(t, false);
  const {rows,photos,requests} = page.fixture;
  await page.evaluate(() => {
    localStorage.setItem('lifequest-user-roadmap-v1', JSON.stringify({
      years:[{chapter:{year:2001,name:'Unassigned plan'},data:{tasks:[]}}]
    }));
    localStorage.setItem('lifequest-daily-reviews-v1','{"2026-01-15":{"review-wins":"Unassigned review"}}');
  });
  assert.equal(await page.evaluate(() => typeof window.LQEditor), 'undefined');
  assert.equal(await page.isVisible('#today'), false);
  assert.deepEqual(requests, []);
  await signIn(page);
  assert.equal(await page.locator('.chapter').count(),0);
  await page.click('#today');
  await page.fill('#hq-title','Private mission A');
  await page.fill('#hq-new-task','Private quest A');
  await page.click('#hq-add-task');
  await page.click('#plan-more summary');
  await page.fill('#hq-notes','Private notes A');
  await page.click('#hq-journal');
  assert.equal(await page.inputValue('#review-wins'),'');
  await page.fill('#review-wins','Private review A');
  await page.click('#review-close');
  await page.click('#hq-editor-close');
  await menuAction(page,'#theme-toggle');
  await page.click('#hq-canvas .hq-camera');
  await page.waitForSelector('#dream-add-photo:enabled');
  await page.setInputFiles('#dream-file',require('node:path').join(__dirname,'../work/previews/daily-menu.jpg'));
  await page.waitForFunction(() => document.getElementById('dream-photo').naturalWidth > 0);
  await page.click('#dream-close');
  await signOut(page);
  assert.equal(await page.isVisible('#today'),false);
  assert.equal(await page.evaluate(() => typeof window.LQAccount),'undefined');
  assert.equal(await page.evaluate(() => Object.values(localStorage).join('').includes('Private')),false);
  assert.equal(photos.size,1);
  assert.ok([...photos.keys()][0].startsWith(users[0].id + '/'));
  assert.doesNotMatch(JSON.stringify(rows.get(users[0].id)),/Unassigned/);

  const switchedAt = requests.length;
  await signIn(page,users[1]);
  assert.equal(await page.locator('.chapter').count(),0);
  assert.equal(await page.locator('html.night-mode').count(),0);
  assert.equal(await page.textContent('#daily-count'),'0 quests');
  assert.equal(await page.locator('#today-list li').count(),0);
  await page.click('#hq-canvas .hq-camera');
  await page.waitForSelector('#dream-add-photo:enabled');
  assert.ok(await page.isHidden('#dream-photo'));
  assert.ok(!requests.slice(switchedAt).some(r => r.endpoint.startsWith('/storage/')));
  await page.click('#dream-close');
  await page.click('#today');
  assert.equal(await page.inputValue('#hq-title'),'');
  assert.equal(await page.inputValue('#hq-notes'),'');
  await page.fill('#hq-title','Mission B');
  await page.click('#hq-editor-close');
  await menuAction(page, '#review-open');
  assert.equal(await page.inputValue('#review-wins'),'');
  await page.click('#review-close');
  await signOut(page);
  assert.doesNotMatch(JSON.stringify(rows.get(users[1].id)),/Private|Unassigned/);
  assert.doesNotMatch(JSON.stringify(rows.get(users[0].id)),/Mission B/);

  await signIn(page);
  assert.equal(await page.textContent('#daily-name'),'Private quest A');
  assert.equal(await page.textContent('#today-list .today-quest span'),'Private quest A');
  await menuAction(page, '#review-open');
  assert.equal(await page.inputValue('#review-wins'),'Private review A');
  await page.click('#review-close');
  await page.click('#hq-canvas .hq-camera');
  await page.waitForFunction(() => document.getElementById('dream-photo').naturalWidth > 0);
  page.once('dialog', dialog => dialog.accept());
  await page.click('#dream-delete-photo');
  await page.waitForSelector('#dream-add-photo:enabled');
  assert.equal(photos.size,0);
});

test('sign-out in a second tab hides the open editor and resets all private state', async t => {
  const page = await openPlanner(t);
  await page.click('#today');
  await page.fill('#hq-title','Tab one');
  await saved(page);
  const other = await page.context().newPage();
  other.setDefaultTimeout(6000);
  await other.goto(page.url());
  await other.waitForSelector('#today');
  await signOut(other);
  await page.waitForSelector('#auth-form');
  assert.ok(await page.isHidden('#hq-editor-dialog'));
  assert.equal(await page.inputValue('#hq-title'),'');
  assert.equal(await page.evaluate(() => typeof window.LQEditor),'undefined');
});

test('failed account verification and failed or unowned snapshots leave the app locked', async t => {
  const page = await openPlanner(t,false);
  const state = page.fixture;
  state.rejectUser = true;
  await page.fill('#lqc-email',users[0].email);
  await page.fill('#lqc-pass','example-password');
  await page.click('#lqc-signin');
  await page.waitForSelector('#auth-retry');
  assert.ok(!state.requests.some(r => r.endpoint.startsWith('/rest/')));
  assert.ok(await page.isHidden('#today'));
  state.rejectUser = false;
  state.failLoad = true;
  await page.reload();
  await page.waitForSelector('#auth-retry');
  assert.equal(await page.evaluate(() => typeof window.LQEditor),'undefined');
  state.failLoad = false;
  const user_id = users[0].id;
  const payload = blank();
  payload.photos.push({path:users[1].id + '/photos/private.jpg'});
  state.rows.set(user_id,{user_id, payload,updated_at:'2026-01-14T00:00:00.000Z'});
  await page.reload();
  await page.waitForSelector('#auth-retry');
  assert.ok(await page.isHidden('#today'));
  assert.ok(!state.requests.some(r => r.endpoint.startsWith('/storage/')));
  assert.ok(!state.requests.some(r => r.endpoint.startsWith('/rest/') && r.method !== 'GET'));
});

test('failed saves can retry and stale edits cannot overwrite another device', async t => {
  const page = await openPlanner(t);
  const state = page.fixture;
  state.failSave = true;
  await page.click('#today');
  await page.fill('#hq-title','First edit');
  await page.waitForSelector('#hq-save.save-error');
  assert.equal(state.rows.size,0);
  state.failSave = false;
  await saved(page);
  const row = state.rows.get(users[0].id);
  assert.match(JSON.stringify(row), /First edit/);
  row.updated_at = '2026-01-20T14:05:01.500Z';
  await page.fill('#hq-title','Stale edit');
  await page.waitForSelector('#hq-save.save-error');
  assert.match(await page.textContent('#hq-save'),/newer version/);
  assert.doesNotMatch(JSON.stringify(state.rows.get(users[0].id)),/Stale edit/);
});

test('signup and password recovery requests do not open a planner without a verified session', async t => {
  const page = await openPlanner(t,false);
  await page.click('#lqc-signup');
  await page.fill('#lqc-email',users[0].email);
  await page.fill('#lqc-pass','example-password');
  await page.click('#lqc-signin');
  await page.waitForSelector('#auth-status:has-text("confirmation link")');
  assert.equal(await page.inputValue('#lqc-pass'),'');
  await page.click('#lqc-forgot');
  await page.click('#lqc-signin');
  await page.waitForSelector('#auth-status:has-text("reset link")');
  assert.ok(await page.isHidden('#today'));
  assert.ok(!page.fixture.requests.some(r => r.endpoint.startsWith('/rest/')));
});

test('a password recovery link opens the password form before loading a roadmap', async t => {
  const page = await openPlanner(t,false);
  const {access_token,refresh_token} = session(users[0]);
  const params = new URLSearchParams({type:'recovery',access_token,refresh_token,expires_in:3600,token_type:'bearer'});
  await page.goto('https://quest.test/index.html?reset=1#' + params);
  await page.waitForSelector('#lqc-signin:has-text("Update password")');
  assert.ok(await page.isHidden('#today'));
  assert.ok(!page.fixture.requests.some(r => r.endpoint.startsWith('/rest/')));
  await page.fill('#lqc-pass','new-example-password');
  await page.click('#lqc-signin');
  await page.waitForSelector('#today');
  assert.ok(page.fixture.requests.some(r => r.endpoint === '/auth/v1/user' && r.method === 'PUT'));
});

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
    const controls = await page.locator('#map-controls').boundingBox();
    const nav = await page.locator('#shortcuts').boundingBox();
    assert.ok(Math.abs(map.y - controls.y - controls.height) < 1);
    assert.ok(Math.abs(map.y + map.height - (width <= 980 ? nav.y : height)) < 1);
    assert.ok(map.height > height * .6);
    assert.equal(await page.evaluate(() => document.body.scrollWidth), width);
    assert.ok(await page.isVisible('#hq-canvas .hq-camera'));
  }
  assert.equal(page.fixture.rows.size, 0);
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
  await reloadPlanner(page);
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

test('add choices, priority and direct day checks share one saved plan and mission flag', async t => {
  const page = await openPlanner(t);
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.isVisible('#today-add'));
  await page.tap('#add-open');
  assert.deepEqual(await page.locator('#add-dialog strong').allTextContents(),['Quest','Mission','Year']);
  await page.tap('#add-mission');
  assert.ok(await page.isVisible('#hq-title:focus'));
  await page.fill('#hq-title','New routine');
  await page.click('#hq-editor-close');
  await page.click('#add-open');
  await page.click('#add-quest');
  assert.ok(await page.isVisible('#hq-new-task:focus'));
  for (const [task,level] of [['Walk','low'],['Code','high'],['Read','medium']]) {
    await page.fill('#hq-new-task',task);
    await page.selectOption('#hq-new-priority',level);
    await page.click('#hq-add-task');
  }
  await page.click('#hq-editor-close');
  await page.waitForSelector('#today-list input');
  assert.deepEqual(await page.locator('#today-list .today-quest span').allTextContents(),['Code','Read','Walk']);
  assert.equal(await page.textContent('#daily-name'),'Code');
  await page.tap('#today-list .today-quest span:text-is("Code")');
  assert.ok(await page.isHidden('#hq-editor-dialog'));
  assert.equal(await page.textContent('#daily-name'),'Read');
  assert.equal(await page.textContent('#daily-count'),'1/3');
  assert.equal(await page.textContent('#today-count'),'2 left');
  assert.equal(await page.textContent('#percent'),'33%');
  assert.match(await page.textContent('#hq-progress-label'),/1 of 3/);
  assert.ok(await page.isHidden('.hq-flag'));
  await reloadPlanner(page);
  const first = page.locator('#today-list input').first();
  assert.ok(await first.isChecked());
  await first.press('Space');
  assert.equal(await page.textContent('#daily-count'),'0/3');
  await page.tap('#today-add');
  assert.ok(await page.isVisible('#hq-new-task:focus'));
  assert.equal(await page.inputValue('#hq-title'),'New routine');
  assert.ok(!await page.isChecked('[aria-label="Complete Code"]'));
  await page.selectOption('[aria-label="Priority for Walk"]','high');
  await page.click('#hq-done');
  await page.click('#hq-editor-close');
  await page.waitForSelector('#hq-canvas .hq-flag');
  assert.equal(await page.textContent('#daily-name'),'Walk');
  assert.ok(await page.locator('#hq-canvas .hq-traveler').evaluate(img => img.naturalWidth > 0));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(() => !document.querySelector('#hq-canvas .hq-traveler').currentSrc.includes('#motion'));
  await reloadPlanner(page);
  assert.equal(await page.textContent('#daily-count'),'✓ 0/3');
  assert.equal(await page.locator('#today-list small').first().textContent(),'high');
  for (const [width,height] of [[320,568],[390,844],[844,390],[1366,768]]) {
    await page.setViewportSize({width,height});
    await page.waitForFunction(() => {
      const rect = s => document.querySelector(s).getBoundingClientRect();
      const card = rect('#today-card'), dial = rect('#hq-canvas .hq-marker');
      const traveler = rect('#hq-canvas .hq-traveler');
      return card.bottom <= innerHeight && (card.top > dial.bottom || card.right < dial.left) &&
        traveler.top >= rect('#hq-canvas').top && traveler.height > 0 && document.body.scrollWidth === innerWidth;
    });
  }
});

async function jump(page,key) {
  await page.click('#jump-open');
  await page.fill('#jump-date',key);
  await page.click('#jump-form .primary');
}

test('map switch, calendar, shortcuts and new year weeks keep the selected day', async t => {
  const page = await openPlanner(t);
  await page.setViewportSize({width:390,height:844});
  await jump(page,'2028-02-29');
  assert.equal(await page.textContent('#period-date'),'29 Feb 2028');
  for (const [view,kind,count] of [['year','month',12],['month','week',5],['week','day',7],['day','day',1]]) {
    await page.tap('[data-view=' + view + ']');
    assert.equal(await page.locator('.hq-marker[data-kind=' + kind + ']:visible').count(),count);
    assert.equal(await page.getAttribute('[data-view=' + view + ']','aria-pressed'),'true');
    assert.equal(await page.isVisible('#today-card'),view === 'day');
  }
  assert.equal(await page.textContent('#period-date'),'29 Feb 2028');
  await page.tap('#period-next');
  assert.equal(await page.textContent('#period-date'),'1 Mar 2028');
  await page.tap('#nav-review');
  assert.equal(await page.inputValue('#review-date'),'2028-03-01');
  await page.click('#review-close');
  await page.tap('#nav-theme');
  await page.click('#map-theme .close');
  await page.tap('#nav-account');
  assert.equal(await page.textContent('#lqc-user'),users[0].email);
  await page.click('#lqc-close');
  await jump(page,'1900-01-01');
  assert.ok(await page.isDisabled('#period-prev'));
  await jump(page,'2200-12-31');
  assert.ok(await page.isDisabled('#period-next'));
  await jump(page,'2026-12-31');
  await page.tap('[data-view=week]');
  assert.equal(await page.locator('#hq-canvas .hq-marker').count(),7);
  assert.ok(!page.fixture.requests.some(r => r.endpoint.startsWith('/rest/') && r.method !== 'GET'));
  await page.tap('#hq-canvas [aria-label*="01 Jan"]');
  assert.equal(await page.textContent('#hq-heading'),'1 January 2027');
  assert.deepEqual(await page.locator('.chapter small').allTextContents(),['2027']);
  await page.fill('#hq-new-task','Start a journal');
  await page.click('#hq-add-task');
  await page.click('#hq-editor-close');
  await page.tap('[data-view=day]');
  assert.equal(await page.textContent('#period-date'),'1 Jan 2027');
  await page.check('#today-list input');
  assert.equal(await page.textContent('#daily-count'),'0 quests');
  await page.tap('#nav-home');
  assert.equal(await page.textContent('#period-date'),'15 Jan 2026');
  assert.equal(await page.locator('#today-list li').count(),0);
  await reloadPlanner(page);
  await jump(page,'2027-01-01');
  assert.ok(await page.isChecked('#today-list input'));
});

test('a private day counter tracks the local date independently of the map', async t => {
  const page = await openPlanner(t);
  await page.click('#counter-open');
  await page.fill('#counter-date','2026-01-16');
  await page.fill('#counter-label','Launch');
  await page.click('#counter-form .primary');
  await reloadPlanner(page);
  assert.equal(await page.textContent('#counter-days'),'1 day left');
  assert.equal(await page.textContent('#counter-name'),'Launch');
  await jump(page,'2026-01-20');
  assert.equal(await page.textContent('#counter-days'),'1 day left');
  for (const [date,text] of [['16','Today · 0 days'],['18','2 days since']]) {
    await page.clock.setFixedTime(new Date('2026-01-' + date + 'T00:05:00+05:30'));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    assert.equal(await page.textContent('#counter-days'),text);
    assert.equal(await page.textContent('#period-date'),'20 Jan 2026');
  }
  assert.equal(await page.locator('.chapter').count(),0);
  await signOut(page);
  await signIn(page,users[1]);
  assert.equal(await page.textContent('#counter-days'),'Day counter');
  await signOut(page);
  await signIn(page);
  assert.equal(await page.textContent('#counter-name'),'Launch');
  await page.click('#counter-open');
  await page.click('#counter-clear');
  await reloadPlanner(page);
  assert.equal(await page.textContent('#counter-days'),'Day counter');
});

test('legacy years import without taking focus and the home map follows local midnight', async t => {
  const page = await openPlanner(t);
  const payload = blank();
  payload.locals['lifequest-custom-milestones-v1'] = JSON.stringify([
    {year:2024, name:'First year', id:'first'},
    {year:2025, name:'Second year', id:'second'}
  ]);
  const user_id = users[0].id;
  page.fixture.rows.set(user_id,{user_id, payload,updated_at:'2026-01-15T10:00:00Z'});
  await page.clock.setFixedTime(new Date('2026-12-31T23:59:00+05:30'));
  await reloadPlanner(page);
  await page.waitForFunction(() => window.LQAccount.getItem('lifequest-user-roadmap-migrated-v1') === 'true');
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
  await reloadPlanner(page);
  assert.match(await calendarStop.getAttribute('aria-label'), /15 Jan, Today/);
  assert.equal(await page.textContent('#daily-count'), '0 quests');
  await menuAction(page, '#chapters .chapter.active');
  assert.match(await current.getAttribute('aria-label'), /Year 2026, 12 months, 1 of 1 quest/);
  assert.match(await months.nth(1).getAttribute('aria-label'), /1 of 1 quest/);
});

test('camera buttons open separate galleries for the signed-in account', async t => {
  const page = await openPlanner(t);
  await page.setViewportSize({width:390,height:844});
  async function camera(selector, level) {
    await page.locator(selector).first().tap();
    assert.equal(await page.textContent('#dream-label'), level + ' photos');
    assert.ok(await page.isHidden('#hq-editor-dialog'));
    assert.ok(await page.isHidden('#dream-photo'));
    await page.waitForSelector('#dream-add-photo:enabled');
  }
  await camera('#hq-canvas .hq-camera', 'Day');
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
  await reloadPlanner(page);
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
  await reloadPlanner(page);
  await menuAction(page, '#chapters .chapter.active');
  assert.match(await background(), /mission-trail\.png/);

  await menuAction(page, '#map-theme-open');
  await page.check('[name=scenery][value=battlefield]');
  assert.equal(await pathData(), road);
  await page.uncheck('#map-effects');
  await reloadPlanner(page);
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
