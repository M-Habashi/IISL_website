/* IISL website behaviour. Every page works without it; this adds smooth page changes, the slideshow,
   filters, fade-ins and pop-up cards. The only library is tsParticles (assets/vendor), loaded when idle.

   Page changes: links between the site's own pages are fetched and swapped in place (header, main,
   footer), so moving between pages, tabs and filters never reloads the whole page. Each page feature
   below is a function that sets itself up on the current page and returns a function that undoes it. */
(() => {
	'use strict';
	window.IISL = true;   // tells the inline head script that this file is running
	const root = document.documentElement;
	const $ = (s, c = document) => c.querySelector(s);
	const $$ = (s, c = document) => [...c.querySelectorAll(s)];
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
	const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
	const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 2500 }) : setTimeout(fn, 600));
	const wait = (ms) => new Promise((r) => setTimeout(r, ms));
	const me = $('script[src*="assets/site/site.js"]');
	const SITE = new URL('../../', me ? me.src : location.href);   // the site's root folder
	const slow = navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType ?? '');

	let shownSearch = location.search;   // the ?filters now applied

	/* ================================================================ menu on small screens */
	const behind = () => [$('main'), $('.site-footer'), $('.skip')].filter(Boolean);
	function setMenu(open, byKeyboard = true) {
		if (open === root.classList.contains('nav-open')) return;
		const toggle = $('.nav-toggle');
		root.classList.toggle('nav-open', open);
		if (open) { $('[data-header]')?.classList.remove('is-away'); root.classList.remove('header-away'); }
		toggle?.setAttribute('aria-expanded', String(open));
		const t = $('.nav-toggle__text');
		if (t) t.textContent = open ? 'Close' : 'Menu';
		behind().forEach((el) => { el.inert = open; });
		if (open && byKeyboard) $('.site-nav a')?.focus({ preventScroll: true });
		else if (!open && byKeyboard) toggle?.focus({ preventScroll: true });
	}
	document.addEventListener('click', (e) => {
		if (e.target.closest('.nav-toggle')) setMenu(!root.classList.contains('nav-open'), e.detail === 0);
		else if (e.target.closest('.site-nav a')) setMenu(false, false);
	});
	addEventListener('keydown', (e) => {
		if (!root.classList.contains('nav-open')) return;
		if (e.key === 'Escape') setMenu(false);
		if (e.key === 'Tab') {   // keep the keyboard inside the open menu
			const items = [$('.brand'), $('.nav-toggle'), ...$$('.site-nav a')].filter(Boolean);
			const i = items.indexOf(document.activeElement);
			const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i === items.length - 1 ? 0 : i + 1);
			e.preventDefault(); items[next].focus();
		}
	});
	matchMedia('(min-width: 901px)').addEventListener('change', (m) => { if (m.matches) setMenu(false); });

	/* ================================================================ header: solid once scrolled; steps aside while reading down */
	let lastY = scrollY, queued = false, lightUp = () => {};
	function onScrollFrame() {
		queued = false;
		const y = scrollY, header = $('[data-header]');
		if (header) {
			header.classList.toggle('is-scrolled', y > 8);
			if (Math.abs(y - lastY) > 6) {
				const away = y > 320 && y > lastY && !root.classList.contains('nav-open') && !header.contains(document.activeElement);
				header.classList.toggle('is-away', away);
				root.classList.toggle('header-away', away);
				lastY = y;
			}
		}
		lightUp();
	}
	let saving = 0;
	addEventListener('scroll', () => {
		if (!queued) { queued = true; requestAnimationFrame(onScrollFrame); }
		clearTimeout(saving);
		saving = setTimeout(() => history.replaceState({ ...(history.state ?? {}), scroll: scrollY }, ''), 150);
	}, { passive: true });
	document.addEventListener('focusin', (e) => {
		if (e.target.closest?.('[data-header]')) { $('[data-header]')?.classList.remove('is-away'); root.classList.remove('header-away'); }
	});

	/* ================================================================ page features */

	// listeners added by page features end with the page (see mount/unmount)
	let life = new AbortController();
	const on = (el, type, fn, opts = {}) => el?.addEventListener(type, fn, { ...opts, signal: life.signal });
	// filters write the address through this, so Back/Forward can tell when it changed
	const setAddress = (u) => { history.replaceState(history.state, '', u); shownSearch = new URL(u, location.href).search; };

	/* things come into view gently as the page scrolls. What is on screen at load is shown at once. */
	function reveal() {
		const els = $$('[data-reveal]');
		if (!els.length || reduced || !('IntersectionObserver' in window)) return null;
		const io = new IntersectionObserver((entries) => {
			for (const en of entries) if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
		}, { rootMargin: '0px 0px -16% 0px', threshold: 0 });
		const fold = innerHeight * 0.9;
		for (const el of els) if (el.getBoundingClientRect().top > fold) { el.classList.add('pending'); io.observe(el); }
		// jumping to a part of the page shows what lands on screen at once
		const showAt = (target) => {
			if (!target) return;
			const top = target.getBoundingClientRect().top + scrollY;
			for (const el of $$('[data-reveal].pending:not(.is-in)')) {
				const y = el.getBoundingClientRect().top + scrollY;
				if (y > top - innerHeight * 0.5 && y < top + innerHeight * 1.3) { el.classList.remove('pending'); io.unobserve(el); }
			}
		};
		const byHash = (hash) => { try { return hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null; } catch { return null; } };
		const onClick = (e) => { const a = e.target.closest('a[href*="#"]'); if (a && a.pathname === location.pathname) showAt(byHash(a.hash)); };
		const onHash = () => showAt(byHash(location.hash));
		const onFocus = (e) => { const el = e.target.closest?.('[data-reveal].pending'); if (el) { el.classList.add('is-in'); io.unobserve(el); } };
		on(document, 'click', onClick);
		on(document, 'focusin', onFocus);
		addEventListener('hashchange', onHash);
		onHash();
		return () => { io.disconnect(); document.removeEventListener('click', onClick); document.removeEventListener('focusin', onFocus); removeEventListener('hashchange', onHash); };
	}

	/* the hero's photographs: a new one every 10 seconds; the circles jump to one. It waits while the
	   pointer or the keyboard is on the photos and while the tab is hidden. */
	function slideshow() {
		const media = $('[data-slides]');
		if (!media) return null;
		const stage = $('.hero__media', media), cap = $('[data-caption]', media), dots = $$('.dot', media);
		const SIZES = '(min-width: 1000px) 720px, 92vw', EVERY = 10000, FADE = 800;
		let index = 0, busy = false, wanted = null, hover = false, focus = false, timer = 0, chosen = false;
		const held = () => hover || focus || document.hidden;
		let alive = true;
		const abs = (u) => new URL(u, document.baseURI).href;
		for (const d of dots) {
			d.dataset.photo = abs(d.dataset.photo);
			if (d.dataset.srcset) d.dataset.srcset = d.dataset.srcset.split(',').map((c) => { const [u, w] = c.trim().split(/\s+/); return `${abs(u)} ${w}`; }).join(', ');
		}
		const image = (d) => {
			const im = new Image();
			im.className = 'slide__img'; im.alt = d.dataset.alt; im.sizes = SIZES; im.decoding = 'async';
			if (d.dataset.srcset) im.srcset = d.dataset.srcset;
			im.src = d.dataset.photo;
			if (d.dataset.focus) im.style.objectPosition = d.dataset.focus;
			return im;
		};
		const schedule = () => { clearTimeout(timer); if (!reduced && !chosen) timer = setTimeout(tick, EVERY); };
		let resume = 0;
		const choose = (i) => {
			chosen = true; clearTimeout(timer); clearTimeout(resume); go(i);
			resume = setTimeout(() => { chosen = false; schedule(); }, 30000);   // carries on after 30 s
		};
		const tick = () => { if (held()) timer = setTimeout(tick, 800); else go(index + 1); };
		const go = (i) => {
			i = (i + dots.length) % dots.length;
			if (busy) { wanted = i; return; }
			if (i === index) return;
			busy = true; index = i;
			const d = dots[i];
			const fig = document.createElement('figure');
			fig.className = 'slide';
			const im = image(d);
			fig.append(im);
			const show = () => {
				if (!alive || !stage.isConnected) return;
				const old = $$('.slide', stage);
				stage.append(fig);
				dots.forEach((x) => { if (x === d) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); });
				if (document.activeElement?.classList.contains('dot') && media.contains(document.activeElement) && wanted === null) d.focus({ preventScroll: true });
				cap.classList.add('is-changing');
				setTimeout(() => { cap.textContent = d.dataset.caption; cap.classList.remove('is-changing'); }, reduced ? 0 : 300);
				// the new photo fades in while the old one fades out, so nothing lingers behind it
				old.forEach((o) => { o.classList.add('is-leaving'); o.classList.remove('is-current'); });
				requestAnimationFrame(() => requestAnimationFrame(() => fig.classList.add('is-current')));
				setTimeout(() => {
					old.forEach((o) => o.remove());
					busy = false;
					if (wanted !== null) { const w = wanted; wanted = null; go(w); return; }
					schedule();
					idle(() => { if (alive) image(dots[(index + 1) % dots.length]); });   // fetch the next photo early
				}, reduced ? 0 : FADE + 60);
			};
			im.decode().then(show, show);
		};
		on(media, 'click', (e) => { const d = e.target.closest('.dot'); if (d) choose(dots.indexOf(d)); });
		on(media, 'keydown', (e) => {
			if (!e.target.closest('.hero__dots') || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
			e.preventDefault();
			choose((wanted ?? index) + (e.key === 'ArrowRight' ? 1 : -1));
			dots[wanted ?? index]?.focus();
		});
		let sx = null, sy = 0;   // swipe on touch screens
		on(stage, 'pointerdown', (e) => { if (e.pointerType !== 'mouse') { sx = e.clientX; sy = e.clientY; } });
		on(stage, 'pointerup', (e) => {
			if (sx === null) return;
			const dx = e.clientX - sx, dy = e.clientY - sy;
			sx = null;
			if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) choose(index + (dx < 0 ? 1 : -1));
		});
		on(media, 'pointerenter', (e) => { if (e.pointerType === 'mouse') hover = true; });
		on(media, 'pointerleave', () => { hover = false; });
		on(media, 'focusin', () => { focus = true; });
		on(media, 'focusout', (e) => { if (!media.contains(e.relatedTarget)) focus = false; });
		schedule();
		idle(() => { if (alive) image(dots[1] ?? dots[0]); });
		return () => { alive = false; clearTimeout(timer); clearTimeout(resume); };
	}

	/* the statement lights up as it is read (follows the scroll, both ways) */
	function statement() {
		const el = $('[data-moment="words"]');
		if (!el || reduced || !CSS.supports('color', 'color-mix(in srgb, red 50%, blue)')) return null;
		el.classList.add('lit');
		lightUp = () => {
			if (!el.isConnected) return;
			const r = el.getBoundingClientRect();
			el.style.setProperty('--p', clamp((innerHeight * 0.88 - r.top) / (r.height * 0.6), 0, 1).toFixed(3));
		};
		addEventListener('resize', lightUp);
		lightUp();
		return () => { removeEventListener('resize', lightUp); lightUp = () => {}; };
	}

	/* the seismograph line above the research areas draws itself as it comes into view and undraws
	   as it leaves (it follows the scroll, both ways); a pen rides the tip of the line */
	function seismo() {
		const box = $('[data-seis]');
		if (!box || reduced) return null;
		const clip = $('clipPath rect', box), pen = $('.seis__pen', box), trace = $('.seis__trace', box);
		const pts = trace.getAttribute('d').slice(1).split('L').map((p) => p.split(' ').map(Number));
		const W = pts[pts.length - 1][0], H = box.querySelector('svg').viewBox.baseVal.height;
		let shown = 0, raf = 0, last = 0;
		const frame = (now) => {
			raf = 0;
			const dt = last ? Math.min(64, now - last) / 1000 : 1 / 60;
			last = now;
			const r = box.getBoundingClientRect();
			const want = clamp((innerHeight * 0.92 - r.top) / (innerHeight * 0.55), 0, 1);
			shown += (want - shown) * (1 - Math.exp(-dt * 4.8));
			if (Math.abs(want - shown) < 0.0005) shown = want;
			clip.setAttribute('width', 2 + shown * W);
			const at = shown * (pts.length - 1), i = Math.floor(at), a = pts[i], b = pts[Math.min(pts.length - 1, i + 1)];
			pen.style.transform = `translate(${shown * r.width}px, ${(a[1] + (b[1] - a[1]) * (at - i)) / H * r.height}px)`;
			pen.style.opacity = shown > 0.002 && shown < 0.995 ? 1 : 0;
			if (shown !== want) raf = requestAnimationFrame(frame);
			else last = 0;
		};
		const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
		clip.setAttribute('width', 0);
		on(window, 'scroll', kick, { passive: true });
		on(window, 'resize', kick);
		kick();
		return () => { cancelAnimationFrame(raf); clip.setAttribute('width', W + 4); };
	}

	/* news on the homepage: a row of cards that drifts slowly to the left and comes round again.
	   It eases to a stop under the pointer or the keyboard, while paused with its button, and off
	   screen. The mouse can drag it. On touch screens, and for visitors who ask for less motion, it
	   stays still: a row to swipe or scroll. */
	function newsRow() {
		const row = $('[data-drift]'), list = $('.ncards', row ?? document), toggle = $('[data-drift-toggle]');
		if (!row || !list) return null;
		const SPEED = 32;   // pixels a second
		let pos = row.scrollLeft, period = 0, raf = 0;
		const setLeft = (x) => {
			pos = period ? ((x % period) + period) % period : clamp(x, 0, row.scrollWidth - row.clientWidth);
			const whole = Math.floor(pos);
			row.scrollLeft = whole;
			list.style.transform = period ? `translateX(${whole - pos}px)` : '';   // the part of a pixel the scroll cannot take
		};
		// drag with the mouse (touch screens and trackpads scroll the row themselves)
		let drag = null, dragged = false;
		if (finePointer) {
			on(row, 'pointerdown', (e) => {
				if (e.pointerType !== 'mouse' || e.button !== 0) return;
				drag = { x: e.clientX, from: pos = row.scrollLeft + (pos % 1) };
				dragged = false;
			});
			on(window, 'pointermove', (e) => {
				if (!drag) return;
				const dx = e.clientX - drag.x;
				if (!dragged && Math.abs(dx) > 5) { dragged = true; row.classList.add('is-dragging'); }
				if (dragged) setLeft(drag.from - dx);
			});
			on(window, 'pointerup', () => { drag = null; row.classList.remove('is-dragging'); kick(); });
			on(row, 'click', (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; } }, { capture: true });
			on(row, 'dragstart', (e) => e.preventDefault());
		}
		const kick = () => { if (!raf && period) { last = 0; raf = requestAnimationFrame(frame); } };
		if (reduced || !finePointer || !toggle) return null;

		// a copy of the cards follows the originals, so the row comes round without a seam. The copy
		// can be clicked, but the keyboard and screen readers meet each card once.
		const originals = [...list.children];
		if (row.scrollWidth < row.clientWidth * 1.2) return null;   // too few cards to move
		for (const li of originals) {
			const c = li.cloneNode(true);
			c.setAttribute('aria-hidden', 'true');
			for (const a of $$('a, button', c)) a.tabIndex = -1;
			list.append(c);
		}
		const measure = () => { period = list.children[originals.length].offsetLeft - originals[0].offsetLeft; };
		measure();
		row.classList.add('is-drifting');
		toggle.hidden = false;

		let speed = 0, last = 0, set = row.scrollLeft, over = false, focused = false, paused = false, seen = true;
		const frame = (now) => {
			raf = 0;
			const dt = last ? Math.min(64, now - last) / 1000 : 0;
			last = now;
			const target = over || focused || paused || drag || !seen ? 0 : SPEED;
			speed += (target - speed) * Math.min(1, dt * 3.2);   // eases to a stop and back
			if (Math.abs(row.scrollLeft - set) > 1) pos = row.scrollLeft;   // scrolled by hand
			if (!drag) setLeft(pos + speed * dt);
			set = row.scrollLeft;
			if (target || speed > 0.05) raf = requestAnimationFrame(frame);
		};
		on(row, 'pointerenter', (e) => { if (e.pointerType === 'mouse') over = true; });
		on(row, 'pointerleave', () => { over = false; kick(); });
		on(row, 'focusin', () => { focused = true; });
		on(row, 'focusout', (e) => { if (!row.contains(e.relatedTarget)) { focused = false; kick(); } });
		on(toggle, 'click', () => {
			paused = !paused;
			toggle.classList.toggle('is-paused', paused);
			$('.sr-only', toggle).textContent = paused ? 'Play the moving news' : 'Pause the moving news';
			kick();
		});
		on(window, 'resize', measure);
		const io = new IntersectionObserver(([en]) => { seen = en.isIntersecting; kick(); });
		io.observe(row);
		kick();
		return () => { cancelAnimationFrame(raf); io.disconnect(); };
	}

	/* particles: a slow network of gold and white points behind page titles (tsParticles, MIT licence).
	   Loaded once, after the page is idle; never for visitors who ask for less motion or to save data. */
	let particlesLib = null;
	const loadParticles = () => {
		particlesLib ??= new Promise((resolve, reject) => {
			const s = document.createElement('script');
			s.src = new URL('assets/vendor/tsparticles-3.9.1/tsparticles.bundle.min.js', SITE).href;
			s.async = true;
			s.onload = async () => {
				const w = window;
				try {
					await w.loadBasic(w.tsParticles);
					await w.loadParticlesLinksInteraction?.(w.tsParticles);
					await w.loadExternalGrabInteraction?.(w.tsParticles);
					resolve(w.tsParticles);
				} catch (err) { reject(err); }
			};
			s.onerror = reject;
			document.head.append(s);
		});
		return particlesLib;
	};
	let firstLoad = true;
	function particles() {
		const hosts = $$('[data-particles]');
		if (!hosts.length || reduced || slow) return null;
		const small = innerWidth < 700;
		const options = (kind) => ({
			fullScreen: { enable: false },
			fpsLimit: small ? 30 : 60,
			detectRetina: true,
			pauseOnBlur: true,
			pauseOnOutsideViewport: true,
			background: { color: { value: 'transparent' } },
			particles: {
				number: { value: kind === 'hero' ? (small ? 42 : 96) : (small ? 28 : 64), density: { enable: true, width: 1440, height: 900 } },
				color: { value: ['#ebd99f', '#ddb945', '#cfb991', '#ffffff', '#f7f4ee'] },
				opacity: { value: { min: 0.3, max: 0.95 }, animation: { enable: true, speed: 0.35, sync: false } },
				size: { value: { min: 1, max: 2.8 } },
				links: { enable: true, distance: small ? 120 : 160, color: { value: '#d9c58f' }, opacity: 0.3, width: 1.1 },
				move: { enable: true, speed: 0.45, direction: 'none', random: false, straight: false, outModes: { default: 'out' } },
			},
			interactivity: {
				detectsOn: 'window',
				events: { onHover: { enable: finePointer, mode: 'grab' }, resize: { enable: true } },
				modes: { grab: { distance: 220, links: { opacity: 0.7, color: '#ebd99f' } } },
			},
		});
		let alive = true;
		const made = [];
		const start = () => loadParticles().then(async (tsp) => {
			for (const [i, el] of hosts.entries()) {
				if (!alive || !el.isConnected) return;
				el.id ||= `particles-${Date.now().toString(36)}-${i}`;
				const c = await tsp.load({ id: el.id, element: el, options: options(el.dataset.particles) });
				if (!alive) { c?.destroy(); return; }
				made.push(c);
				requestAnimationFrame(() => el.classList.add('is-on'));
			}
		}).catch(() => { /* the page is complete without them */ });
		if (firstLoad && document.readyState !== 'complete') addEventListener('load', () => idle(start), { once: true });
		else idle(start);
		firstLoad = false;
		return () => { alive = false; made.forEach((c) => c?.destroy()); };
	}

	/* publications: kind, topics (several at once) and search, all in place */
	function pubs() {
		const box = $('[data-pubs]');
		if (!box) return null;
		const input = $('[data-filter]', box), count = $('[data-filter-count]', box), empty = $('[data-filter-empty]', box), clear = $('[data-clear]', box);
		const list = $('[data-filter-list]', box);
		const groups = $$('[data-group]', box);
		const rows = $$('.pub', box).map((el) => ({
			el, type: el.dataset.type, topics: el.dataset.topics.split(' ').filter(Boolean),
			text: `${el.textContent} ${el.closest('[data-group]')?.querySelector('h2')?.textContent ?? ''}`.toLowerCase(),
		}));
		const typeBtns = $$('[data-type-filter]', box), tagBtns = $$('.ptag[data-topic]', box);
		const allPage = new URL($('[data-type-filter="all"]', box)?.href ?? location.href).pathname;
		const firstPath = location.pathname;
		const firstTitle = document.title, suffix = document.title.replace(/^[^|]*\|\s*/, '');
		const initialTopics = (box.dataset.initialTopics || '').split(',').filter(Boolean).sort().join(',');
		const params = new URL(location.href).searchParams;
		let type = params.get('type') || box.dataset.initialType || 'all';
		const topicsBox = $('[data-topics-box]', box);
		if (topicsBox && matchMedia('(max-width: 640px)').matches && !(params.get('topics') ?? box.dataset.initialTopics)) topicsBox.open = false;
		const topics = new Set((params.get('topics') ?? box.dataset.initialTopics ?? '').split(',').filter(Boolean));
		let q = params.get('q') || '';
		input.value = q;
		let typing = 0;
		const apply = (moved) => {
			const words = q.toLowerCase().split(/\s+/).filter(Boolean);
			let shown = 0;
			for (const r of rows) {
				const ok = (type === 'all' || r.type === type) && (!topics.size || r.topics.some((t) => topics.has(t))) && words.every((w) => r.text.includes(w));
				r.el.hidden = !ok;
				if (ok) shown++;
			}
			for (const g of groups) { g.hidden = !g.querySelector('.pub:not([hidden])'); g.classList.remove('pending'); }
			typeBtns.forEach((b) => { if (b.dataset.typeFilter === type) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
			tagBtns.forEach((b) => b.setAttribute('aria-pressed', String(topics.has(b.dataset.topic))));
			count.textContent = `${shown} ${shown === 1 ? 'publication' : 'publications'}`;
			empty.hidden = shown > 0;
			const chosen = [...topics].sort().join(',');
			const asOpened = type === box.dataset.initialType && chosen === initialTopics && !words.length;
			clear.classList.toggle('is-off', asOpened);
			clear.tabIndex = asOpened ? -1 : 0;
			clear.setAttribute('aria-hidden', String(asOpened));
			box.dataset.type = type;
			// the address and the title say what is shown
			const u = new URL(location.href);
			if (asOpened) { u.pathname = firstPath; u.search = ''; document.title = firstTitle; }
			else {
				u.pathname = allPage; u.search = '';
				if (type !== 'all') u.searchParams.set('type', type);
				if (chosen) u.searchParams.set('topics', chosen);
				if (q) u.searchParams.set('q', q);
				const label = type === 'all' ? 'Publications' : $(`[data-type-filter="${type}"] .seg__label`, box)?.textContent.trim() ?? 'Publications';
				document.title = `${label} | ${suffix}`;
			}
			setAddress(u);
			if (moved) {
				if (!reduced) list.animate([{ opacity: 0.35, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.16,1,.3,1)' });
				const top = box.getBoundingClientRect().top + scrollY - 8;
				if (scrollY > top) scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });
			}
		};
		on(box, 'click', (e) => {
			const t = e.target.closest('[data-type-filter]');
			if (t) { e.preventDefault(); type = t.dataset.typeFilter; apply(true); return; }
			const g = e.target.closest('[data-topic]');
			if (g) {
				const id = g.dataset.topic;
				if (g.classList.contains('pub__topic')) { topics.clear(); topics.add(id); if (topicsBox) topicsBox.open = true; }   // a label on a row: show that topic
				else if (topics.has(id)) topics.delete(id); else topics.add(id);
				apply(true); return;
			}
			if (e.target.closest('[data-reset]')) { type = 'all'; topics.clear(); q = ''; input.value = ''; apply(true); return; }
			if (e.target.closest('[data-clear]')) { type = box.dataset.initialType; topics.clear(); initialTopics.split(',').filter(Boolean).forEach((t) => topics.add(t)); q = ''; input.value = ''; apply(true); }
		});
		on(input, 'input', () => { clearTimeout(typing); typing = setTimeout(() => { q = input.value.trim(); apply(false); }, 90); });
		apply(false);
		return () => clearTimeout(typing);
	}

	/* people: a card with the details opens when someone is chosen */
	let pcard = null;
	function people() {
		const page = $('.people-page');
		if (!page) return null;
		on(page, 'click', (e) => {
			const b = e.target.closest('[data-person]');
			if (!b || !window.HTMLDialogElement) return;
			if (!pcard) {
				pcard = document.createElement('dialog');
				pcard.className = 'pcard';
				pcard.innerHTML = '<div class="pcard__in"><div class="pcard__photo"></div><div class="pcard__body"><h2></h2><div class="pcard__details"></div></div></div><button type="button" class="pcard__close" aria-label="Close" data-close><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>';
				pcard.addEventListener('click', (ev) => { if (ev.target === pcard || ev.target.closest('[data-close]')) pcard.close(); });
				pcard.addEventListener('close', () => pcard._from?.focus({ preventScroll: true }));
				document.body.append(pcard);
			}
			const name = $('.person__name', b).textContent;
			const photo = $('.person__photo', b).cloneNode(true);
			$('img', photo)?.setAttribute('sizes', '(min-width: 900px) 240px, 220px');
			$('.pcard__photo', pcard).replaceChildren(...photo.childNodes);
			$('h2', pcard).textContent = name;
			$('.pcard__details', pcard).replaceChildren(b.nextElementSibling.content.cloneNode(true));
			pcard.setAttribute('aria-label', name);
			pcard._from = b;
			pcard.tabIndex = -1;
			pcard.showModal();
			if (e.detail === 0) $('[data-close]', pcard).focus(); else pcard.focus();
		});
		const find = $('[data-people-search]');
		if (find) {
			const cards = $$('.person', page).map((li) => ({ li, name: li.textContent.toLowerCase() }));
			const run = () => {
				const w = find.value.trim().toLowerCase();
				for (const c of cards) c.li.hidden = Boolean(w) && !c.name.includes(w);
				for (const g of $$('.people-group', page)) { g.hidden = !g.querySelector('.person:not([hidden])'); g.querySelectorAll('[data-reveal].pending').forEach((el) => el.classList.add('is-in')); }
				const shown = cards.filter((c) => !c.li.hidden).length, none = $('[data-people-empty]', page);
				if (none) { none.hidden = !w || shown > 0; none.textContent = `No former member matches "${find.value.trim()}".`; }
				const jumps = $('.jump');
				if (jumps) jumps.hidden = Boolean(w);
				const u = new URL(location.href);
				if (w) u.searchParams.set('q', find.value.trim()); else u.searchParams.delete('q');
				setAddress(u);
			};
			on(find, 'input', run);
			const q0 = new URL(location.href).searchParams.get('q');
			if (q0) { find.value = q0; run(); }
		}
		return () => { if (pcard?.open) pcard.close(); };
	}

	/* news: categories filter the feed in place */
	function news() {
		const box = $('[data-news]');
		if (!box) return null;
		const btns = $$('[data-cat-filter]', box), posts = $$('.post', box), years = $$('.feed__year', box), empty = $('[data-feed-empty]', box), emptyBox = $('[data-feed-empty-box]', box);
		const find = $('[data-news-search]', box);
		const text = new Map(posts.map((p) => [p, p.textContent.toLowerCase()]));
		let cat = new URL(location.href).searchParams.get('cat') || 'all';
		if (find) find.value = new URL(location.href).searchParams.get('q') ?? '';
		const apply = (moved, typed = false) => {
			const words = (find?.value ?? '').toLowerCase().split(/\s+/).filter(Boolean);
			for (const p of posts) p.hidden = (cat !== 'all' && p.dataset.cat !== cat) || !words.every((w) => text.get(p).includes(w));
			for (const y of years) y.hidden = !posts.some((p) => !p.hidden && p.dataset.year === y.dataset.year);
			btns.forEach((b) => {
				b.setAttribute('aria-pressed', String(b.dataset.catFilter === cat));
				const n = $('.cat__n', b);
				if (n) n.textContent = posts.filter((p) => (b.dataset.catFilter === 'all' || p.dataset.cat === b.dataset.catFilter) && words.every((w) => text.get(p).includes(w))).length;
			});
			emptyBox.hidden = posts.some((p) => !p.hidden);
			const label = btns.find((b) => b.dataset.catFilter === cat)?.querySelector('span')?.textContent ?? '';
			empty.textContent = words.length ? `No news matches "${find.value.trim()}"${cat !== 'all' ? ` in ${label}` : ''}.` : 'No news in this category yet.';
			const u = new URL(location.href);
			if (cat === 'all') u.searchParams.delete('cat'); else u.searchParams.set('cat', cat);
			if (words.length) u.searchParams.set('q', find.value.trim()); else u.searchParams.delete('q');
			if (moved) u.hash = '';
			setAddress(u);
			if (moved) {
				const top = box.getBoundingClientRect().top + scrollY - 8;
				if (scrollY > top) scrollTo({ top, behavior: 'auto' });
				// the first posts of the new list come in one after another
				if (!reduced && !typed) posts.filter((p) => !p.hidden).slice(0, 4).forEach((p, k) => p.classList.add('is-in') || p.animate([{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }], { duration: 700, delay: k * 90, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' }));
			}
		};
		const target = location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
		if (target?.classList.contains('post') && cat !== 'all' && target.dataset.cat !== cat) cat = 'all';
		on(box, 'click', (e) => {
			const b = e.target.closest('[data-cat-filter]');
			if (b) { cat = b.dataset.catFilter; apply(true); }
			if (e.target.closest('[data-feed-reset]')) { cat = 'all'; if (find) find.value = ''; apply(true); }
		});
		let typing = 0;
		on(find, 'input', () => { clearTimeout(typing); typing = setTimeout(() => { apply(true, true); posts.forEach((p) => { if (!p.hidden) p.classList.add('is-in'); }); }, 120); });
		apply(false);
		if (target && !target.hidden) target.scrollIntoView({ block: 'start', behavior: 'instant' });
		return () => clearTimeout(typing);
	}

	/* the chosen tab stays in view in a scrolling row of tabs (phones) */
	function tabsInView() {
		for (const ul of $$('.tabs ul, .jump ul')) {
			const cur = $('[aria-current]', ul)?.closest('li');
			if (cur && ul.scrollWidth > ul.clientWidth) ul.scrollLeft = cur.offsetLeft - (ul.clientWidth - cur.offsetWidth) / 2;
		}
		return null;
	}

	/* after jumping to a place on the page: what is on screen or above it is shown at once */
	function settle() {
		for (const el of $$('[data-reveal].pending')) if (el.getBoundingClientRect().top < innerHeight) el.classList.remove('pending');
	}

	const features = [tabsInView, reveal, slideshow, statement, seismo, newsRow, particles, pubs, people, news];
	let cleanups = [];
	function mount() {
		life = new AbortController();
		cleanups = features.map((f) => { try { return f(); } catch (err) { console.error(err); return null; } }).filter(Boolean);
	}
	function unmount() {
		life.abort();
		cleanups.forEach((c) => { try { c(); } catch { /* already gone */ } });
		cleanups = [];
	}

	let closeLightbox = () => {};
	/* ================================================================ photos open large; arrows move within one set */
	if (window.HTMLDialogElement) {
		let box = null, set = [], at = 0, from = null;
		closeLightbox = () => { if (box?.open) box.close(); };
		const show = () => {
			const a = set[at], img = $('img', box);
			img.src = a.href;
			img.alt = $('img', a)?.alt || a.dataset.label || '';
			box.setAttribute('aria-label', img.alt || 'Photo');
			$('.lightbox__full', box).href = a.href;
			$('.lightbox__caption', box).textContent = a.closest('figure')?.querySelector('figcaption')?.textContent ?? '';
			$('.lightbox__count', box).textContent = set.length > 1 ? `${at + 1} / ${set.length}` : '';
			$$('[data-step]', box).forEach((b) => { b.hidden = set.length < 2; });
		};
		const build = () => {
			box = document.createElement('dialog');
			box.className = 'lightbox';
			box.innerHTML = '<img alt="" /><p class="lightbox__caption"></p><div class="lightbox__bar"><button type="button" data-step="-1" aria-label="Previous photo">&larr;</button><span class="lightbox__count"></span><button type="button" data-step="1" aria-label="Next photo">&rarr;</button><a class="lightbox__full" target="_blank" rel="noopener">Full size</a><button type="button" data-close>Close</button></div>';
			box.addEventListener('click', (ev) => {
				if (ev.target === box || ev.target.closest('[data-close]')) box.close();
				const step = ev.target.closest('[data-step]');
				if (step) { at = (at + Number(step.dataset.step) + set.length) % set.length; show(); }
			});
			box.addEventListener('close', () => { if (from?.isConnected) from.focus({ preventScroll: true }); });
			box.addEventListener('keydown', (ev) => {
				if (set.length < 2) return;
				if (ev.key === 'ArrowRight') { at = (at + 1) % set.length; show(); }
				if (ev.key === 'ArrowLeft') { at = (at - 1 + set.length) % set.length; show(); }
			});
			document.body.append(box);
		};
		document.addEventListener('click', (e) => {
			const a = e.target.closest('a[data-lightbox]');
			if (!a) return;
			e.preventDefault();
			if (!box) build();
			const group = a.closest('.post__photos, .post__side, .facility__body') ?? a.parentElement;
			set = $$('a[data-lightbox]', group);
			at = Math.max(0, set.indexOf(a));
			show();
			from = a;
			box.tabIndex = -1;
			box.showModal();
			if (e.detail === 0) $('[data-close]', box)?.focus(); else box.focus();
		});
	}

	/* ================================================================ page changes without reloading */
	const isPage = (u) => {
		if (u.origin !== location.origin || !u.pathname.startsWith(SITE.pathname)) return false;
		const rel = u.pathname.slice(SITE.pathname.length);
		return rel === '' || rel === 'index.html' || /^pages\/[^/]+\.html$/.test(rel);
	};
	const keyOf = (u) => u.origin + u.pathname;
	const pages = new Map();
	const get = (u) => {
		const k = keyOf(u);
		if (!pages.has(k)) {
			pages.set(k, fetch(k, { credentials: 'same-origin' })
				.then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.text(); })
				.catch((err) => { pages.delete(k); throw err; }));
		}
		return pages.get(k);
	};
	let navigating = 0;
	let shown = keyOf(new URL(location.href));   // the page now on screen
	async function go(u, { push, scroll = 0 }) {
		const ticket = ++navigating;
		setMenu(false, false);
		closeLightbox();
		if (pcard?.open) pcard.close();
		let html;
		try { html = await get(u); } catch { location.href = u.href; return; }
		if (ticket !== navigating) return;
		const doc = new DOMParser().parseFromString(html, 'text/html');
		const next = { header: doc.querySelector('header.site-header'), main: doc.querySelector('main'), footer: doc.querySelector('footer.site-footer') };
		if (!next.main || !next.header) { location.href = u.href; return; }
		if (push) {
			history.replaceState({ ...(history.state ?? {}), scroll: scrollY }, '');
			history.pushState({ scroll: 0 }, '', u.href);
		}
		const swap = () => {
			unmount();
			document.title = doc.title;
			root.dataset.page = doc.documentElement.dataset.page ?? '';
			const d = doc.querySelector('meta[name="description"]'), m = $('meta[name="description"]');
			if (d && m) m.setAttribute('content', d.getAttribute('content'));
			const icon = doc.querySelector('link[rel="icon"]'), here = $('link[rel="icon"]');
			if (icon && here) here.href = new URL(icon.getAttribute('href'), u).href;
			$('header.site-header')?.replaceWith(document.adoptNode(next.header));
			$('main')?.replaceWith(document.adoptNode(next.main));
			for (const v of $$('video, audio', next.main)) v.load();   // media parsed off-screen failed to load; try again here
			if (next.footer) $('footer.site-footer')?.replaceWith(document.adoptNode(next.footer));
			shown = keyOf(u);
			shownSearch = u.search;
			mount();   // filters restore themselves first, so the page has its real length
			const target = u.hash.length > 1 ? document.getElementById(decodeURIComponent(u.hash.slice(1))) : null;
			if (target) target.scrollIntoView({ block: 'start', behavior: 'instant' });
			else scrollTo({ top: scroll, behavior: 'instant' });
			settle();
			lastY = scrollY;
			onScrollFrame();
		};
		if (document.startViewTransition && !reduced) {
			await document.startViewTransition(swap).updateCallbackDone.catch(() => {});
		} else {
			if (!reduced) { root.classList.add('is-leaving'); await wait(150); }
			swap();
			root.classList.remove('is-leaving');
			if (!reduced) { root.classList.add('is-arriving'); setTimeout(() => root.classList.remove('is-arriving'), 450); }
		}
		if (!u.hash) ($('main h1') ?? $('main'))?.focus({ preventScroll: true });
	}
	if (window.fetch && window.DOMParser && history.pushState) {
		history.scrollRestoration = 'manual';
		document.addEventListener('click', (e) => {
			if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
			const a = e.target.closest('a[href]');
			if (!a || a.target || a.hasAttribute('download') || a.hasAttribute('data-lightbox') || a.hasAttribute('data-local')) return;
			const u = new URL(a.href, location.href);
			if (!isPage(u)) return;
			if (keyOf(u) === keyOf(new URL(location.href)) && u.hash) return;   // a jump within this page
			e.preventDefault();
			go(u, { push: true });
		});
		addEventListener('popstate', (e) => {
			const u = new URL(location.href);
			if (keyOf(u) === shown) {   // the same page: filters (in ?...) may differ, the #part may differ
				if (u.search !== shownSearch) { shownSearch = u.search; unmount(); mount(); }
				const t = u.hash.length > 1 ? document.getElementById(decodeURIComponent(u.hash.slice(1))) : null;
				const y = e.state?.scroll ?? (t ? t.getBoundingClientRect().top + scrollY - 80 : 0);
				scrollTo({ top: y, behavior: 'instant' });
				return;
			}
			go(u, { push: false, scroll: e.state?.scroll ?? 0 });
		});
		// fetch a page as soon as the pointer or the keyboard rests on its link
		let hoverTimer = 0;
		const warm = (e) => {
			const a = e.target.closest?.('a[href]');
			if (!a || a.hasAttribute('data-lightbox')) return;
			const u = new URL(a.href, location.href);
			if (!isPage(u) || keyOf(u) === keyOf(new URL(location.href))) return;
			clearTimeout(hoverTimer);
			hoverTimer = setTimeout(() => get(u).catch(() => {}), e.type === 'focusin' ? 0 : 60);
		};
		document.addEventListener('pointerover', warm, { passive: true });
		document.addEventListener('focusin', warm);
		document.addEventListener('touchstart', warm, { passive: true });
	}

	const icon = $('link[rel="icon"]');
	if (icon) icon.href = icon.href;   // make it absolute before any page change
	mount();
	// a reload or a return to this page goes back to where the reader was
	const nav = performance.getEntriesByType?.('navigation')[0]?.type;
	if ((nav === 'reload' || nav === 'back_forward') && history.state?.scroll && !location.hash) {
		scrollTo({ top: history.state.scroll, behavior: 'instant' });
		settle();
	}
	onScrollFrame();
})();
