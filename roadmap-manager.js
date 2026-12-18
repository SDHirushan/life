/* User-managed years for the single year/month roadmap. */
(() => {
  'use strict';

  const addButton = document.getElementById('add-year');

  const dialog = document.createElement('dialog');
  dialog.className = 'roadmap-year-dialog';
  dialog.setAttribute('aria-labelledby', 'roadmap-year-heading');
  dialog.innerHTML = `
    <form id="roadmap-year-form">
      <button type="button" class="close" id="roadmap-year-close" aria-label="Close">×</button>
      <h2 id="roadmap-year-heading">Add a year</h2>
      <p>Choose any year from 1900 to 2200. All twelve months are included.</p>
      <label for="roadmap-year-number">Year</label>
      <input id="roadmap-year-number" type="number" min="1900" max="2200" required>
      <label for="roadmap-year-name">Mission name (optional)</label>
      <input id="roadmap-year-name" maxlength="90" placeholder="Give this year a name">
      <details>
        <summary>More options</summary>
        <label for="roadmap-year-title">Main objective</label>
        <input id="roadmap-year-title" maxlength="120" placeholder="What do you want to achieve this year?">
        <label for="roadmap-year-description">Description</label>
        <textarea id="roadmap-year-description" rows="3"></textarea>
      </details>
      <div class="roadmap-year-actions">
        <button type="submit" class="primary">Add year</button>
      </div>
      <p id="roadmap-year-error" role="alert"></p>
    </form>`;
  document.body.appendChild(dialog);

  if (!window.LQRoadmap) {
    addButton.disabled = true;
    console.error('The roadmap data model did not load.');
    return;
  }

  const field = id => dialog.querySelector(`#${id}`);
  addButton.addEventListener('click', () => {
    document.getElementById('add-dialog').close();
    field('roadmap-year-form').reset();
    dialog.querySelector('details').open = false;
    const selected = window.LQNavigation.date.getFullYear();
    field('roadmap-year-number').value = chapters.some(c => Number(c.year) === selected)
      ? window.LQRoadmap.nextYear : selected;
    field('roadmap-year-error').textContent = '';
    dialog.showModal();
    field('roadmap-year-number').focus();
  });
  field('roadmap-year-close').onclick = () => dialog.close();
  dialog.querySelector('#roadmap-year-form').addEventListener('submit', event => {
    event.preventDefault();
    try {
      window.LQRoadmap.addYear({
        year: field('roadmap-year-number').value,
        name: field('roadmap-year-name').value,
        title: field('roadmap-year-title').value,
        description: field('roadmap-year-description').value
      });
      dialog.close();
    } catch (error) {
      field('roadmap-year-error').textContent = error.message;
    }
  });

  async function migrateLegacyCustomYears() {
    const migrationKey = 'lifequest-user-roadmap-migrated-v1';
    if (window.LQAccount.getItem(migrationKey) === 'true' || window.LQRoadmap.hasYears) return;

    let legacyItems = [];
    try {
      const value = JSON.parse(window.LQAccount.getItem('lifequest-custom-milestones-v1') || '[]');
      if (Array.isArray(value)) legacyItems = value;
    } catch (error) {
      console.warn('Previously saved custom milestones could not be read.', error);
    }

    const grouped = new Map();
    legacyItems.forEach(item => {
      const year = Number(item?.year);
      if (!Number.isInteger(year) || year < 1900 || year > 2200) return;
      if (!grouped.has(year)) grouped.set(year, []);
      grouped.get(year).push(item);
    });

    if (!grouped.size) return;

    // Load every legacy year before the first photo read yields control.
    // Finishing the migration must leave the user's current map in place.
    const migrated = [];
    for (const [year, items] of [...grouped.entries()].sort((a, b) => a[0] - b[0])) {
      const first = items[0];
      const tasks = items.slice(1).map(item => ({
        text: [item.name, item.description].filter(Boolean).join(': '),
        done: Boolean(item.done)
      }));
      try {
        window.LQRoadmap.addYear({
          year, name: first.name, description: first.description,
          done: Boolean(first.done), hasGalleryPhotos: items.some(item => item.hasPhoto),
          tasks, silent:true, select:false
        });
        migrated.push([year, items]);
      } catch (error) {
        console.warn(`Could not migrate the saved ${year} milestone.`, error);
      }
    }

    for (const [year, items] of migrated) {
      for (const item of items) {
        try {
          const prefix = `year-gallery:${year}:legacy-${item.id}`;
          const primary = await window.LQPhotos.op('lifequest-custom-photos', 'photos', 'get', item.id);
          if (primary instanceof Blob) {
            await window.LQPhotos.op('lifequest-hierarchy-photos-v1', 'photos', 'put', prefix, primary);
          }
          const extras = await window.LQPhotos.op('lifequest-custom-photos', 'photos', 'list', `gallery:${item.id}:`);
          for (let index = 0; index < extras.length; index++) {
            const photo = extras[index];
            if (photo.blob instanceof Blob) {
              await window.LQPhotos.op('lifequest-hierarchy-photos-v1', 'photos', 'put', `${prefix}-${index + 1}`, photo.blob);
            }
          }
        } catch (error) {
          console.warn(`A saved picture for ${year} could not be moved.`, error);
        }
      }
    }

    window.LQAccount.setItem(migrationKey, 'true');
  }

  migrateLegacyCustomYears();
})();
