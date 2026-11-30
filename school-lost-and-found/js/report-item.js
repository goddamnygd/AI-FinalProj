import { startPage } from './layout.js';
import * as items from './services/item-service.js';
import { prepareImage } from './images.js';
import { $, el, showMessage, friendlyError } from './ui.js';

const HINTS = {
  lost: 'Your report is listed right away.',
  found: 'Surrender the item to the school office. The post appears after staff approve it.',
};

startPage('report-item.html', async (user) => {
  const form = $('#report-form');
  const message = $('#message');
  const now = new Date();
  form.elements.eventDate.max = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  const [categories, maxPhotos] = await Promise.all([
    items.getCategories(), items.getSetting('max_images_per_item', 3),
  ]);
  $('#photo-limit').textContent = maxPhotos;
  form.elements.category.append(...categories.map((c) => el('option', { value: c.id }, c.name)));

  form.addEventListener('change', (event) => {
    if (event.target.name !== 'reportType') return;
    $('#type-hint').textContent = HINTS[event.target.value];
    $('#storage-field').hidden = !(user.isStaff && event.target.value === 'found');
  });

  const preset = new URLSearchParams(location.search).get('type');
  const choice = form.querySelector(`[name="reportType"][value="${preset === 'found' ? 'found' : 'lost'}"]`);
  if (preset) {
    choice.checked = true;
    choice.dispatchEvent(new Event('change', { bubbles: true }));
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showMessage(message, '');
    const button = $('button[type="submit"]', form);
    button.disabled = true;
    let itemId;
    try {
      const data = new FormData(form);
      const text = (name) => String(data.get(name) ?? '').trim();
      const files = [...form.elements.photos.files];
      if (files.length > maxPhotos) throw new Error(`Choose no more than ${maxPhotos} photos.`);
      const photos = await Promise.all(files.map(prepareImage));

      itemId = await items.createItem({
        report_type: text('reportType'), category_id: text('category'), name: text('name'),
        description: text('description'), location: text('location'), event_date: text('eventDate'),
        reporter_id: user.id,
      });
      const details = {
        hidden_marks: text('hiddenMarks') || null,
        serial_no: text('serialNo') || null,
        storage_location: $('#storage-field').hidden ? null : text('storageLocation') || null,
      };
      if (Object.values(details).some(Boolean)) await items.addPrivateDetails({ item_id: itemId, ...details });
      for (const photo of photos) await items.addPhoto(user.id, itemId, photo);
      location.assign(`item-details.html?id=${itemId}&saved=1`);
    } catch (error) {
      // Once the report exists, never let a second click create a duplicate.
      if (itemId) return location.assign(`item-details.html?id=${itemId}&saved=partial`);
      showMessage(message, friendlyError(error));
      message.scrollIntoView({ block: 'nearest' });
      button.disabled = false;
    }
  });
});
