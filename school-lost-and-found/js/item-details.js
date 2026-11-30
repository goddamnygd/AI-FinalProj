import { startPage } from './layout.js';
import { steps } from './decorate.js';
import * as items from './services/item-service.js';
import * as claims from './services/claim-service.js';
import { prepareImage } from './images.js';
import { $, el, showMessage, friendlyError, formatDate, statusBadge } from './ui.js';

const params = new URLSearchParams(location.search);

function facts(list, entries) {
  list.replaceChildren(...entries.filter(([, value]) => value)
    .map(([term, value]) => el('div', {}, el('dt', {}, term), el('dd', {}, value))));
}

startPage(null, async (user) => {
  const message = $('#message');
  const id = params.get('id');
  if (!id) throw new Error('No item was selected.');

  function renderProgress(item) {
    const lost = item.report_type === 'lost';
    const rejected = item.review_state === 'rejected';
    const labels = lost ? ['Reported', 'Being searched for', 'Recovered']
      : ['Posted', 'Checked by staff', 'Owner claims it', 'Returned'];
    let done = 1;
    if (item.status === 'claimed') done = labels.length;
    else if (!lost && item.review_state === 'approved') done = 2;
    document.querySelector('#details .steps-track')?.remove();
    // An archived item has left the process, so no track is shown.
    if (item.status !== 'archived') $('#details > header').after(steps(labels, done, rejected));
  }

  async function render() {
    const item = await items.getItem(id);
    if (!item) throw new Error('This item does not exist or you cannot view it.');
    const mine = item.reporter_id === user.id;

    $('#name').textContent = item.name;
    $('#badge').replaceChildren(statusBadge(item));
    $('#description').textContent = item.description;
    renderProgress(item);
    facts($('#facts'), [
      ['Type', item.report_type === 'lost' ? 'Lost report' : 'Found item'],
      ['Category', item.categories?.name],
      ['Location', item.location],
      ['Date', formatDate(item.event_date)],
      ['Reported by', mine ? 'You' : user.isStaff ? item.profiles?.full_name : ''],
      ['Review note', item.review_note],
    ]);

    const urls = await items.getPhotoUrls(item.item_images.map((i) => i.storage_path));
    $('#photos').replaceChildren(...[...urls.values()].map((url) =>
      el('a', { href: url, target: '_blank', rel: 'noopener' }, el('img', { src: url, alt: `Photo of ${item.name}` }))));

    const secret = [item.item_private_details].flat()[0];
    $('#private').hidden = !secret;
    if (secret) {
      facts($('#private-facts'), [['Hidden details', secret.hidden_marks], ['Serial number', secret.serial_no],
        ['Stored at', secret.storage_location]]);
    }

    $('#review').hidden = !(user.isStaff && item.status === 'open');
    $('#approve').hidden = item.review_state === 'approved';
    $('#reject').hidden = item.review_state === 'rejected';
    $('#recovered').hidden = !(item.report_type === 'lost' && item.status === 'open'
      && item.review_state === 'approved' && (mine || user.isStaff));
    const listed = item.review_state === 'approved';
    const claimable = item.report_type === 'found' && !mine && listed
      && ['open', 'pending_claim'].includes(item.status);
    const myClaim = claimable ? await claims.getMyActiveClaim(user.id, id) : null;
    $('#claim-form').hidden = !claimable || Boolean(myClaim);
    $('#claim-status').hidden = !myClaim;
    if (myClaim) {
      $('#claim-status').replaceChildren(
        myClaim.status === 'approved' ? 'Your claim is approved. Bring your ID to the school office. '
          : 'Your claim is waiting for a decision. ',
        el('a', { href: 'claims.html' }, 'View your claims'));
    }

    const lost = item.report_type === 'lost';
    $('#response-form').hidden = !(lost && !mine && listed && item.status === 'open');
    const responses = lost ? await claims.getResponses(id) : [];
    // Finders see only their own messages; the owner and staff see all of them.
    $('#responses-section').hidden = !responses.length;
    $('#responses').replaceChildren(...responses.map((r) => responseRow(r)));
    $('#edit').href = `edit-item.html?id=${item.id}`;
    $('#edit').hidden = !(user.isStaff || (mine && (item.review_state === 'pending'
      || (lost && item.status === 'open' && listed))));
    $('#archive').hidden = !(user.isStaff && ['open', 'claimed'].includes(item.status));
    $('#restore').hidden = !(user.isStaff && item.status === 'archived');
    $('#history-section').hidden = !user.isStaff;
    if (user.isStaff) {
      const history = await items.getHistory(id);
      $('#history').replaceChildren(...history.map((h) => el('li', { class: 'row' },
        el('div', {}, el('span', {}, h.old_status
          ? `${h.old_status.replace('_', ' ')} to ${h.new_status.replace('_', ' ')}` : `Created as ${h.new_status}`),
        el('small', {}, `${h.profiles?.full_name || 'System'}, ${new Date(h.changed_at).toLocaleString('en-PH')}`)))));
    }
    $('#details').hidden = false;
  }

  function responseRow(response) {
    const who = response.responder_id === user.id ? 'You' : response.profiles?.full_name || 'A school member';
    const row = el('li', { class: 'row' },
      el('div', {}, el('span', {}, response.message),
        el('small', {}, `${who}, ${formatDate(response.created_at)} (${response.status})`)));
    if (user.isStaff && response.status !== 'closed') {
      const next = response.status === 'new' ? 'reviewed' : 'closed';
      const button = el('button', { type: 'button', class: 'button button--quiet' },
        next === 'reviewed' ? 'Mark reviewed' : 'Close');
      button.addEventListener('click', () => act(() => claims.setResponseStatus(response.id, next), 'Message updated.'));
      row.append(button);
    }
    return row;
  }

  function onSubmit(selector, action, done) {
    const form = $(selector);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      showMessage(message, '');
      act(async () => { await action(form); form.reset(); }, done);
    });
  }

  async function act(action, done) {
    const buttons = document.querySelectorAll('#details button');
    buttons.forEach((b) => { b.disabled = true; });
    try {
      await action();
      await render();
      showMessage(message, done, 'success');
    } catch (error) {
      showMessage(message, friendlyError(error));
    } finally {
      buttons.forEach((b) => { b.disabled = false; });
    }
  }

  $('#approve').addEventListener('click', () =>
    act(() => items.reviewItem(id, true, $('#review-note').value.trim()), 'Post approved.'));
  $('#reject').addEventListener('click', () => {
    const note = $('#review-note').value.trim();
    if (!note) return showMessage(message, 'Write a note explaining the rejection.');
    if (confirm('Reject this post? It will be hidden from others.')) {
      act(() => items.reviewItem(id, false, note), 'Post rejected.');
    }
  });
  $('#recovered').addEventListener('click', () => {
    if (confirm('Mark this item as recovered?')) act(() => items.markRecovered(id), 'Marked as recovered.');
  });

  $('#archive').addEventListener('click', () => {
    if (confirm('Archive this item? It will no longer be listed.')) act(() => items.archiveItem(id), 'Item archived.');
  });
  $('#restore').addEventListener('click', () => act(() => items.restoreItem(id), 'Item restored.'));
  onSubmit('#claim-form', async (form) => {
    const file = form.elements.photo.files[0];
    const photo = file ? await prepareImage(file) : null;
    await claims.submitClaim(user.id, id, form.elements.proof.value.trim(), photo);
  }, 'Claim submitted. You will be notified of the decision.');
  onSubmit('#response-form', (form) => claims.submitResponse(id, form.elements.message.value.trim()), 'Message sent.');

  await render();
  if (params.get('saved') === '1') showMessage(message, 'Report saved.', 'success');
  if (params.get('saved') === 'partial') {
    showMessage(message, 'The report was saved, but some details or photos were not. Do not submit it again.');
  }
});
