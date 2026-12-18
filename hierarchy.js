/* Life Quest week and day planners, opened from a month on the unified roadmap. */
(() => {
  'use strict';
  const by = id => document.getElementById(id);
  if (!window.LQRoadmap || !window.LQTrail || !by('map')) {
    console.warn('Life Quest base map must load before hierarchy.js');
    return;
  }
  const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const WD = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const WD_SHORT = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const pad = n => String(n).padStart(2,'0');
  const dateKey = localDateKey;
  const localDate = (y,m,d) => new Date(y,m,d,12);
  const addDays = (d,n) => localDate(d.getFullYear(),d.getMonth(),d.getDate()+n);
  const inMonth = (d,y,m) => d.getFullYear() === y && d.getMonth() === m;
  const dateCaption = d => `${pad(d.getDate())} ${MONTHS[d.getMonth()].slice(0,3)}`;
  const calendarLink = (d, view='day') => `https://calendar.google.com/calendar/u/0/r/${view}/${d.getFullYear()}/${d.getMonth()+1}/${d.getDate()}`;
  const trail = window.LQTrail.create(by('hq-canvas'), by('hq-overview'));
  let singleDay = false;
  const navigation = window.LQNavigation;
  let level='weeks', yr=new Date().getFullYear(), mo=0, week=null, nodes=[], selected=0;

  function getWeeks(year,month) {
    const first=localDate(year,month,1),last=localDate(year,month+1,0);
    const start=addDays(first,-((first.getDay()+6)%7));
    const a=[];let n=1;
    for(let d=start;d<=last;d=addDays(d,7)) {
      const end=addDays(d,6),visibleStart=d<first?first:d,visibleEnd=end>last?last:end;
      const key=weekId(year,month,n);
      a.push({id:key,number:n,label:`Week ${pad(n)}`,subtitle:`${dateCaption(visibleStart)} – ${dateCaption(visibleEnd)}`,start:new Date(d),end,visibleStart,visibleEnd,calendar:calendarLink(visibleStart,'week')});
      n++;
    }
    return a;
  }
  function getDays(w, wholeWeek = false) {
    let days=[];
    for(let n=0;n<7;n++) {
      const d=addDays(w.start,n);
      if(inMonth(d,yr,mo) || (wholeWeek && d.getFullYear() >= 1900 && d.getFullYear() <= 2200)) {
        days.push({id:`day:${dateKey(d)}`,number:d.getDate(),label:WD[d.getDay()],subtitle:`${dateCaption(d)} · ${WD_SHORT[d.getDay()]}`,date:d,calendar:calendarLink(d)});
      }
    }
    return days;
  }
  function openWeeks(year,month,weekNumber,anchor = navigation.date) {
    year=Number(year);month=Number(month);
    if(!Number.isInteger(year)||year<1900||year>2200||!Number.isInteger(month)||month<0||month>11)return;
    yr=year;mo=month;week=null;level='weeks';nodes=getWeeks(yr,mo);
    const idx=nodes.findIndex(w=>weekNumber ? w.number===weekNumber : anchor>=w.visibleStart && anchor<=w.visibleEnd);
    selected=Math.max(0,idx);
    navigation.sync('month', anchor >= nodes[selected].visibleStart && anchor <= nodes[selected].visibleEnd ?
      anchor : nodes[selected].visibleStart);
    showTrail();
  }
  function openDays(year,month,weekNumber,onlyOne = false,anchor = navigation.date,wholeWeek = false) {
    yr=Number(year);mo=Number(month); const found=getWeeks(yr,mo).find(w=>w.number===Number(weekNumber));
    if(!found)return;
    week=found;level='days';nodes=getDays(week, wholeWeek);
    const idx=nodes.findIndex(d=>dateKey(d.date)===dateKey(anchor));
    selected=Math.max(0,idx);
    showTrail(onlyOne);
  }
  function showTrail(onlyOne = false) {
    singleDay = onlyOne;
    showCalendar(true);
    selectedYearIdx = chapters.findIndex(chapter => Number(chapter.year) === yr);
    selectedMonthIdx = mo;
    by('calendar-stops').open = false;
    renderNav();
    breadcrumbs();
    renderSidebar();
    renderMarkers();
  }

  function jumpToDate(key, view = 'day') {
    const date = navigation.parse(key);
    if (!date) return;
    const year = date.getFullYear(), month = date.getMonth();
    if (view === 'month') return openWeeks(year, month, null, date);
    const row = getWeeks(year, month).find(w => date >= w.visibleStart && date <= w.visibleEnd);
    openDays(year, month, row.number, view === 'day', date, true);
  }
  function focusToday() { jumpToDate(dateKey()); }

  // The landing map is a preview. Merely loading it never creates a year.
  function ensureYear(year) {
    if (chapters.some(chapter => Number(chapter.year) === year)) return false;
    window.LQRoadmap.addYear({year, silent:true, select:false});
    selectedYearIdx = chapters.findIndex(chapter => Number(chapter.year) === yr);
    renderNav();
    breadcrumbs();
    return true;
  }
  function editCurrent(kind) {
    editStop();
    if (kind === 'quest') by('hq-new-task').focus();
    if (kind === 'mission') by('hq-title').focus();
  }
  function openToday(kind) {
    focusToday();
    editCurrent(kind);
  }
  window.LQHierarchy = {openWeeks, openDays, openToday, focusToday, jumpToDate, editCurrent,
    refreshSidebar:renderSidebar, center:trail.center};
  by('today').onclick = () => openToday();

  function nodeHeading(n) {return hierarchyState[n.id]?.title?.trim() || n.label;}
  function completed(n) {return Boolean(hierarchyState[n.id]?.done);}
  function nodeProgress(n) {
    const plans = hierarchyState[n.id] ? [hierarchyState[n.id]] : [];
    if (level === 'weeks') {
      for (const d of getDays(n)) {
        if (hierarchyState[d.id]) plans.push(hierarchyState[d.id]);
      }
    }
    return planProgress(plans);
  }
  function stopPlan(node) {
    const isWeek = level === 'weeks';
    const record = hierarchyState[node.id] || {title:'',description:'',notes:'',done:false,tasks:[]};
    const year = isWeek ? yr : node.date.getFullYear(), month = isWeek ? mo : node.date.getMonth();
    return {
      level: isWeek ? 'week' : 'day',
      period: isWeek ? `${node.subtitle} ${year}` : `${node.number} ${MONTHS[month]} ${year}`,
      record,
      title: nodeHeading(node),
      placeholder: node.label,
      caption: record.description,
      photos: isWeek ? weekGallerySpec(year, month, node.number) : stopGallerySpec(node.id),
      calendar: node.calendar,
      reviewDate: isWeek ? null : dateKey(node.date),
      explore: isWeek ? () => openDays(year, month, node.number) : null,
      save() {
        hierarchyState[node.id] = record;
        return savePlans(HIERARCHY_STORAGE, hierarchyState);
      },
      onChange: () => ensureYear(year),
      refresh() {
        renderSidebar();
        renderMarkers();
      }
    };
  }
  function editStop(i = selected) {
    if (i !== selected) chooseStop(i);
    const created = ensureYear(yr);
    window.LQEditor.open(stopPlan(nodes[selected]));
    if (created) by('hq-save').textContent = `Added ${yr} to your roadmap`;
  }

  function breadcrumbs() {
    const dest = by('hq-crumbs');
    dest.replaceChildren();
    function link(label, action) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.onclick = action;
      dest.append(button);
    }
    if (selectedYearIdx >= 0) {
      if (chapters.length > 1) link('All years', () => selectMonthChapter(mo, yr, 'world'));
      link(`${yr} months`, () => selectMonthChapter(mo, yr, 'months'));
    }
    if (level === 'days') link(`${MONTHS[mo]} weeks`, () => openWeeks(yr, mo, week.number));
    if (singleDay) link(dateKey(nodes[selected].date) === dateKey() ? 'This week' : 'View week',
      () => jumpToDate(dateKey(nodes[selected].date),'week'));
    by('recenter').hidden = singleDay;
    by('hq-side-title').textContent = level === 'weeks' ?
      `${MONTHS[mo]} ${yr} · Weeks` : `${dateCaption(nodes[0].date)} – ${dateCaption(nodes.at(-1).date)} ${yr} · Days`;
  }

  function renderSidebar(){
    const box=by('hq-list');box.replaceChildren();
    let done=0, total=0, achieved=0;
    nodes.forEach((n,i)=>{
      if(completed(n)) achieved++;
      const counts = nodeProgress(n);
      total += counts.total;
      done += counts.done;
      const b=document.createElement('button');b.type='button';b.className='hq-stop'+(i===selected?' active':'');
      const num=document.createElement('span');num.className='hq-number';num.textContent=completed(n)?'✓':String(i+1).padStart(2,'0');
      const content=document.createElement('span');const title=document.createElement('strong');title.textContent=nodeHeading(n);
      const sub=document.createElement('small');
      sub.textContent = n.subtitle + (counts.total ? ` · ${counts.done}/${counts.total} ${counts.total === 1 ? 'quest' : 'quests'}` : '');
      content.append(title,sub);b.append(num,content);
      b.onclick = () => editStop(i);
      const photos = document.createElement('button');
      photos.type = 'button';
      photos.className = 'hq-stop-photos';
      photos.setAttribute('aria-label', `Photos for ${n.label} · ${n.subtitle}`);
      photos.append(by('dream-add-photo').querySelector('svg').cloneNode(true));
      photos.onclick = () => openStopDream(i);
      const row = document.createElement('div');
      row.className = 'hq-nav-row';
      row.append(b, photos);
      box.append(row);
    });
    const parts = [];
    if (total) parts.push(`${done} of ${total} ${total === 1 ? 'quest' : 'quests'} complete`);
    if (achieved) parts.push(`${achieved} ${achieved === 1 ? level.slice(0,-1) : level} achieved`);
    by('hq-progress-label').textContent = parts.join(' · ') || 'No quests yet';
  }
  function chooseStop(i) {
    if (singleDay && selected !== i) singleDay = false;
    selected = i;
    if (level === 'days') {
      // The week map may span two months or years. Keep each day in its
      // own calendar month and keep weekly plan records month-specific.
      const date = nodes[i].date;
      yr = date.getFullYear();
      mo = date.getMonth();
      week = getWeeks(yr, mo).find(w => date >= w.visibleStart && date <= w.visibleEnd);
      selectedYearIdx = chapters.findIndex(c => Number(c.year) === yr);
      selectedMonthIdx = mo;
      renderNav();
    }
    breadcrumbs();
    renderSidebar();
    renderMarkers();
  }

  function openStopDream(i) {
    chooseStop(i);
    const plan = stopPlan(nodes[i]);
    return window.LQDreamGallery.open({
      ...plan,
      move: nodes.length > 1 ? step => openStopDream((i + step + nodes.length) % nodes.length) : null,
      edit: editStop
    });
  }

  function renderMarkers() {
    const today = dateKey(new Date());
    const isDay = level === 'days';
    const current = nodes[selected];
    if (isDay) navigation.sync(singleDay ? 'day' : 'week', current.date);
    else if (navigation.date < current.visibleStart || navigation.date > current.visibleEnd) {
      navigation.sync('month',current.visibleStart);
    }
    by('hq-canvas').classList.toggle('is-today', singleDay);
    by('today-card').hidden = !singleDay;
    if (singleDay) window.LQToday.render(dateKey(current.date));
    const stops = nodes.map((node, i) => ({
      kind: isDay ? 'day' : 'week',
      title: nodeHeading(node),
      date: isDay ? dateCaption(node.date) : node.subtitle,
      highlight: isDay && dateKey(node.date) === today ? 'Today' : '',
      counts: singleDay ? null : nodeProgress(node),
      done: completed(node),
      open: () => editStop(i),
      openPhotos: () => openStopDream(i)
    }));
    if (singleDay) trail.show([stops[selected]], 0);
    else trail.show(stops, selected);
  }

  // A tab can stay open overnight. Keep the landing map and progress
  // current without switching the date underneath an open editor.
  let displayedDate = dateKey();
  function refreshDate() {
    const current = dateKey();
    if (displayedDate === current || document.hidden || document.querySelector('dialog[open]')) return;
    const followingToday = by('map').hidden && singleDay && dateKey(nodes[selected].date) === displayedDate;
    displayedDate = current;
    navigation.refreshCounter();
    if (followingToday) focusToday();
    else {
      renderDailyProgress();
      if (by('map').hidden) {
        breadcrumbs();
        renderMarkers();
      }
    }
  }
  function scheduleMidnight() {
    const next = new Date();
    next.setHours(24, 0, 0, 0);
    setTimeout(() => {
      refreshDate();
      scheduleMidnight();
    }, next.getTime() - Date.now());
  }
  document.addEventListener('visibilitychange', refreshDate);
  document.addEventListener('close', refreshDate, true);
  scheduleMidnight();
  focusToday();
})();
