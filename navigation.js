/* One local calendar cursor for the map controls and the Add menu. */
window.LQNavigation = (() => {
  'use strict';
  const counterKey = 'lifequest-day-counter-v1';
  const day = (year, month, date) => new Date(year, month, date, 12);
  const today = () => parse(localDateKey());
  const format = date => date.toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric'});
  let cursor = today();
  let view = 'day';

  function parse(key) {
    if (typeof key !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(key)) return null;
    const [y, m, d] = key.split('-').map(Number);
    const date = day(y, m-1, d);
    return y >= 1900 && y <= 2200 && localDateKey(date) === key ? date : null;
  }

  function inMonth(year, month) {
    const last = day(year, month + 1, 0);
    return day(year, month, Math.min(cursor.getDate(), last.getDate()));
  }

  function step(by) {
    const y = cursor.getFullYear(), m = cursor.getMonth();
    if (view === 'year') return inMonth(y + by, m);
    if (view === 'month') return inMonth(y, m + by);
    return day(y, m, cursor.getDate() + by * (view === 'week' ? 7 : 1));
  }

  function sync(mode, date) {
    cursor = date;
    view = mode;
    for (const button of $('periods').children) {
      button.setAttribute('aria-pressed', String(button.dataset.view === view));
    }
    const key = localDateKey(date);
    const home = key === localDateKey() && mode === 'day';
    $('nav-home').setAttribute('aria-current', home ? 'page' : 'false');
    $('period-date').textContent = mode === 'year' ? date.getFullYear() :
      mode === 'month' ? MONTH_FULL[date.getMonth()] + ' ' + date.getFullYear() : format(date);
    $('jump-open').setAttribute('aria-label', 'Jump to date, ' + format(date));
    $('period-prev').disabled = step(-1).getFullYear() < 1900;
    $('period-next').disabled = step(1).getFullYear() > 2200;
    $('period-prev').setAttribute('aria-label', 'Previous ' + mode);
    $('period-next').setAttribute('aria-label', 'Next ' + mode);
  }

  function move(date, mode) {
    if (mode === 'year') {
      cursor = date;
      showYearMap(date);
    } else {
      window.LQHierarchy.jumpToDate(localDateKey(date), mode);
    }
  }
  for (const button of $('periods').children) {
    button.onclick = () => move(cursor, button.dataset.view);
  }
  $('period-prev').onclick = () => move(step(-1), view);
  $('period-next').onclick = () => move(step(1), view);
  $('jump-open').onclick = () => {
    $('jump-date').value = localDateKey(cursor);
    $('jump-dialog').showModal();
    $('jump-date').focus();
    try { $('jump-date').showPicker(); } catch { /* The date field remains editable. */ }
  };
  $('jump-today').onclick = () => {
    $('jump-dialog').close();
    window.LQHierarchy.focusToday();
  };
  $('jump-form').onsubmit = event => {
    event.preventDefault();
    $('jump-dialog').close();
    window.LQHierarchy.jumpToDate($('jump-date').value);
  };

  // Compare calendar dates, so 23/25-hour daylight saving days count once.
  const ordinal = date => Date.UTC(date.getFullYear(),date.getMonth(),date.getDate()) / 86400000;
  let counter;
  try { counter = JSON.parse(window.LQAccount.getItem(counterKey)); } catch {}
  function refreshCounter() {
    const target = parse(counter?.date);
    const diff = target ? ordinal(target) - ordinal(today()) : 0;
    $('counter-open').classList.toggle('long-count', Math.abs(diff) >= 100);
    if (!target) {
      $('counter-days').textContent = 'Day counter';
      $('counter-name').textContent = '';
      $('counter-open').title = 'Set a day counter';
      return;
    }
    const days = Math.abs(diff);
    const label = days + (days === 1 ? ' day' : ' days');
    $('counter-days').textContent = !diff ? 'Today · 0 days' : label + (diff > 0 ? ' left' : ' since');
    $('counter-name').textContent = counter.label || format(target);
    $('counter-open').title = 'Edit day counter · ' + format(target);
  }
  refreshCounter();
  $('counter-open').onclick = () => {
    const active = Boolean(parse(counter?.date));
    $('counter-date').value = active ? counter.date : localDateKey(cursor);
    $('counter-label').value = active ? counter.label || '' : '';
    $('counter-clear').hidden = !active;
    $('counter-dialog').showModal();
  };
  function saveCounter(value) {
    if (!savePlans(counterKey,value)) return toast('Could not save the day counter.');
    counter = value;
    refreshCounter();
    $('counter-dialog').close();
  }
  $('counter-clear').onclick = () => saveCounter(null);
  $('counter-form').onsubmit = event => {
    event.preventDefault();
    saveCounter({date:$('counter-date').value, label:$('counter-label').value.trim()});
  };

  $('add-open').onclick = () => {
    $('add-date').value = localDateKey(cursor);
    $('add-dialog').showModal();
    $('add-quest').focus();
  };
  for (const kind of ['quest','mission']) {
    $('add-' + kind).onclick = () => {
      const field = $('add-date');
      if (!field.reportValidity()) return;
      $('add-dialog').close();
      window.LQHierarchy.jumpToDate(field.value);
      window.LQHierarchy.editCurrent(kind);
    };
  }
  for (const button of document.querySelectorAll('.map-dialog .close')) {
    button.onclick = () => button.closest('dialog').close();
  }
  $('nav-home').onclick = () => window.LQHierarchy.focusToday();
  document.querySelector('header .brand').onclick = event => {
    event.preventDefault();
    window.LQHierarchy.focusToday();
  };
  $('nav-review').onclick = () => window.openDailyReview(localDateKey(cursor));
  $('nav-stats').onclick = () => window.LQStats.open();
  $('nav-account').onclick = () => $('lifequest-cloud-dialog').showModal();
  $('nav-theme').onclick = () => $('map-theme').showModal();

  return {
    parse, sync, refreshCounter,
    syncYear(year, month) {
      // Selecting a different month from a roadmap starts at its first
      // week (or today). Switching levels keeps an explicitly chosen day.
      const now = today();
      if (month !== null && (cursor.getFullYear() !== year || cursor.getMonth() !== month)) {
        sync('year', year === now.getFullYear() && month === now.getMonth() ? now : day(year,month,1));
      } else {
        sync('year', inMonth(year, month ?? cursor.getMonth()));
      }
    },
    get date() { return cursor; }
  };
})();
