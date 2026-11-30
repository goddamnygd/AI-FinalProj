import { startPage } from './layout.js';
import { steps } from './decorate.js';
import * as claims from './services/claim-service.js';
import { $, el, showMessage, friendlyError, formatDate } from './ui.js';

const LABELS = {
  pending: ['Waiting for decision', 'pending'], approved: ['Approved, awaiting pickup', 'found'],
  released: ['Released', 'claimed'], rejected: ['Rejected', 'lost'], cancelled: ['Cancelled', 'archived'],
};

startPage('claims.html', async (user) => {
  const message = $('#message');
  const list = $('#claims');
  const filter = $('#status');
  let page = 0;
  let latest = 0;
  $('#intro').textContent = user.isStaff
    ? 'Compare each proof with the private details before deciding. Check ID before releasing.'
    : 'Track your claims here. Once approved, bring your ID to the school office.';

  async function act(button, action, done) {
    button.disabled = true;
    try {
      await action();
      await load();
      showMessage(message, done, 'success');
    } catch (error) {
      showMessage(message, friendlyError(error));
      button.disabled = false;
    }
  }

  function button(label, quiet, onClick) {
    const node = el('button', { type: 'button', class: quiet ? 'button button--quiet' : 'button' }, label);
    node.addEventListener('click', () => onClick(node));
    return node;
  }

  function proofButton(path) {
    return button('Show proof photo', true, async (node) => {
      try {
        const url = await claims.getProofUrl(path);
        node.replaceWith(el('a', { href: url, target: '_blank', rel: 'noopener' },
          el('img', { src: url, alt: 'Proof photo', class: 'proof' })));
      } catch (error) {
        showMessage(message, friendlyError(error));
      }
    });
  }

  function card(claim) {
    const [label, kind] = LABELS[claim.status];
    const item = claim.items;
    const mine = claim.claimant_id === user.id;
    const active = claim.status === 'pending' || claim.status === 'approved';
    const involved = mine || item?.reporter_id === user.id;
    const secret = [item?.item_private_details].flat()[0];
    const node = el('li', { class: 'panel claim' },
      el('header', {},
        el('h2', {}, item ? el('a', { href: `item-details.html?id=${item.id}` }, item.name) : 'Item'),
        el('span', { class: `status status--${kind}` }, label)),
      el('p', { class: 'hint' }, mine ? `You claimed this on ${formatDate(claim.created_at)}`
        : `${claim.claimant?.full_name || 'Unnamed user'}${claim.claimant?.school_id_no ? ` (ID ${claim.claimant.school_id_no})` : ''}, ${formatDate(claim.created_at)}`),
      el('p', {}, el('strong', {}, 'Proof: '), claim.proof_text));
    const done = { pending: 1, approved: 2, released: 3, rejected: 1, cancelled: 1 }[claim.status];
    node.querySelector('header').after(
      steps(['Submitted', 'Approved', 'Released'], done, ['rejected', 'cancelled'].includes(claim.status)));
    if (claim.proof_path) node.append(proofButton(claim.proof_path));
    if (user.isStaff && secret) {
      node.append(el('p', { class: 'private-note' }, el('strong', {}, 'Private item details: '),
        [secret.hidden_marks, secret.serial_no && `Serial ${secret.serial_no}`,
          secret.storage_location && `Stored at ${secret.storage_location}`].filter(Boolean).join('. ')));
    }
    if (claim.decision_note) node.append(el('p', {}, el('strong', {}, 'Staff note: '), claim.decision_note));
    if (!active) return node;

    const actions = el('div', { class: 'actions' });
    if (mine) {
      actions.append(button('Cancel claim', true, (b) => confirm('Cancel this claim?')
        && act(b, () => claims.cancelClaim(claim.id), 'Claim cancelled.')));
    } else if (user.isStaff && involved) {
      node.append(el('p', { class: 'hint' }, 'You posted this item, so another staff member must handle it.'));
    } else if (user.isStaff) {
      const note = el('textarea', { rows: '2', maxlength: '500', 'aria-label': 'Note to the claimant',
        placeholder: 'Note to the claimant (required when rejecting)' });
      node.append(note);
      if (claim.status === 'pending') {
        actions.append(button('Approve claim', false, (b) =>
          confirm('Approve this claim? Other pending claims for this item will be rejected.')
          && act(b, () => claims.decideClaim(claim.id, true, note.value.trim()), 'Claim approved.')));
      } else {
        actions.append(button('Confirm release', false, (b) =>
          confirm('Have you checked the ID and handed over the item?')
          && act(b, () => claims.releaseItem(claim.id), 'Item released.')));
      }
      actions.append(button('Reject claim', true, (b) => {
        if (!note.value.trim()) return showMessage(message, 'Write a note explaining the rejection.');
        if (confirm('Reject this claim?')) act(b, () => claims.decideClaim(claim.id, false, note.value.trim()), 'Claim rejected.');
      }));
    }
    node.append(actions);
    return node;
  }

  async function load() {
    const request = ++latest;
    const { rows, total } = await claims.getClaims({ status: filter.value, page });
    if (request !== latest) return;
    if (!rows.length && page > 0) { page = 0; return load(); }
    list.replaceChildren(...rows.map(card));
    const pages = Math.max(1, Math.ceil(total / claims.PAGE_SIZE));
    $('#summary').textContent = total ? `${total} ${total === 1 ? 'claim' : 'claims'}, page ${page + 1} of ${pages}` : 'No claims here.';
    $('#previous').disabled = page === 0;
    $('#next').disabled = page + 1 >= pages;
  }

  const reload = () => load().catch((error) => showMessage(message, friendlyError(error)));
  filter.addEventListener('change', () => { page = 0; showMessage(message, ''); reload(); });
  $('#previous').addEventListener('click', () => { page -= 1; reload(); });
  $('#next').addEventListener('click', () => { page += 1; reload(); });
  if (user.isStaff) filter.value = 'pending';
  await load();
  // Do not redraw while someone is typing a note.
  claims.onClaimChange(() => {
    if (![...list.querySelectorAll('textarea')].some((t) => t.value)) reload();
  });
});
