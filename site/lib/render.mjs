// Turns data records into HTML. One function per kind of content.
import { PUBLICATION_TYPES, PROJECTS } from '../config.mjs';
import { esc, link, linkify, sentence, rebase, url, formatDate, indent } from './html.mjs';

// ---------------------------------------------------------------- publications

const statusNote = (e) => (e.status ? ` (${esc(e.status)})` : '');
const when = (e) => (e.year === undefined ? esc(e.status) : esc(e.date ?? e.year));

/** Journal article / conference paper: Authors (Year). Title. <em>Venue</em>, details. */
export function article(e) {
  if (e.html) return `<p>${e.html}</p>`;
  let s = `${esc(e.authors)} (${when(e)}). ${sentence(link(e.url, esc(e.title)))}`;
  if (e.venue) s += ` <em>${esc(e.venue)}</em>`;
  if (e.details) s += `${/^\d/.test(e.details) ? ',' : '.'} ${linkify(e.details)}`;
  if (e.year !== undefined) s += statusNote(e);
  return `<p>${sentence(s)}</p>`;
}

/** Thesis: Author (Year). Title. <em>Doctoral Dissertation</em>. Institution. */
export function thesis(e, type) {
  if (e.html) return `<p>${e.html}</p>`;
  const note = e.linkNote ? ` (${esc(e.linkNote)})` : '';
  const title = sentence(link(e.url, esc(e.title)) + note);
  return `<p>${esc(e.author)} (${when(e)}). ${title} <em>${esc(e.label ?? type.label)}</em>. ${sentence(esc(e.institution))}</p>`;
}

/** Technical report: <strong>IISL_Report_011: </strong>Authors (Year), "Title," details */
export function report(e) {
  if (e.html) return `<p>${e.html}</p>`;
  const number = e.number ? `<strong>${esc(e.number)}: </strong>` : '';
  const title = link(e.url, esc(e.title));
  // details stay plain text: many old reports cite nees.org, which no longer exists
  const tail = e.details ? `," ${sentence(esc(e.details))}` : '."';
  return `<p>${number}${esc(e.authors)} (${when(e)}), "${title}${tail}</p>`;
}

export function renderEntry(entry, type) {
  if (type.kind === 'thesis') return thesis(entry, type);
  if (type.kind === 'report') return report(entry);
  return article(entry);
}

// Newest first; unpublished work (no year) on top. Stable, so same-year order is kept.
export function byNewest(list) {
  return [...list].sort((a, b) => (b.year ?? 9999) - (a.year ?? 9999));
}

function publicationsSidebar(topics) {
  const types = PUBLICATION_TYPES.map((t) => `<h4><a href="${t.page}">${esc(t.heading)}</a></h4>`).join('\n');
  const topicLinks = topics.map((t) => `<h4><a href="${t.page}">${esc(t.menuTitle)}</a></h4>`).join('\n');
  return `<div class="content_panel">
	<div class="title">Types</div>
${indent(types, 1)}
	<div class="bg"></div>
	<div class="title">Topics</div>
${indent(topicLinks, 1)}
	<div class="clear_space"></div>
</div>`;
}

const MODERN_VIEW_BUTTON = `<button type="button" onclick="window.location.href=(window.location.protocol==='file:'||window.location.hostname==='localhost'||window.location.hostname==='127.0.0.1')?'../publications_modern/dist/index.html':'../publications_modern/'" class="modern-publications-hint" aria-label="switch to modern view"><span>switch to modern view</span><svg class="modern-publications-hint-arrow" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"></path><path d="m12 5 7 7-7 7"></path></svg></button>`;

export function publicationsPage(heading, entriesHtml, topics) {
  return `${publicationsSidebar(topics)}
<div class="content_main">
	${MODERN_VIEW_BUTTON}
	<div class="title">${esc(heading)}</div>
${indent(entriesHtml.join('\n'), 1)}
	<div class="clear_space"></div>
</div>`;
}

export function projectsSidebar() {
  const links = PROJECTS.map((p) => `<h4><a href="${p.page}">${esc(p.title)}</a></h4>`).join('\n');
  return `<div class="content_panel">
	<div class="title">Projects</div>
${indent(links, 1)}
	<div class="clear_space"></div>
</div>`;
}

// ---------------------------------------------------------------- people

function photo(p, root, sized) {
  if (!p.photo) return '&nbsp;';
  const size = sized && p.photoWidth ? ` width="${p.photoWidth}" height="${p.photoHeight}"` : '';
  const cls = sized ? '' : ' class="people-photo"';
  const img = `<img${cls} src="${esc(url(root, p.photo))}" alt="${esc(p.name)}"${size} />`;
  return p.link ? `<a href="${esc(p.link)}">${img}</a>` : img;
}

function personText(p, root) {
  const details = (p.details ?? []).map((d) => `<h3>${rebase(d, root)}</h3>`).join('\n');
  return `<h2>${esc(p.name)}</h2>${details ? '\n' + details : ''}`;
}

/** Current members: one person per row with a large photo. */
export function currentPeople(groups, root) {
  const out = [];
  for (const g of groups) {
    if (g.title) out.push(`<div class="title">${esc(g.title)}</div>`);
    for (const p of g.people) {
      out.push(`<h1>&nbsp;</h1>
<table width="98%" border="0" align="center">
	<tr>
		<td width="15%" align="left" valign="middle">${photo(p, root, false)}</td>
		<td width="85%" align="left" valign="top">
${indent(personText(p, root), 3)}
		</td>
	</tr>
</table>`);
    }
  }
  return `<div class="content_all">\n${indent(out.join('\n'), 1)}\n\t<h1>&nbsp;</h1>\n</div>`;
}

/** Former members: three people per row. */
export function formerPeople(groups, root) {
  const out = [];
  for (const g of groups) {
    out.push(`<div class="title">${esc(g.title)}</div>`);
    for (let i = 0; i < g.people.length; i += 3) {
      const cells = [];
      for (let j = i; j < i + 3; j++) {
        const p = g.people[j];
        cells.push(p
          ? `<td width="15%" align="center" valign="middle">${photo(p, root, true)}</td>\n<td width="16%" align="left" valign="top">\n${indent(personText(p, root), 1)}\n</td>`
          : `<td width="15%">&nbsp;</td>\n<td width="16%">&nbsp;</td>`);
      }
      out.push(`<h1>&nbsp;</h1>
<table width="98%" border="0" align="center">
	<tr>
${indent(cells.join('\n'), 2)}
	</tr>
</table>`);
    }
    out.push('<h1>&nbsp;</h1>');
  }
  return `<div class="content_all">\n${indent(out.join('\n'), 1)}\n</div>`;
}

// ---------------------------------------------------------------- news

function newsItem(n, html) {
  return `${html}\n<p><em><strong>${formatDate(n.date)}</strong></em></p>\n<div class="bg"></div>`;
}

export function newsPage(items, root) {
  const body = items.map((n) => newsItem(n, rebase(n.html, root))).join('\n');
  return `<div class="content_all">\n\t<div class="title"><strong>News</strong></div>\n${indent(body, 1)}\n</div>`;
}

/** Text-only version of the latest items for the homepage sidebar. */
export function latestNews(items, root, count) {
  return items.slice(0, count).map((n) => {
    let html = n.html.replace(/<img\b[^>]*>/g, '');
    html = html.replace(/<table\b[^>]*>(?:\s|<\/?(?:tr|td)\b[^>]*>)*<\/table>/g, ''); // tables left empty
    return newsItem(n, rebase(html.trim(), root));
  }).join('\n');
}

// ---------------------------------------------------------------- homepage

export function slideshow(images, root) {
  const imgs = images.map((i) => `\t<img src="${esc(url(root, i.src))}" alt="${esc(i.alt ?? '')}" width="750" height="510" border="0" />`);
  return `<div class="slider" align="center">\n<div id="slideshow">\n${imgs.join('\n')}\n</div>\n</div>`;
}
