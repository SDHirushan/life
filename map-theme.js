/* Map appearance and one shared weather layer for the currently visible map. */
window.LQScenery = (() => {
  'use strict';
  const root = document.documentElement;
  const dialog = document.getElementById('map-theme');
  const lighting = document.getElementById('theme-toggle');
  const motion = document.getElementById('map-effects');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const load = key => {
    try { return window.LQAccount.getItem(key); } catch { return null; }
  };
  function save(key, value) {
    try { window.LQAccount.setItem(key, value); } catch { /* Session only. */ }
  }
  let animate = load('lq-map-effects') !== 'off';
  let night = load('lifequest-map-mode') === 'night';
  root.dataset.scenery = load('lq-map-scenery') === 'forest' ? 'forest' : 'battlefield';

  function setLight() {
    root.classList.toggle('night-mode', night);
    lighting.textContent = night ? 'Day mode' : 'Night mode';
    lighting.setAttribute('aria-pressed', String(night));
    lighting.title = night ? 'Switch to day mode' : 'Switch to night mode';
  }
  setLight();
  lighting.onclick = () => {
    night = !night;
    save('lifequest-map-mode', night ? 'night' : 'day');
    setLight();
  };
  document.getElementById('map-theme-open').onclick = () => dialog.showModal();
  dialog.querySelector('.close').onclick = () => dialog.close();
  for (const choice of dialog.querySelectorAll('[name=scenery]')) {
    choice.checked = choice.value === root.dataset.scenery;
    choice.onchange = () => {
      root.dataset.scenery = choice.value;
      save('lq-map-scenery', choice.value);
      window.dispatchEvent(new Event('lifequest:scenery-change'));
      update();
    };
  }
  motion.onchange = () => {
    animate = motion.checked;
    save('lq-map-effects', animate ? 'on' : 'off');
    update();
  };

  // Positions in the battlefield illustration. The third value is the
  // radius of the firelight in image pixels.
  const fires = [
    [382,61,162], [813,201,90], [208,308,89], [289,822,80],
    [165,951,186], [631,930,80], [931,1074,178], [197,1136,120]
  ];
  const layer = document.createElement('canvas');
  layer.className = 'battle-weather';
  layer.setAttribute('aria-hidden', 'true');
  const ctx = layer.getContext('2d');
  let frame = 0, last = 0, viewport;
  const random = Array.from({length:240}, () => ({
    x:Math.random(), y:Math.random(), depth:Math.random(), phase:Math.random() * Math.PI * 2
  }));

  // Small cached textures keep the full-screen animation inexpensive.
  function sprite(color, smoke) {
    const image = document.createElement('canvas');
    image.width = image.height = 128;
    const brush = image.getContext('2d');
    for (let i = 0; i < (smoke ? 70 : 1); i++) {
      const angle = random[i].phase, offset = smoke ? random[i].x * 35 : 0;
      const x = 64 + Math.cos(angle) * offset, y = 64 + Math.sin(angle) * offset;
      const radius = smoke ? 10 + 18 * random[i].depth : 64;
      const g = brush.createRadialGradient(x, y, 0, x, y, radius);
      g.addColorStop(0, color);
      g.addColorStop(1, 'transparent');
      brush.fillStyle = g;
      brush.fillRect(0, 0, 128, 128);
    }
    return image;
  }
  const glow = sprite('#ff7019');
  const smoke = sprite('#7c808622', true);

  function fire(x, y, size, t) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = .21 + .045 * Math.sin(t * 5) + .025 * Math.sin(t * 11);
    ctx.drawImage(glow, x-size, y-size, size*2, size*2);
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 4; i++) {
      const age = (t / 8 + i / 4) % 1;
      const r = size * (.55 + age);
      ctx.globalAlpha = .45 * Math.sin(age * Math.PI);
      ctx.drawImage(smoke, x-r-age*size, y-r-age*size*1.35, 2*r, 2*r);
    }
    ctx.fillStyle = '#ffba5e';
    for (let i = 0; i < 15; i++) {
      const p = random[i];
      const age = (t * (.19 + p.depth * .2) + p.y) % 1;
      const left = x + size * (p.x - .5 - age * .65 + Math.sin(p.phase + t * 2) * .06);
      const top = y - age * size * 1.45;
      ctx.globalAlpha = Math.sin(Math.PI * age);
      ctx.fillRect(left, top, 1 + p.depth, 1 + 2 * p.depth);
    }
  }

  function draw(now) {
    frame = requestAnimationFrame(draw);
    if (now - last < 1000 / 30) return;
    last = now;
    const {w,h,top,scale,sections,stride} = viewport;
    const t = now / 1000;
    ctx.clearRect(0, 0, w, h);
    // Only visit panels intersecting the viewport, even on a long roadmap.
    const first = Math.max(0, Math.floor(-top / (stride * scale)) - 1);
    for (let i = first; i < sections && top + i*stride*scale < h + 350; i++) {
      for (const [cx,cy,r] of fires) {
        const x = w/2 + (cx-512)*scale, y = top + (cy+i*stride)*scale;
        const radius = r * scale;
        if (x < -radius || x > w + 2*radius || y < -radius || y > h + 2*radius) continue;
        fire(x, y, radius, t + cx*.07 + i);
      }
    }
    // Near raindrops are faster and leave a longer streak.
    const count = Math.min(random.length, Math.ceil(w*h / 3300));
    ctx.lineWidth = .85;
    ctx.strokeStyle = '#cee4f7';
    for (let i = 0; i < count; i++) {
      const p = random[i], speed = 230 + p.depth*350;
      const x = w + 4 - ((p.x + t*speed*.15/(w+8)) % 1) * (w+8);
      const y = ((p.y + t*speed/(h+24)) % 1) * (h+24) - 24;
      ctx.globalAlpha = .07 + p.depth*.16;
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.lineTo(x - speed*.004, y + speed*.026);
      ctx.stroke();
    }
  }

  function update() {
    const battle = root.dataset.scenery === 'battlefield';
    document.querySelector('meta[name=theme-color]').content = battle ? '#11161c' : '#111e1c';
    motion.disabled = !battle || reduce.matches;
    motion.checked = animate && !motion.disabled;
    document.getElementById('motion-note').textContent = !battle ? 'Available with Battlefield' :
      reduce.matches ? 'Paused by your device’s reduced motion setting' : '';
    layer.hidden = !motion.checked;
    const run = viewport && ctx && !layer.hidden && !document.hidden && !document.querySelector('dialog[open]');
    if (run && !frame) frame = requestAnimationFrame(draw);
    if (!run && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }
  reduce.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  document.addEventListener('toggle', event => {
    if (event.target.localName === 'dialog') update();
  }, true);
  update();

  // Render between the artwork and the buttons. Counter the camera movement
  // so the canvas stays viewport-sized and the light sources follow the road.
  function position(scene, w, h, top, scale, sections, stride) {
    const terrain = scene.parentElement;
    if (document.body.classList.contains('hq-active') !== (terrain.id === 'hq-canvas')) return;
    if (layer.parentElement !== scene) scene.insertBefore(layer, scene.lastElementChild);
    if (layer.width !== w || layer.height !== h) {
      layer.width = w;
      layer.height = h;
    }
    const offset = terrain.classList.contains('is-empty') ? 0 : -top;
    layer.style.transform = `translate3d(-50%, ${offset}px, 0)`;
    const first = !viewport;
    viewport = {w,h,top,scale,sections,stride};
    if (first) update();
  }
  return {position};
})();
