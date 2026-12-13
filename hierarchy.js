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
  let todayOnly = false;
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
  function getDays(w) {
    let days=[];
    for(let n=0;n<7;n++) {
      const d=addDays(w.start,n);
      if(inMonth(d,yr,mo)) days.push({id:`day:${dateKey(d)}`,number:d.getDate(),label:WD[d.getDay()],subtitle:`${dateCaption(d)} · ${WD_SHORT[d.getDay()]}`,date:d,calendar:calendarLink(d)});
    }
    return days;
  }
  function openWeeks(year,month,weekNumber) {
    year=Number(year);month=Number(month);
    if(!Number.isInteger(year)||year<1900||year>2200||!Number.isInteger(month)||month<0||month>11)return;
    yr=year;mo=month;week=null;level='weeks';nodes=getWeeks(yr,mo);
    const now=new Date(), today=localDate(now.getFullYear(),now.getMonth(),now.getDate());
    const idx=nodes.findIndex(w=>weekNumber ? w.number===weekNumber : today>=w.visibleStart && today<=w.visibleEnd);
    selected=Math.max(0,idx);
    showTrail();
  }
  function openDays(year,month,weekNumber,onlyToday = false) {
    yr=Number(year);mo=Number(month); const found=getWeeks(yr,mo).find(w=>w.number===Number(weekNumber));
    if(!found)return;
    week=found;level='days';nodes=getDays(week);
    const today=dateKey(new Date());const idx=nodes.findIndex(d=>dateKey(d.date)===today);
    selected=Math.max(0,idx);
    showTrail(onlyToday);
  }
  function showTrail(onlyToday = false) {
    todayOnly = onlyToday;
    showCalendar(true);
    selectedYearIdx = chapters.findIndex(chapter => Number(chapter.year) === yr);
    selectedMonthIdx = mo;
    by('calendar-stops').open = false;
    renderNav();
    breadcrumbs();
    renderSidebar();
    renderMarkers();
  }

  function focusToday() {
    const now = new Date();
    const year = now.getFullYear(), month = now.getMonth();
    const today = localDate(year, month, now.getDate());
    const row = getWeeks(year, month).find(w => today >= w.visibleStart && today <= w.visibleEnd);
    openDays(year, month, row.number, true);
  }

  // The landing map is a preview. Merely loading it never creates a year.
  function ensureYear(year) {
    if (chapters.some(chapter => Number(chapter.year) === year)) return false;
    window.LQRoadmap.addYear({year, silent:true, select:false});
    selectedYearIdx = chapters.findIndex(chapter => Number(chapter.year) === yr);
    renderNav();
    breadcrumbs();
    return true;
  }
  function openToday() {
    focusToday();
    editStop();
  }
  window.LQHierarchy = {openWeeks, openDays, openToday, focusToday, center:trail.center};
  by('today').onclick = openToday;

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
    const year = yr, month = mo;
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
    const created = ensureYear(yr);
    if (i !== selected) chooseStop(i);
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
    if (todayOnly && nodes.length > 1) link('This week', () => openDays(yr, mo, week.number));
    by('recenter').hidden = todayOnly;
    by('hq-side-title').textContent = level === 'weeks' ?
      `${MONTHS[mo]} ${yr} · Weeks` : `${week.subtitle} ${yr} · Days`;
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
    if (todayOnly && selected !== i) {
      todayOnly = false;
      breadcrumbs();
    }
    selected = i;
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
    by('hq-canvas').classList.toggle('is-today', todayOnly);
    const stops = nodes.map((node, i) => ({
      kind: isDay ? 'day' : 'week',
      title: nodeHeading(node),
      date: isDay ? dateCaption(node.date) : node.subtitle,
      highlight: isDay && dateKey(node.date) === today ? 'Today' : '',
      counts: todayOnly ? null : nodeProgress(node),
      done: completed(node),
      open: () => editStop(i),
      openPhotos: () => openStopDream(i)
    }));
    if (todayOnly) trail.show([stops[selected]], 0);
    else trail.show(stops, selected);
  }

  // A tab can stay open overnight. Keep the landing map and progress
  // current without switching the date underneath an open editor.
  let displayedDate = dateKey();
  function refreshDate() {
    const current = dateKey();
    if (displayedDate === current || document.hidden || document.querySelector('dialog[open]')) return;
    displayedDate = current;
    if (by('map').hidden && todayOnly) focusToday();
    else {
      renderDailyProgress();
      if (by('map').hidden) renderMarkers();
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
