import { startPage } from './layout.js';
import * as admin from './services/admin-service.js';
import { $, el, showMessage, friendlyError, today, downloadCsv } from './ui.js';

startPage('reports.html', async () => {
  const form = $('#filters');
  const message = $('#message');
  const { from, to } = form.elements;
  to.value = today();
  from.value = `${today().slice(0, 4)}-01-01`;
  let shown = null; // the range and rows currently on screen, used by the exports

  async function load() {
    showMessage(message, '');
    if (!from.value || !to.value || from.value > to.value) {
      return showMessage(message, 'Choose a start date that is on or before the end date.');
    }
    const range = { from: from.value, to: to.value };
    const rows = await admin.getSummary(range.from, range.to);
    shown = { ...range, rows };
    const sum = (key) => rows.reduce((total, row) => total + Number(row[key]), 0);
    const [lost, found, claimed] = [sum('lost'), sum('found'), sum('claimed')];
    const mostLost = rows.reduce((best, row) => (Number(row.lost) > Number(best?.lost ?? 0) ? row : best), null);
    $('#totals').replaceChildren(...[
      ['Lost reports', lost], ['Found items', found], ['Claimed or recovered', claimed],
      ['Share of reports resolved', lost + found ? `${Math.round((claimed / (lost + found)) * 100)}%` : 'None yet'],
      ['Most often lost', mostLost?.category ?? 'None yet'],
    ].map(([label, value]) => el('li', { class: 'tag' }, el('strong', {}, String(value)), el('span', {}, label))));
    const most = Math.max(1, ...rows.map((row) => Number(row.lost)));
    $('#rows').replaceChildren(...rows.map((row) => {
      const bar = el('span', { class: 'bar', 'aria-hidden': 'true' });
      bar.style.width = `${(Number(row.lost) / most) * 6}rem`;
      return el('tr', {}, el('td', {}, row.category), el('td', {}, String(row.lost), bar),
        el('td', {}, String(row.found)), el('td', {}, String(row.claimed)));
    }));
    $('#period').textContent = `Items dated ${range.from} to ${range.to}. Approved posts only.`;
  }

  const safely = (action) => async (event) => {
    event?.preventDefault();
    try { await action(); } catch (error) { showMessage(message, friendlyError(error)); }
  };
  form.addEventListener('submit', safely(load));
  $('#export-summary').addEventListener('click', safely(() => shown && downloadCsv(
    `summary_${shown.from}_${shown.to}.csv`,
    [['Category', 'Lost', 'Found', 'Claimed or recovered'],
      ...shown.rows.map((r) => [r.category, r.lost, r.found, r.claimed])])));
  $('#export-items').addEventListener('click', safely(async () => {
    if (!shown) return;
    const rows = await admin.getItemsForExport(shown.from, shown.to);
    downloadCsv(`items_${shown.from}_${shown.to}.csv`,
      [['Type', 'Name', 'Category', 'Status', 'Location', 'Date'],
        ...rows.map((i) => [i.report_type, i.name, i.categories?.name, i.status, i.location, i.event_date])]);
  }));
  $('#print').addEventListener('click', () => window.print());
  await load();
}, { adminOnly: true });
