import { $, el, showMessage, friendlyError } from './ui.js';

/** A paged table body with Previous and Next buttons. */
export function pagedTable({ fetch, row, pageSize, noun, columns }) {
  let page = 0;
  let latest = 0;

  async function load() {
    const request = ++latest;
    try {
      const { rows, total } = await fetch(page);
      if (request !== latest) return;
      if (!rows.length && page > 0) { page = 0; return load(); }
      $('#rows').replaceChildren(...rows.map(row));
      if (!rows.length) $('#rows').append(el('tr', {}, el('td', { colspan: String(columns) }, 'Nothing to show.')));
      const pages = Math.max(1, Math.ceil(total / pageSize));
      $('#summary').textContent = `${total} ${total === 1 ? noun[0] : noun[1]}, page ${page + 1} of ${pages}`;
      $('#previous').disabled = page === 0;
      $('#next').disabled = page + 1 >= pages;
    } catch (error) {
      showMessage($('#message'), friendlyError(error));
    }
  }

  $('#previous').addEventListener('click', () => { page -= 1; load(); });
  $('#next').addEventListener('click', () => { page += 1; load(); });
  return { load, restart: () => { page = 0; return load(); } };
}
