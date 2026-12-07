#!/usr/bin/env node
// Builds the IISL website pages from data/ and site/.
//
//   node site/build.mjs           regenerate index.html and pages/*.html
//   node site/build.mjs --check   fail if any generated page is out of date (nothing is written)
//
// Needs only Node.js (no npm packages).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { CONTENT_PAGES, PUBLICATION_TYPES } from './config.mjs';
import { loadData } from './lib/data.mjs';
import { layout } from './lib/layout.mjs';
import {
  byNewest, renderEntry, publicationsPage, projectsSidebar,
  currentPeople, formerPeople, newsPage, latestNews, slideshow,
} from './lib/render.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CHECK = process.argv.includes('--check');

const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const cssVersion = createHash('md5').update(read('assets/css/style.css')).digest('hex').slice(0, 8);

function content(name) {
  return read(join('site', 'content', name));
}

function fill(html, slots) {
  return html.replace(/<!-- @([a-z-]+) -->/g, (all, name) => {
    if (!(name in slots)) throw new Error(`Unknown placeholder <!-- @${name} -->`);
    return slots[name];
  });
}

function build() {
  const data = loadData(ROOT);
  const pages = new Map(); // output path -> html
  const page = (out, opts) => pages.set(out, layout({ cssVersion, root: out.startsWith('pages/') ? '../' : '', ...opts }));

  // Homepage
  page('index.html', {
    title: 'Intelligent Infrastructure Systems Laboratory (IISL) | Purdue University',
    fullTitle: true,
    description: 'The Intelligent Infrastructure Systems Laboratory (IISL) at Purdue University: real-time hybrid simulation, structural control, structural health monitoring and resilient infrastructure research.',
    slideshow: true,
    beforeBody: slideshow(data.home.slideshow, ''),
    body: fill(content('index.html'), { 'latest-news': latestNews(data.news, '', data.home.latestNewsCount ?? 10) }),
  });

  // Free-form pages
  for (const p of CONTENT_PAGES) {
    page(p.out, { title: p.title, body: fill(content(p.content), { 'projects-sidebar': projectsSidebar() }) });
  }

  // Publication lists by type
  for (const type of PUBLICATION_TYPES) {
    const list = type.kind === 'report' ? data.publications[type.id] : byNewest(data.publications[type.id]);
    page(`pages/${type.page}`, {
      title: type.heading,
      body: publicationsPage(type.heading, list.map((e) => renderEntry(e, type)), data.topics),
    });
  }

  // Publication lists by topic (entries are referenced by id)
  for (const topic of data.topics) {
    const entries = byNewest(topic.entries.map((id) => data.byId.get(id).entry))
      .map((e) => renderEntry(e, data.byId.get(e.id).type));
    page(`pages/${topic.page}`, { title: topic.title, body: publicationsPage(topic.title, entries, data.topics) });
  }

  // People and news
  page('pages/people.html', { title: 'People', body: currentPeople(data.people.current, '../') });
  page('pages/people_former.html', { title: 'Former Members', body: formerPeople(data.people.former, '../') });
  page('pages/news.html', { title: 'News', body: newsPage(data.news, '../') });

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
