import { startPage } from './layout.js';
import * as admin from './services/admin-service.js';
import { pagedTable } from './table.js';
import { $, el, showMessage, friendlyError } from './ui.js';

const ROLES = [['member', 'Student or teacher'], ['personnel', 'School personnel'], ['admin', 'Administrator']];

startPage('users.html', async (user) => {
  const form = $('#filters');
  const message = $('#message');

  const table = pagedTable({
    pageSize: admin.PAGE_SIZE, noun: ['account', 'accounts'], columns: 5,
    fetch: (page) => admin.getUsers({ search: form.elements.q.value, page }),
    row: (account) => {
      const self = account.id === user.id;
      const role = el('select', { 'aria-label': 'Role' }, ...ROLES.map(([value, label]) => el('option', { value }, label)));
      role.value = account.roles.name;
      const active = el('input', { type: 'checkbox', 'aria-label': 'Active' });
      active.checked = account.is_active;
      const save = el('button', { type: 'button', class: 'button button--quiet' }, self ? 'Your account' : 'Save');
      role.disabled = active.disabled = save.disabled = self;
      save.addEventListener('click', async () => {
        if (!confirm(`Save changes to ${account.full_name || 'this account'}?`)) return;
        save.disabled = true;
        try {
          await admin.setUser(account.id, role.value, active.checked);
          showMessage(message, 'Account updated.', 'success');
        } catch (error) {
          showMessage(message, friendlyError(error));
        }
        await table.load();
      });
      return el('tr', {},
        el('td', {}, account.full_name || `Unnamed (${account.id.slice(0, 8)})`),
        el('td', {}, account.school_id_no || ''),
        el('td', {}, role), el('td', {}, active), el('td', {}, save));
    },
  });
  form.addEventListener('submit', (event) => { event.preventDefault(); table.restart(); });
  await table.load();
}, { adminOnly: true });
