// Turns data records into HTML. One function per kind of content.
// The markup is the same for every design; the look comes from assets/site/*.css.
import { MENU, PUBLICATION_TYPES } from '../config.mjs';
import { esc, sentence, url, rebase, formatDate, plain, truncate } from './html.mjs';

const ARROW = '<svg class="arrow" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const pageHref = (root, page) => (root ? page : `pages/${page}`);
// Headings: never break a line inside "Real-Time" (takes escaped text).
const keep = (html) => html.replace(/\b(Real-[Tt]ime)\b/g, '<span class="nw">$1</span>');
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const SEARCH = '<svg class="search__icon" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><circle cx="9" cy="9" r="5.75" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m13.5 13.5 3.5 3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const PIN = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 18s-5.5-5.2-5.5-9.5a5.5 5.5 0 0 1 11 0C15.5 12.8 10 18 10 18Z" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="10" cy="8.5" r="2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';

// Each research area gets a colour and a small drawing. Keyed by the project id in data/projects.json.
const icon = (d) => `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const AREA_LOOK = {
  rths: { tone: 'gold', icon: icon('<rect x="3" y="12" width="8" height="9" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5" stroke-dasharray="2.2 2.2"/><path d="M7 12V9a2 2 0 0 1 2-2h4M17 11v3a2 2 0 0 1-2 2h-4"/>') },
  control: { tone: 'amber', icon: icon('<path d="M3 4v16M21 4v16"/><path d="M3 12h3l1.5-4 3 8 3-8 3 8 1.5-4h3"/>') },
  monitoring: { tone: 'teal', icon: icon('<path d="M2.5 13h3.5l2-6 3.5 11 3-8 1.8 3h5.2"/><circle cx="19.5" cy="6" r="1.6"/>') },
  benchmarks: { tone: 'sky', icon: icon('<path d="M3 21h18M6 21V4h12v17M6 9.7h12M6 15.3h12"/><path d="M6 15.3 18 9.7" stroke-dasharray="2 2"/>') },
  impacts: { tone: 'lilac', icon: icon('<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9.5" r="2.3"/><path d="M3.5 19.5c.8-3.3 3-5.2 5.5-5.2s4.7 1.9 5.5 5.2M15 14.4c.6-.3 1.3-.4 2-.4 2.1 0 3.6 1.5 4 4"/>') },
};
const lookOf = (id) => AREA_LOOK[id] ?? { tone: 'gold', icon: icon('<circle cx="12" cy="12" r="8"/>') };

// ---------------------------------------------------------------- shared pieces

/** Title block at the top of every inner page, with optional tabs. */
export function pageHead({ title, lead, tabs, tabsLabel, extra }) {
  const tabList = tabs?.length
    ? `\n\t\t<nav class="tabs rise" style="--i:1" aria-label="${esc(tabsLabel ?? title)}"><ul>${tabs.map((t) =>
      `<li><a href="${t.href}"${t.current ? ' aria-current="page"' : ''}${t.tone ? ` style="--tone: var(--c-${t.tone})"` : ''}>${esc(t.label)}</a></li>`).join('')}</ul></nav>`
    : '';
  return `<header class="page-head">
	<div class="page-head__fx" aria-hidden="true"><div class="particles" data-particles="head"></div></div>
	<div class="wrap page-head__in">
		<h1 class="rise">${keep(esc(title))}</h1>${lead ? `\n\t\t<p class="page-head__lead rise" style="--i:1">${lead}</p>` : ''}${tabList}${extra ?? ''}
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
  const tag = e.status ? ` <span class="tag tag--${slugify(e.status)}">${esc(e.status)}</span>` : '';
  const kind = o.showType && type.label ? ` <span class="tag tag--kind">${esc(type.label)}</span>` : '';
  const year = o.showYear && e.year ? `<span class="pub__year">${e.year}</span>` : '';
  return `<li class="pub${year ? ' pub--dated' : ''}">${year}\n\t<div class="pub__body"><h3 class="pub__title">${title}${tag}${kind}</h3>\n\t<p class="pub__meta">${meta}</p></div>\n</li>`;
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
  return keys.map((k) => `<section class="pub-group" data-group data-reveal>
<h2 class="pub-group__year">${k}</h2>
<ol class="pub-list">
${groups.get(k).map((it) => pubEntry(it.entry, it.type, o)).join('\n')}
</ol>
</section>`).join('\n');
}

export function publicationsPage({ heading, items, topics, current, counts, showType }) {
  const TONES = ['gold', 'teal', 'sky', 'lilac'];
  const tabs = PUBLICATION_TYPES.map((t, i) => ({ label: t.heading, href: t.page, current: t.page === current, tone: TONES[i % TONES.length] }));
  const topicLinks = topics.map((t) =>
    `<li><a href="${t.page}"${t.page === current ? ' aria-current="page"' : ''}>${esc(t.menuTitle)}</a></li>`).join('');
  const extra = `
		<div class="topics">
			<h2 class="topics__label">By topic</h2>
			<ul>${topicLinks}</ul>
		</div>`;
  return `${pageHead({ title: heading, tabs, tabsLabel: 'Publication types' })}
<div class="wrap pubs">
	<div class="pubs__tools">
		<label class="search">
			<span class="sr-only">Filter this list</span>
			${SEARCH}<input type="search" placeholder="Filter by title, author or year" aria-label="Filter publications" autocomplete="off" data-filter />
		</label>
		<p class="pubs__count" data-filter-count aria-live="polite"></p>
	</div>${extra}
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

function person(p, o, i = 0) {
  const has = o.images.exists(p.photo);
  const picture = has
    ? o.images.img(p.photo, { root: o.root, alt: '', sizes: o.sizes })
    : `<span class="person__initials" aria-hidden="true">${esc(initials(p.name))}</span>`;
  const name = p.link ? `<a class="link" href="${esc(p.link)}">${esc(p.name)}</a>` : esc(p.name);
  const lines = (p.details ?? []).map((d) => `<p>${rebase(d, o.root).replace(/<a /g, '<a class="link" ')}</p>`).join('');
  return `<li class="person" data-reveal style="--d:${i % 6}">
	<div class="person__photo">${picture}</div>
	<div class="person__body"><h3>${name}</h3>${lines}</div>
</li>`;
}

export function peoplePage({ groups, which, o }) {
  const tabs = [
    { label: 'Current members', href: 'people.html', current: which === 'current' },
    { label: 'Former members', href: 'people_former.html', current: which === 'former' },
  ];
  const sizes = which === 'current' ? '(min-width: 700px) 260px, 45vw' : '160px';
  const body = groups.map((g, i) => `<section class="people-group${which === 'current' && i === 0 ? ' people-group--lead' : ''}" id="${slugify(g.title.replace(/^Former /, ''))}">
<h2 data-reveal>${esc(g.title.replace(/^Former /, ''))}</h2>
<ul class="people people--${which}">
${g.people.map((p, k) => person(p, { ...o, sizes }, k)).join('\n')}
</ul>
</section>`).join('\n');
  const jump = which === 'former'
    ? `\n\t\t<nav class="jump rise" style="--i:2" aria-label="Groups"><ul>${groups.map((g) => `<li><a href="#${slugify(g.title.replace(/^Former /, ''))}">${esc(g.title.replace(/^Former /, ''))}</a></li>`).join('')}</ul></nav>`
    : '';
  return `${pageHead({ title: which === 'current' ? 'People' : 'Former members', tabs, tabsLabel: 'People', extra: jump })}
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
  const title = newsTitle(n);
  const figs = n.images.map((im, k) => {
    const many = n.images.length > 1 ? ` (photo ${k + 1} of ${n.images.length})` : '';
    const alt = im.alt ?? im.caption ?? (title ? `${title}${many}` : `Photo from the news of ${formatDate(n.date)}${many}`);
    const picture = o.images.img(im.src, { root: o.root, alt, sizes: '(min-width: 900px) 300px, 45vw' });
    const cap = im.caption ? `<figcaption>${esc(im.caption)}</figcaption>` : '';
    return `<figure><a class="zoom" href="${o.images.largest(im.src, o.root)}" data-lightbox>${picture}</a>${cap}</figure>`;
  }).join('');
  return `\n\t<div class="news-item__photos${n.images.length === 1 ? ' news-item__photos--one' : ''}">${figs}</div>`;
}

// A headline for a news item: its own "title", or the title of the talk or paper it quotes.
export function newsTitle(n) {
  if (n.title) return n.title;
  const m = plain(n.text[0]).match(/titled[,:]?\s*["“]([^"”]{12,})["”]/i);
  return m ? m[1].trim().replace(/[.,]$/, '') : '';
}

export function newsPage({ news, o }) {
  const ids = newsIds(news);
  const years = new Map();
  news.forEach((n, i) => {
    const y = n.date.slice(0, 4);
    if (!years.has(y)) years.set(y, []);
    years.get(y).push(`<article class="news-item" id="${ids[i]}" data-reveal>
	<time class="chip" datetime="${n.date}">${formatDate(n.date)}</time>${newsTitle(n) ? `
	<h3 class="news-item__title">${keep(esc(newsTitle(n)))}</h3>` : ''}
	<div class="news-item__body">${n.text.map((t) => `<p>${t.replace(/<a /g, '<a class="link" ')}</p>`).join('')}</div>${newsPhotos(n, o)}
</article>`);
  });
  const body = [...years].map(([y, items]) => `<section class="news-year" id="y-${y}">
<h2><span>${y}</span></h2>
<div class="news-year__items">
${items.join('\n')}
</div>
</section>`).join('\n');
  const jump = `\n\t\t<nav class="jump rise" style="--i:1" aria-label="Years"><ul>${[...years.keys()].map((y) => `<li><a href="#y-${y}">${y}</a></li>`).join('')}</ul></nav>`;
  return `${pageHead({ title: 'News', extra: jump })}
<div class="wrap news-archive">
${body}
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
  const tabs = projects.map((p) => ({ label: p.title, href: p.page, current: p.id === project.id, tone: lookOf(p.id).tone }));
  const look = lookOf(project.id);
  const body = project.sections.map((s) => `<section class="prose" data-reveal>
<h2>${keep(esc(s.heading))}</h2>
<div class="prose__body">
${s.text.map((t) => `<p>${t.replace(/<a /g, '<a class="link" ')}</p>`).join('\n')}${s.video ? `\n<video src="${url(o.root, s.video)}"${s.poster ? ` poster="${url(o.root, s.poster)}"` : ''} controls preload="none" width="960" height="540"></video>` : ''}
</div>
</section>`).join('\n');
  return `${pageHead({ title: project.title, tabs, tabsLabel: 'Research areas' })}
<div class="wrap project" style="--tone: var(--c-${look.tone})">
${body}
</div>`;
}

// ---------------------------------------------------------------- homepage

const PAUSE_ICON = '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path class="i-pause" d="M3.5 2v8M8.5 2v8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path class="i-play" d="M3.5 2 10 6l-6.5 4z" fill="currentColor"/></svg>';

// The hero: the lab's photographs in a slow slideshow (each photo shown whole), with the lab's
// name under it. site.js runs the slideshow.
function hero(d, o) {
  const photos = d.home.photos;
  const sizes = '(min-width: 1300px) 1000px, 92vw';
  const first = photos[0];
  const ratio = (src) => { const s = o.images.size(src); return s ? (s[0] / s[1]).toFixed(4) : '1.7778'; };
  const dots = photos.map((p, i) =>
    `<button type="button" class="dot" data-ar="${ratio(p.src)}" data-photo="${o.images.largest(p.src, '')}" data-srcset="${o.images.srcset(p.src, '')}" data-alt="${esc(p.alt)}" data-caption="${esc(p.caption ?? '')}" aria-label="Photo ${i + 1} of ${photos.length}"${i === 0 ? ' aria-current="true"' : ''}><svg class="dot__ring" viewBox="0 0 20 20" aria-hidden="true"><circle class="dot__track" cx="10" cy="10" r="8.5" /><circle class="dot__fill" cx="10" cy="10" r="8.5" pathLength="1" /></svg></button>`).join('');
  return `<section class="hero" aria-labelledby="hero-h">
	<div class="hero__fx" aria-hidden="true"><div class="particles" data-particles="hero"></div></div>
	<div class="wrap hero__in">
		<div class="hero__show" data-slides>
		<div class="hero__media">
			<figure class="slide"><span class="slide__frame" style="--ar:${ratio(first.src)}">${o.images.img(first.src, { root: '', alt: first.alt, sizes, cls: 'slide__img', eager: true })}</span></figure>
		</div>
			<div class="hero__bar">
				<p class="hero__caption" data-caption>${esc(first.caption ?? '')}</p>
				<div class="hero__dots" role="group" aria-label="Photos">${dots}<button type="button" class="hero__pause" data-slides-pause aria-pressed="false" aria-label="Pause the slideshow">${PAUSE_ICON}</button></div>
			</div>
		</div>
		<div class="hero__copy">
			<h1 id="hero-h" class="hero__title"><span class="ln"><span>Intelligent Infrastructure</span></span> <span class="ln"><span class="hero__accent">Systems Laboratory</span></span></h1>
			<div class="hero__side">
				<p class="hero__lead rise" style="--i:0">${esc(d.home.lead)}</p>
				<p class="hero__actions rise" style="--i:1"><a class="btn" href="#research">See the research ${ARROW}</a> <a class="btn btn--quiet" href="pages/publicationjo.html">Browse publications</a></p>
			</div>
		</div>
	</div>
</section>`;
}

export function homePage(d, o) {
  const words = d.home.about.split(/\s+/);
  const statement = words.map((w, i) => `<span class="w" style="--i:${i}">${esc(w)}</span>`).join(' ');
  const ids = newsIds(d.news);

  const areas = d.projects.map((p, i) => {
    const look = lookOf(p.id);
    return `<li data-reveal style="--d:${i}"><a class="area" href="pages/${p.page}" style="--tone: var(--c-${look.tone})">
	<span class="area__icon">${look.icon}</span>
	<h3>${keep(esc(p.title))}</h3>
	<span class="area__go">${ARROW}</span>
</a></li>`;
  }).join('\n');

  const seenDates = new Set();
  const latest = d.news.map((n, i) => ({ n, i })).filter(({ n }) => !seenDates.has(n.date) && seenDates.add(n.date)).slice(0, d.home.latestNewsCount ?? 4);
  const teasers = latest.map(({ n, i }, k) => {
    const im = n.images?.[0];
    const picture = im ? `<div class="teaser__photo">${o.images.img(im.src, { root: '', alt: '', sizes: '(max-width: 640px) 88px, (min-width: 900px) 300px, 45vw' })}</div>` : '';
    return `<li data-reveal style="--d:${k}"><a class="teaser${im ? '' : ' teaser--text'}" href="pages/news.html#${ids[i]}">
	${picture}<div class="teaser__body"><time class="chip" datetime="${n.date}">${formatDate(n.date)}</time>${newsTitle(n) ? `<h3>${keep(esc(newsTitle(n)))}</h3>` : ''}
	<p${newsTitle(n) ? ' class="teaser__short"' : ''}>${esc(truncate(plain(n.text[0]), 150))}</p></div>
</a></li>`;
  }).join('\n');

  const journal = PUBLICATION_TYPES[0];
  const recent = d.publications[journal.id].filter((e) => e.year !== undefined).sort((a, b) => b.year - a.year).slice(0, 4)
    .map((e) => pubEntry(e, journal, { root: '', showYear: true })).join('\n');

  const tiles = d.facilities.map((g) => {
    const it = g.items.find((x) => o.images.exists(x.image));
    const pic = it ? o.images.img(it.image, { root: '', alt: '', sizes: '(min-width: 900px) 300px, 90vw' }) : '';
    return `<li data-reveal style="--d:${d.facilities.indexOf(g)}"><a class="tile" href="pages/facility.html#${slugify(g.title)}"><span class="tile__photo">${pic}</span><span class="tile__label">${esc(g.title)}</span></a></li>`;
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
			<p class="statement__text">${statement}</p>
		</div>
	</div>
</section>
<section class="section research" id="research" aria-labelledby="research-h">
	<div class="wrap">
		<div class="section__head" data-reveal><h2 id="research-h">Research areas</h2></div>
		<ul class="areas">
${areas}
		</ul>
	</div>
</section>
<section class="section latest" aria-labelledby="news-h">
	<div class="wrap">
		<div class="section__head" data-reveal><h2 id="news-h">News</h2><a class="more" href="pages/news.html">All news ${ARROW}</a></div>
		<ul class="teasers">
${teasers}
		</ul>
	</div>
</section>
<section class="section recent" aria-labelledby="pubs-h">
	<div class="wrap">
		<div class="section__head" data-reveal><h2 id="pubs-h">Recent journal papers</h2><a class="more" href="pages/publicationjo.html">All publications ${ARROW}</a></div>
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
