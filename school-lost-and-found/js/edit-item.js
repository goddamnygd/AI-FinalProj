import { startPage } from './layout.js';
import * as items from './services/item-service.js';
import { prepareImage } from './images.js';
import { $, el, showMessage, friendlyError, today } from './ui.js';

startPage(null, async (user) => {
  const id = new URLSearchParams(location.search).get('id');
  const form = $('#edit-form');
  const message = $('#message');
  const item = id && await items.getItemForEdit(id);
  const mine = item?.reporter_id === user.id;
  const allowed = item && (user.isStaff || (mine && (item.review_state === 'pending'
    || (item.report_type === 'lost' && item.status === 'open' && item.review_state === 'approved'))));
  if (!allowed) throw new Error('This report can no longer be edited, or you do not have access to it.');

  const [categories, maxPhotos] = await Promise.all([items.getCategories(), items.getSetting('max_images_per_item', 3)]);
  if (!categories.some((c) => c.id === item.category_id)) {
    categories.push({ id: item.category_id, name: item.categories.name });
  }
  const f = form.elements;
  f.category.append(...categories.map((c) => el('option', { value: c.id }, c.name)));
  const secret = [item.item_private_details].flat()[0];
  f.name.value = item.name;
  f.category.value = item.category_id;
  f.eventDate.value = item.event_date;
  f.eventDate.max = today();
  f.location.value = item.location;
  f.description.value = item.description;
  f.hiddenMarks.value = secret?.hidden_marks ?? '';
  f.serialNo.value = secret?.serial_no ?? '';
  f.storageLocation.value = secret?.storage_location ?? '';
  const showStorage = user.isStaff && item.report_type === 'found';
  $('#storage-field').hidden = !showStorage;
  $('#cancel').href = `item-details.html?id=${item.id}`;

  let photos = item.item_images;
  async function renderPhotos() {
    const urls = await items.getPhotoUrls(photos.map((p) => p.storage_path));
    $('#current-photos').replaceChildren(...photos.map((photo) => {
      const button = el('button', { type: 'button', class: 'button button--quiet' }, 'Remove photo');
      button.addEventListener('click', async () => {
        if (!confirm('Remove this photo now?')) return;
        button.disabled = true;
        try {
          await items.removePhoto(photo);
          photos = photos.filter((p) => p.id !== photo.id);
          await renderPhotos();
        } catch (error) {
          showMessage(message, friendlyError(error));
          button.disabled = false;
        }
      });
      return el('figure', {}, el('img', { src: urls.get(photo.storage_path) ?? '', alt: 'Current photo' }), button);
    }));
  }
  await renderPhotos();
  form.hidden = false;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showMessage(message, '');
    const button = $('button[type="submit"]', form);
    button.disabled = true;
    try {
      const files = [...f.photos.files];
      if (photos.length + files.length > maxPhotos) throw new Error(`An item can have up to ${maxPhotos} photos.`);
      const ready = await Promise.all(files.map(prepareImage));
      await items.updateItem(item.id, {
        name: f.name.value.trim(), category_id: f.category.value, event_date: f.eventDate.value,
        location: f.location.value.trim(), description: f.description.value.trim(),
      });
      const details = {
        item_id: item.id,
        hidden_marks: f.hiddenMarks.value.trim() || null,
        serial_no: f.serialNo.value.trim() || null,
      };
      if (showStorage) details.storage_location = f.storageLocation.value.trim() || null;
      await items.savePrivateDetails(details);
      // Photos are stored under the signed-in user's folder.
      for (const photo of ready) await items.addPhoto(user.id, item.id, photo);
      location.assign(`item-details.html?id=${item.id}&saved=1`);
    } catch (error) {
      showMessage(message, friendlyError(error));
      message.scrollIntoView({ block: 'nearest' });
      button.disabled = false;
    }
  });
});
