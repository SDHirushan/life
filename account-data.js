/* One verified owner per page. Snapshot v1 stays compatible with existing
   Supabase backups. No planner content is read from shared browser storage. */
window.openLifeQuestAccount = async function (client, owner, isActive, report) {
  'use strict';
  const table = 'lifequest_snapshots';
  const bucket = client.storage.from('lifequest-photos');
  const stores = new Map([
    ['lifequest-hierarchy-photos-v1','photos'],
    ['lifequest-custom-photos','photos'],
    ['lifequest-month-vision-images','images']
  ]);
  function check() {
    if (!isActive()) throw new Error('This session has ended.');
  }
  function ownedPath(path) {
    if (typeof path !== 'string' || !path.startsWith(owner + '/')) return false;
    try {
      return path.split('/').every(part => {
        const decoded = decodeURIComponent(part);
        return decoded && decoded !== '.' && decoded !== '..' && !/[\\/?#%]/.test(decoded);
      });
    } catch { return false; }
  }

  check();
  const {data:row, error} = await client.from(table)
    .select('user_id,payload,updated_at').eq('user_id',owner).maybeSingle();
  check();
  if (error || (row && (row.user_id !== owner || !row.updated_at))) {
    throw new Error('Cannot verify your saved roadmap.');
  }
  const snapshot = row ? row.payload : {version:1, locals:{}, photos:[], localImages:[]};
  if (snapshot?.version !== 1 || !snapshot.locals || typeof snapshot.locals !== 'object' ||
      Array.isArray(snapshot.locals) || !Array.isArray(snapshot.photos) ||
      !Array.isArray(snapshot.localImages ?? []) ||
      [...snapshot.photos, ...(snapshot.localImages || [])].some(item => !ownedPath(item?.path))) {
    throw new Error('Invalid or unowned snapshot data.');
  }
  let stamp = row?.updated_at;
  let revision = 0, committed = 0;
  let timer, pending, conflict = false, uploading = 0;
  const removed = new Set();

  function queueSave() {
    check();
    revision++;
    if (conflict) {
      report('conflict');
      return;
    }
    report('saving');
    clearTimeout(timer);
    timer = setTimeout(() => flush().catch(() => {}), 350);
  }

  async function commit() {
    // An insert cannot overwrite a first save from another device. Subsequent
    // updates must match both the owner and the revision we actually loaded.
    while (committed < revision) {
      check();
      const saving = revision;
      const cleanup = [...removed];
      const updated_at = new Date(Math.max(Date.now(), stamp ? Date.parse(stamp) + 1 : 0)).toISOString();
      const payload = {...snapshot, locals:{...snapshot.locals}, photos:[...snapshot.photos], savedAt:updated_at};
      const query = stamp
        ? client.from(table).update({payload, updated_at}).eq('user_id',owner).eq('updated_at',stamp)
        : client.from(table).insert({user_id:owner,payload,updated_at});
      const result = await query.select('user_id,updated_at').maybeSingle();
      check();
      if (result.error?.code === '23505' || (!result.error && !result.data)) conflict = true;
      if (result.error || result.data?.user_id !== owner || !result.data?.updated_at) {
        throw new Error('The account save could not be confirmed.');
      }
      stamp = result.data.updated_at;
      // Only delete objects after their references have been removed in Postgres.
      if (cleanup.length) {
        const paths = cleanup.filter(path => ownedPath(path) &&
          !payload.photos.some(item => item.path === path) &&
          !payload.localImages?.some(item => item.path === path));
        if (paths.length) {
          const deletion = await bucket.remove(paths);
          check();
          if (deletion.error) throw new Error('Photo cleanup failed.');
        }
        cleanup.forEach(path => removed.delete(path));
      }
      committed = saving;
    }
  }

  function flush() {
    check();
    clearTimeout(timer);
    if (pending) return pending;
    if (conflict) {
      report('conflict');
      return Promise.reject(new Error('A newer version is available.'));
    }
    pending = commit().then(() => {
      if (isActive()) report('saved');
    }).catch(error => {
      if (isActive()) report(conflict ? 'conflict' : 'error');
      throw error;
    }).finally(() => { pending = null; });
    return pending;
  }

  function forget(matches) {
    const discard = snapshot.photos.filter(matches);
    if (!discard.length) return;
    discard.forEach(item => removed.add(item.path));
    snapshot.photos = snapshot.photos.filter(item => !matches(item));
    queueSave();
  }
  async function download(item) {
    if (!item) return undefined;
    check();
    if (!ownedPath(item.path)) throw new Error('Invalid photo location.');
    const result = await bucket.download(item.path);
    check();
    if (result.error || !(result.data instanceof Blob)) throw new Error('Could not load your photo.');
    return result.data;
  }

  async function photo(db, store, mode, key, blob) {
    check();
    if (stores.get(db) !== store || key == null) throw new Error('Invalid gallery.');
    const matches = item => item.db === db && item.store === store;
    const exact = item => matches(item) && item.key === key;
    if (mode === 'list') {
      const items = snapshot.photos.filter(item => matches(item) && String(item.key).startsWith(key))
        .sort((a,b) => String(a.key).localeCompare(String(b.key),undefined,{numeric:true}));
      return Promise.all(items.map(async item => ({key:item.key, blob:await download(item)})));
    }
    if (mode === 'get') return download(snapshot.photos.find(exact));
    if (mode === 'delete') {
      forget(exact);
      return;
    }
    if (mode !== 'put' || !(blob instanceof Blob)) throw new Error('Invalid image.');
    if (conflict) throw new Error('Reload the latest version before adding photos.');
    uploading++;
    try {
      const path = owner + '/photos/' + crypto.randomUUID() + '.jpg';
      const result = await bucket.upload(path, blob, {
        contentType:blob.type || 'image/jpeg', cacheControl:'0', upsert:false
      });
      check();
      if (result.error) throw new Error('Photo upload failed. Check your connection.');
      forget(exact);
      snapshot.photos.push({db,store,key,path});
      queueSave();
      return key;
    } finally {
      uploading--;
    }
  }

  function removeGalleries(specs) {
    check();
    forget(item => specs.some(spec =>
      item.db === (spec.db || specs[0].db) && item.store === (spec.store || specs[0].store) &&
      (item.key === spec.primaryKey || String(item.key).startsWith(spec.prefix))
    ));
  }

  return Object.freeze({
    getItem(key) {
      check();
      const value = snapshot.locals[key];
      return typeof value === 'string' ? value : null;
    },
    setItem(key, value) {
      check();
      if (snapshot.locals[key] === value) return;
      snapshot.locals[key] = String(value);
      queueSave();
    },
    photo, removeGalleries, flush,
    get dirty() { return uploading > 0 || revision !== committed || removed.size > 0; },
    get uploading() { return uploading > 0; },
    dispose() {
      clearTimeout(timer);
      snapshot.locals = {};
      snapshot.photos = [];
      removed.clear();
    }
  });
};
