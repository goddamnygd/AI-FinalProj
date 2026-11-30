import { startPage } from './layout.js';
import * as admin from './services/admin-service.js';
import { getSetting } from './services/item-service.js';
import { $, el, showMessage, friendlyError } from './ui.js';

startPage('settings.html', async (user) => {
  const message = $('#message');

  async function run(action, done) {
    showMessage(message, '');
    try {
      await action();
      showMessage(message, done, 'success');
    } catch (error) {
      showMessage(message, /duplicate key/i.test(error.message)
        ? 'A category with that name already exists.' : friendlyError(error));
    }
    await loadCategories();
  }

  async function loadCategories() {
    const categories = await admin.getAllCategories();
    $('#rows').replaceChildren(...categories.map((category) => {
      const name = el('input', { value: category.name, minlength: '2', maxlength: '60', 'aria-label': 'Category name' });
      const rename = el('button', { type: 'button', class: 'button button--quiet' }, 'Rename');
      const toggle = el('button', { type: 'button', class: 'button button--quiet' },
        category.is_active ? 'Deactivate' : 'Activate');
      rename.addEventListener('click', () =>
        run(() => admin.updateCategory(category.id, { name: name.value.trim() }), 'Category renamed.'));
      toggle.addEventListener('click', () =>
        run(() => admin.updateCategory(category.id, { is_active: !category.is_active }), 'Category updated.'));
      return el('tr', {}, el('td', {}, name), el('td', {}, category.is_active ? 'Active' : 'Inactive'),
        el('td', {}, el('div', { class: 'actions' }, rename, toggle)));
    }));
  }

  $('#add-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.target;
    run(async () => { await admin.addCategory(form.elements.name.value.trim()); form.reset(); }, 'Category added.');
  });

  const settings = $('#settings-form');
  const [days, photos] = await Promise.all([getSetting('archive_days', 90), getSetting('max_images_per_item', 3)]);
  settings.elements.archiveDays.value = days;
  settings.elements.maxPhotos.value = photos;
  settings.addEventListener('submit', (event) => {
    event.preventDefault();
    run(async () => {
      await admin.saveSetting(user.id, 'archive_days', Number(settings.elements.archiveDays.value));
      await admin.saveSetting(user.id, 'max_images_per_item', Number(settings.elements.maxPhotos.value));
    }, 'Settings saved.');
  });
  await loadCategories();
}, { adminOnly: true });
