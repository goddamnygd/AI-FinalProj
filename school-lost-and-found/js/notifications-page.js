import { startPage } from './layout.js';
import * as notifications from './services/notification-service.js';
import { $, el, showMessage, friendlyError } from './ui.js';

const TITLES = {
  new_claim: 'New claim', claim_decision: 'Claim decision', found_response: 'Message from a finder',
  possible_match: 'Possible match', review_result: 'Post review',
};

startPage('notifications.html', async (user) => {
  const filter = $('#show');
  let page = 0;
  let latest = 0;
  const report = (error) => showMessage($('#message'), friendlyError(error));

  function row(note) {
    const href = note.type === 'claim_decision' ? 'claims.html'
      : note.item_id && `item-details.html?id=${note.item_id}`;
    const actions = el('div', { class: 'actions' });
    if (href) {
      const link = el('a', { href, class: 'button button--quiet' }, 'Open');
      link.addEventListener('click', async (event) => {
        if (note.read_at || event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        // Open the page even if marking it as read fails.
        try { await notifications.markRead(note.id); } finally { location.assign(href); }
      });
      actions.append(link);
    }
    if (!note.read_at) {
      const button = el('button', { type: 'button', class: 'button button--quiet' }, 'Mark read');
      button.addEventListener('click', async () => {
        button.disabled = true;
        try {
          await notifications.markRead(note.id);
          await load();
        } catch (error) {
          report(error);
          button.disabled = false;
        }
      });
      actions.append(button);
    }
    return el('li', { class: note.read_at ? 'row' : 'row row--unread' },
      el('div', {},
        el('strong', {}, TITLES[note.type] ?? 'Notification'),
        el('div', {}, note.message),
        el('small', {}, new Date(note.created_at).toLocaleString('en-PH'))),
      actions);
  }

  async function load() {
    const request = ++latest;
    const { rows, total } = await notifications.getNotificationPage(user.id,
      { unreadOnly: filter.value === 'unread', page });
    if (request !== latest) return;
    // Marking items as read can leave the current page empty.
    if (!rows.length && page > 0) { page = 0; return load(); }
    const pages = Math.max(1, Math.ceil(total / notifications.PAGE_SIZE));
    $('#rows').replaceChildren(...rows.map(row));
    $('#summary').textContent = total
      ? `${total} ${total === 1 ? 'notification' : 'notifications'}, page ${page + 1} of ${pages}`
      : 'No notifications to show.';
    $('#previous').disabled = page === 0;
    $('#next').disabled = page + 1 >= pages;
  }

  const reload = () => load().catch(report);
  filter.addEventListener('change', () => { page = 0; reload(); });
  $('#previous').addEventListener('click', () => { page -= 1; reload(); });
  $('#next').addEventListener('click', () => { page += 1; reload(); });
  $('#mark-all').addEventListener('click', async () => {
    try {
      await notifications.markAllRead(user.id);
      await load();
    } catch (error) {
      report(error);
    }
  });
  await load();
  notifications.onNewNotification(user.id, reload);
});
