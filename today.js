/* The map and the editor share the same daily plan and account save queue. */
(() => {
  'use strict';
  const card = $('today-card');
  card.innerHTML = `
    <div class="today-heading">
      <button type="button" id="today-toggle" aria-controls="today-list" aria-expanded="true">
        <span id="today-title"></span>
        <span id="today-count" aria-live="polite"></span>
      </button>
      <button type="button" id="today-add" aria-label="Add quest" aria-haspopup="dialog">+<span> Add quest</span></button>
    </div>
    <ul id="today-list"></ul>`;
  const toggle = $('today-toggle');
  const count = $('today-count');
  const list = $('today-list');
  let selectedDate;

  function expand(open) {
    list.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.onclick = () => expand(list.hidden);
  $('today-add').onclick = () => window.LQHierarchy.editCurrent('quest');

  function updateCount(tasks) {
    const left = tasks.filter(task => !task.done).length;
    count.textContent = !tasks.length ? 'No quests yet' : left ? left + ' left' : 'All done';
    count.classList.toggle('all-done', tasks.length > 0 && !left);
  }

  function row(task, tasks) {
    const item = document.createElement('li');
    item.innerHTML = `
      <label class="today-quest">
        <input type="checkbox">
        <span dir="auto"></span>
        <small aria-hidden="true"></small>
      </label>`;
    const check = item.querySelector('input');
    const priority = item.querySelector('small');
    check.checked = task.done;
    check.setAttribute('aria-description', task.priority + ' priority');
    item.querySelector('span').textContent = task.text;
    priority.dataset.priority = task.priority;
    priority.textContent = task.priority;
    check.onchange = () => {
      const previous = task.done;
      task.done = check.checked;
      if (!savePlans(HIERARCHY_STORAGE, hierarchyState)) {
        check.checked = task.done = previous;
        toast('Could not save. Check your account.');
        return;
      }
      // Keep the tapped row in place, including keyboard focus and scroll.
      updateCount(tasks);
      renderProgress();
      window.LQHierarchy.refreshSidebar();
    };
    return item;
  }

  function render(date = localDateKey()) {
    const plan = hierarchyState['day:' + date];
    const tasks = window.LQMilestoneModel.byPriority(plan?.tasks || []);
    const label = date === localDateKey() ? "Today's quests" :
      new Date(date + 'T12:00:00').toLocaleDateString('en-GB', {day:'numeric', month:'short'}) + ' · Quests';
    $('today-title').textContent = label;
    card.setAttribute('aria-label', label);
    toggle.disabled = !tasks.length;
    updateCount(tasks);
    if (selectedDate !== date || tasks.length > list.childElementCount) {
      expand(true);
      list.scrollTop = 0;
    }
    selectedDate = date;
    list.replaceChildren(...tasks.map(task => row(task, tasks)));
    if (!tasks.length) expand(false);
  }

  window.LQToday = {render};
})();
