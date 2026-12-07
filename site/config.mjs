// Site structure: menus, page list and publication types.
// Content itself lives in data/ (structured) and site/content/ (free-form page bodies).

export const SITE_SUFFIX = 'IISL, Purdue University';

// Main menu. `page` is relative to the pages/ folder unless `home` is set.
export const MENU = [
  { title: 'Home', home: true },
  { title: 'Facilities', page: 'facility.html' },
  { title: 'Projects', page: 'control.html' },
  {
    title: 'People',
    children: [
      { title: 'Current', page: 'people.html' },
      { title: 'Former', page: 'people_former.html' },
    ],
  },
  { title: 'Publications', page: 'publicationdoc.html' },
  { title: 'News', page: 'news.html' },
];

export const FOOTER_LINKS = [
  { title: 'Home', home: true },
  { title: 'Facilities', page: 'facility.html' },
  { title: 'Projects', page: 'control.html' },
  { title: 'People', page: 'people.html' },
  { title: 'Publications', page: 'publicationdoc.html' },
  { title: 'News', page: 'news.html' },
];

// Sidebar shared by the project pages.
export const PROJECTS = [
  { title: 'Benchmark Problems', page: 'benchmark.html' },
  { title: 'Broader Impacts', page: 'broader.html' },
  { title: 'Real-Time Hybrid Simulation', page: 'RTHT.html' },
  { title: 'Structural Monitoring', page: 'smonitoring.html' },
  { title: 'Vibration Control', page: 'control.html' },
];

// Free-form pages: body HTML comes from site/content/<content>.
export const CONTENT_PAGES = [
  { out: 'pages/facility.html', title: 'Facilities', content: 'facility.html' },
  { out: 'pages/control.html', title: 'Vibration Control', content: 'control.html' },
  { out: 'pages/RTHT.html', title: 'Real-Time Hybrid Simulation', content: 'RTHT.html' },
  { out: 'pages/benchmark.html', title: 'Benchmark Problems', content: 'benchmark.html' },
  { out: 'pages/broader.html', title: 'Broader Impacts', content: 'broader.html' },
  { out: 'pages/smonitoring.html', title: 'Structural Monitoring', content: 'smonitoring.html' },
];

// Publication lists. Each type has its own data file in data/publications/.
export const PUBLICATION_TYPES = [
  { id: 'dissertations', file: 'dissertations.json', page: 'publicationdoc.html', heading: 'Doctoral Dissertations', kind: 'thesis', label: 'Doctoral Dissertation' },
  { id: 'masters-theses', file: 'masters-theses.json', page: 'publicationms.html', heading: 'Masters Theses', kind: 'thesis', label: 'MS Thesis' },
  { id: 'journal-articles', file: 'journal-articles.json', page: 'publicationjo.html', heading: 'Journal Publications', kind: 'article' },
  { id: 'technical-reports', file: 'technical-reports.json', page: 'publicationtr.html', heading: 'Technical Reports', kind: 'report' },
];

// Entries that only appear on topic pages (mostly conference papers).
export const OTHER_PUBLICATIONS_FILE = 'other.json';

// Status values allowed for unpublished work; shown in parentheses after the entry.
export const PUBLICATION_STATUSES = ['in review', 'in press', 'in preparation'];
