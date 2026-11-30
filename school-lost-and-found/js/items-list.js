import { startPage } from './layout.js';
import { categoryIcon } from './icons.js';
import * as items from './services/item-service.js';
import { $, el, showMessage, friendlyError, formatDate, statusBadge } from './ui.js';

const mode = document.body.dataset.mode;
const PAGES = { lost: 'lost-items.html', found: 'found-items.html', mine: 'my-reports.html' };

function statusOptions(isStaff) {
  if (mode === 'mine') {
    return [['', 'All'], ['active', 'Active'], ['review', 'Awaiting review'], ['claimed', 'Claimed or recovered'],
      ['rejected', 'Rejected'], ['archived', 'Archived']];
  }
  const options = [['active', 'Active'], ['claimed', mode === 'lost' ? 'Recovered' : 'Claimed']];
  if (mode === 'found') options.splice(1, 0, ['pending_claim', 'Pending claim']);
  if (isStaff) options.push(['review', 'Awaiting review'], ['rejected', 'Rejected'], ['archived', 'Archived']);
  return options;
}

function card(item, urls) {
  const url = urls.get(item.item_images[0]?.storage_path);
  return el('li', {},
    el('a', { class: 'card', href: `item-details.html?id=${item.id}` },
      url ? el('img', { src: url, alt: '', loading: 'lazy' }) : el('div', { class: 'card__blank', title: 'No photo' }, categoryIcon(item.categories?.name)),
      el('strong', {}, item.name),
      el('small', {}, `${item.location}, ${formatDate(item.event_date)}`),
      statusBadge(item)));
}

startPage(PAGES[mode], async (user) => {
  const form = $('#filters');
  const results = $('#results');
  let page = 0;
  let latest = 0;

  form.elements.status.append(...statusOptions(user.isStaff).map(([value, label]) => el('option', { value }, label)));
  const wanted = new URLSearchParams(location.search).get('status');
  if (wanted && [...form.elements.status.options].some((o) => o.value === wanted)) form.elements.status.value = wanted;
  const categories = await items.getCategories();
  form.elements.category.append(...categories.map((c) => el('option', { value: c.id }, c.name)));

  async function load() {
    const request = ++latest;
    showMessage($('#message'), '');
    $('#summary').textContent = 'Loading…';
    results.replaceChildren(...Array.from({ length: 4 }, () => el('li', { class: 'skeleton', 'aria-hidden': 'true' })));
    try {
      const filters = Object.fromEntries(new FormData(form));
      const { rows, total } = await items.searchItems({ ...filters, q: filters.q.trim(), mode, userId: user.id, page });
      const urls = await items.getPhotoUrls(rows.map((r) => r.item_images[0]?.storage_path).filter(Boolean));
      if (request !== latest) return; // a newer search has started
      if (!rows.length && page > 0) { page = 0; return load(); }
      results.replaceChildren(...rows.map((row) => card(row, urls)));
      const pages = Math.max(1, Math.ceil(total / items.PAGE_SIZE));
      $('#summary').textContent = total
        ? `${total} ${total === 1 ? 'item' : 'items'}, page ${page + 1} of ${pages}`
        : 'No items match. Try fewer filters or a different word.';
      $('#previous').disabled = page === 0;
      $('#next').disabled = page + 1 >= pages;
    } catch (error) {
      if (request !== latest) return;
      $('#summary').textContent = '';
      results.replaceChildren();
      showMessage($('#message'), friendlyError(error));
    }
  }

  const restart = () => { page = 0; load(); };
  form.addEventListener('submit', (event) => { event.preventDefault(); restart(); });
  form.addEventListener('change', (event) => event.target.name !== 'q' && restart());
  $('#previous').addEventListener('click', () => { page -= 1; load(); });
  $('#next').addEventListener('click', () => { page += 1; load(); });
  await load();
});
