// Turns data records into HTML. One function per kind of content.
// The markup is the same for every design; the look comes from assets/site/*.css.
import { MENU, PUBLICATION_TYPES } from '../config.mjs';
import { esc, sentence, url, rebase, formatDate, plain, truncate } from './html.mjs';

const ARROW = '<svg class="arrow" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const pageHref = (root, page) => (root ? page : `pages/${page}`);

// ---------------------------------------------------------------- shared pieces

/** Title block at the top of every inner page, with optional tabs. */
export function pageHead({ title, lead, tabs, tabsLabel, extra }) {
  const tabList = tabs?.length
    ? `\n\t\t<nav class="tabs" aria-label="${esc(tabsLabel ?? title)}"><ul>${tabs.map((t) =>
      `<li><a href="${t.href}"${t.current ? ' aria-current="page"' : ''}>${esc(t.label)}</a></li>`).join('')}</ul></nav>`
    : '';
  return `<header class="page-head">
	<div class="wrap">
		<h1>${esc(title)}</h1>${lead ? `\n\t\t<p class="page-head__lead">${lead}</p>` : ''}${tabList}${extra ?? ''}
	</div>
</header>`;
}

// ---------------------------------------------------------------- publications

const cleanDetails = (d) => (d ?? '').replace(/\s*DOI:\s*\S+$/i, '').trim();

function pubUrl(u, root) {
  if (!u) return '';
  if (/^\.\.\//.test(u)) return encodeURI(decodeURI(root ? u : u.slice(3)));
  return u;
}

/** One publication as a list item. `type` is its entry in PUBLICATION_TYPES (or {kind:'article'}). */
export function pubEntry(e, type, o) {
  if (e.html) return `<li class="pub"><p class="pub__meta">${e.html}</p></li>`;
  const href = pubUrl(e.url, o.root);
  const title = href ? `<a class="link" href="${esc(href)}">${esc(e.title)}</a>` : esc(e.title);
  let meta;
  if (type.kind === 'thesis') {
    meta = `${esc(e.author)}. ${esc(e.label ?? type.label)}, ${sentence(esc(e.institution))}`;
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
  const tag = e.status ? ` <span class="tag">${esc(e.status)}</span>` : '';
  const kind = o.showType && type.label ? ` <span class="tag tag--kind">${esc(type.label)}</span>` : '';
  return `<li class="pub">\n\t<h3 class="pub__title">${title}${tag}${kind}</h3>\n\t<p class="pub__meta">${meta}</p>\n</li>`;
}

/** Entries grouped by year, newest first; unpublished work in its own group on top. */
export function pubGroups(items, o) {
  const groups = new Map();
  for (const it of items) {
    const key = it.entry.year ?? 'Not yet published';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(it);
  }
  const keys = [...groups.keys()].sort((a, b) => (typeof b === 'number' ? b : 9999) - (typeof a === 'number' ? a : 9999));
  return keys.map((k) => `<section class="pub-group" data-group>
<h2 class="pub-group__year">${k}</h2>
<ol class="pub-list">
${groups.get(k).map((it) => pubEntry(it.entry, it.type, o)).join('\n')}
</ol>
</section>`).join('\n');
}

export function publicationsPage({ heading, items, topics, current, counts, showType }) {
  const tabs = PUBLICATION_TYPES.map((t) => ({ label: t.heading, href: t.page, current: t.page === current, count: counts[t.id] }));
  const topicLinks = topics.map((t) =>
    `<li><a href="${t.page}"${t.page === current ? ' aria-current="page"' : ''}>${esc(t.menuTitle)}</a></li>`).join('');
  const extra = `
		<div class="topics">
			<h2 class="topics__label">By topic</h2>
			<ul>${topicLinks}</ul>
		</div>`;
  return `${pageHead({ title: heading, tabs, tabsLabel: 'Publication types', extra })}
<div class="wrap pubs">
	<div class="pubs__tools">
		<label class="search">
			<span class="sr-only">Filter this list</span>
			<input type="search" placeholder="Filter by title, author or year" autocomplete="off" data-filter />
		</label>
		<p class="pubs__count" data-filter-count aria-live="polite"></p>
	</div>
	<div data-filter-list>
${pubGroups(items, { root: '../', showType })}
	</div>
	<p class="pubs__empty" data-filter-empty hidden>Nothing matches that filter.</p>
</div>`;
}

// ---------------------------------------------------------------- people

function initials(name) {
  return name.replace(/["'(].*?["')]/g, '').split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
}

function person(p, o) {
  const has = o.images.exists(p.photo);
  const picture = has
    ? o.images.img(p.photo, { root: o.root, alt: '', sizes: o.sizes })
    : `<span class="person__initials" aria-hidden="true">${esc(initials(p.name))}</span>`;
  const name = p.link ? `<a class="link" href="${esc(p.link)}">${esc(p.name)}</a>` : esc(p.name);
  const lines = (p.details ?? []).map((d) => `<p>${rebase(d, o.root).replace(/<a /g, '<a class="link" ')}</p>`).join('');
  return `<li class="person">
	<div class="person__photo">${picture}</div>
	<div class="person__body"><h3>${name}</h3>${lines}</div>
</li>`;
}

export function peoplePage({ groups, which, o }) {
  const tabs = [
    { label: 'Current members', href: 'people.html', current: which === 'current' },
    { label: 'Former members', href: 'people_former.html', current: which === 'former' },
  ];
  const sizes = which === 'current' ? '(min-width: 700px) 220px, 45vw' : '140px';
  const body = groups.map((g, i) => `<section class="people-group${which === 'current' && i === 0 ? ' people-group--lead' : ''}">
<h2>${esc(g.title.replace(/^Former /, ''))}</h2>
<ul class="people people--${which}">
${g.people.map((p) => person(p, { ...o, sizes })).join('\n')}
</ul>
</section>`).join('\n');
  return `${pageHead({ title: which === 'current' ? 'People' : 'Former members', tabs, tabsLabel: 'People' })}
<div class="wrap">
${body}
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

function newsPhotos(n, o) {
  if (!n.images?.length) return '';
  const figs = n.images.map((im) => {
    const alt = im.caption ?? '';
    const picture = o.images.img(im.src, { root: o.root, alt, sizes: '(min-width: 900px) 300px, 45vw' });
    const cap = im.caption ? `<figcaption>${esc(im.caption)}</figcaption>` : '';
    return `<figure><a class="zoom" href="${o.images.largest(im.src, o.root)}" data-lightbox aria-label="${esc(alt || 'Open the photo')}">${picture}</a>${cap}</figure>`;
  }).join('');
  return `\n\t<div class="news-item__photos${n.images.length === 1 ? ' news-item__photos--one' : ''}">${figs}</div>`;
}

export function newsPage({ news, o }) {
  const ids = newsIds(news);
  const years = new Map();
  news.forEach((n, i) => {
    const y = n.date.slice(0, 4);
    if (!years.has(y)) years.set(y, []);
    years.get(y).push(`<article class="news-item" id="${ids[i]}">
	<time datetime="${n.date}">${formatDate(n.date)}</time>
	<div class="news-item__body">${n.text.map((t) => `<p>${t.replace(/<a /g, '<a class="link" ')}</p>`).join('')}</div>${newsPhotos(n, o)}
</article>`);
  });
  const body = [...years].map(([y, items]) => `<section class="news-year">
<h2>${y}</h2>
<div class="news-year__items">
${items.join('\n')}
</div>
</section>`).join('\n');
  return `${pageHead({ title: 'News' })}
<div class="wrap news-archive">
${body}
</div>`;
}

// ---------------------------------------------------------------- facilities and projects

export function facilitiesPage({ facilities, o }) {
  const body = facilities.map((g) => `<section class="facility-group">
<h2>${esc(g.title)}</h2>
${g.items.map((it) => `<div class="facility">
	${o.images.exists(it.image) ? `<div class="facility__photo">${o.images.img(it.image, { root: o.root, alt: it.name, sizes: '(min-width: 900px) 420px, 100vw' })}</div>` : ''}
	<div class="facility__body"><h3>${esc(it.name)}</h3>${it.text.map((t) => `<p>${t.replace(/<a /g, '<a class="link" ')}</p>`).join('')}</div>
</div>`).join('\n')}
</section>`).join('\n');
  return `${pageHead({ title: 'Facilities' })}
<div class="wrap">
${body}
</div>`;
}

export function projectPage({ project, projects, o }) {
  const tabs = projects.map((p) => ({ label: p.title, href: p.page, current: p.id === project.id }));
  const body = project.sections.map((s) => `<section class="prose">
<h2>${esc(s.heading)}</h2>
<div class="prose__body">
${s.text.map((t) => `<p>${t.replace(/<a /g, '<a class="link" ')}</p>`).join('\n')}${s.video ? `\n<video src="${url(o.root, s.video)}" controls preload="metadata" width="480" height="272"></video>` : ''}
</div>
</section>`).join('\n');
  return `${pageHead({ title: project.title, tabs, tabsLabel: 'Research areas' })}
<div class="wrap project">
${body}
</div>`;
}

// ---------------------------------------------------------------- homepage

// The frame on the shake table (design "Test frame"). Drawn at rest here; site.js moves it.
function rigSvg() {
  const floors = [280, 204, 128, 52];
  const levels = [356, ...floors];
  const cols = levels.slice(0, -1).map((y, i) =>
    `<line data-col="${i}l" x1="112" y1="${y}" x2="112" y2="${levels[i + 1] + 10}" /><line data-col="${i}r" x1="248" y1="${y}" x2="248" y2="${levels[i + 1] + 10}" />`).join('');
  const slabs = floors.map((y, i) => `<rect data-floor="${i}" x="96" y="${y}" width="168" height="10" />`).join('');
  return `<svg class="rig__svg" viewBox="0 0 360 400" role="img" aria-label="A four-storey test frame standing on a shake table">
	<line class="rig__ground" x1="8" y1="378" x2="352" y2="378" />
	<g class="rig__cols">${cols}</g>
	<line class="rig__damper" data-damper-line x1="112" y1="356" x2="248" y2="290" />
	<g class="rig__floors">${slabs}</g>
	<rect class="rig__table" data-table x="72" y="356" width="216" height="16" />
</svg>`;
}

const PAUSE_ICON = '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path class="i-pause" d="M3 2v8M9 2v8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path class="i-play" d="M3.5 2 10 6l-6.5 4z" fill="currentColor"/></svg>';

function hero(d, o) {
  const photos = d.home.photos;
  const dots = photos.map((p, i) =>
    `<button type="button" class="dot" data-photo="${o.images.largest(p.src, '')}" data-srcset="${o.images.srcset(p.src, '')}" data-alt="${esc(p.alt)}" aria-label="Photo ${i + 1} of ${photos.length}" aria-pressed="${i === 0}"></button>`).join('');
  return `<section class="hero" aria-labelledby="hero-h">
	<div class="hero__media">
		${o.images.img(photos[0].src, { root: '', alt: photos[0].alt, sizes: 'min(100vw, 1200px)', cls: 'hero__photo' })}
		<div class="hero__dots" role="group" aria-label="Photos">${dots}<button type="button" class="hero__pause" data-slides-pause aria-pressed="false" aria-label="Pause the slideshow">${PAUSE_ICON}</button></div>
	</div>
	<div class="wrap hero__in">
		<div class="hero__copy">
			<h1 id="hero-h" class="hero__title"><span class="ln"><span>Intelligent Infrastructure</span></span> <span class="ln"><span>Systems Laboratory</span></span></h1>
			<p class="hero__lead rise" style="--i:0">${esc(d.home.lead)}</p>
			<p class="hero__actions rise" style="--i:1"><a class="btn" href="pages/${MENU[0].page}">See the research</a> <a class="btn btn--quiet" href="pages/publicationjo.html">Browse publications</a></p>
		</div>
		<div class="hero__stage">
			<div class="rig" data-rig>${rigSvg()}</div>
		</div>
	</div>
	<div class="hero__trace">
		<canvas data-seismo aria-hidden="true"></canvas>
		<button type="button" class="hero__pause" data-pause aria-pressed="false" aria-label="Pause the animation">${PAUSE_ICON}</button>
	</div>
</section>`;
}

export function homePage(d, o) {
  const words = d.home.about.split(/\s+/);
  const statement = words.map((w, i) => `<span class="w" style="--i:${i}">${esc(w)}</span>`).join(' ');
  const ids = newsIds(d.news);

  const areas = d.projects.map((p) => `<li><a class="area card" href="pages/${p.page}">
	<h3>${esc(p.title)}</h3>
	${ARROW}
</a></li>`).join('\n');

  const teasers = d.news.slice(0, d.home.latestNewsCount ?? 4).map((n, i) => {
    const im = n.images?.[0];
    const picture = im ? `<div class="teaser__photo zoom">${o.images.img(im.src, { root: '', alt: '', sizes: '(min-width: 900px) 280px, 90vw' })}</div>` : '';
    return `<li><a class="teaser card${im ? '' : ' teaser--text'}" href="pages/news.html#${ids[i]}">
	${picture}<time datetime="${n.date}">${formatDate(n.date)}</time>
	<p>${esc(truncate(plain(n.text[0]), 150))}</p>
</a></li>`;
  }).join('\n');

  const journal = PUBLICATION_TYPES[0];
  const recent = d.publications[journal.id].filter((e) => e.year !== undefined).sort((a, b) => b.year - a.year).slice(0, 4)
    .map((e) => pubEntry(e, journal, { root: '' })).join('\n');

  const involved = d.home.involved.map((b) => `<div class="join__block">
	<h3>${esc(b.title)}</h3>
	<p>${esc(b.text)}</p>
	<ul>${b.links.map((l) => `<li><a class="link" href="${esc(l.url)}">${esc(l.label)}</a></li>`).join('')}</ul>
</div>`).join('\n');
  const group = d.home.photos[2] ?? d.home.photos[0];

  return `${hero(d, o)}
<section class="section statement" aria-labelledby="about-h" data-moment="words" style="--n:${words.length}">
	<div class="wrap">
		<h2 id="about-h" class="sr-only">About the lab</h2>
		<p class="statement__text">${statement}</p>
	</div>
</section>
<section class="section research" aria-labelledby="research-h">
	<div class="wrap">
		<div class="section__head"><h2 id="research-h">Research areas</h2></div>
		<ul class="areas">
${areas}
		</ul>
	</div>
</section>
<section class="section latest" aria-labelledby="news-h">
	<div class="wrap">
		<div class="section__head"><h2 id="news-h">News</h2><a class="link more" href="pages/news.html">Read all news</a></div>
		<ul class="teasers">
${teasers}
		</ul>
	</div>
</section>
<section class="section recent" aria-labelledby="pubs-h">
	<div class="wrap">
		<div class="section__head"><h2 id="pubs-h">Recent journal papers</h2><a class="link more" href="pages/publicationjo.html">Browse all journal papers</a></div>
		<ol class="pub-list">
${recent}
		</ol>
	</div>
</section>
<section class="section lab" aria-labelledby="lab-h">
	<div class="wrap lab__in">
		<div class="lab__copy">
			<h2 id="lab-h">Facilities</h2>
			<p class="lab__actions"><a class="btn" href="pages/facility.html">Tour the facilities</a> <a class="btn btn--quiet" href="${esc(d.home.youtube)}">Watch lab videos</a></p>
		</div>
		<a class="lab__poster zoom" href="pages/facility.html" aria-label="Facilities">${o.images.img(d.home.facilityPoster, { root: '', alt: 'Overview of the real-time hybrid testing facility', sizes: '(min-width: 900px) 50vw, 100vw' })}</a>
	</div>
</section>
<section class="section join" aria-labelledby="join-h">
	<div class="wrap join__in">
		<div class="join__copy">
			<h2 id="join-h">Join the lab</h2>
${involved}
		</div>
		<div class="join__side">
			<a class="join__photo zoom" href="pages/people.html" aria-label="People">${o.images.img(group.src, { root: '', alt: group.alt, sizes: '(min-width: 900px) 45vw, 100vw' })}</a>
			<address>${d.home.visit.map(esc).join('<br />')}</address>
		</div>
	</div>
</section>`;
}
