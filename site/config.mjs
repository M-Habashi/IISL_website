// Site structure: menus, page list and publication types.
// Content itself lives in data/ (JSON). Looks live in assets/site/ (CSS and JS).

export const SITE_NAME = 'Intelligent Infrastructure Systems Laboratory';
export const SITE_SUFFIX = 'IISL, Purdue University';
export const SITE_DESCRIPTION =
  'The Intelligent Infrastructure Systems Laboratory (IISL) at Purdue University: real-time hybrid simulation, structural control, structural health monitoring and resilient infrastructure research.';

// Main menu. `page` is a file in pages/.
export const MENU = [
  { title: 'Research', page: 'RTHT.html', section: 'research' },
  { title: 'Facilities', page: 'facility.html', section: 'facilities' },
  { title: 'People', page: 'people.html', section: 'people' },
  { title: 'Publications', page: 'publications.html', section: 'publications' },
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

// News categories, in the order shown on the news page. Every item in data/news.json has one.
export const NEWS_CATEGORIES = ['Awards', 'Conferences', 'Milestones', 'Lab life', 'Other'];

// While true, the homepage research-areas section shows a small switch to compare its three layouts
// (also ?areas=a|b|c). When one is chosen, set AREAS_LAYOUT to it and AREAS_PREVIEW to false.
export const AREAS_LAYOUT = 'c';
export const AREAS_PREVIEW = true;
