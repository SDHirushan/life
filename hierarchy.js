/* Life Quest week and day planners, opened from a month on the unified roadmap. */
(() => {
  'use strict';
  const by = id => document.getElementById(id);
  if (typeof chapters === 'undefined' || typeof switchMode !== 'function' || !by('map')) {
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
        <div id="hq-canvas" role="group" aria-label="Travel along the trail">
          <div id="hq-scene">
            <svg class="hq-landscape" viewBox="0 0 1024 1536" aria-hidden="true">
              <image href="assets/mission-trail.png" width="1024" height="1536"/>
              <path id="hq-route" fill="none" vector-effect="non-scaling-stroke"/>
              <use href="#hq-route" class="hq-route-edge"/>
              <use href="#hq-route" class="hq-route-light"/>
            </svg>
            <div id="hq-markers"></div>
          </div>
        </div>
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
  const terrain = get('hq-canvas');
  const scene = get('hq-scene');
  const route = get('hq-route');
  const markers = get('hq-markers');
  const overview = get('hq-overview');
  let level='weeks', yr=new Date().getFullYear(), mo=0, week=null, nodes=[], selected=0;
  let points = [], overviewMode = false;
  let cameraTop = 0, minTop = 0, maxTop = 0, scale = 1, mapHeight = 0;
  let drag = null;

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
  function openWeeks(year,month) {
    year=Number(year);month=Number(month);
    if(!Number.isInteger(year)||year<1900||year>2200||!Number.isInteger(month)||month<0||month>11)return;
    yr=year;mo=month;week=null;level='weeks';nodes=getWeeks(yr,mo);
    const now=new Date(), today=localDate(now.getFullYear(),now.getMonth(),now.getDate());
    const idx=nodes.findIndex(w=>today>=w.visibleStart && today<=w.visibleEnd);
    selected=Math.max(0,idx);
    overlay.hidden=false;document.body.classList.add('hq-active');
    refresh();
  }
  function openDays(year,month,weekNumber) {
    yr=Number(year);mo=Number(month); const found=getWeeks(yr,mo).find(w=>w.number===Number(weekNumber));
    if(!found)return;
    week=found;level='days';nodes=getDays(week);
    const today=dateKey(new Date());const idx=nodes.findIndex(d=>dateKey(d.date)===today);
    selected=Math.max(0,idx);
    overlay.hidden=false;document.body.classList.add('hq-active');
    refresh();
  }
  function close() {
    overlay.hidden = true;
    document.body.classList.remove('hq-active');
  }
  function back() {
    if (level === 'days') openWeeks(yr, mo);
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
    else enterYear(year);
    selectMonthChapter(month, true);
    const row = getWeeks(year, month).find(w => today >= w.visibleStart && today <= w.visibleEnd);
    openDays(year, month, row.number);
    editStop();
    if (created) by('hq-save').textContent = `Added ${year} to your roadmap`;
  }
  window.LQHierarchy={openWeeks,openDays,enterYear,close,openToday};
  by('today').onclick = get('hq-today').onclick = openToday;
  get('hq-exit').onclick = close;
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
    mk('Years',()=>{close();switchMode('years');});
    mk(`${yr} months`,()=>{close();enterYear(yr);});
    if(level==='days')mk(`${MONTHS[mo]} weeks`,()=>openWeeks(yr,mo));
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
    buildTrail();
    overviewMode = false;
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
    overviewMode = false;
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

  // Coordinates follow the bends, gate and bridge in the 1024 × 1536 trail art.
  const trail = [
    'M 442 1376 C 430 1335 571 1301 557 1225 S 492 1142 563 1074',
    'C 651 991 543 976 469 904 S 514 839 417 744',
    'C 398 695 527 682 627 642 S 593 541 554 513',
    'C 509 479 587 461 521 429 S 311 367 408 313',
    'C 484 272 636 250 530 203 S 429 175 375 137'
  ];

  function buildTrail() {
    // Short weeks share a section of the same painting at its natural aspect.
    const short = nodes.length < 4;
    route.setAttribute('d', short
      ? 'M 469 904 C 390 830 516 837 417 744 ' + trail[2]
      : trail.join(' '));
    route.style.visibility = nodes.length === 1 ? 'hidden' : 'visible';
    const length = route.getTotalLength();
    const bottom = route.getPointAtLength(0), top = route.getPointAtLength(length);
    // Equal vertical spacing keeps dates apart even where the road turns.
    // The trail goes uphill continuously, so search its length for each row.
    points = nodes.map((_, i) => {
      if (i === nodes.length - 1) return top;
      if (i === 0) return bottom;
      const y = bottom.y - (bottom.y - top.y) * i / (nodes.length - 1);
      let low = 0, high = length;
      while (high - low > .25) {
        const mid = (low + high) / 2;
        if (route.getPointAtLength(mid).y > y) low = mid;
        else high = mid;
      }
      return route.getPointAtLength(high);
    });
  }

  // Inline vector emblems stay crisp when the map zooms or the screen rotates.
  const compass = `
    <g transform="rotate(16 32 32)">
      <path fill="var(--shade)" d="M18 18 32 26 46 18 38 32 46 46 32 38 18 46 26 32Z"/>
      <path fill="var(--metal)" d="M32 6 38 26 58 32 38 38 32 58 26 38 6 32 26 26Z"/>
      <path fill="var(--shine)" d="M32 6V32L26 26ZM58 32H32L38 26ZM32 58V32L38 38ZM6 32H32L26 38Z"/>
      <circle cx="32" cy="32" r="5" fill="#122a28" stroke="var(--shine)" stroke-width="1.3"/>
      <circle cx="32" cy="32" r="2.2" fill="var(--shine)"/>
    </g>`;
  const summit = `
    <path d="M31 26V10" stroke="var(--shine)" stroke-width="2" stroke-linecap="round"/>
    <path fill="var(--metal)" d="M32 10Q36 8 40 11T49 11L46 15 49 19Q44 22 39 19T32 19Z"/>
    <path fill="var(--shade)" d="M9 46 20 30 24 34 31 22 40 34 44 29 55 46Z"/>
    <path fill="var(--shine)" d="M9 46 20 30 17 40 24 34 31 22 40 34 33 31 31 36 28 32 20 46Z"/>
    <path fill="var(--metal)" d="M33 31 40 34 44 29 55 46 44 36 41 41Z"/>
    <path d="M19 50H45" stroke="var(--metal)" stroke-width="1.5" stroke-linecap="round"/>`;
  const check = `<path d="m17 32 10 10 20-21" fill="none" stroke="var(--shine)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;

  function renderMarkers() {
    const today = dateKey(new Date());
    markers.replaceChildren(...nodes.map((node, i) => {
      const button = document.createElement('button');
      const done = completed(node);
      const current = i === selected;
      const isDay = level === 'days';
      const title = nodeHeading(node);
      const date = isDay ? dateCaption(node.date) : node.subtitle;
      const counts = nodeProgress(node);
      const isToday = isDay && dateKey(node.date) === today;
      button.type = 'button';
      button.className = 'hq-marker';
      button.classList.toggle('is-done', done);
      button.setAttribute('aria-current', String(current));
      button.setAttribute('aria-haspopup', 'dialog');
      const info = [title, date];
      if (isToday) info.push('Today');
      if (counts.total) info.push(`${counts.done} of ${counts.total} quests complete`);
      if (done) info.push('Completed');
      button.setAttribute('aria-label', 'Open ' + info.join(', '));
      button.innerHTML = `
        <span class="hq-dial" aria-hidden="true">
          <svg viewBox="0 0 64 64" fill="none">
            <circle cx="32" cy="32" r="29" stroke="var(--metal)" stroke-width="2.6" stroke-dasharray="1 4.06" opacity=".63"/>
            ${done ? check : isDay ? compass : summit}
          </svg>
        </span>
        <span class="hq-tag" aria-hidden="true">
          <span class="hq-tag-title"></span>
          <span class="hq-tag-date">${isToday ? '<b>Today</b> · ' : ''}${date}</span>
          ${counts.total ? `<span class="hq-tag-count">${counts.done}/${counts.total}</span>` : ''}
        </span>`;
      button.querySelector('.hq-tag-title').textContent = title;
      button.title = info.join(' · ');
      button.onclick = () => openStopDream(i);
      button.onfocus = () => {
        // Keyboard navigation can reach a stop outside the current crop.
        if (button.matches(':focus-visible') && !overviewMode) positionTrail(i);
      };
      return button;
    }));
    positionTrail(selected);
  }

  function panTo(top) {
    cameraTop = Math.max(minTop, Math.min(maxTop, top));
    scene.style.transform = `translate3d(-50%, ${cameraTop}px, 0)`;
    // Fade distant stops before they slide under the map controls.
    points.forEach((point, i) => {
      const y = cameraTop + point.y * scale;
      const edge = Math.min(y, mapHeight - y);
      const opacity = overviewMode ? 1 : Math.min(1, Math.max(0, (edge - 54) / 32));
      const button = markers.children[i];
      button.style.opacity = opacity;
      button.style.pointerEvents = opacity ? '' : 'none';
    });
  }

  function positionTrail(focus) {
    if (overlay.hidden || !points.length) return;
    const width = terrain.clientWidth, height = terrain.clientHeight;
    if (!width || !height) return;
    const first = points[0], last = points[points.length - 1];
    const span = first.y - last.y;
    mapHeight = height;
    const compact = height < 450;
    const dense = compact && points.length >= 6;
    const inset = dense ? 68 : Math.min(100, Math.max(86, height * .18));
    const bottomInset = compact ? (dense ? 27 : 51) : inset;
    const normal = Math.max(width / 1024, height / 1536, Math.min(.74, width / 490));
    const fit = span > 0 ? Math.max(1, height - inset - bottomInset) / span : normal;
    overview.hidden = span === 0 || span * normal <= height - 184;
    if (overview.hidden) overviewMode = false;
    scale = overviewMode ? fit : normal;
    const gap = span * scale / Math.max(1, points.length - 1);
    const tight = points.length > 1 && gap < 90;
    const tiny = tight && gap < 52;
    terrain.classList.toggle('is-compact', compact);
    terrain.classList.toggle('is-wide', overviewMode);
    terrain.classList.toggle('is-tight', tight);
    terrain.classList.toggle('is-tiny', tiny);
    overview.setAttribute('aria-pressed', String(overviewMode));
    overview.querySelector('span').textContent = overviewMode ? 'Focus view' : 'World view';
    scene.style.width = `${1024 * scale}px`;
    scene.style.height = `${1536 * scale}px`;

    points.forEach((point, i) => {
      const button = markers.children[i];
      const x = width / 2 + (point.x - 512) * scale;
      const left = tiny ? i % 2 === 1 : x > width / 2;
      const room = left ? x : width - x;
      button.classList.toggle('label-left', left);
      button.style.left = `${point.x * scale}px`;
      button.style.top = `${point.y * scale}px`;
      button.style.setProperty('--room', `${room}px`);
    });
    if (overview.hidden) {
      // A short week fits without zooming. Keep both ends visible even
      // when the selected date is the first or last day in the week.
      const center = height / 2 - (first.y + last.y) * scale / 2;
      minTop = maxTop = Math.max(height - 1536 * scale, Math.min(0, center));
    } else if (overviewMode) {
      minTop = maxTop = inset - last.y * scale;
    } else {
      minTop = Math.max(height - 1536 * scale, height / 2 - first.y * scale);
      maxTop = Math.min(0, height / 2 - last.y * scale);
    }
    panTo(height / 2 - points[focus].y * scale);
  }

  // Dragging from a label should pan the map without opening its gallery.
  terrain.onpointerdown = event => {
    if (event.button !== 0 || !event.isPrimary || overviewMode) return;
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY, top:cameraTop, moved:false};
  };
  terrain.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(event.clientX - drag.x, dy) < 7) return;
    if (!drag.moved) {
      drag.moved = true;
      terrain.setPointerCapture(event.pointerId);
      terrain.classList.add('is-dragging');
    }
    panTo(drag.top + dy);
  };
  terrain.onpointercancel = terrain.onpointerup = terrain.onlostpointercapture = event => {
    // A touch initially belongs to the icon. Ignore its capture loss when
    // the parent starts handling the drag.
    if (event.type === 'lostpointercapture' && event.target !== terrain) return;
    if (drag?.id !== event.pointerId) return;
    drag = null;
    terrain.classList.remove('is-dragging');
  };
  terrain.onwheel = event => {
    if (overviewMode || minTop === maxTop || event.ctrlKey) return;
    event.preventDefault();
    panTo(cameraTop - event.deltaY * (event.deltaMode === 1 ? 16 : 1));
  };
  overview.onclick = () => {
    overviewMode = !overviewMode;
    positionTrail(selected);
  };
  new ResizeObserver(() => positionTrail(selected)).observe(terrain);

  // An empty roadmap has no month to edit yet.
  const monthPhotos = document.createElement('button');
  monthPhotos.id = 'hq-photo-month';
  monthPhotos.type = 'button';
  monthPhotos.textContent = 'Month photos';
  monthPhotos.title = 'Open month photos and plans';
  monthPhotos.onclick = () => window.LQMonthVisions.openMonth(selectedYear, selectedMonthIdx);
  by('overview').before(monthPhotos);
  function updateMonthButton() {
    monthPhotos.hidden = !window.LQRoadmap.hasYears;
  }
  updateMonthButton();
  window.addEventListener('lifequest:roadmap-change', updateMonthButton);
})();
