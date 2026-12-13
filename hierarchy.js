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
  const dateKey = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const localDate = (y,m,d) => new Date(y,m,d,12);
  const addDays = (d,n) => localDate(d.getFullYear(),d.getMonth(),d.getDate()+n);
  const inMonth = (d,y,m) => d.getFullYear() === y && d.getMonth() === m;
  const dateCaption = d => `${pad(d.getDate())} ${MONTHS[d.getMonth()].slice(0,3)}`;
  const calendarLink = (d, view='day') => `https://calendar.google.com/calendar/u/0/r/${view}/${d.getFullYear()}/${d.getMonth()+1}/${d.getDate()}`;
  function entry(key) {
    return hierarchyState[key] ??= {title:'',description:'',notes:'',done:false,tasks:[]};
  }

  const overlay=document.createElement('section');
  overlay.className='hq-overlay'; overlay.id='hq-overlay'; overlay.hidden=true;
  overlay.setAttribute('aria-label','Life Quest weekly and daily maps');
  overlay.innerHTML=`
    <div class="hq-header">
      <div class="hq-brand"><span>✧ LIFE QUEST</span><small id="hq-path">WEEK ROAD</small></div>
      <div class="hq-crumbs" id="hq-crumbs"></div>
      <button id="hq-today" class="today-button" type="button">Today</button>
      <button id="hq-edit-stop" type="button">Edit details</button>
      <button id="hq-back" type="button">← Back</button>
      <button id="hq-exit" type="button">✕ Close</button>
    </div>
    <div class="hq-layout">
      <aside class="hq-sidebar">
        <h2 id="hq-side-title"></h2>
        <p id="hq-side-sub"></p>
        <div class="hq-progress"><div id="hq-progress-bar"></div></div>
        <div id="hq-progress-label" class="hq-sublabel"></div>
        <nav id="hq-list" aria-label="Choose week or day"></nav>
        <button id="hq-month-vision" type="button">Month photos</button>
      </aside>
      <div class="hq-map-wrap">
        <div id="hq-canvas" role="group" aria-label="Travel along the trail"></div>
        <div class="hq-map-hud"><strong id="hq-map-title"></strong></div>
        <button class="hq-overview" id="hq-overview" type="button" aria-pressed="false">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
            <path d="M8 4H4v4m12-4h4v4M4 16v4h4m8 0h4v-4"/>
          </svg>
          <span>World view</span>
        </button>
        <div class="hq-map-hint" id="hq-map-hint"></div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  const get = id => overlay.querySelector('#'+id);
  const trail = window.LQTrail.create(get('hq-canvas'), get('hq-overview'));
  const roadmap = document.querySelectorAll('body > header, body > main');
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
    showOverlay();
  }
  function openDays(year,month,weekNumber) {
    yr=Number(year);mo=Number(month); const found=getWeeks(yr,mo).find(w=>w.number===Number(weekNumber));
    if(!found)return;
    week=found;level='days';nodes=getDays(week);
    const today=dateKey(new Date());const idx=nodes.findIndex(d=>dateKey(d.date)===today);
    selected=Math.max(0,idx);
    showOverlay();
  }
  function showOverlay() {
    overlay.hidden = false;
    document.body.classList.add('hq-active');
    roadmap.forEach(element => { element.inert = true; });
    refresh();
    get('hq-canvas').querySelector('[aria-current=true]').focus({preventScroll:true});
  }
  function close(view = 'focus') {
    overlay.hidden = true;
    document.body.classList.remove('hq-active');
    roadmap.forEach(element => { element.inert = false; });
    selectMonthChapter(mo, yr, view);
    by('map').querySelector('[aria-current=true]')?.focus({preventScroll:true});
  }
  function back() {
    if (level === 'days') openWeeks(yr, mo, week.number);
    else close();
  }
  function enterYear(year) {
    window.LQRoadmap.selectYear(year);
  }
  function openToday() {
    by('welcome').hidden = true;
    const now = new Date();
    const year = now.getFullYear(), month = now.getMonth();
    const today = localDate(year, month, now.getDate());
    const created = !chapters.some(chapter => Number(chapter.year) === year);
    if (created) window.LQRoadmap.addYear({year, silent:true});
    const row = getWeeks(year, month).find(w => today >= w.visibleStart && today <= w.visibleEnd);
    openDays(year, month, row.number);
    editStop();
    if (created) by('hq-save').textContent = `Added ${year} to your roadmap`;
  }
  window.LQHierarchy={openWeeks,openDays,enterYear,close,openToday};
  by('today').onclick = get('hq-today').onclick = openToday;
  get('hq-exit').onclick = () => close();
  get('hq-back').onclick = back;
  get('hq-edit-stop').onclick = editStop;
  get('hq-month-vision').onclick = () => window.LQMonthVisions.openMonth(yr, mo);

  function nodeHeading(n) {return entry(n.id).title?.trim() || n.label;}
  function completed(n) {return Boolean(entry(n.id).done);}
  function nodeProgress(n) {
    const plans = [entry(n.id)];
    if (level === 'weeks') {
      for (const d of getDays(n)) {
        if (hierarchyState[d.id]) plans.push(hierarchyState[d.id]);
      }
    }
    return planProgress(plans);
  }
  function stopPlan(node) {
    const isWeek = level === 'weeks';
    const record = entry(node.id);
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
      save: () => savePlans(HIERARCHY_STORAGE, hierarchyState),
      refresh() {
        renderSidebar();
        renderMarkers();
      }
    };
  }
  function editStop() {
    window.LQEditor.open(stopPlan(nodes[selected]));
  }

  // Context controls: Return to the exact parent on every level.
  function breadcrumbs(){
    const dest=get('hq-crumbs');dest.replaceChildren();
    const mk=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;dest.append(b);};
    mk('Years',()=>close('world'));
    mk(`${yr} months`,()=>close('months'));
    if(level==='days')mk(`${MONTHS[mo]} weeks`,back);
    const last=document.createElement('strong');last.textContent=level==='weeks'?`${MONTHS[mo]} weeks`:`${week.label} · days`;dest.append(last);
  }
  function refresh(){
    get('hq-path').textContent=level==='weeks'?'THE WEEK ROAD':'THE DAY ROAD';
    get('hq-side-title').textContent=level==='weeks'?`${MONTHS[mo]} ${yr}`:`${MONTHS[mo]} · ${week.label}`;
    get('hq-side-sub').textContent=level==='weeks'?'Select a week to see its days.':'Select a day to view its plan.';
    get('hq-map-title').textContent=level==='weeks'?'THE WEEKLY TRAIL':'THE DAILY PATH';
    get('hq-map-hint').textContent=level==='weeks'?'Tap a week for photos and days':'Tap a day for photos and plans';
    breadcrumbs();
    renderSidebar();
    renderMarkers();
  }
  function renderSidebar(){
    const box=get('hq-list');box.replaceChildren();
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
      // The list still offers a direct route to days and to the planning editor.
      b.onclick=()=>{if(level==='weeks')openDays(yr,mo,n.number);else chooseStop(i);};
      const row=document.createElement('div');row.className='hq-nav-row';row.append(b);
      const photos=document.createElement('button');
      photos.type='button';
      photos.className='hq-stop-photos';
      photos.title=`Photos for ${n.label} · ${n.subtitle}`;
      photos.setAttribute('aria-label',photos.title);
      photos.append(by('dream-add-photo').querySelector('svg').cloneNode(true));
      photos.onclick=()=>openStopDream(i);
      const edit=document.createElement('button');edit.type='button';edit.className='hq-stop-edit';
      edit.textContent='✎';edit.title='Edit '+n.label+' goals and photos';
      edit.setAttribute('aria-label',edit.title);
      edit.onclick=()=>{
        chooseStop(i);
        editStop();
      };
      row.append(photos,edit);box.append(row);
    });
    get('hq-progress-bar').parentElement.hidden = !total;
    get('hq-progress-bar').style.width = (total ? done / total * 100 : 0) + '%';
    const parts = [];
    if (total) parts.push(`${done} of ${total} ${total === 1 ? 'quest' : 'quests'} complete`);
    if (achieved) parts.push(`${achieved} ${achieved === 1 ? level.slice(0,-1) : level} achieved`);
    get('hq-progress-label').textContent = parts.join(' · ') || 'No quests yet';
    const current = box.querySelector('.active')?.parentElement;
    if (current && box.scrollWidth > box.clientWidth) {
      const offset = current.getBoundingClientRect().left - box.getBoundingClientRect().left;
      if (offset < 0 || offset + current.offsetWidth > box.clientWidth) box.scrollLeft += offset;
    }
  }
  function chooseStop(i) {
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
    trail.show(nodes.map((node, i) => ({
      kind: isDay ? 'day' : 'week',
      title: nodeHeading(node),
      date: isDay ? dateCaption(node.date) : node.subtitle,
      highlight: isDay && dateKey(node.date) === today ? 'Today' : '',
      counts: nodeProgress(node),
      done: completed(node),
      open: () => openStopDream(i)
    })), selected);
  }
})();
