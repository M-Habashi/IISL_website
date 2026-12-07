#!/usr/bin/env node
// Builds the IISL website pages from data/ and site/.
//
//   node site/build.mjs           regenerate index.html and pages/*.html
//   node site/build.mjs --check   fail if any generated page is out of date (nothing is written)
//
// Needs only Node.js (no npm packages).
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { PUBLICATION_TYPES, SITE_DESCRIPTION, SITE_NAME } from './config.mjs';
import { loadData } from './lib/data.mjs';
import { createImages } from './lib/html.mjs';
import { layout } from './lib/layout.mjs';
import { homePage, publicationsPage, peoplePage, newsPage, facilitiesPage, projectPage } from './lib/render.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CHECK = process.argv.includes('--check');

// One token for all of the site's CSS and JS, so browsers fetch new files after a change.
// Line endings are ignored, so a Windows checkout (CRLF) gives the same token as a Unix one.
function assetVersion() {
  const dir = join(ROOT, 'assets', 'site');
  const hash = createHash('md5');
  for (const f of readdirSync(dir).sort()) hash.update(readFileSync(join(dir, f), 'utf8').replaceAll('\r\n', '\n'));
  return hash.digest('hex').slice(0, 8);
}

function build() {
  const data = loadData(ROOT);
  const images = createImages(ROOT);
  const ver = assetVersion();
  const pages = new Map(); // output path -> html
  const page = (out, opts) => pages.set(out, layout({ ver, images, home: data.home, root: out.startsWith('pages/') ? '../' : '', ...opts }));
  const inner = { root: '../', images };

  const counts = Object.fromEntries(PUBLICATION_TYPES.map((t) => [t.id, data.publications[t.id].length]));
  page('index.html', {
    title: `${SITE_NAME} (IISL) | Purdue University`,
    fullTitle: true,
    description: SITE_DESCRIPTION,
    pageType: 'home',
    main: homePage(data, { root: '', images }),
  });

  page('pages/facility.html', { title: 'Facilities', section: 'facilities', main: facilitiesPage({ facilities: data.facilities, o: inner }) });

  for (const project of data.projects) {
    page(`pages/${project.page}`, {
      title: project.title, section: 'research',
      main: projectPage({ project, projects: data.projects, o: inner }),
    });
  }

  for (const type of PUBLICATION_TYPES) {
    page(`pages/${type.page}`, {
      title: type.heading, section: 'publications', pageType: 'list',
      main: publicationsPage({
        heading: type.heading, current: type.page, counts, topics: data.topics,
        items: data.publications[type.id].map((entry) => ({ entry, type })),
      }),
    });
  }

  for (const topic of data.topics) {
    page(`pages/${topic.page}`, {
      title: topic.title, section: 'publications', pageType: 'list',
      main: publicationsPage({
        heading: topic.title, current: topic.page, counts, topics: data.topics, showType: true,
        items: topic.entries.map((id) => data.byId.get(id)),
      }),
    });
  }

  page('pages/people.html', { title: 'People', section: 'people', pageType: 'people', main: peoplePage({ groups: data.people.current, which: 'current', o: inner }) });
  page('pages/people_former.html', { title: 'Former members', section: 'people', pageType: 'people', main: peoplePage({ groups: data.people.former, which: 'former', o: inner }) });
  page('pages/news.html', { title: 'News', section: 'news', pageType: 'news', main: newsPage({ news: data.news, o: inner }) });

  return pages;
}

const normalize = (s) => s.replace(/\r\n/g, '\n').replace(/^﻿/, '');

try {
  const pages = build();
  const stale = [];
  for (const [out, html] of pages) {
    const path = join(ROOT, out);
    const current = existsSync(path) ? normalize(readFileSync(path, 'utf8')) : null;
    if (current === html) continue;
    stale.push(out);
    if (!CHECK) writeFileSync(path, html, 'utf8');
  }
  if (CHECK) {
    if (stale.length) {
      console.error(`Out of date (run "node site/build.mjs"):\n  ${stale.join('\n  ')}`);
      process.exit(1);
    }
    console.log(`All ${pages.size} generated pages are up to date.`);
  } else {
    console.log(`Built ${pages.size} pages (${stale.length} changed).`);
  }
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
