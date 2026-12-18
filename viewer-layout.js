/* One editor for roadmap years, months, weeks and days. */
(() => {
  'use strict';
  const dialog = $('hq-editor-dialog');
  const status = $('hq-save');
  const list = $('hq-tasks');
  const picker = $('hq-upload');
  const routes = {year:'Explore months', month:'Explore weeks', week:'Explore days'};
  let active;

  function priorityPicker(value) {
    const select = document.createElement('select');
    select.className = 'quest-priority';
    select.title = 'Quest priority';
    for (const level of window.LQMilestoneModel.priorities) {
      select.add(new Option(level[0].toUpperCase() + level.slice(1), level));
    }
    select.value = value;
    return select;
  }
  const newPriority = priorityPicker('medium');
  newPriority.id = 'hq-new-priority';
  const priorityLabel = document.createElement('label');
  priorityLabel.className = 'new-priority-label';
  priorityLabel.append('Priority', newPriority);
  newPriority.setAttribute('aria-label', 'New quest priority');
  $('hq-add-task').before(priorityLabel);

  function year(index) {
    const chapter = chapters[index];
    if (!chapter) return;
    const year = chapter.year;
    open({
      level:'year', period:String(year), record:yearData[index],
      title:getYearChapterName(index), placeholder:'Year ' + year,
      caption:getYearChapterTitle(index), chapter,
      photos:yearGallerySpec(index),
      calendar:`https://calendar.google.com/calendar/r/year/${year}/1/1`,
      save:persistYearRoadmap,
      refresh:() => selectYearChapter(index),
      explore:() => renderRoadmap('months')
    });
  }

  function month(year, index) {
    const name = MONTH_FULL[index];
    open({
      level:'month', period:`${name} ${year}`, record:getMonthStorage(year, index),
      title:getMonthChapterName(year, index), placeholder:name,
      caption:getMonthChapterTitle(year, index),
      photos:monthGallerySpec(year, index),
      calendar:`https://calendar.google.com/calendar/r/month/${year}/${index + 1}/1`,
      save:() => savePlans(MONTH_STORAGE, savedAnnual),
      refresh:() => selectMonthChapter(index, year),
      explore:() => window.LQHierarchy.openWeeks(year, index)
    });
  }

  function save() {
    const ok = active.save();
    if (!ok) {
      status.textContent = 'Could not save. Check your account.';
      status.classList.add('save-error');
    }
    return ok;
  }

  function updateCounts() {
    const {done, total} = planProgress([active.record]);
    $('quest-count').textContent = total ? `${done} of ${total} complete` : 'No quests yet';
    $('quest-progress').hidden = !total;
    $('quest-bar').style.width = (total ? done / total * 100 : 0) + '%';
    renderProgress();
  }

  function updateDone() {
    const {record} = active;
    $('hq-done').textContent = record.done ? '✓ Completed · Undo' : 'Complete';
    $('hq-done').setAttribute('aria-pressed', String(record.done));
  }

  function open(plan) {
    active = plan;
    const {level, record, chapter, period} = plan;
    const isRoadmap = level === 'year' || level === 'month';
    $('hq-level').textContent = plan.reviewDate === localDateKey() ? 'Daily Mission' : level + ' plan';
    $('hq-heading').textContent = period;
    $('hq-title').placeholder = plan.placeholder;
    $('hq-title').value = isRoadmap ? plan.title : record.title || '';
    $('hq-desc').value = plan.caption || '';
    $('year-description-wrap').hidden = !chapter;
    $('year-description').value = chapter?.desc || '';
    $('hq-notes').value = record.notes || '';
    $('hq-new-task').value = '';
    newPriority.value = 'medium';
    $('hq-journal').hidden = !plan.reviewDate;
    $('hq-advance').hidden = !plan.explore;
    $('hq-advance').textContent = plan.explore ? routes[level] + ' →' : '';
    $('plan-more').open = false;
    $('hq-calendar').href = plan.calendar;
    status.classList.remove('save-error');
    status.textContent = 'Changes save automatically';
    updateDone();
    renderTasks();
    dialog.showModal();
    dialog.querySelector('.plan-body').scrollTop = 0;
  }

  function updateFields() {
    const {level, record, chapter} = active;
    const title = $('hq-title').value.trim();
    const caption = $('hq-desc').value;
    if (level === 'year' || level === 'month') {
      record.customName = title;
      record.customTitle = caption;
      if (chapter) {
        chapter.name = title || active.placeholder;
        chapter.title = caption;
        chapter.desc = $('year-description').value;
      }
    } else {
      record.title = title;
      record.description = caption;
    }
    record.notes = $('hq-notes').value;
    save();
  }

  function questRow(task) {
    const row = document.createElement('div');
    row.className = 'hq-task';
    row.innerHTML = `
      <div class="quest-line">
        <input type="checkbox">
        <input type="text" maxlength="160" aria-label="Quest title" placeholder="Quest title">
        <button class="quest-details" type="button" aria-expanded="false">Details</button>
        <button class="quest-remove" type="button" title="Remove quest">×</button>
      </div>
      <div class="quest-extra" hidden>
        <textarea rows="2" aria-label="Quest description" placeholder="Description"></textarea>
        <button class="quest-photos" type="button">Quest photos</button>
      </div>`;
    const [check, name] = row.querySelectorAll('input');
    const [details, remove, photos] = row.querySelectorAll('button');
    const priority = priorityPicker(task.priority);
    name.after(priority);
    const extra = row.querySelector('.quest-extra');
    const description = row.querySelector('textarea');
    check.checked = task.done;
    name.value = task.text;
    description.value = task.description;
    function labels() {
      const title = task.text || 'quest';
      check.setAttribute('aria-label', 'Complete ' + title);
      priority.setAttribute('aria-label', 'Priority for ' + title);
      remove.setAttribute('aria-label', 'Remove ' + title);
      details.setAttribute('aria-label', 'Details and photos for ' + title);
    }
    labels();
    check.onchange = () => {
      task.done = check.checked;
      save();
      updateCounts();
    };
    priority.onchange = () => {
      task.priority = priority.value;
      save();
      if (active.reviewDate === localDateKey()) renderDailyProgress();
    };
    name.oninput = () => {
      if (!name.value.trim()) return;
      task.text = name.value.trim();
      labels();
      save();
      if (active.reviewDate === localDateKey()) renderDailyProgress();
    };
    name.onblur = () => { name.value = task.text; };
    description.oninput = () => {
      task.description = description.value;
      save();
    };
    details.onclick = () => {
      extra.hidden = !extra.hidden;
      details.setAttribute('aria-expanded', String(!extra.hidden));
      details.textContent = extra.hidden ? 'Details' : 'Hide';
    };
    const gallery = stopGallerySpec('goal:' + task.id);
    photos.onclick = () => {
      // Persist generated IDs on older tasks before a first photo is attached.
      if (!save()) return;
      window.LQDreamGallery.open({
        level:'quest', period:active.period, title:task.text,
        caption:task.description, photos:gallery
      });
    };
    remove.onclick = async () => {
      if (!confirm(`Delete “${task.text}” and its photos?`)) return;
      const tasks = active.record.tasks;
      const index = tasks.indexOf(task);
      tasks.splice(index, 1);
      if (!save()) {
        tasks.splice(index, 0, task);
        return;
      }
      row.remove();
      updateCounts();
      try { await removeGalleries([gallery]); }
      catch { toast('Could not remove all quest photos.'); }
    };
    return row;
  }

  function renderTasks() {
    list.replaceChildren(...active.record.tasks.map(questRow));
    updateCounts();
  }

  function revealQuestForm() {
    $('quest-form').scrollIntoView({block:'nearest'});
  }
  $('hq-new-task').onfocus = revealQuestForm;
  $('quest-form').onsubmit = event => {
    event.preventDefault();
    const input = $('hq-new-task');
    const text = input.value.trim();
    if (!text) return;
    const task = window.LQMilestoneModel.normalizeTask({text, priority:newPriority.value});
    active.record.tasks.push(task);
    list.append(questRow(task));
    input.value = '';
    newPriority.value = 'medium';
    input.focus();
    save();
    updateCounts();
    revealQuestForm();
  };

  for (const id of ['hq-title','hq-desc','year-description','hq-notes']) {
    $(id).oninput = updateFields;
  }
  $('hq-done').onclick = () => {
    active.record.done = !active.record.done;
    save();
    updateDone();
    renderProgress();
  };
  $('hq-journal').onclick = () => window.openDailyReview(active.reviewDate);
  $('hq-editor-close').onclick = () => dialog.close();
  // Refresh the map only after editing, keeping focus and scrolling stable.
  dialog.addEventListener('close', () => {
    if (dialog.open || !active) return;
    active.refresh();
    active = null;
  });
  $('hq-advance').onclick = () => {
    const plan = active;
    active = null;
    dialog.close();
    plan.refresh();
    plan.explore();
  };

  function viewPhotos(files) {
    window.LQDreamGallery.open({
      level:active.level, period:active.period, photos:active.photos,
      title:$('hq-title').value.trim() || active.placeholder,
      caption:$('hq-desc').value
    }, files);
  }
  $('hq-photo-view').onclick = () => viewPhotos();
  $('hq-upload-btn').onclick = () => {
    if (!document.documentElement.classList.contains('lq-photos-locked')) picker.click();
  };
  picker.onchange = () => {
    const files = Array.from(picker.files);
    picker.value = '';
    if (files.length && dialog.open) viewPhotos(files);
  };

  window.LQEditor = {open, year, month};
})();
