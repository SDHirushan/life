/* One Dream Mode for every stop. The caller supplies the date, storage keys and navigation. */
(() => {
  'use strict';
  const dialog = $('dream-dialog');
  const stage = dialog.querySelector('.dream-stage');
  const image = $('dream-photo');
  const picker = $('dream-file');
  const status = $('dream-status');
  const locked = () => document.documentElement.classList.contains('lq-photos-locked');
  const labels = { year: 'Year photos', month: 'Month photos', week: 'Week photos', day: 'Day photos', quest: 'Quest photos' };
  const routes = { year: 'Explore this year', month: 'Explore weeks', week: 'Explore days' };
  let active = null;
  let gallery = [];
  let index = 0;
  let loadToken = 0;
  let ready = false;
  let saving = false;

  function clear() {
    ++loadToken;
    ready = false;
    image.hidden = true;
    image.removeAttribute('src');
    stage.style.removeProperty('--dream-background');
    lqReleaseGallery(gallery);
    gallery = [];
    index = 0;
    picker.value = '';
    $('dream-photo-nav').hidden = true;
    $('dream-delete-photo').hidden = true;
    $('dream-add-photo').disabled = true;
    $('dream-empty').hidden = false;
  }

  function renderPhoto() {
    const photo = gallery[index];
    image.hidden = !photo;
    $('dream-empty').hidden = Boolean(photo);
    if (photo) {
      image.src = photo.src;
      image.alt = `${active.title} · Photo ${index + 1} of ${gallery.length}`;
      stage.style.setProperty('--dream-background', `url("${photo.src}")`);
    }
    $('dream-delete-photo').hidden = !photo;
    $('dream-photo-nav').hidden = !photo;
    $('dream-photo-count').textContent = `${index + 1} / ${gallery.length}`;
    $('dream-photo-prev').hidden = $('dream-photo-next').hidden = gallery.length < 2;
    $('dream-add-photo').disabled = !ready || saving || gallery.length >= LQ_GALLERY_LIMIT;
    $('dream-delete-photo').disabled = saving;
  }

  async function load(preferred = 0, message = '') {
    clear();
    const token = loadToken;
    const hint = $('dream-hint');
    status.textContent = '';
    $('dream-sign-in').hidden = !locked();
    if (locked()) {
      hint.textContent = 'Sign in to add and view your photos.';
      return;
    }

    hint.textContent = 'Loading photos…';
    try {
      const entries = await readPointGallery(active.photos);
      if (loadToken !== token || !dialog.open || locked()) {
        lqReleaseGallery(entries);
        return;
      }
      gallery = entries;
      index = Math.max(0, Math.min(preferred, entries.length - 1));
      ready = true;
      hint.textContent = `Add up to ${LQ_GALLERY_LIMIT} photos for this ${active.level}.`;
      status.textContent = entries.length >= LQ_GALLERY_LIMIT
        ? 'Gallery full. Delete a photo to make space.' : message;
      renderPhoto();
    } catch (error) {
      if (loadToken === token) hint.textContent = 'Could not load photos. Check browser storage and try again.';
      console.warn('Could not load photos', error);
    }
  }

  async function open(scene, files) {
    active = scene;
    $('dream-year').textContent = scene.period;
    $('dream-label').textContent = labels[scene.level];
    $('dream-title').textContent = scene.title;
    $('dream-caption').textContent = scene.caption || '';
    $('dream-edit').hidden = !scene.edit;
    $('dream-edit').textContent = `Edit ${scene.level}`;
    $('dream-explore').hidden = !scene.explore;
    $('dream-explore').textContent = scene.explore ? routes[scene.level] + ' →' : '';
    for (const [id, direction] of [['dream-prev', 'Previous'], ['dream-next', 'Next']]) {
      const button = $(id);
      button.hidden = !scene.move;
      button.title = `${direction} ${scene.level}`;
      button.setAttribute('aria-label', button.title);
    }
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('.dream-bottom').scrollTop = 0;
    await load(scene.photoIndex);
    if (files?.length && active === scene) await change(files);
  }

  // Capture the target before image compression. A late save must never switch
  // a different stop back to this gallery or use the new stop's storage key.
  async function change(files) {
    if (!active || !dialog.open || locked() || saving || !ready) return;
    const target = active;
    const count = gallery.length;
    const photo = gallery[index];
    if (!files && (!photo || !confirm('Delete this photo?'))) return;

    saving = true;
    renderPhoto();
    status.textContent = files ? 'Saving photos…' : 'Deleting photo…';
    let preferred = index;
    let message;
    try {
      if (files) {
        const added = await addPointPhotos(target.photos, files, count);
        if (added) preferred = count;
        message = added ? 'Saved in this browser.' : 'Choose an image file.';
      } else {
        await deletePointPhoto(target.photos, photo, count);
        preferred = Math.max(0, index - 1);
        message = 'Photo deleted.';
      }
      target.onChange?.();
    } catch (error) {
      message = 'Could not save changes. ' + error.message;
    } finally {
      saving = false;
    }
    if (!dialog.open || !active || locked()) return;
    if (active.photos.prefix === target.photos.prefix) await load(preferred, message);
    else if (ready) renderPhoto();
  }

  function stepPhoto(step) {
    if (gallery.length < 2) return;
    index = (index + step + gallery.length) % gallery.length;
    renderPhoto();
  }

  function leave(action) {
    dialog.close();
    action();
  }

  $('dream-close').onclick = () => dialog.close();
  $('dream-prev').onclick = () => active.move(-1);
  $('dream-next').onclick = () => active.move(1);
  $('dream-edit').onclick = () => leave(active.edit);
  $('dream-explore').onclick = () => leave(active.explore);
  $('dream-photo-prev').onclick = () => stepPhoto(-1);
  $('dream-photo-next').onclick = () => stepPhoto(1);
  $('dream-sign-in').onclick = () => $('lifequest-cloud-open').click();
  $('dream-add-photo').onclick = () => picker.click();
  $('dream-delete-photo').onclick = () => change(null);
  picker.onchange = () => {
    const files = Array.from(picker.files);
    picker.value = '';
    if (files.length) change(files);
  };
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    active = null;
    clear();
  });
  window.addEventListener('lifequest:photo-lock-change', () => {
    if (dialog.open) load();
  });
  window.LQDreamGallery = { open };
})();
