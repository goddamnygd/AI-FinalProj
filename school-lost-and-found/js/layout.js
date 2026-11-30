// Shared shell for signed-in pages: session check, sidebar, header and log out.
import * as auth from './services/auth-service.js';
import { countUnread, onNewNotification } from './services/notification-service.js';
import { icon } from './icons.js';
import { $, el, showMessage, friendlyError } from './ui.js';

const ROLE_NAMES = { member: 'Student or teacher', personnel: 'School personnel', admin: 'Administrator' };
const NAV = [
  ['Dashboard', 'dashboard.html', 'home'], ['Lost items', 'lost-items.html', 'search'],
  ['Found items', 'found-items.html', 'found'], ['Report item', 'report-item.html', 'plus'],
  ['My reports', 'my-reports.html', 'list'], ['Claims', 'claims.html', 'claim'],
  ['Notifications', 'notifications.html', 'bell'], ['My profile', 'profile.html', 'user'],
];
const ADMIN_NAV = [
  ['User management', 'users.html', 'users'], ['Categories and settings', 'settings.html', 'settings'],
  ['Activity logs', 'logs.html', 'history'], ['Reports', 'reports.html', 'chart'],
];
const TABS = [
  ['Home', 'dashboard.html', 'home'], ['Lost', 'lost-items.html', 'search'], ['Report', 'report-item.html', 'plus'],
  ['Found', 'found-items.html', 'found'], ['Claims', 'claims.html', 'claim'],
];

function link(current, [label, href, name], className) {
  const node = el('a', { href }, el('span', {}, icon(name)), label);
  if (className) node.className = className;
  if (href === current) node.setAttribute('aria-current', 'page');
  return node;
}

const navItem = (current) => (entry) => el('li', {}, link(current, entry));

function renderShell(current) {
  $('#sidebar').replaceChildren(
    el('a', { class: 'brand', href: 'dashboard.html' },
      el('img', { src: '../assets/icons/tag.svg', alt: '' }), 'Lost and Found'),
    el('ul', { id: 'nav' }, ...NAV.map(navItem(current))));
  document.body.append(el('nav', { class: 'tabbar', 'aria-label': 'Quick links' },
    ...TABS.map((entry) => link(current, entry, entry[2] === 'plus' ? 'tabbar__main' : ''))));

  const toggle = $('#menu-toggle');
  const sidebar = $('#sidebar');
  const setOpen = (open) => {
    sidebar.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  };
  toggle.addEventListener('click', () => setOpen(!sidebar.classList.contains('is-open')));
  document.addEventListener('keydown', (event) => event.key === 'Escape' && setOpen(false));
  $('#logout').addEventListener('click', async () => {
    try {
      await auth.signOut();
      location.replace('../login.html');
    } catch (error) {
      showMessage($('#message'), friendlyError(error));
    }
  });
}

/** Avatar linking to the profile, and a bell with the unread count. */
function decorateHeader(user) {
  const area = $('.user');
  const text = $('#user-name').parentElement;
  const who = el('a', { class: 'who', href: 'profile.html', 'aria-label': 'My profile' },
    el('span', { class: 'avatar', 'aria-hidden': 'true' }, [...user.name][0].toUpperCase()), text);
  const bell = el('a', { class: 'bell', href: 'notifications.html', 'aria-label': 'Notifications' }, icon('bell'));
  area.prepend(bell, who);
  // The badge is a nicety: a failed count must never break the page.
  const recount = () => countUnread(user.id).then((total) => {
    bell.querySelector('b')?.remove();
    if (total) bell.append(el('b', {}, total > 99 ? '99+' : String(total)));
    bell.setAttribute('aria-label', total ? `Notifications, ${total} unread` : 'Notifications');
  }).catch(() => {});
  window.addEventListener('notifications-changed', recount);
  onNewNotification(user.id, recount, 'bell');
  recount();
}

/** Run a page for a signed-in, active user. Hiding things here is convenience only. */
export async function startPage(current, run, { adminOnly = false } = {}) {
  try {
    renderShell(current);
    const session = await auth.getSession();
    if (!session) return location.replace('../login.html');
    const profile = await auth.getProfile(session.user.id);
    if (!profile.is_active) {
      await auth.signOut();
      return location.replace('../login.html?deactivated');
    }
    const role = profile.roles.name;
    const user = {
      id: session.user.id,
      name: profile.full_name || session.user.email,
      role,
      isStaff: role !== 'member',
    };
    if (role === 'admin') {
      $('#nav').append(el('li', { class: 'nav-heading' }, 'Administration'), ...ADMIN_NAV.map(navItem(current)));
    }
    if (role !== 'admin' && adminOnly) return location.replace('dashboard.html');
    $('#user-name').textContent = user.name;
    $('#user-role').textContent = ROLE_NAMES[role];
    decorateHeader(user);
    document.body.classList.add('is-ready');
    await run(user);
  } catch (error) {
    document.body.classList.add('is-ready');
    showMessage($('#message'), friendlyError(error));
  }
}
