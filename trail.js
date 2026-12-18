/* Shared painted map, route and interactive markers for all four planning levels. */
window.LQTrail = (() => {
  'use strict';
  const width = 1024, height = 1536;
  // Blend the summit into the foot of the following year's route.
  const stride = height - 128;

  // Each 1024 × 1536 illustration has its own road. Short weeks use just
  // the section between the gate and the bridge.
  const routes = {
    forest: {
      start: 'M442 1376 C430 1335 571 1301 557 1225 S492 1142 563 1074 C651 991 543 976 469 904',
      short: 'M469 904',
      crossing: 'C390 830 516 837 417 744 C398 695 527 682 627 642 S593 541 554 513',
      end: 'C509 479 587 461 521 429 S311 367 408 313 C484 272 636 250 530 203 S429 175 375 137',
      join: 'C340 75 435 22 442 ' + (1376 - stride)
    },
    battlefield: {
      start: 'M546 1376 C501 1322 434 1282 477 1206 S635 1103 573 1024 Q537 959 465 904',
      short: 'M465 904',
      crossing: 'C426 870 536 820 483 753 S701 646 677 577 Q647 536 586 505',
      end: 'C548 481 561 447 494 411 S339 338 461 285 S611 224 476 188 S413 162 434 137',
      join: 'C381 95 488 35 546 ' + (1376 - stride)
    }
  };
  function routePath(count, connected = false) {
    const route = routes[document.documentElement.dataset.scenery];
    if (count < 4) return route.short + route.crossing;
    return route.start + route.crossing + route.end + (connected ? route.join : '');
  }

  // Measure one painting once per stop count, regardless of zoom or year count.
  const samples = new Map();
  function sampleTrail(count) {
    const key = document.documentElement.dataset.scenery + count;
    if (samples.has(key)) return samples.get(key);
    const route = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    route.setAttribute('d', routePath(count));
    const length = route.getTotalLength();
    const bottom = route.getPointAtLength(0), top = route.getPointAtLength(length);
    // Equal vertical spacing keeps dates apart even where the road turns.
    // The trail goes uphill continuously, so search its length for each row.
    const points = Array.from({length:count}, (_, i) => {
      if (i === 0) return bottom;
      if (i === count - 1) return top;
      const y = bottom.y - (bottom.y - top.y) * i / (count - 1);
      let low = 0, high = length;
      while (high - low > .25) {
        const mid = (low + high) / 2;
        if (route.getPointAtLength(mid).y > y) low = mid;
        else high = mid;
      }
      return route.getPointAtLength(high);
    });
    samples.set(key, points);
    return points;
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

  const crown = `
    <path fill="var(--shade)" d="m12 23 10 4 10-11 10 11 10-4-5 19H17Z"/>
    <path fill="var(--metal)" d="m11 22 13 10 8-16 8 16 13-10-6 19H17Z"/>
    <path fill="var(--shine)" d="m11 22 13 10-7 9Zm21-6v25h-9Zm21 6-6 19-7-9Z"/>
    <path fill="#23413a" d="m32 29 3.5 5-3.5 5-3.5-5Z"/>
    <path fill="var(--shine)" d="m32 5 1.8 5.2L39 12l-5.2 1.8L32 19l-1.8-5.2L25 12l5.2-1.8Z"/>
    <circle cx="11" cy="21" r="2.5" fill="var(--shine)"/>
    <circle cx="53" cy="21" r="2.5" fill="var(--shine)"/>
    <path d="M18 45Q32 48 46 45" stroke="var(--metal)" stroke-width="3.5" stroke-linecap="round"/>`;
  const sunrise = `
    <path d="M32 11v5m-11-2 2.5 4.5M13 22l4.5 2.5M43 14l-2.5 4.5M51 22l-4.5 2.5" stroke="var(--shine)" stroke-width="2.6" stroke-linecap="round"/>
    <path fill="var(--metal)" d="M20 33a12 12 0 0 1 24 0Z"/>
    <path fill="var(--shine)" d="M20 33a12 12 0 0 1 12-12q-7 4-7 12Z"/>
    <path d="M11 33h42M17 39h21m5 0h4M24 45h16M29 51h6" stroke="var(--shine)" stroke-width="2.6" stroke-linecap="round"/>`;
  const emblems = {year:crown, month:sunrise, week:summit, day:compass};

  // These ornaments share the marker's hit area and accessible name.
  const traveler = `
    <picture>
      <source media="(prefers-reduced-motion:no-preference)" srcset="assets/viking.svg?v=1a#motion">
      <img class="hq-traveler" src="assets/viking.svg?v=1" alt="" draggable="false">
    </picture>`;
  const victoryFlag = `
    <svg class="hq-flag" viewBox="0 0 44 44" fill="none" stroke-linejoin="round">
      <path d="M41 42L31 4" stroke="#111523" stroke-width="6" stroke-linecap="round"/>
      <path d="M41 42L31 4" stroke="#ffda83" stroke-width="3"/>
      <path d="M32 7C21 1 13 16 2 10L10 18L6 30C19 34 24 19 37 25Z" fill="#037961" stroke="#101821" stroke-width="4"/>
      <path d="M32 7C21 1 13 16 2 10L10 18L6 30C19 34 24 19 37 25Z" stroke="#ffe29d" stroke-width="2"/>
      <path d="M21 10L24 14L30 15L25 18L24 24L21 20L15 19L20 16Z" fill="#fff5b5"/>
      <circle cx="31" cy="4" r="3.2" fill="#fff1a1" stroke="#301a16" stroke-width="1.5"/>
    </svg>`;

  function makeMarker(stop, current) {
    const {kind, title, date, highlight, counts, done, open, openPhotos, compact} = stop;
    const point = document.createElement('div');
    point.className = 'hq-point';
    point.classList.toggle('is-current', current);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'hq-marker';
    button.dataset.kind = kind;
    button.classList.toggle('is-done', Boolean(done));
    button.setAttribute('aria-current', String(current));
    button.setAttribute('aria-haspopup', 'dialog');
    const info = [title, date, highlight].filter(Boolean);
    if (counts?.total) info.push(`${counts.done} of ${counts.total} ${counts.total === 1 ? 'quest' : 'quests'} complete`);
    if (done) info.push('Completed');
    button.setAttribute('aria-label', 'Open ' + info.join(', '));
    button.title = info.join(' · ');
    button.innerHTML = `
      <span class="hq-dial" aria-hidden="true">
        <svg viewBox="0 0 64 64" fill="none">
          <circle cx="32" cy="32" r="29" stroke="var(--metal)" stroke-width="2.6" stroke-dasharray="1 4.06" opacity=".63"/>
          ${done ? check : emblems[kind]}
        </svg>
        ${current ? traveler : ''}
        ${done ? victoryFlag : ''}
      </span>
      <span class="hq-tag" aria-hidden="true">
        <span class="hq-tag-title"></span>
        <span class="hq-tag-date"></span>
        ${counts?.total ? `<span class="hq-tag-count">${counts.done}/${counts.total}</span>` : ''}
      </span>`;
    button.querySelector('.hq-tag-title').textContent = title;
    const subtitle = button.querySelector('.hq-tag-date');
    if (highlight) {
      const badge = document.createElement('b');
      badge.textContent = highlight;
      subtitle.append(badge, ' · ');
    }
    subtitle.append(date);
    if (compact) {
      const short = document.createElement('span');
      short.className = 'hq-tag-compact';
      short.textContent = compact;
      button.querySelector('.hq-tag').append(short);
    }
    button.onclick = open;

    const camera = document.createElement('button');
    camera.type = 'button';
    camera.className = 'hq-camera';
    camera.setAttribute('aria-label', `Photos for ${title}, ${date}`);
    camera.setAttribute('aria-haspopup', 'dialog');
    camera.title = `Photos for ${title} · ${date}`;
    camera.append(document.getElementById('dream-add-photo').querySelector('svg').cloneNode(true));
    camera.onclick = openPhotos;
    point.append(button, camera);
    return point;
  }

  function landscape(count, connected) {
    const tile = document.createElement('div');
    tile.className = 'hq-landscape';
    if (count > 1) {
      const path = routePath(count, connected);
      tile.innerHTML = `
        <svg viewBox="0 0 1024 1536" fill="none" aria-hidden="true">
          <path class="hq-route-edge" vector-effect="non-scaling-stroke" d="${path}"/>
          <path class="hq-route-light" vector-effect="non-scaling-stroke" d="${path}"/>
        </svg>`;
    }
    return tile;
  }

  function create(terrain, overview, {sectionSize} = {}) {
    const roadmap = Boolean(sectionSize);
    terrain.classList.add('hq-terrain');
    terrain.innerHTML = '<div class="hq-scene"><div class="hq-panels"></div><div class="hq-markers"></div></div>';
    const scene = terrain.querySelector('.hq-scene');
    const panels = scene.firstElementChild;
    const markers = scene.lastElementChild;
    let stops = [], points = [], visible = [];
    let selected = 0, focus = 0, view = 'focus', centered = -1;
    let cameraTop = 0, minTop = 0, maxTop = 0, scale = 1, mapWidth = 0, mapHeight = 0;
    let drag = null;
    let fadeInset = 0;

    function render(lookAt) {
      centered = -1;
      terrain.classList.toggle('is-empty', !stops.length);
      if (!stops.length) {
        points = visible = [];
        minTop = maxTop = 0;
        panels.replaceChildren();
        markers.replaceChildren();
        terrain.classList.remove('is-wide');
        overview.hidden = true;
        scene.removeAttribute('style');
        position(0);
        return;
      }
      // The full trail joins consecutive years. The two zoomed-out views
      // fit either the year markers or one year's months onto one painting.
      visible = stops;
      focus = selected;
      if (roadmap && view === 'world' && stops.length === sectionSize) view = 'months';
      if (roadmap && view === 'world') {
        visible = stops.filter(stop => stop.kind === 'year');
        focus = Math.floor(selected / sectionSize);
      } else if (view === 'months') {
        focus = selected % sectionSize;
        const start = selected - focus;
        visible = stops.slice(start, start + sectionSize);
      }
      const count = roadmap && view === 'focus' ? sectionSize : visible.length;
      const sections = visible.length / count;
      const path = sampleTrail(count);
      panels.replaceChildren(...Array.from({length:sections}, (_, i) => landscape(count, i > 0)));
      points = visible.map((_, i) => {
        const p = path[i % count];
        const offset = (sections - 1 - Math.floor(i / count)) * stride;
        return {x:p.x, y:p.y + offset};
      });
      const restoreFocus = markers.contains(document.activeElement);
      markers.replaceChildren(...visible.map((stop, i) => {
        const point = makeMarker(stop, i === focus);
        point.addEventListener('focusin', event => {
          if (event.target.matches(':focus-visible') && minTop !== maxTop) position(i);
        });
        return point;
      }));
      position(lookAt ?? focus);
      if (restoreFocus) markers.children[focus].firstElementChild.focus({preventScroll:true});
    }

    function panTo(top, target) {
      cameraTop = Math.max(minTop, Math.min(maxTop, top));
      scene.style.transform = `translate3d(-50%, ${cameraTop}px, 0)`;
      window.LQScenery.position(scene, mapWidth, mapHeight, cameraTop, scale, panels.childElementCount, stride);
      let nearest = focus, distance = Infinity;
      points.forEach((point, i) => {
        const y = cameraTop + point.y * scale;
        if (Math.abs(y - mapHeight / 2) < distance) {
          nearest = i;
          distance = Math.abs(y - mapHeight / 2);
        }
        // Fade markers near the viewport edges.
        const edge = Math.min(y, mapHeight - y) - fadeInset;
        const opacity = minTop === maxTop ? 1 : Math.min(1, Math.max(0, edge / 22));
        const group = markers.children[i];
        group.style.opacity = opacity;
        group.style.pointerEvents = opacity >= .5 ? '' : 'none';
      });
      centered = target ?? nearest;
    }

    function position(index) {
      const w = terrain.clientWidth, h = terrain.clientHeight;
      if (!w || !h) return;
      if (!points.length) {
        // Match the cover sizing and vertical position of the empty map.
        const cover = Math.max(w / width, h / height);
        window.LQScenery.position(scene, w, h, (h - cover * height) * .53, cover, 1, stride);
        return;
      }
      const first = points[0], last = points[points.length - 1];
      const span = first.y - last.y;
      mapWidth = w;
      mapHeight = h;
      const compact = h < 450;
      const dense = (compact && points.length >= 6) || (roadmap && points.length >= 10);
      const inset = dense ? (compact ? 26 : 42) : Math.min(68, Math.max(48, h * .1));
      // On narrow screens keep the camp and the fires either side of the
      // battlefield road in view, with at least 58px between month markers.
      const battle = document.documentElement.dataset.scenery === 'battlefield';
      const roadZoom = battle ? Math.max(.57, w / 660) : (w - 76) / 326;
      const zoom = roadmap ? Math.min(1.16, roadZoom, h / 400) : Math.min(.74, w / (battle ? 590 : 490));
      // Even on a tall phone, leave enough painting below a single day
      // to put its marker at the center of the screen.
      // On phones the checklist sits below the marker. Keep the same focal
      // point when there is room, otherwise move up and extend the painting.
      let centerY = h / 2;
      if (terrain.classList.contains('is-today')) {
        const card = document.getElementById('today-card');
        const narrow = card.offsetLeft + card.offsetWidth > w / 2 - 130;
        if (narrow) centerY = Math.min(centerY, card.offsetTop - 58);
        centerY = Math.max(centerY, 50);
        terrain.style.setProperty('--traveler-space', Math.max(0,centerY - 48) + 'px');
      }
      const normal = Math.max(w / width, h / height, zoom, span ? 0 : (h - centerY) / (height - first.y));
      const fit = span > 0 ? Math.max(1, h - 2 * inset) / span : normal;
      overview.hidden = span === 0 || (!roadmap && span * normal <= h - 184);
      if (overview.hidden) view = 'focus';
      const overviewMode = view !== 'focus';
      // Very long lists of years can still pan at a readable minimum spacing.
      scale = overviewMode ? Math.max(fit, 29 * (points.length - 1) / span) : normal;
      const gap = span * scale / Math.max(1, points.length - 1);
      const tight = points.length > 1 && gap < (roadmap && !overviewMode ? 76 : 90);
      const tiny = tight && gap < 52;
      // Leave room for the dial and the neighboring stop, even in landscape.
      const topRoom = (h - (overview.hidden ? span * scale : 0)) / 2;
      const space = Math.min(104, topRoom - (w <= 820 ? 38 : 46),
        span ? gap - (w <= 820 ? 66 : 80) : Infinity);
      terrain.style.setProperty('--trail-headroom', (space >= 40 ? space : 0) + 'px');
      fadeInset = overviewMode ? inset - 22 : 18;
      terrain.classList.toggle('is-wide', overviewMode);
      terrain.classList.toggle('is-tight', tight);
      terrain.classList.toggle('is-tiny', tiny);
      overview.setAttribute('aria-pressed', String(overviewMode));
      overview.querySelector('span').textContent = overviewMode ? 'Focus view' : 'World view';
      scene.style.width = `${width * scale}px`;
      const sceneHeight = height + (panels.childElementCount - 1) * stride;
      scene.style.height = `${sceneHeight * scale}px`;
      Array.from(panels.children).forEach((panel, i) => {
        panel.style.top = `${i * stride * scale}px`;
      });
      points.forEach((point, i) => {
        const group = markers.children[i];
        const x = w / 2 + (point.x - width / 2) * scale;
        // Keep the camp in view where the label fits to the right.
        const camp = battle && roadmap && !overviewMode && i % sectionSize === 3 &&
          w - x >= (visible[i].title === visible[i].compact ? 140 : 300);
        const left = tiny ? i % 2 === 1 : x > w / 2 && !camp;
        const room = left ? x : w - x;
        // Move the camera past the label if the dial approaches a screen edge.
        const inline = w - room < (tight ? 68 : 92);
        group.classList.toggle('label-left', left);
        group.classList.toggle('camera-inline', inline);
        group.style.left = `${point.x * scale}px`;
        group.style.top = `${point.y * scale}px`;
        group.style.setProperty('--room', `${room - (inline ? 46 : 0)}px`);
      });
      if (overview.hidden) {
        const center = centerY - (first.y + last.y) * scale / 2;
        minTop = maxTop = Math.max(h - sceneHeight * scale, Math.min(0, center));
      } else if (overviewMode) {
        maxTop = inset - last.y * scale;
        minTop = Math.min(maxTop, h - inset - first.y * scale);
      } else {
        const start = roadmap && compact ? h * .64 : h / 2;
        minTop = Math.max(h - sceneHeight * scale, start - first.y * scale);
        maxTop = Math.min(0, h / 2 - last.y * scale);
      }
      if (maxTop - minTop < .1) minTop = maxTop;
      terrain.classList.toggle('is-fixed', minTop === maxTop);
      panTo(h / 2 - points[index].y * scale, index);
    }

    // Dragging from a label should pan the map without opening a plan or gallery.
    terrain.onpointerdown = event => {
      if (event.button !== 0 || !event.isPrimary || minTop === maxTop) return;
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
      if (minTop === maxTop || event.ctrlKey) return;
      event.preventDefault();
      panTo(cameraTop - event.deltaY * (event.deltaMode === 1 ? 16 : 1));
    };
    overview.onclick = () => {
      view = view === 'focus' ? 'world' : 'focus';
      render();
    };
    const resize = new ResizeObserver(() => position(focus));
    resize.observe(terrain);
    if (!roadmap) resize.observe(document.getElementById('today-card'));
    window.addEventListener('lifequest:scenery-change', () => render(centered < 0 ? focus : centered));

    function center() {
      view = 'focus';
      render();
    }
    return {
      show(items, index, initialView = 'focus') {
        stops = items;
        selected = index;
        view = initialView;
        render();
      },
      center
    };
  }

  return {create};
})();
