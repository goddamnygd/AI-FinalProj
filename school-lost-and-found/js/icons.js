// Original line icons on a 24 x 24 grid, drawn for this project.
const PATHS = {
  home: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 1 0 0-14M16 16l5 5',
  found: 'M3 12V5h7l11 11-7 7zM8 10h.01',
  plus: 'M12 5v14M5 12h14',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  claim: 'M4 7h16v4a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4zM9 12l2 2 4-4',
  bell: 'M6 17V10a6 6 0 0 1 12 0v7M4 17h16M10 20h4',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 1 0 0-8M4 21c1-5 15-5 16 0',
  users: 'M9 5a3 3 0 1 0 0 6 3 3 0 1 0 0-6M3 20c0-6 12-6 12 0M16 6a3 3 0 0 1 0 5M18 15c2 1 3 2 3 5',
  settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4',
  history: 'M12 4a8 8 0 1 1-7 4M5 3v5h5M12 8v5l3 2',
  chart: 'M4 20V4M4 20h16M8 16v-5M12 16V7M16 16v-8',
  logout: 'M10 5H5v14h5M14 8l4 4-4 4M9 12h9',
  menu: 'M4 7h16M4 12h16M4 17h16',
  electronics: 'M7 3h10v18H7zM11 18h2',
  supplies: 'M4 20l2-6L16 4l4 4-10 10zM14 6l4 4',
  clothing: 'M8 4L3 8l3 4 2-1v9h8v-9l2 1 3-4-5-4c-1 3-7 3-8 0',
  bag: 'M5 8h14l1 13H4zM9 10V6a3 3 0 0 1 6 0v4',
  idcard: 'M3 6h18v13H3zM8 9a2 2 0 1 0 0 4 2 2 0 1 0 0-4M5 16c1-3 5-3 6 0M14 10h4M14 14h4',
  book: 'M5 4h13v16H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h11',
  personal: 'M8 11a4 4 0 1 0 0 8 4 4 0 1 0 0-8M11 12l9-9M16 7l3 3M18 5l3 3',
  box: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9',
  umbrella: 'M3 12a9 9 0 0 1 18 0zM12 12v6a2 2 0 0 1-4 0M12 3V2',
};

const CATEGORY_ICONS = {
  Electronics: 'electronics', 'School Supplies': 'supplies', Clothing: 'clothing',
  'Bags and Accessories': 'bag', 'Identification Cards': 'idcard', 'Books and Documents': 'book',
  'Personal Belongings': 'personal',
};

export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', PATHS[name] ?? PATHS.box);
  svg.append(path);
  return svg;
}

export const categoryIcon = (category) => icon(CATEGORY_ICONS[category] ?? 'box');

/** Fill every <span data-icon="name"> in the page. */
export function placeIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((node) => node.replaceChildren(icon(node.dataset.icon)));
}
