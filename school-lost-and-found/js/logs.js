import { startPage } from './layout.js';
import * as admin from './services/admin-service.js';
import { pagedTable } from './table.js';
import { $, el } from './ui.js';

const TYPES = { items: 'Item', claim_requests: 'Claim', found_responses: 'Finder message',
  profiles: 'Account', categories: 'Category', system_settings: 'Setting' };
const ROLES = { 1: 'member', 2: 'personnel', 3: 'admin' };

function describe({ details }) {
  return [details.name, details.status && `status ${details.status.replace('_', ' ')}`,
    details.review_state && `review ${details.review_state}`, details.role_id && `role ${ROLES[details.role_id]}`,
    details.is_active !== undefined && (details.is_active ? 'active' : 'inactive'),
    details.value !== undefined && `value ${details.value}`].filter(Boolean).join(', ');
}

startPage('logs.html', async () => {
  const form = $('#filters');
  const table = pagedTable({
    pageSize: admin.PAGE_SIZE, noun: ['entry', 'entries'], columns: 5,
    fetch: (page) => admin.getLogs({ ...Object.fromEntries(new FormData(form)), page }),
    row: (log) => el('tr', {},
      el('td', {}, new Date(log.created_at).toLocaleString('en-PH')),
      el('td', {}, log.profiles?.full_name || 'System'),
      el('td', {}, log.action === 'insert' ? 'Created' : 'Updated'),
      el('td', {}, log.target_type === 'items'
        ? el('a', { href: `item-details.html?id=${log.target_id}` }, 'Item')
        : TYPES[log.target_type] ?? log.target_type),
      el('td', {}, describe(log))),
  });
  form.addEventListener('submit', (event) => { event.preventDefault(); table.restart(); });
  await table.load();
}, { adminOnly: true });
