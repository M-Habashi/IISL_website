// Site structure: menus, page list, publication types and the design previews.
// Content itself lives in data/ (JSON). Looks live in assets/site/ (CSS and JS).

export const SITE_NAME = 'Intelligent Infrastructure Systems Laboratory';
export const SITE_SUFFIX = 'IISL, Purdue University';
export const SITE_DESCRIPTION =
  'The Intelligent Infrastructure Systems Laboratory (IISL) at Purdue University: real-time hybrid simulation, structural control, structural health monitoring and resilient infrastructure research.';

// The three looks being compared. The first one is the default.
// When one is chosen: keep only that entry and set PREVIEW_SWITCHER to false.
export const DESIGNS = [
  { id: 'a', name: 'Signal', fonts: ['sora-var', 'figtree-var'], theme: '#000000' },
  { id: 'b', name: 'Test frame', fonts: ['plex-sans-var', 'plex-mono-400'], theme: '#000000' },
  { id: 'c', name: 'Field', fonts: ['reddit-sans-var'], theme: '#000000' },
];
export const PREVIEW_SWITCHER = true;

// Main menu. `page` is a file in pages/.
export const MENU = [
  { title: 'Research', page: 'control.html', section: 'research' },
  { title: 'Facilities', page: 'facility.html', section: 'facilities' },
  { title: 'People', page: 'people.html', section: 'people' },
  { title: 'Publications', page: 'publicationjo.html', section: 'publications' },
  { title: 'News', page: 'news.html', section: 'news' },
];

// Publication lists. Each type has its own data file in data/publications/.
export const PUBLICATION_TYPES = [
  { id: 'journal-articles', file: 'journal-articles.json', page: 'publicationjo.html', heading: 'Journal papers', kind: 'article' },
  { id: 'dissertations', file: 'dissertations.json', page: 'publicationdoc.html', heading: 'Doctoral dissertations', kind: 'thesis', label: 'Doctoral dissertation' },
  { id: 'masters-theses', file: 'masters-theses.json', page: 'publicationms.html', heading: 'Masters theses', kind: 'thesis', label: 'MS thesis' },
  { id: 'technical-reports', file: 'technical-reports.json', page: 'publicationtr.html', heading: 'Technical reports', kind: 'report', label: 'Technical report' },
];

// Entries that only appear on topic pages (mostly conference papers).
export const OTHER_PUBLICATIONS_FILE = 'other.json';

// Status values allowed for unpublished work.
export const PUBLICATION_STATUSES = ['in review', 'in press', 'in preparation'];
