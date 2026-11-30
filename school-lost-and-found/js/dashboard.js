import { startPage } from './layout.js';
import { countUp } from './decorate.js';
import * as items from './services/item-service.js';
import * as notifications from './services/notification-service.js';
import { $, el, showMessage, friendlyError, formatDate, statusBadge } from './ui.js';

const message = $('#message');

function renderTags(container, entries) {
  container.replaceChildren(...entries.map(([label, value, href]) => {
    const number = el('strong', {});
    countUp(number, value);
    return el('li', {}, el('a', { class: 'tag', href }, number, el('span', {}, label)));
  }));
}

function renderItems(list, rows, emptyText) {
  if (!rows.length) return list.replaceChildren(el('li', { class: 'empty' }, emptyText));
  list.replaceChildren(...rows.map((item) =>
    el('li', { class: 'row' },
      el('div', {},
        el('a', { href: `item-details.html?id=${item.id}` }, item.name),
        el('small', {}, `${item.location}, ${formatDate(item.event_date)}`)),
      statusBadge(item))));
}

async function loadNotifications(userId) {
  const rows = await notifications.getNotifications(userId);
  const list = $('#notifications');
  $('#mark-read').hidden = !rows.some((row) => !row.read_at);
  if (!rows.length) return list.replaceChildren(el('li', { class: 'empty' }, 'No notifications yet.'));
  list.replaceChildren(...rows.map((row) =>
    el('li', { class: row.read_at ? 'row' : 'row row--unread' },
      el('div', {},
        el('span', {}, row.message),
        el('small', {}, formatDate(row.created_at))))));
}

startPage('dashboard.html', async (user) => {
  $('#greeting').textContent = `Welcome, ${user.name}`;
  const [mine, myItems, listings] = await Promise.all([
    items.getMyCounts(user.id),
    items.getMyRecentItems(user.id),
    items.getRecentListings(),
    loadNotifications(user.id),
  ]);
  renderTags($('#my-counts'), [
    ['My lost reports', mine.lost, 'my-reports.html'], ['My found posts', mine.found, 'my-reports.html'],
    ['My pending claims', mine.pending, 'claims.html'], ['Recovered', mine.recovered, 'my-reports.html'],
  ]);
  renderItems($('#my-items'), myItems, 'You have not reported anything yet.');
  renderItems($('#listings'), listings, 'No items are listed right now.');

  if (user.isStaff) {
    const school = await items.getStaffCounts();
    renderTags($('#school-counts'), [
      ['Open lost reports', school.lost, 'lost-items.html'], ['Found items held', school.found, 'found-items.html'],
      ['Claimed', school.claimed, 'found-items.html?status=claimed'],
      ['Posts to review', school.pending_reviews, 'found-items.html?status=review'],
      ['Claims to decide', school.pending_claims, 'claims.html'],
    ]);
    $('#school-section').hidden = false;
  }

  $('#mark-read').addEventListener('click', async () => {
    try {
      await notifications.markAllRead(user.id);
      await loadNotifications(user.id);
    } catch (error) {
      showMessage(message, friendlyError(error));
    }
  });
  notifications.onNewNotification(user.id, () =>
    loadNotifications(user.id).catch((error) => showMessage(message, friendlyError(error))));
});
