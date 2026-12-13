'use strict';
const ROADMAP_STORAGE = 'lifequest-user-roadmap-v1';
const MONTH_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
let storedRoadmap = { years: [] };
try {
  const value = JSON.parse(localStorage.getItem(ROADMAP_STORAGE) || '{}');
  if (Array.isArray(value.years)) storedRoadmap = value;
} catch {}
const storedYears = storedRoadmap.years
  .filter(record => record && record.chapter && record.data)
  .sort((a, b) => Number(a.chapter.year) - Number(b.chapter.year));
const chapters = storedYears.map(record => ({ ...record.chapter }));

const $ = id => document.getElementById(id);
let selectedYearIdx = 0;
let selectedMonthIdx = null; // The year marker comes before its twelve months.
let toastTimer;

const { preparePlan, progress: planProgress } = window.LQMilestoneModel;
const MONTH_STORAGE = 'lifequest-user-months-v1';
const HIERARCHY_STORAGE = 'lifequest-user-hierarchy-v1';
const yearData = storedYears.map(record => preparePlan({
  notes: '', done: false, ...record.data
}));

function savePlans(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function persistYearRoadmap() {
  return savePlans(ROADMAP_STORAGE, {
    years: chapters.map((chapter, index) => ({ chapter, data: yearData[index] }))
  });
}

function loadRecords(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return Object.fromEntries(Object.entries(value).filter(([, plan]) =>
        plan && typeof plan === 'object' && !Array.isArray(plan)
      ));
    }
  } catch {}
  return {};
}

const savedAnnual = loadRecords(MONTH_STORAGE);
const savedWeeks = loadRecords('lifequest-user-weeks-v1');
const hierarchyState = loadRecords(HIERARCHY_STORAGE);
Object.values(savedAnnual).forEach(preparePlan);

// Include older weekly plans in progress even before their month is opened.
// Use the same records for the editor, progress summary and year deletion.
for (const [key, legacy] of Object.entries(savedWeeks)) {
  const [year, month, number] = key.split('_').map(Number);
  if (!year || !Number.isInteger(month) || !number) continue;
  const id = weekId(year, month, number);
  if (hierarchyState[id]?.importedLegacy) continue;
  const record = hierarchyState[id] ??= {};
  if (!record.tasks?.length) record.tasks = legacy.tasks;
  record.notes ||= legacy.notes || '';
  record.title ||= legacy.customName || '';
  record.description ||= legacy.customTitle || '';
  record.done ??= Boolean(legacy.done);
  record.importedLegacy = true;
}
// Merge extra milestones last so a bonus goal cannot hide older weekly quests.
Object.values(hierarchyState).forEach(preparePlan);

function weekId(year, month, number) {
  const pad = n => String(n).padStart(2, '0');
  return `week:${year}-${pad(month + 1)}-${pad(number)}`;
}

function getMonthStorage(year, mIdx) {
  let key = `${year}_${mIdx}`;
  if (!savedAnnual[key]) {
    savedAnnual[key] = {
      tasks: [],
      notes: '',
      done: false
    };
  }
  return savedAnnual[key];
}

function getWeekStorage(year, mIdx, wNum) {
  let key = `${year}_${mIdx}_${wNum}`;
  if (!savedWeeks[key]) {
    savedWeeks[key] = {
      tasks: [],
      notes: '',
      done: false
    };
  }
  return savedWeeks[key];
}


function getYearChapterName(i) {
  return (yearData[i] && yearData[i].customName !== undefined && yearData[i].customName.trim()) ? yearData[i].customName : (chapters[i]?.name || '');
}
function getYearChapterTitle(i) {
  return (yearData[i] && yearData[i].customTitle !== undefined && yearData[i].customTitle.trim()) ? yearData[i].customTitle : (chapters[i]?.title || '');
}
function getYearChapterImage(i) {
  return (yearData[i] && yearData[i].image) || '';
}

// ========================================
// MULTIPLE PHOTO STORAGE FOR YEAR MILESTONES
// ========================================

const YEAR_PHOTO_DB = 'lifequest-hierarchy-photos-v1';

function hasYearChapterImage(i) {
  return Boolean(getYearChapterImage(i) || yearData[i]?.hasGalleryPhotos);
}

function yearPhotoPrefix(i) {
  return `year-gallery:${chapters[i].year}:`;
}

// ========================================
// SHARED PHOTO GALLERY HELPERS
// ========================================
// Every milestone stores its extra gallery photos in the same IndexedDB
// database it already used. Extra photos use a key prefix, so the original
// single photo (or primary key) keeps working exactly as before.

const LQ_GALLERY_LIMIT = 10;

function lqOpenPhotoStore(dbName, storeName) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);

    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(storeName)) {
        request.result.createObjectStore(storeName);
      }
    };

    request.onerror = () => reject(request.error);

    request.onsuccess = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(storeName)) {
        db.close();
        reject(new Error('The Life Quest photo store is unavailable.'));
        return;
      }

      resolve(db);
    };
  });
}

// A small IndexedDB wrapper used by every gallery:
// mode = 'get' | 'put' | 'delete' | 'list'
function lqPhotoOp(dbName, storeName, mode, key, blob) {
  return lqOpenPhotoStore(dbName, storeName).then(db => {
    return new Promise((resolve, reject) => {
      const readOnly = mode === 'list' || mode === 'get';
      const tx = db.transaction(storeName, readOnly ? 'readonly' : 'readwrite');
      const store = tx.objectStore(storeName);
      let result;

      if (mode === 'list') {
        const range = IDBKeyRange.bound(key, key + '\uffff');
        const keysRequest = store.getAllKeys(range);
        const valuesRequest = store.getAll(range);
        let keys = [];
        let values = [];

        keysRequest.onsuccess = () => { keys = keysRequest.result || []; };
        valuesRequest.onsuccess = () => { values = valuesRequest.result || []; };

        tx.oncomplete = () => {
          db.close();
          resolve(
            keys.map((storedKey, index) => ({
              key: storedKey,
              blob: values[index]
            })).sort((a, b) =>
              String(a.key).localeCompare(String(b.key), undefined, { numeric: true })
            )
          );
        };
      } else {
        const req =
          mode === 'put' ? store.put(blob, key) :
          mode === 'delete' ? store.delete(key) :
          store.get(key);

        req.onsuccess = () => { result = req.result; };

        tx.oncomplete = () => {
          db.close();
          resolve(result);
        };
      }

      tx.onerror = () => {
        db.close();
        reject(tx.error || new Error('Photo storage failed.'));
      };

      tx.onabort = () => {
        db.close();
        reject(tx.error || new Error('Photo storage was cancelled.'));
      };
    });
  });
}

async function lqGalleryExtras(dbName, storeName, prefix) {
  const items = await lqPhotoOp(dbName, storeName, 'list', prefix);
  return items
    .filter(item => item.blob instanceof Blob)
    .map(item => ({
      key: item.key,
      src: URL.createObjectURL(item.blob),
      legacy: false
    }));
}

// Release temporary object URLs so the browser can free memory.
function lqReleaseGallery(gallery, keepSrc = null) {
  (gallery || []).forEach(item => {
    if (item.src && item.src !== keepSrc && item.src.startsWith('blob:')) {
      URL.revokeObjectURL(item.src);
    }
  });
}

// Add selected files without ever replacing existing photos.
// `occupied` = number of photos the milestone already has (including its
// original single photo). Returns how many were actually added.
async function lqAddGalleryFiles(dbName, storeName, prefix, files, occupied) {
  const selected = Array.from(files || [])
    .filter(file => file && file.type && file.type.startsWith('image/'));

  if (!selected.length) return { added: 0, skipped: 0 };

  const available = Math.max(0, LQ_GALLERY_LIMIT - occupied);

  if (!available) {
    alert(`This gallery already has the maximum of ${LQ_GALLERY_LIMIT} photos.`);
    return { added: 0, skipped: selected.length };
  }

  const filesToAdd = selected.slice(0, available);
  const blobs = [];

  for (const file of filesToAdd) {
    blobs.push(await compressImageToBlob(file));
  }

  const savedKeys = [];

  try {
    for (let index = 0; index < blobs.length; index++) {
      const key = prefix +
        `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`;
      await lqPhotoOp(dbName, storeName, 'put', key, blobs[index]);
      savedKeys.push(key);
    }
  } catch (error) {
    for (const key of savedKeys) {
      try { await lqPhotoOp(dbName, storeName, 'delete', key); } catch {}
    }
    throw error;
  }

  if (selected.length > filesToAdd.length) {
    alert(`Added ${filesToAdd.length} photo(s). The limit is ${LQ_GALLERY_LIMIT} photos per gallery.`);
  }

  return { added: filesToAdd.length, skipped: selected.length - filesToAdd.length };
}

window.LQPhotos = {
  LIMIT: LQ_GALLERY_LIMIT,
  op: lqPhotoOp,
  extras: lqGalleryExtras,
  add: lqAddGalleryFiles,
  release: lqReleaseGallery,
  compress: compressImageToBlob
};

// Compress uploaded images before saving them
function compressImageToBlob(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new Error('Choose a valid image file.'));
      return;
    }

    const originalURL = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      const ratio = Math.min(
        1,
        1800 / Math.max(image.width, image.height)
      );

      const width = Math.max(1, Math.round(image.width * ratio));
      const height = Math.max(1, Math.round(image.height * ratio));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;

      canvas.getContext('2d').drawImage(
        image, 0, 0, width, height
      );

      URL.revokeObjectURL(originalURL);

      canvas.toBlob(blob => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Could not process this image.'));
        }
      }, 'image/jpeg', 0.88);
    };

    image.onerror = () => {
      URL.revokeObjectURL(originalURL);
      reject(new Error('Could not read this image.'));
    };

    image.src = originalURL;
  });
}

// The plan editor and full-screen viewer share the same gallery keys.
function yearGallerySpec(i) {
  const record = yearData[i];
  return {
    db: YEAR_PHOTO_DB, store: 'photos', prefix: yearPhotoPrefix(i),
    get legacySrc() { return record.image; },
    clearLegacy() { delete record.image; },
    updateCount(count) {
      record.hasGalleryPhotos = count > 0;
      persistYearRoadmap();
    }
  };
}

function monthGallerySpec(year, month) {
  const id = `${year}_${month}`;
  const record = getMonthStorage(year, month);
  return {
    db: 'lifequest-month-vision-images', store: 'images',
    primaryKey: id, prefix: `gallery:${id}:`,
    get legacySrc() { return record.image; },
    clearLegacy() { delete record.image; },
    updateCount(count) {
      record.hasGalleryPhotos = count > 0;
      savePlans(MONTH_STORAGE, savedAnnual);
    }
  };
}

function stopGallerySpec(id) {
  return {
    db: YEAR_PHOTO_DB, store: 'photos',
    primaryKey: id, prefix: `gallery:${id}:`
  };
}

function weekGallerySpec(year, mIndex, weekNum) {
  const record = getWeekStorage(year, mIndex, weekNum);
  return {
    ...stopGallerySpec(weekId(year, mIndex, weekNum)),
    get legacySrc() { return record.image; },
    clearLegacy() {
      delete record.image;
      localStorage.setItem('lifequest-user-weeks-v1', JSON.stringify(savedWeeks));
    }
  };
}

// Older installations can have a single picture in addition to the gallery.
async function readPointGallery(spec) {
  const primary = spec.primaryKey && await lqPhotoOp(spec.db, spec.store, 'get', spec.primaryKey);
  const gallery = await lqGalleryExtras(spec.db, spec.store, spec.prefix);
  if (primary instanceof Blob) {
    gallery.unshift({ key: spec.primaryKey, src: URL.createObjectURL(primary) });
  } else if (spec.legacySrc) {
    gallery.unshift({ key: null, src: spec.legacySrc, legacy: true });
  }
  return gallery;
}

async function addPointPhotos(spec, files, count) {
  const { added } = await lqAddGalleryFiles(spec.db, spec.store, spec.prefix, files, count);
  if (added) spec.updateCount?.(count + added);
  return added;
}

async function deletePointPhoto(spec, entry, count) {
  if (entry.legacy) spec.clearLegacy();
  else await lqPhotoOp(spec.db, spec.store, 'delete', entry.key);
  spec.updateCount?.(count - 1);
}

function getMonthChapterName(year, mIdx) {
  return savedAnnual[`${year}_${mIdx}`]?.customName?.trim() || MONTH_FULL[mIdx];
}
function getMonthChapterTitle(year, mIdx) {
  return savedAnnual[`${year}_${mIdx}`]?.customTitle || '';
}

// Delete a group of galleries in a single transaction without reading each
// image into memory. All specs passed together share a database and store.
async function removeGalleries(specs) {
  const {db, store} = specs[0];
  const connection = await lqOpenPhotoStore(db, store);
  try {
    await new Promise((resolve, reject) => {
      const tx = connection.transaction(store, 'readwrite');
      const photos = tx.objectStore(store);
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error || new Error('Photo deletion cancelled.'));
      for (const {primaryKey, prefix} of specs) {
        if (primaryKey) photos.delete(primaryKey);
        photos.delete(IDBKeyRange.bound(prefix, prefix + '\uffff'));
      }
    });
  } finally {
    connection.close();
  }
}

// Only authored quests contribute to the percentage. Stop flags are independent
// so checking off a day cannot double-count its finished quests.
function renderProgress() {
  const groups = [
    ['year', yearData],
    ['month', Object.values(savedAnnual)],
    ['week', []],
    ['day', []]
  ];
  for (const [id, record] of Object.entries(hierarchyState)) {
    if (id.startsWith('week:')) groups[2][1].push(record);
    if (id.startsWith('day:')) groups[3][1].push(record);
  }
  let done = 0, total = 0;
  const stops = [];
  for (const [unit, records] of groups) {
    const counts = planProgress(records);
    done += counts.done;
    total += counts.total;
    if (counts.achieved) stops.push(`${counts.achieved} ${unit}${counts.achieved === 1 ? '' : 's'}`);
  }
  const percent = total ? Math.round(100 * done / total) : 0;
  $('count').textContent = total
    ? `${done} of ${total} quest${total === 1 ? '' : 's'} complete`
    : 'No quests yet';
  $('percent').textContent = total ? `${percent}%` : '';
  $('progress-track').hidden = !total;
  $('bar').style.width = percent + '%';
  $('achieved').hidden = !stops.length;
  $('achieved').textContent = 'Completed · ' + stops.join(' · ');
}

const yearMenu = $('year-menu');
let menuYear;
function openYearMenu(button, year) {
  if (yearMenu.matches(':popover-open')) {
    yearMenu.hidePopover();
    if (menuYear === year) return;
  }
  menuYear = year;
  $('year-edit').textContent = `Edit ${year}`;
  $('year-delete').textContent = `Delete ${year}`;
  yearMenu.showPopover();
  const trigger = button.getBoundingClientRect();
  const { width, height } = yearMenu.getBoundingClientRect();
  const top = trigger.bottom + 6 + height > innerHeight ? trigger.top - height - 6 : trigger.bottom + 6;
  yearMenu.style.top = Math.max(6, top) + 'px';
  yearMenu.style.left = Math.max(6, Math.min(trigger.right - width, innerWidth - width - 6)) + 'px';
  button.setAttribute('aria-expanded', 'true');
  $('year-edit').focus();
}
yearMenu.addEventListener('beforetoggle', event => {
  if (event.newState === 'closed') {
    const trigger = $('chapters').querySelector('[aria-expanded="true"]');
    trigger?.setAttribute('aria-expanded', 'false');
    if (yearMenu.contains(document.activeElement)) trigger?.focus({preventScroll:true});
  }
});
$('year-edit').onclick = () => {
  yearMenu.hidePopover();
  selectRoadmapYear(menuYear);
  window.LQEditor.year(selectedYearIdx);
};
$('year-delete').onclick = () => {
  yearMenu.hidePopover();
  deleteRoadmapYear(chapters.findIndex(c => c.year === menuYear));
};

function renderNav() {
  const list = $('chapters');
  const previousFocus = list.contains(document.activeElement);
  list.replaceChildren();
  chapters.forEach((c, i) => {
    const row = document.createElement('div');
    row.className = 'chapter-row';
    const b = document.createElement('button');
    b.className = 'chapter' + (i === selectedYearIdx ? ' active' : '');
    const number = document.createElement('span');
    number.className = 'num';
    number.textContent = yearData[i].done ? '✓' : String(i + 1).padStart(2, '0');
    const label = document.createElement('span');
    const year = document.createElement('small');
    year.textContent = c.year;
    const name = document.createElement('strong');
    name.textContent = getYearChapterName(i);
    label.append(year, name);
    b.append(number, label);
    b.setAttribute('aria-current', String(i === selectedYearIdx));
    b.onclick = () => selectYearChapter(i);

    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'year-options';
    more.textContent = '⋮';
    more.setAttribute('aria-label', `Options for ${c.year}`);
    more.setAttribute('aria-controls', 'year-menu');
    more.setAttribute('aria-expanded', 'false');
    more.popoverTargetElement = yearMenu;
    more.onclick = event => {
      event.preventDefault();
      openYearMenu(more, c.year);
    };
    row.append(b, more);
    list.append(row);
  });
  renderProgress();
  if (previousFocus) list.querySelector('.active')?.focus({preventScroll:true});
  revealSelectedYear();
}

// The year list scrolls vertically beside the map and horizontally on phones.
function revealSelectedYear() {
  const list = $('chapters');
  const row = list.querySelector('.active')?.parentElement;
  if (!row) return;
  const bounds = list.getBoundingClientRect();
  const item = row.getBoundingClientRect();
  if (item.left < bounds.left) list.scrollLeft += item.left - bounds.left;
  else if (item.right > bounds.right) list.scrollLeft += item.right - bounds.right;
  if (item.top < bounds.top) list.scrollTop += item.top - bounds.top;
  else if (item.bottom > bounds.bottom) list.scrollTop += item.bottom - bounds.bottom;
}
new ResizeObserver(revealSelectedYear).observe($('chapters'));

const stopsPerYear = MONTH_FULL.length + 1;
const roadmapTrail = window.LQTrail.create($('map'), $('overview'), {
  sectionSize: stopsPerYear,
  onCenter(stop, view) {
    const photos = $('hq-photo-month');
    photos.hidden = view === 'world';
    if (view === 'world') {
      $('location').textContent = 'My roadmap';
      $('maptitle').textContent = chapters.length + ' years';
      return;
    }
    const month = stop.month ?? 0;
    $('location').textContent = view === 'focus' && stop.kind === 'month'
      ? MONTH_FULL[month] + ' ' + stop.year : 'Year ' + stop.year;
    $('maptitle').textContent = view === 'months' ? '12 months' : stop.caption;
    photos.title = 'Photos for ' + MONTH_FULL[month] + ' ' + stop.year;
    photos.onclick = () => window.LQMonthVisions.openMonth(stop.year, month);
  }
});

// Each period includes quests in its descendants. Index the saved weeks and
// days once, without creating empty plans for every month visited on the map.
function roadmapStops() {
  const children = new Map();
  for (const [id, plan] of Object.entries(hierarchyState)) {
    const match = /^(?:week|day):(\d{4}-\d{2})-/.exec(id);
    if (!match) continue;
    if (!children.has(match[1])) children.set(match[1], []);
    children.get(match[1]).push(plan);
  }

  const now = new Date();
  return chapters.flatMap((chapter, i) => {
    const year = Number(chapter.year);
    const name = getYearChapterName(i);
    const counts = planProgress([yearData[i]]);
    const months = MONTH_FULL.map((fullName, month) => {
      const record = savedAnnual[`${year}_${month}`];
      const key = `${year}-${String(month + 1).padStart(2, '0')}`;
      const plans = children.get(key) || [];
      const progress = planProgress(record ? [record, ...plans] : plans);
      counts.done += progress.done;
      counts.total += progress.total;
      const title = getMonthChapterName(year, month);
      return {
        kind: 'month', year, month, title,
        date: title === fullName ? String(year) : fullName + ' ' + year,
        compact: fullName,
        caption: getMonthChapterTitle(year, month) || name,
        highlight: year === now.getFullYear() && month === now.getMonth() ? 'Now' : '',
        counts: progress, done: record?.done,
        photos: record?.image || record?.hasGalleryPhotos,
        open: () => window.LQMonthVisions.openMonth(year, month)
      };
    });
    return [{
      kind: 'year', year, title: name, compact: String(year),
      date: name === 'Year ' + year ? '12 months' : 'Year ' + year,
      caption: getYearChapterTitle(i) || (name === 'Year ' + year ? '12 months' : name), counts,
      done: yearData[i].done, photos: hasYearChapterImage(i),
      open: () => openDreamScene(i)
    }, ...months];
  });
}

function renderRoadmap(view = 'focus') {
  const empty = !chapters.length;
  $('empty-roadmap').hidden = !empty;
  $('region-tag').hidden = $('recenter').hidden = $('map-instructions').hidden = empty;
  if (empty) $('hq-photo-month').hidden = true;
  renderNav();
  const index = selectedYearIdx * stopsPerYear + (selectedMonthIdx === null ? 0 : selectedMonthIdx + 1);
  roadmapTrail.show(roadmapStops(), index, view);
}

function selectYearChapter(i) {
  selectedYearIdx = i;
  selectedMonthIdx = null;
  renderRoadmap();
}

function selectMonthChapter(month, year, view = 'focus') {
  const i = chapters.findIndex(chapter => Number(chapter.year) === Number(year));
  if (i < 0) return false;
  selectedYearIdx = i;
  selectedMonthIdx = month;
  renderRoadmap(view);
  return true;
}

function addRoadmapYear(details) {
  const year = Number(details.year);
  if (!Number.isInteger(year) || year < 1900 || year > 2200) throw new Error('Enter a year between 1900 and 2200.');
  if (chapters.some(chapter => Number(chapter.year) === year)) throw new Error(`Year ${year} is already on your roadmap.`);

  const name = String(details.name || '').trim() || `Year ${year}`;
  const chapter = {
    year, name, place: name,
    title: String(details.title || '').trim(),
    desc: String(details.description || '').trim(),
    type: 'camp'
  };
  const records = chapters.map((item, index) => ({ chapter: item, data: yearData[index] }));
  records.push({ chapter, data: preparePlan({
    tasks: details.tasks, notes: '', done: Boolean(details.done),
    hasGalleryPhotos: Boolean(details.hasGalleryPhotos)
  }) });
  records.sort((a, b) => Number(a.chapter.year) - Number(b.chapter.year));
  chapters.splice(0, chapters.length, ...records.map(record => record.chapter));
  yearData.splice(0, yearData.length, ...records.map(record => record.data));

  persistYearRoadmap();
  selectRoadmapYear(year);
  window.dispatchEvent(new Event('lifequest:roadmap-change'));
  if (!details.silent) toast(`Year ${year} added with 12 months.`);
  return chapter;
}

async function deleteRoadmapYear(index) {
  const chapter = chapters[index];
  if (!chapter) return;
  const year = Number(chapter.year);
  if (!confirm(`Delete ${year} and its month, week, day plans, and photos? This cannot be undone.`)) return;

  const galleries = [yearGallerySpec(index)];
  // A photo-only day or week may have no corresponding saved plan.
  for (const level of ['day', 'week']) {
    const prefix = `${level}:${year}-`;
    galleries.push({prefix}, {prefix:'gallery:' + prefix});
  }
  const monthGalleries = [];
  const plans = [yearData[index]];
  for (let month = 0; month < 12; month++) {
    monthGalleries.push(monthGallerySpec(year, month));
    plans.push(getMonthStorage(year, month));
  }
  for (const [id, plan] of Object.entries(hierarchyState)) {
    if (!id.startsWith(`week:${year}-`) && !id.startsWith(`day:${year}-`)) continue;
    plans.push(plan);
    delete hierarchyState[id];
  }
  for (const plan of plans) {
    for (const task of plan.tasks) {
      if (task.id) galleries.push(stopGallerySpec('goal:' + task.id));
    }
  }

  chapters.splice(index, 1);
  yearData.splice(index, 1);
  Object.keys(savedAnnual).forEach(key => { if (key.startsWith(`${year}_`)) delete savedAnnual[key]; });
  Object.keys(savedWeeks).forEach(key => { if (key.startsWith(`${year}_`)) delete savedWeeks[key]; });
  const saved = savePlans(MONTH_STORAGE, savedAnnual) &&
    savePlans('lifequest-user-weeks-v1', savedWeeks) &&
    savePlans(HIERARCHY_STORAGE, hierarchyState) && persistYearRoadmap();

  selectYearChapter(Math.max(0, Math.min(index, chapters.length - 1)));
  window.dispatchEvent(new Event('lifequest:roadmap-change'));
  if (!saved) {
    toast('Could not save deletion. Check browser storage.');
    return;
  }
  try {
    await Promise.all([removeGalleries(galleries), removeGalleries(monthGalleries)]);
  } catch (error) {
    console.warn('Some stored photos could not be removed.', error);
    toast('Some photos could not be removed.');
  }
}

function selectRoadmapYear(year) {
  const index = chapters.findIndex(chapter => Number(chapter.year) === Number(year));
  if (index >= 0) selectYearChapter(index);
}

window.LQRoadmap = {
  unified: true,
  addYear: addRoadmapYear,
  deleteYear: deleteRoadmapYear,
  selectYear: selectRoadmapYear,
  get nextYear() {
    let year = new Date().getFullYear();
    while (chapters.some(chapter => Number(chapter.year) === year)) year++;
    return year;
  },
  get firstYear() { return chapters.length ? Number(chapters[0].year) : null; },
  get lastYear() { return chapters.length ? Number(chapters[chapters.length - 1].year) : null; },
  get hasYears() { return chapters.length > 0; }
};
function toast(s) {
  $('toast').textContent = s;
  $('toast').style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').style.display = 'none', 3200);
}


// This introduction belongs to the current browser, not a cloud backup.
try {
  const key = 'lq-welcome-seen-v1';
  $('welcome').hidden = localStorage.getItem(key) === 'true';
  localStorage.setItem(key, 'true');
} catch {
  $('welcome').hidden = chapters.length > 0;
}
$('dismiss-welcome').onclick = () => { $('welcome').hidden = true; };
window.addEventListener('lifequest:roadmap-change', () => { $('welcome').hidden = true; });

// Help & Controls
$('help').onclick = () => $('help-dialog').showModal();
$('close-help').onclick = $('start').onclick = () => $('help-dialog').close();

$('recenter').onclick = () => roadmapTrail.center();
renderRoadmap();

/* Daily Review Journal */
(() => {
  const storageKey = 'lifequest-daily-reviews-v1';

  const dialog = document.getElementById('daily-review-dialog');
  const dateInput = document.getElementById('review-date');
  const status = document.getElementById('review-status');

  const fieldIds = [
    'review-wins',
    'review-challenges',
    'review-lessons',
    'review-tomorrow'
  ];

  // Load previously saved reviews
  let reviews = {};

  try {
    reviews = JSON.parse(
      localStorage.getItem(storageKey) || '{}'
    ) || {};
  } catch {
    reviews = {};
  }

  // Format a date as YYYY-MM-DD
  function localDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }

  // Display the review for the selected date
  function showReview() {
    if (!dateInput.value) dateInput.value = localDate(new Date());
    const entry = reviews[dateInput.value] || {};

    fieldIds.forEach(id => {
      document.getElementById(id).value = entry[id] || '';
    });

    $('review-details').open = false;
    updateDetailHint(entry);
    status.textContent = reviews[dateInput.value]
      ? 'Review loaded. Changes save automatically.'
      : 'No review for this date yet. Changes save automatically.';
  }

  function updateDetailHint(entry) {
    $('review-detail-hint').textContent = fieldIds.slice(1).some(id => entry[id]?.trim())
      ? '· Saved answers' : '· Optional';
  }

  // Automatically save the review
  function saveReview() {
    const entry = {};

    fieldIds.forEach(id => {
      entry[id] = document.getElementById(id).value;
    });

    if (fieldIds.every(id => entry[id].trim() === '')) {
      delete reviews[dateInput.value];
    } else {
      reviews[dateInput.value] = entry;
    }

    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify(reviews)
      );

      updateDetailHint(entry);
      status.textContent = `Saved for ${dateInput.value} ✓`;
    } catch {
      status.textContent =
        'Could not save: browser storage is unavailable or full.';
    }
  }

  // Move to another day
  function changeDay(amount) {
    const [year, month, day] = dateInput.value
      .split('-')
      .map(Number);

    const date = new Date(year, month - 1, day, 12);

    date.setDate(date.getDate() + amount);
    dateInput.value = localDate(date);

    showReview();
  }

  window.openDailyReview = (date = localDate(new Date())) => {
    dateInput.value = date;
    showReview();
    dialog.showModal();
    dialog.scrollTop = 0;
  };
  $('review-open').onclick = () => window.openDailyReview();

  // Close journal
  document.getElementById('review-close')
    .addEventListener('click', () => dialog.close());

  // Previous day
  document.getElementById('review-prev')
    .addEventListener('click', () => changeDay(-1));

  // Next day
  document.getElementById('review-next')
    .addEventListener('click', () => changeDay(1));

  // Select a date from the calendar
  dateInput.addEventListener('change', showReview);

  // Save whenever you type
  fieldIds.forEach(id => {
    document.getElementById(id)
      .addEventListener('input', saveReview);
  });
})();

/* =====================================
   MAP DAY / NIGHT MODE
   Keep this after the original Life Quest
   map and Daily Review code.
===================================== */
(() => {
    const game = document.querySelector('.game');
    const toggle = document.getElementById('theme-toggle');

    // If the optional button is not in HTML, the map still works.
    if (!game || !toggle) return;

    let mode = 'day';

    try {
        if (localStorage.getItem('lifequest-map-mode') === 'night') {
            mode = 'night';
        }
    } catch (error) {
        // Storage may be disabled; day mode still works.
    }

    function updateLighting() {
        const isNight = mode === 'night';
        game.classList.toggle('night-mode', isNight);
        toggle.textContent = isNight ? '☀️ Day' : '🌙 Night';
        toggle.setAttribute('aria-pressed', String(isNight));
        toggle.title = isNight ? 'Switch to day mode' : 'Switch to night mode';
    }


    

    toggle.addEventListener('click', () => {
        mode = mode === 'day' ? 'night' : 'day';
        updateLighting();

        try {
            localStorage.setItem('lifequest-map-mode', mode);
        } catch (error) {
            // The toggle continues to work without permanent storage.
        }
    });

    updateLighting();
})();



// Year landmarks share Dream Mode with the month, week and day maps.
function openDreamScene(index) {
  if (!chapters.length) return;
  const i = (index + chapters.length) % chapters.length;
  const chapter = chapters[i];
  selectYearChapter(i);

  window.LQDreamGallery.open({
    level: 'year',
    period: String(chapter.year),
    title: getYearChapterName(i),
    caption: chapter.desc || getYearChapterTitle(i),
    photos: yearGallerySpec(i),
    onChange: () => renderRoadmap(),
    edit: () => window.LQEditor.year(i),
    move: chapters.length > 1 ? step => openDreamScene(i + step) : null,
    explore: () => renderRoadmap('months')
  });
}
