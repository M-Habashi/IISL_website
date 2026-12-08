// Loads everything in data/ and checks it, so mistakes fail the build with a clear message
// instead of showing up as a broken page.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PUBLICATION_TYPES, OTHER_PUBLICATIONS_FILE, PUBLICATION_STATUSES, NEWS_CATEGORIES } from '../config.mjs';

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    throw new Error(`${path}: ${err.message}`);
  }
}

class Problems {
  list = [];
  add(where, msg) { this.list.push(`${where}: ${msg}`); }
  throwIfAny() {
    if (this.list.length) throw new Error(`Data problems found:\n  - ${this.list.join('\n  - ')}`);
  }
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const isYear = (y) => Number.isInteger(y) && y > 1900 && y < 2100;

function checkPublication(e, where, kind, ids, problems) {
  const at = `${where} [${e.id ?? '?'}]`;
  if (!e.id || !/^[a-z0-9-]+$/.test(e.id)) problems.add(at, 'needs an "id" made of lowercase letters, digits and dashes');
  else if (ids.has(e.id)) problems.add(at, `duplicate id (also in ${ids.get(e.id)})`);
  else ids.set(e.id, where);
  if (e.status !== undefined && !PUBLICATION_STATUSES.includes(e.status)) {
    problems.add(at, `"status" must be one of: ${PUBLICATION_STATUSES.join(', ')}`);
  }
  if (e.year === undefined && !e.status) problems.add(at, 'needs a "year" (or a "status" for unpublished work)');
  if (e.year !== undefined && !isYear(e.year)) problems.add(at, '"year" must be a number like 2026');
  if (e.html !== undefined) return; // legacy free-form entry
  if (!e.title) problems.add(at, 'needs a "title"');
  if (kind === 'thesis' && !e.author) problems.add(at, 'needs an "author"');
  if (kind !== 'thesis' && !e.authors) problems.add(at, 'needs "authors"');
  if (e.url && !/^(https?:\/\/|\.\.\/|[A-Za-z])/.test(e.url)) problems.add(at, `odd "url": ${e.url}`);
}

export function loadData(root) {
  const dataDir = join(root, 'data');
  const problems = new Problems();
  const ids = new Map();

  const publications = {};
  for (const type of PUBLICATION_TYPES) {
    const file = join('data', 'publications', type.file);
    const list = readJson(join(root, file));
    if (!Array.isArray(list)) problems.add(file, 'must contain a JSON array');
    else list.forEach((e) => checkPublication(e, file, type.kind, ids, problems));
    publications[type.id] = list;
  }
  const otherFile = join('data', 'publications', OTHER_PUBLICATIONS_FILE);
  const other = readJson(join(root, otherFile));
  other.forEach((e) => checkPublication(e, otherFile, 'article', ids, problems));

  const byId = new Map();
  for (const [typeId, list] of Object.entries(publications)) {
    const type = PUBLICATION_TYPES.find((t) => t.id === typeId);
    for (const e of list) byId.set(e.id, { entry: e, type });
  }
  for (const e of other) byId.set(e.id, { entry: e, type: { kind: 'article' } });

  const topicsFile = join('data', 'publications', 'topics.json');
  const topics = readJson(join(root, topicsFile));
  for (const t of topics) {
    for (const key of ['id', 'page', 'title', 'menuTitle']) if (!t[key]) problems.add(`${topicsFile} [${t.id}]`, `needs "${key}"`);
    for (const ref of t.entries ?? []) if (!byId.has(ref)) problems.add(`${topicsFile} [${t.id}]`, `unknown publication id "${ref}"`);
  }

  const people = readJson(join(dataDir, 'people.json'));
  for (const section of ['current', 'former']) {
    for (const g of people[section] ?? []) {
      for (const p of g.people ?? []) if (!p.name) problems.add(`data/people.json [${section} / ${g.title}]`, 'a person needs a "name"');
    }
  }

  const news = readJson(join(dataDir, 'news.json'));
  news.forEach((n, i) => {
    const at = `data/news.json [item ${i + 1}]`;
    if (!ISO_DATE.test(n.date ?? '')) problems.add(at, '"date" must look like 2026-12-06');
    if (!Array.isArray(n.text) || !n.text.length) problems.add(at, 'needs "text": a list of paragraphs');
    if (!n.title) problems.add(at, 'needs a "title"');
    if (!NEWS_CATEGORIES.includes(n.category)) problems.add(at, `needs a "category": one of ${NEWS_CATEGORIES.join(', ')}`);
    for (const im of n.images ?? []) if (!im.src) problems.add(at, 'each image needs a "src"');
  });

  const home = readJson(join(dataDir, 'home.json'));
  for (const key of ['lead', 'about', 'photos', 'involved', 'visit']) if (!home[key]) problems.add('data/home.json', `needs "${key}"`);
  (home.photos ?? []).forEach((ph, i) => {
    const at = `data/home.json [photo ${i + 1}]`;
    if (!ph.src || !ph.alt) problems.add(at, 'a photo needs "src" and "alt"');
    if (ph.trimBottom !== undefined && !(ph.trimBottom >= 0 && ph.trimBottom < 0.3)) problems.add(at, '"trimBottom" is a fraction of the height, from 0 to 0.3');
  });

  const projects = readJson(join(dataDir, 'projects.json'));
  projects.forEach((p) => {
    for (const key of ['id', 'page', 'title', 'sections']) if (!p[key]) problems.add(`data/projects.json [${p.id ?? '?'}]`, `needs "${key}"`);
  });

  const facilities = readJson(join(dataDir, 'facilities.json'));
  facilities.forEach((g) => {
    if (!g.title || !Array.isArray(g.items)) problems.add('data/facilities.json', 'each group needs a "title" and "items"');
  });

  // line drawings of the research areas (homepage): up to three options per area, one picked
  const researchArt = readJson(join(dataDir, 'research-art.json'));
  for (const [id, a] of Object.entries(researchArt)) {
    const at = `data/research-art.json [${id}]`;
    if (!projects.some((p) => p.id === id)) problems.add(at, 'is not the "id" of an area in data/projects.json');
    if (!Array.isArray(a.options) || !a.options.some((o) => o.id === a.pick)) problems.add(at, '"pick" must be the "id" of one of its "options"');
    for (const o of a.options ?? []) {
      const n = o.nodes?.length ?? 0;
      if (!n || !(o.nodes ?? []).every((p) => p.length === 3 && p[0] >= 0 && p[0] <= 16 && p[1] >= 0 && p[1] <= 10 && (p[2] === 'w' || p[2] === 'g'))) problems.add(`${at} option ${o.id}`, 'each node is [x 0..16, y 0..10, "w" or "g"]');
      if (!(o.members ?? []).every((m) => m[0] < n && m[1] < n && (m[2] === 'w' || m[2] === 'g'))) problems.add(`${at} option ${o.id}`, 'each member is [node, node, "w" or "g", 0 solid or 1 dashed]');
    }
  }

  problems.throwIfAny();
  return { publications, other, byId, topics, people, news, home, projects, facilities, researchArt };
}
