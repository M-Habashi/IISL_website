// Turns data records into HTML. One function per kind of content.
// The look comes from assets/site/site.css; behaviour from assets/site/site.js.
import { AREAS_LAYOUT, AREAS_PREVIEW, NEWS_CATEGORIES, PUBLICATION_TYPES } from '../config.mjs';
import { esc, sentence, url, rebase, formatDate, plain } from './html.mjs';

const ARROW = '<svg class="arrow" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// Headings: never break a line inside "Real-Time" (takes escaped text).
const keep = (html) => html.replace(/\b(Real-[Tt]ime)\b/g, '<span class="nw">$1</span>');
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const svg = (d, size = 20) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const SEARCH = '<svg class="search__icon" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="9" cy="9" r="5.75" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m13.5 13.5 3.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

// ---------------------------------------------------------------- shared pieces

/** Title block at the top of every inner page, with optional tabs. */
export function pageHead({ title, lead, tabs, tabsLabel, extra }) {
  const tabList = tabs?.length
    ? `\n\t\t<nav class="tabs rise" style="--i:1" aria-label="${esc(tabsLabel ?? title)}"><ul>${tabs.map((t) =>
      `<li><a href="${t.href}"${t.current ? ' aria-current="page"' : ''}>${esc(t.label)}</a></li>`).join('')}</ul></nav>`
    : '';
  return `<header class="page-head">
	<div class="page-head__fx" aria-hidden="true"><div class="particles" data-particles="head"></div></div>
	<div class="wrap page-head__in">
		<h1 class="rise" tabindex="-1">${keep(esc(title))}</h1>${lead ? `\n\t\t<p class="page-head__lead rise" style="--i:1">${lead}</p>` : ''}${tabList}${extra ?? ''}
	</div>
</header>`;
}

// ---------------------------------------------------------------- publications

// What each kind of publication looks like: its mark (icon), its colour class and its label.
const DOC = svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>');
const RIBBON = svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4"/><path d="M14 3v5h5v3"/><circle cx="16.5" cy="15" r="3"/><path d="m15 17.8-.8 3.7 2.3-1.2 2.3 1.2-.8-3.7"/>');
const CAP = svg('<path d="m22 9-10-5L2 9l10 5z"/><path d="M6 11v5c2.5 2.5 9.5 2.5 12 0v-5M22 9v6"/>');
const BOOK = svg('<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>');
const MIC = svg('<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/>');
export const PUB_KINDS = {
  'journal-articles': { cls: 'journal', label: 'Journal paper', filter: 'Journal papers', icon: DOC },
  dissertations: { cls: 'thesis', label: 'Doctoral dissertation', filter: 'Dissertations', icon: CAP },
  'masters-theses': { cls: 'masters', label: 'Masters thesis', filter: 'Masters theses', icon: RIBBON },
  'technical-reports': { cls: 'report', label: 'Technical report', filter: 'Reports', icon: BOOK },
  conference: { cls: 'conf', label: 'Conference paper', filter: 'Conference papers', icon: MIC },
};

const cleanDetails = (d) => (d ?? '').replace(/\s*DOI:\s*\S+$/i, '').trim();

function pubUrl(u, root) {
  if (!u) return '';
  if (/^\.\.\//.test(u)) return encodeURI(decodeURI(root ? u : u.slice(3)));
  return u;
}

function pubMeta(e, type) {
  let meta;
  if (type.kind === 'thesis') {
    meta = `${sentence(esc(e.author))} ${esc(e.label ?? type.label)}, ${sentence(esc(e.institution))}`;
    if (e.linkNote) meta += ` ${sentence(esc(e.linkNote.replace(/^./, (c) => c.toUpperCase())))}`;
  } else if (type.kind === 'report') {
    meta = `${e.number ? `<span class="pub__num">${esc(e.number.replace(/_/g, ' '))}</span> ` : ''}${sentence(esc(e.authors))}`;
    const d = cleanDetails(e.details).replace(/https?:\/\/\S+/g, '').replace(/\s+,/g, ',').replace(/^[,.\s]+|[,\s]+$/g, '');
    if (d) meta += ` ${sentence(esc(d))}`;
  } else {
    meta = sentence(esc(e.authors));
    const d = cleanDetails(e.details);
    if (e.venue) meta += ` ${sentence(`<em>${esc(e.venue)}</em>${d ? `${/^\d/.test(d) ? ',' : '.'} ${esc(d)}` : ''}`)}`;
    else if (d) meta += ` ${sentence(esc(d))}`;
  }
  return meta;
}

/**
 * One publication as a list item: a mark for its kind, the title, the citation and a line of
 * labels. `typeId` is a key of PUB_KINDS. `o.topics` are the topics it belongs to (for filtering).
 */
export function pubEntry(e, typeId, o) {
  const kind = PUB_KINDS[typeId];
  const type = PUBLICATION_TYPES.find((t) => t.id === typeId) ?? { kind: 'article' };
  const topics = o.topics ?? [];
  const attrs = ` data-type="${typeId}" data-topics="${topics.map((t) => t.id).join(' ')}"${o.hidden ? ' hidden' : ''}`;
  const mark = `<span class="pub__mark" aria-hidden="true">${kind.icon}</span>`;
  if (e.html) {
    return `<li class="pub pub--${kind.cls}"${attrs}>${mark}<div class="pub__body"><p class="pub__meta">${e.html}</p></div></li>`;
  }
  const href = pubUrl(e.url, o.root);
  const title = href ? `<a class="link" href="${esc(href)}">${esc(e.title)}</a>` : esc(e.title);
  const status = e.status ? ` <span class="tag">${esc(e.status)}</span>` : '';
  const labels = [`<span class="pub__kind">${esc(kind.label)}</span>`];
  if (o.showYear && e.year) labels.push(`<span>${e.year}</span>`);
  for (const t of topics) labels.push(o.interactive ? `<button type="button" class="pub__topic" data-topic="${t.id}" title="Show ${esc(t.title)}">${esc(t.tag ?? t.menuTitle)}</button>` : `<span>${esc(t.tag ?? t.menuTitle)}</span>`);
  return `<li class="pub pub--${kind.cls}"${attrs}>${mark}
	<div class="pub__body"><h3 class="pub__title">${title}${status}</h3>
	<p class="pub__meta">${pubMeta(e, type)}</p>
	<p class="pub__labels">${labels.join('')}</p></div>
</li>`;
}

/** Every publication, newest first, grouped by year; unpublished work in its own group on top. */
function pubGroups(items, o) {
  const groups = new Map();
  for (const it of items) {
    const key = it.entry.year ?? (it.entry.status ? it.entry.status.replace(/^./, (c) => c.toUpperCase()) : 'Not yet published');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(it);
  }
  const RANK = { 'In press': 3, 'In review': 2, 'In preparation': 1, 'Not yet published': 0 };
  const keys = [...groups.keys()].sort((a, b) => (typeof b === 'number' ? b : 9990 + (RANK[b] ?? 0)) - (typeof a === 'number' ? a : 9990 + (RANK[a] ?? 0)));
  return keys.map((k) => {
    const list = groups.get(k);
    const allHidden = list.every((it) => it.hidden);
    return `<section class="pub-group" data-group${typeof k === 'number' ? '' : ' data-status'}${allHidden ? ' hidden' : ''}>
<h2 class="pub-group__year">${k}</h2>
<ol class="pub-list">
${list.map((it) => pubEntry(it.entry, it.typeId, { ...o, topics: it.topics, hidden: it.hidden })).join('\n')}
</ol>
</section>`;
  }).join('\n');
}

/**
 * The publications page. Every publication is on every publications page; the page only decides
 * what is shown first (`initialType`, `initialTopic`). site.js filters by type, topic and text in place.
 */
export function publicationsPage({ data, initialType = 'all', initialTopic = '', title = 'Publications' }) {
  const topicsOf = new Map();
  for (const t of data.topics) for (const id of t.entries) {
    if (!topicsOf.has(id)) topicsOf.set(id, []);
    topicsOf.get(id).push(t);
  }
  const items = [];
  for (const t of PUBLICATION_TYPES) for (const entry of data.publications[t.id]) items.push({ entry, typeId: t.id });
  for (const entry of data.other) items.push({ entry, typeId: 'conference' });
  for (const it of items) {
    it.topics = topicsOf.get(it.entry.id) ?? [];
    it.hidden = (initialType !== 'all' && it.typeId !== initialType) || (initialTopic && !it.topics.some((t) => t.id === initialTopic));
  }
  items.sort((a, b) => (b.entry.year ?? 9999) - (a.entry.year ?? 9999));

  const pageOf = (typeId) => PUBLICATION_TYPES.find((t) => t.id === typeId)?.page ?? `publications.html?type=${typeId}`;
  const types = [['all', 'All'], ...Object.entries(PUB_KINDS).map(([id, k]) => [id, k.filter])];
  const typeButtons = types.map(([id, label]) => {
    const href = id === 'all' ? 'publications.html' : pageOf(id);
    const cls = id === 'all' ? '' : ` seg__btn--${PUB_KINDS[id].cls}`;
    const n = id === 'all' ? items.length : items.filter((it) => it.typeId === id).length;
    return `<a class="seg__btn${cls}" href="${href}" data-type-filter="${id}" data-local${id === initialType ? ' aria-current="true"' : ''}>${id !== 'all' ? `<span class="seg__mark" aria-hidden="true">${PUB_KINDS[id].icon}</span>` : ''}<span class="seg__label">${esc(label)}</span><span class="seg__n">${n}</span></a>`;
  }).join('');
  const tags = data.topics.map((t) =>
    `<button type="button" class="ptag" data-topic="${t.id}" aria-pressed="${t.id === initialTopic}" title="${esc(t.title)}">${esc(t.tag ?? t.menuTitle)}</button>`).join('');

  return `${pageHead({ title })}
<div class="wrap pubs" data-pubs data-initial-type="${initialType}" data-initial-topics="${initialTopic}">
	<div class="pubs__bar">
		<div class="pubs__find">
			<label class="search">
				<span class="sr-only">Filter publications</span>
				${SEARCH}<input type="search" placeholder="Search titles, authors, years" aria-label="Filter publications" autocomplete="off" data-filter />
			</label>
			<p class="pubs__count" data-filter-count aria-live="polite"></p>
			<button type="button" class="pubs__clear is-off" data-clear tabindex="-1" aria-hidden="true">Clear filters</button>
		</div>
		<nav class="seg" aria-label="Kinds of publication">${typeButtons}</nav>
	</div>
	<details class="pubs__topics" open data-topics-box>
		<summary class="pubs__tags-label">Topics <span class="pubs__any">(any of)</span></summary>
		<div class="pubs__tags" role="group" aria-label="Topics">${tags}</div>
	</details>
	<div data-filter-list>
${pubGroups(items, { root: '../', showYear: false, interactive: true })}
	</div>
	<p class="pubs__empty" data-filter-empty hidden>Nothing matches these filters. <button type="button" class="pubs__reset" data-reset>Clear filters</button></p>
</div>`;
}

// ---------------------------------------------------------------- people

function initials(name) {
  return name.replace(/["'(].*?["')]/g, '').split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
}

// Sorts the free-text detail lines of a person into role, education, research interests and contact.
function personFacts(p, root) {
  const out = { role: [], education: [], interests: [], contact: [] };
  const lines = (p.details ?? []).flatMap((d) => d.split(/<br\s*\/?>/i)).map((s) => s.trim()).filter(Boolean);
  for (const line of lines) {
    const text = plain(line).trim();
    const html = rebase(line, root).replace(/<a /g, '<a class="link" ');
    if (/^(e-?mail|phone|tel|fax|office|web)\b/i.test(text) || /mailto:/i.test(line)) out.contact.push(html);
    else if (/\b(bachelor|masters?|doctor|ph\.?\s?d|m\.?\s?sc?\.|b\.?\s?sc?\.|diploma|degree|licenciatura)\b/i.test(text)) out.education.push(html);
    else if (/(professor|lecturer|postdoc|post-doctoral|researcher|scientist|director|engineer|chair|scholar|student)\b/i.test(text)) out.role.push(html);
    else out.interests.push(...text.split(/\s*[,;]\s*/).filter(Boolean));
  }
  return out;
}

function personDetails(f) {
  return `${f.role.length ? `<p class="pd__role">${f.role.join('<br />')}</p>` : ''}${f.education.length ? `<div class="pd__edu">${f.education.map((l) => `<p>${l}</p>`).join('')}</div>` : ''}${f.interests.length ? `<div class="pd__interests"><h4>Research interests</h4><ul>${f.interests.map((k) => `<li>${esc(k)}</li>`).join('')}</ul></div>` : ''}${f.contact.length ? `<div class="pd__contact">${f.contact.map((l) => `<p>${l}</p>`).join('')}</div>` : ''}`;
}

function personPhoto(p, o, sizes) {
  return o.images.exists(p.photo)
    ? o.images.img(p.photo, { root: o.root, alt: '', sizes })
    : `<span class="person__initials" aria-hidden="true">${esc(initials(p.name))}</span>`;
}

// The head of the lab: a wide card with everything shown.
function leadPerson(p, o) {
  const f = personFacts(p, o.root);
  const name = p.link ? `<a class="link" href="${esc(p.link)}">${esc(p.name)}</a>` : esc(p.name);
  return `<li class="lead" data-reveal>
	<div class="lead__photo">${personPhoto(p, o, '(min-width: 700px) 280px, 70vw')}</div>
	<div class="lead__body"><h3>${name}</h3>${personDetails(f)}</div>
</li>`;
}

// Everyone else: a compact card; when there is more to say, it opens a card with the details.
function person(p, o, i) {
  const f = personFacts(p, o.root);
  const more = f.education.length + f.interests.length + f.contact.length > 0;
  const role = !more && f.role.length ? `<span class="person__role">${f.role.map((r) => plain(r)).map(esc).join(', ')}</span>` : '';
  const face = `<span class="person__photo">${personPhoto(p, o, '(min-width: 700px) 180px, 45vw')}</span><span class="person__name">${esc(p.name)}</span>${role}`;
  const card = more
    ? `<button type="button" class="person__card" data-person aria-haspopup="dialog">${face}<span class="person__more" aria-hidden="true"><svg viewBox="0 0 16 16" width="14" height="14"><path d="M8 3.5v9M3.5 8h9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></span><span class="sr-only">, view profile</span></button><template>${personDetails(f)}</template>`
    : `<div class="person__card">${face}</div>`;
  return `<li class="person" data-reveal style="--d:${i % 6}">${card}</li>`;
}

export function peoplePage({ groups, which, o }) {
  const tabs = [
    { label: 'Current members', href: 'people.html', current: which === 'current' },
    { label: 'Former members', href: 'people_former.html', current: which === 'former' },
  ];
  const body = groups.map((g, i) => {
    const name = g.title.replace(/^Former /, '');
    const lead = which === 'current' && i === 0;
    return `<section class="people-group" id="${slugify(name)}">
<h2 data-reveal>${esc(name)}</h2>
<ul class="${lead ? 'leads' : 'people'}">
${g.people.map((p, k) => (lead ? leadPerson(p, o) : person(p, o, k))).join('\n')}
</ul>
</section>`;
  }).join('\n');
  const find = which === 'former'
    ? `\n\t\t<label class="search search--people rise" style="--i:3"><span class="sr-only">Find a former member</span>${SEARCH}<input type="search" placeholder="Find a name" aria-label="Find a former member" autocomplete="off" data-people-search /></label>`
    : '';
  const jump = which === 'former'
    ? `\n\t\t<nav class="jump rise" style="--i:2" aria-label="Groups"><ul>${groups.map((g) => { const n = g.title.replace(/^Former /, ''); return `<li><a href="#${slugify(n)}">${esc(n)}</a></li>`; }).join('')}</ul></nav>`
    : '';
  return `${pageHead({ title: which === 'current' ? 'People' : 'Former members', tabs, tabsLabel: 'People', extra: jump + find })}
<div class="wrap people-page">
${body}${which === 'former' ? '\n<p class="feed__empty" data-people-empty aria-live="polite" hidden></p>' : ''}
</div>`;
}

// ---------------------------------------------------------------- news

export function newsIds(news) {
  const seen = new Map();
  return news.map((n) => {
    const k = (seen.get(n.date) ?? 0) + 1;
    seen.set(n.date, k);
    return `n-${n.date}-${k}`;
  });
}

const catId = (c) => slugify(c);

function postPhotos(n, o, beside = false) {
  if (!n.images?.length) return '';
  const count = n.images.length;
  const figs = n.images.map((im, k) => {
    const many = count > 1 ? ` (photo ${k + 1} of ${count})` : '';
    const alt = im.alt ?? im.caption ?? `${n.title}${many}`;
    const picture = o.images.img(im.src, { root: o.root, alt, sizes: beside ? '(min-width: 641px) 240px, 92vw' : '(min-width: 900px) 360px, 46vw' });
    const cap = im.caption ? `<figcaption>${esc(im.caption)}</figcaption>` : '';
    const more = count > 4 && k === 3 ? ` data-more="+${count - 4}"` : '';
    return `<figure${more}><a class="zoom" href="${o.images.largest(im.src, o.root)}" data-lightbox>${picture}</a>${cap}</figure>`;
  }).join('');
  if (beside) return `<div class="post__side">${figs}</div>`;
  return `\n\t<div class="post__photos post__photos--${Math.min(count, 4)}${count > 4 ? ' post__photos--many' : ''}">${figs}</div>`;
}

/** The news page: a feed with categories on the left. site.js filters it in place. */
export function newsPage({ news, o }) {
  const ids = newsIds(news);
  let year = '';
  const feed = news.map((n, i) => {
    const y = n.date.slice(0, 4);
    const sep = y !== year ? `<h2 class="feed__year" data-year="${y}">${y}</h2>\n` : '';
    year = y;
    const count = n.images?.length ?? 0;
    const side = count <= 1;
    const aside = count === 1 ? postPhotos(n, o, true) : count === 0 ? `<div class="post__side post__side--mark" aria-hidden="true">${o.images.img('logo.png', { root: o.root, alt: '', sizes: '96px' })}</div>` : '';
    return `${sep}<article class="post${side ? ' post--side' : ''}" id="${ids[i]}" data-cat="${catId(n.category)}" data-year="${y}" data-reveal>
	<div class="post__main">
		<p class="post__cat">${esc(n.category)}</p>
		<h3 class="post__title">${keep(esc(n.title))}</h3>
		<div class="post__text">${n.text.map((t) => `<p>${t.replace(/<a /g, '<a class="link" ')}</p>`).join('')}</div>${side ? '' : postPhotos(n, o)}
		<p class="post__meta"><time datetime="${n.date}">${formatDate(n.date)}</time></p>
	</div>${aside ? `
	${aside}` : ''}
</article>`;
  }).join('\n');
  const cats = [['all', 'All news'], ...NEWS_CATEGORIES.map((c) => [catId(c), c])];
  const counts = Object.fromEntries(cats.map(([id]) => [id, id === 'all' ? news.length : news.filter((n) => catId(n.category) === id).length]));
  const side = cats.map(([id, label]) => `<li><button type="button" class="cat" data-cat-filter="${id}" aria-pressed="${id === 'all'}"><span>${esc(label)}</span><span class="cat__n">${counts[id]}</span></button></li>`).join('');
  return `${pageHead({ title: 'News' })}
<div class="wrap news-layout" data-news>
	<aside class="news-side">
		<label class="search search--side"><span class="sr-only">Search the news</span>${SEARCH}<input type="search" placeholder="Search news" aria-label="Search the news" autocomplete="off" data-news-search /></label>
		<nav aria-label="News categories"><ul class="cats">${side}</ul></nav>
	</aside>
	<div class="feed">
${feed}
		<div class="feed__empty" data-feed-empty-box hidden><p data-feed-empty aria-live="polite"></p><button type="button" class="pubs__reset" data-feed-reset>Show all news</button></div>
	</div>
</div>`;
}

// ---------------------------------------------------------------- facilities and projects

export function facilitiesPage({ facilities, o }) {
  const nav = `\n\t\t<nav class="jump rise" style="--i:1" aria-label="On this page"><ul>${facilities.map((g) => `<li><a href="#${slugify(g.title)}">${esc(g.title)}</a></li>`).join('')}</ul></nav>`;
  const body = facilities.map((g) => `<section class="facility-group" id="${slugify(g.title)}">
<h2 data-reveal>${esc(g.title)}</h2>
${g.items.map((it) => `<div class="facility" data-reveal>
	${o.images.exists(it.image) ? `<div class="facility__photo">${o.images.img(it.image, { root: o.root, alt: it.name, sizes: '(min-width: 1100px) 600px, (min-width: 900px) 460px, 100vw' })}</div>` : ''}
	<div class="facility__body"><h3>${keep(esc(it.name))}</h3>${it.text.map((t) => `<p>${t.replace(/<a /g, '<a class="link" ')}</p>`).join('')}${it.poster ? `<p class="facility__more"><a class="more" href="${o.images.largest(it.poster, o.root)}" data-lightbox data-label="${esc(`Overview poster of the ${it.name}`)}">Facility overview poster ${ARROW}</a></p>` : ''}</div>
</div>`).join('\n')}
</section>`).join('\n');
  return `${pageHead({ title: 'Facilities', extra: nav })}
<div class="wrap">
${body}
</div>`;
}

export function projectPage({ project, projects, o }) {
  const tabs = projects.map((p) => ({ label: p.title, href: p.page, current: p.id === project.id }));
  const body = project.sections.map((s) => `<section class="prose" id="${slugify(s.heading)}" data-reveal>
<h2>${keep(esc(s.heading))}</h2>
<div class="prose__body">
${s.text.map((t) => `<p${/^(graduate|undergraduate|post-?doctoral|students|sponsor|funded|grant|collaborators?)\b[^:]{0,30}:/i.test(plain(t)) ? ' class="prose__credit"' : ''}>${t.replace(/<a /g, '<a class="link" ')}</p>`).join('\n')}${s.video ? `\n<video src="${url(o.root, s.video)}"${s.poster ? ` poster="${url(o.root, s.poster)}"` : ''} controls preload="none" width="960" height="540"></video>` : ''}
</div>
</section>`).join('\n');
  return `${pageHead({ title: project.title, tabs, tabsLabel: 'Research areas' })}
<div class="wrap project">
${body}
</div>`;
}

// ---------------------------------------------------------------- homepage

// Line drawings for the research areas (one colour; used by layout A).
const AREA_ICONS = {
  rths: svg('<rect x="3" y="12" width="8" height="9" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5" stroke-dasharray="2.2 2.2"/><path d="M7 12V9a2 2 0 0 1 2-2h4M17 11v3a2 2 0 0 1-2 2h-4"/>', 22),
  control: svg('<path d="M3 4v16M21 4v16"/><path d="M3 12h3l1.5-4 3 8 3-8 3 8 1.5-4h3"/>', 22),
  monitoring: svg('<path d="M2.5 13h3.5l2-6 3.5 11 3-8 1.8 3h5.2"/><circle cx="19.5" cy="6" r="1.6"/>', 22),
  benchmarks: svg('<path d="M3 21h18M6 21V4h12v17M6 9.7h12M6 15.3h12"/><path d="M6 15.3 18 9.7" stroke-dasharray="2 2"/>', 22),
  impacts: svg('<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9.5" r="2.3"/><path d="M3.5 19.5c.8-3.3 3-5.2 5.5-5.2s4.7 1.9 5.5 5.2M15 14.4c.6-.3 1.3-.4 2-.4 2.1 0 3.6 1.5 4 4"/>', 22),
};

// The hero: the lab's name on the left, its photographs on the right (a fixed frame, so nothing
// moves when the photo changes), the caption and the circles under the photo.
function hero(d, o) {
  const photos = d.home.photos;
  const sizes = '(min-width: 1000px) 720px, 92vw';
  const first = photos[0];
  const dots = photos.map((p, i) =>
    `<button type="button" class="dot" data-photo="${o.images.largest(p.src, '')}" data-srcset="${o.images.srcset(p.src, '')}" data-alt="${esc(p.alt)}" data-caption="${esc(p.caption ?? '')}"${p.focus ? ` data-focus="${esc(p.focus)}"` : ''} aria-label="Photo ${i + 1} of ${photos.length}"${i === 0 ? ' aria-current="true"' : ''}><svg class="dot__ring" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.5" pathLength="1" /></svg></button>`).join('');
  return `<section class="hero" aria-labelledby="hero-h">
	<div class="hero__fx" aria-hidden="true"><div class="particles" data-particles="hero"></div></div>
	<div class="wrap hero__grid">
		<h1 id="hero-h" class="hero__title" tabindex="-1"><span class="ln"><span>Intelligent</span></span> <span class="ln"><span>Infrastructure</span></span> <span class="ln"><span class="hero__accent">Systems Laboratory</span></span></h1>
		<div class="hero__show" data-slides>
			<div class="hero__media">
				<figure class="slide is-current">${o.images.img(first.src, { root: '', alt: first.alt, sizes, cls: 'slide__img', eager: true }).replace('<img ', first.focus ? `<img style="object-position:${esc(first.focus)}" ` : '<img ')}</figure>
			</div>
			<p class="hero__caption" data-caption>${esc(first.caption ?? '')}</p>
			<div class="hero__dots" role="group" aria-label="Photos">${dots}</div>
		</div>
		<p class="hero__lead rise" style="--i:0">${esc(d.home.lead)}</p>
		<p class="hero__actions rise" style="--i:1"><a class="btn" href="pages/${d.projects[0].page}">See the research ${ARROW}</a> <a class="btn btn--quiet" href="pages/publications.html">Browse publications</a></p>
	</div>
</section>`;
}

// Research areas. One markup, three layouts (site.css): A photo cards, B an index with a photo
// preview that follows the pointer, C a showcase (list on the left, the chosen area on the right).
function researchAreas(d, o) {
  const items = d.projects.map((p, i) => {
    const pic = o.images.exists(p.image) ? o.images.img(p.image, { root: '', alt: '', sizes: '(min-width: 1000px) 640px, 92vw' }).replace(' loading="lazy"', '') : '';
    const topics = p.sections.map((s) => `<li>${keep(esc(s.heading))}</li>`).join('');
    return `<li class="area-item" data-reveal style="--d:${i}"${i === 0 ? ' data-active' : ''}><a class="area" href="pages/${p.page}">
	<span class="area__num">${String(i + 1).padStart(2, '0')}</span>
	<span class="area__media">${pic}</span>
	<span class="area__icon">${AREA_ICONS[p.id] ?? ''}</span>
	<span class="area__title">${keep(esc(p.title))}</span>
	<ul class="area__topics">${topics}</ul>
	<span class="area__go">${ARROW}</span>
</a></li>`;
  }).join('\n');
  const panels = d.projects.map((p, i) => {
    const pic = o.images.exists(p.image) ? o.images.img(p.image, { root: '', alt: '', sizes: '(min-width: 1000px) 680px, 92vw' }) : '';
    return `<div class="area-panel${i === 0 ? ' is-active' : ''}" data-panel="${i}"><a class="area-panel__media" href="pages/${p.page}" tabindex="-1" aria-hidden="true">${pic}</a><ul>${p.sections.map((s) => `<li><a class="link" href="pages/${p.page}#${slugify(s.heading)}">${keep(esc(s.heading))}</a></li>`).join('')}</ul><a class="area-panel__go" href="pages/${p.page}">Explore ${esc(p.title)} ${ARROW}</a></div>`;
  }).join('');
  const pick = AREAS_PREVIEW
    ? `<div class="areas-pick" role="group" aria-label="Compare layouts"><span>Layout</span>${['a', 'b', 'c'].map((k) => `<button type="button" data-areas-pick="${k}" aria-pressed="${k === AREAS_LAYOUT}">${k.toUpperCase()}</button>`).join('')}</div>`
    : '';
  return `<section class="section research" id="research" aria-labelledby="research-h" data-areas="${AREAS_LAYOUT}">
	<div class="wrap">
		<div class="section__head" data-reveal><h2 id="research-h">Research areas</h2>${pick}</div>
		<div class="areas-c">
			<ul class="areas">
${items}
			</ul>
			<div class="areas__panel">${panels}</div>
		</div>
	</div>
</section>`;
}

// A news card on the homepage: photo (or a placeholder), category, headline, date.
function newsCard(n, id, k, o) {
  const im = n.images?.[0];
  const size = im ? o.images.size(im.src) : null;
  const portrait = size && size[1] > size[0] * 0.9;
  const media = im
    ? o.images.img(im.src, { root: '', alt: '', sizes: '(max-width: 640px) 92vw, (min-width: 1000px) 300px, 45vw', cls: portrait ? 'is-portrait' : '' })
    : `<span class="ncard__ph">${o.images.img('logo.png', { root: '', alt: '', sizes: '120px' })}</span>`;
  return `<li data-reveal style="--d:${k}"><a class="ncard" href="pages/news.html#${id}">
	<span class="ncard__media">${media}</span>
	<span class="ncard__body"><span class="ncard__cat">${esc(n.category)}</span><span class="ncard__title">${keep(esc(n.title))}</span><time datetime="${n.date}">${formatDate(n.date)}</time></span>
</a></li>`;
}

export function homePage(d, o) {
  // the statement lights up word by word; the count runs on across its paragraphs
  const paras = [].concat(d.home.about).map((t) => t.split(/\s+/));
  const words = paras.flat();
  let wi = 0;
  const statement = paras.map((ws) => `<p class="statement__text">${ws.map((w) => `<span class="w" style="--i:${wi++}">${esc(w)}</span>`).join(' ')}</p>`).join('\n\t\t\t');
  const ids = newsIds(d.news);

  const seenDates = new Set();
  const latest = d.news.map((n, i) => ({ n, i })).filter(({ n }) => !seenDates.has(n.date) && seenDates.add(n.date)).slice(0, d.home.latestNewsCount ?? 4);
  const cards = latest.map(({ n, i }, k) => newsCard(n, ids[i], k, o)).join('\n');

  const journal = PUBLICATION_TYPES[0];
  const recent = d.publications[journal.id].filter((e) => e.year !== undefined).sort((a, b) => b.year - a.year).slice(0, 4)
    .map((e) => pubEntry(e, journal.id, { root: '', showYear: true })).join('\n');

  const tiles = d.facilities.map((g, k) => {
    const src = o.images.exists(g.tile) ? g.tile : g.items.find((x) => o.images.exists(x.image))?.image;
    const pic = src ? o.images.img(src, { root: '', alt: '', sizes: '(min-width: 900px) 300px, 45vw' }) : '';
    return `<li data-reveal style="--d:${k}"><a class="tile" href="pages/facility.html#${slugify(g.title)}"><span class="tile__photo">${pic}</span><span class="tile__label">${esc(g.title)}</span></a></li>`;
  }).join('');

  const involved = d.home.involved.map((b, i) => `<div class="join__block" data-reveal style="--d:${i + 1}">
	<h3>${esc(b.title)}</h3>
	<p>${esc(b.text)}</p>
	<ul>${b.links.map((l) => `<li><a class="link" href="${esc(l.url)}">${esc(l.label)}</a></li>`).join('')}</ul>
</div>`).join('\n');
  const group = d.home.photos[2] ?? d.home.photos[0];

  return `${hero(d, o)}
<section class="section statement" aria-labelledby="about-h" data-moment="words" style="--n:${words.length}">
	<div class="wrap">
		<div class="statement__panel" data-reveal>
			<h2 id="about-h" class="statement__h">About the lab</h2>
			<div class="statement__body">${statement}</div>
		</div>
	</div>
</section>
${researchAreas(d, o)}
<section class="section latest" aria-labelledby="news-h">
	<div class="wrap">
		<div class="section__head" data-reveal><h2 id="news-h">News</h2><a class="more" href="pages/news.html">All news ${ARROW}</a></div>
		<ul class="ncards">
${cards}
		</ul>
	</div>
</section>
<section class="section recent" aria-labelledby="pubs-h">
	<div class="wrap">
		<div class="section__head" data-reveal><h2 id="pubs-h">Recent journal papers</h2><a class="more" href="pages/publications.html">All publications ${ARROW}</a></div>
		<ol class="pub-list pub-list--panel" data-reveal>
${recent}
		</ol>
	</div>
</section>
<section class="section lab" aria-labelledby="lab-h">
	<div class="wrap">
		<div class="section__head" data-reveal><h2 id="lab-h">Facilities</h2><p class="section__links"><a class="more" href="${esc(d.home.youtube)}">Lab videos ${ARROW}</a> <a class="more" href="pages/facility.html">Tour the facilities ${ARROW}</a></p></div>
		<ul class="tiles">${tiles}</ul>
	</div>
</section>
<section class="section join" aria-labelledby="join-h">
	<div class="wrap join__in">
		<div class="join__copy">
			<h2 id="join-h" data-reveal>Join the lab</h2>
${involved}
		</div>
		<div class="join__side" data-reveal style="--d:2">
			<a class="join__photo zoom" href="pages/people.html">${o.images.img(group.src, { root: '', alt: group.alt, sizes: '(min-width: 900px) 45vw, 100vw' })}<span class="tile__label">Meet the people ${ARROW}</span></a>
		</div>
	</div>
</section>`;
}
