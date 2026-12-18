/* Only quests attached to a calendar day have a date for these charts. */
(() => {
  'use strict';
  const dialog = document.createElement('dialog');
  dialog.id = 'stats-dialog';
  dialog.setAttribute('aria-labelledby', 'stats-title');
  dialog.innerHTML = `
    <div class="stats-heading">
      <h2 id="stats-title">Your progress</h2>
      <button type="button" id="stats-close" aria-label="Close progress" autofocus>×</button>
    </div>
    <div class="stats-body">
      <div class="stats-calendar">
        <div class="stats-controls">
          <button type="button" id="stats-prev" aria-label="Previous month">‹</button>
          <input id="stats-month" type="month" min="1900-01" max="2200-12" placeholder="YYYY-MM" aria-label="Progress month">
          <button type="button" id="stats-next" aria-label="Next month">›</button>
        </div>
        <div id="stats-summary" aria-live="polite"></div>
        <div class="stats-dow" aria-hidden="true">
          <span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span><span>Su</span>
        </div>
        <div id="stats-heatmap" role="group" aria-label="Daily quest completion"></div>
        <div class="stats-key" aria-hidden="true">
          <i></i>No quests <span>0%</span><i data-level="0"></i><i data-level="1"></i>
          <i data-level="2"></i><i data-level="3"></i><i data-level="4"></i>100%
        </div>
        <p id="stats-inspect"></p>
      </div>
      <div class="stats-charts">
        <section class="stats-award">
          <svg aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8">
            <path d="M8 4h16v7c0 6-4 10-8 10s-8-4-8-10zM8 7H3q0 8 7 9m14-9h5q0 8-7 9M16 21v6m-6 1h12"/>
            <path d="m16 8 1.5 3 3 .5-2.2 2.2.5 3-2.8-1.5-2.8 1.5.5-3-2.2-2.2 3-.5Z" fill="currentColor" stroke="none"/>
          </svg>
          <div><h3 id="stats-best-label"></h3><strong id="stats-best"></strong></div>
        </section>
        <section>
          <h3>Weekly progress <small id="stats-week-label"></small></h3>
          <div id="stats-week"></div>
        </section>
        <section>
          <h3>Monthly completion (%) <small id="stats-year-label"></small></h3>
          <div id="stats-year" role="group" aria-label="Choose a month"></div>
        </section>
      </div>
    </div>`;
  document.body.append(dialog);
  const by = id => dialog.querySelector('#stats-' + id);
  const picker = by('month');
  const days = by('heatmap');
  const months = by('year');
  const hint = 'Select a day to find it on the map.';
  const dateLabel = new Intl.DateTimeFormat('en-GB', {weekday:'short',day:'numeric',month:'short'});
  const percentage = ({done,total}) => total ? Math.round(100 * done / total) : 0;
  const score = ({done,total}) => total
    ? `${done} of ${total} daily ${total === 1 ? 'quest' : 'quests'} complete` : 'No daily quests';
  let year, month;

  function render(y,m) {
    // Use local noon, including for crossing a year boundary with the arrows.
    const first = new Date(y,m,1,12);
    year = first.getFullYear();
    month = first.getMonth();
    picker.value = localDateKey(first).slice(0,7);
    by('prev').disabled = picker.value === picker.min;
    by('next').disabled = picker.value === picker.max;
    by('week-label').textContent = MONTH_FULL[month];
    by('year-label').textContent = year;
    by('best-label').textContent = 'Best day in ' + MONTH_FULL[month];
    const today = localDateKey();
    const offset = (first.getDay() + 6) % 7;
    const weeks = [];
    const calendar = [];
    let best;
    const totals = MONTH_FULL.map((name,index) => {
      const summary = {done:0,total:0};
      const length = new Date(year,index+1,0,12).getDate();
      for (let day = 1; day <= length; day++) {
        const date = new Date(year,index,day,12);
        const key = localDateKey(date);
        const plan = hierarchyState['day:' + key];
        const {done,total} = plan ? planProgress([plan]) : {done:0,total:0};
        summary.done += done;
        summary.total += total;
        if (index !== month) continue;
        const week = weeks[Math.floor((day - 1 + offset) / 7)] ??= {start:day,done:0,total:0};
        week.end = day;
        week.done += done;
        week.total += total;
        const label = dateLabel.format(date);
        // Break equal completed counts by completion rate, then earliest date.
        if (done && (!best || done > best.done || (done === best.done && total < best.total))) {
          best = {label,done,total};
        }
        const level = !total ? null : done === total ? 4 : Math.ceil(3 * done / total);
        const detail = label + ' · ' + score({done,total});
        calendar.push(`<button type="button" data-date="${key}" title="${detail}" aria-label="${detail}"
          ${level === null ? '' : 'data-level="' + level + '"'} ${today === key ? 'aria-current="date"' : ''}
          ${day === 1 ? 'style="grid-column:' + (offset + 1) + '"' : ''}>${day}</button>`);
      }
      return summary;
    });
    const current = totals[month];
    by('summary').textContent = current.total ? score(current) + ' · ' + percentage(current) + '%' : 'No daily quests planned this month';
    by('best').textContent = best ? `${best.label} · ${best.done} completed` : 'No completed quests yet';
    days.innerHTML = calendar.join('');
    by('inspect').textContent = hint;
    by('week').innerHTML = weeks.map(w => `
      <div class="stats-row">
        <span>${w.start === w.end ? w.start : w.start + '–' + w.end}</span>
        <div class="progress"><i style="width:${percentage(w)}%"></i></div>
        <b>${w.total ? w.done + '/' + w.total : '–'}</b>
      </div>`).join('');
    months.innerHTML = totals.map((count,index) => {
      const name = MONTH_FULL[index];
      const label = name + ' · ' + score(count);
      const pct = percentage(count);
      return `<button type="button" data-month="${index}" title="${label}" aria-label="${label}"
          aria-pressed="${index === month}">
          <b>${count.total ? pct : '–'}</b>
          <span><i style="height:${pct}%"></i></span>${name.slice(0,3)}
        </button>`;
    }).join('');
  }

  by('close').onclick = () => dialog.close();
  by('prev').onclick = () => render(year,month-1);
  by('next').onclick = () => render(year,month+1);
  picker.onchange = () => {
    const [y,m] = picker.value.split('-').map(Number);
    if (Number.isInteger(y) && y >= 1900 && y <= 2200 && Number.isInteger(m) && m >= 1 && m <= 12) render(y,m-1);
  };
  // Native month controls can emit changes for each digit of an unfinished year.
  picker.onblur = () => { picker.value = localDateKey(new Date(year,month,1,12)).slice(0,7); };
  months.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    render(year,Number(button.dataset.month));
    picker.focus({preventScroll:true});
    dialog.scrollTop = 0;
  };
  days.onpointerover = days.onfocusin = event => { by('inspect').textContent = event.target.title || hint; };
  days.onpointerleave = days.onfocusout = () => { by('inspect').textContent = hint; };
  days.onclick = event => {
    const key = event.target.dataset.date;
    if (!key) return;
    dialog.close();
    window.LQHierarchy.jumpToDate(key);
  };
  window.LQStats = {
    open() {
      const selected = window.LQNavigation?.date || new Date();
      render(selected.getFullYear(),selected.getMonth());
      dialog.showModal();
      dialog.scrollTop = 0;
    }
  };
})();
