export const $ = (selector, root = document) => root.querySelector(selector);

/** Create an element. Text is always inserted as text, never as HTML. */
export function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

export function showMessage(node, text, kind = 'error') {
  node.textContent = text;
  node.className = `message message--${kind}`;
  node.hidden = !text;
}

export function friendlyError(error) {
  const message = error?.message ?? '';
  if (/invalid login credentials/i.test(message)) return 'The email or password is incorrect.';
  if (/already registered/i.test(message)) return 'That email already has an account. Log in instead.';
  if (/database error saving new user/i.test(message)) return 'Could not create the account. That school ID number may already be in use.';
  if (/email not confirmed/i.test(message)) return 'Confirm your email first, then log in.';
  if (/rate limit/i.test(message)) return 'Too many attempts. Wait a while, then try again.';
  if (/invalid input syntax for type uuid/i.test(message)) return 'That link is not valid. Open the item from the list again.';
  if (/violates check constraint/i.test(message)) return 'Something you typed is too short or too long. Spaces at the start or end do not count.';
  if (/row-level security|permission denied/i.test(message)) return 'You do not have permission to do that.';
  if (/JSON object requested|coerce the result/i.test(message)) return 'Nothing was changed. The record may be gone, or you may not have permission.';
  if (/jwt expired/i.test(message)) return 'Your session ended. Log in again.';
  if (/fetch|network/i.test(message)) return 'Cannot reach the server. Check your connection and try again.';
  return message || 'Something went wrong. Try again.';
}

export const formatDate = (value) =>
  new Date(value).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });

/** Label and style name for an item's current state. */
export function statusLabel(item) {
  if (item.status === 'archived') return ['Archived', 'archived'];
  if (item.review_state === 'pending') return ['Awaiting review', 'pending'];
  if (item.review_state === 'rejected') return ['Rejected', 'archived'];
  if (item.status === 'pending_claim') return ['Pending claim', 'pending'];
  if (item.status === 'claimed') return [item.report_type === 'lost' ? 'Recovered' : 'Claimed', 'claimed'];
  return item.report_type === 'lost' ? ['Lost', 'lost'] : ['Found', 'found'];
}

export const statusBadge = (item) => {
  const [label, kind] = statusLabel(item);
  return el('span', { class: `status status--${kind}` }, label);
};

export const today = () => {
  const now = new Date();
  return new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

/** Download rows (arrays) as a CSV file that spreadsheet apps open safely. */
export function downloadCsv(filename, rows) {
  const cell = (value) => {
    let text = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`; // stop formulas typed by users from running
    return `"${text.replaceAll('"', '""')}"`;
  };
  const csv = rows.map((row) => row.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }));
  el('a', { href: url, download: filename }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
