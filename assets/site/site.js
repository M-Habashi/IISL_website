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
	let lastY = scrollY, travel = 0, queued = false, swapping = false, lightUp = () => {};
	// it steps aside after a real scroll down (80 px in one go) and comes back after a real scroll up
	// (40 px), so the small back-and-forth of a finger or a trackpad does not toggle it
	function onScrollFrame() {
		queued = false;
		if (swapping) return;
		// the bounce past either end of the page on phones does not count as scrolling
		const y = clamp(scrollY, 0, Math.max(0, root.scrollHeight - innerHeight)), header = $('[data-header]'), dy = y - lastY;
		lastY = y;
		if (!header) return lightUp();
		header.classList.toggle('is-scrolled', y > 8);
		travel = dy * travel > 0 ? travel + dy : dy;
		let away = header.classList.contains('is-away');
		if (y <= 160 || travel <= -40) { away = false; if (travel <= -40) travel = 0; }
		else if (y > 320 && travel >= 80) { away = true; travel = 0; }
		if (root.classList.contains('nav-open') || header.contains(document.activeElement)) away = false;
		header.classList.toggle('is-away', away);
		root.classList.toggle('header-away', away);
		lightUp();
	}
	// the header stays the same element across page changes: only its links (current page, paths) change
	const syncHeader = (next) => {
		const cur = $('header.site-header');
		if (!cur) return;
		const a = [cur, ...cur.querySelectorAll('*')], b = [next, ...next.querySelectorAll('*')];
		if (a.length !== b.length || a.some((el, i) => el.tagName !== b[i].tagName)) { cur.replaceWith(document.adoptNode(next)); return; }
		a.forEach((el, i) => {
			for (const at of [...el.attributes]) if (at.name !== 'class' && !b[i].hasAttribute(at.name)) el.removeAttribute(at.name);
			for (const at of b[i].attributes) if (at.name !== 'class' && el.getAttribute(at.name) !== at.value) el.setAttribute(at.name, at.value);
		});
		cur.classList.remove('is-away');
		root.classList.remove('header-away');
		travel = 0;
	};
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

	/* things come into view gently as the page scrolls down, each on its own as its edge comes on screen.
	   Scrolling back up, a thing that leaves at the bottom fades out, so it comes in again next time.
	   What is on screen when the page opens is shown at once. Each page sets this up for its own parts
	   when it opens and drops it when it is left. */
	const showNow = (el) => {   // in place at once, without the fade
		el.style.transition = 'none';
		el.classList.add('is-in');
		void el.offsetWidth;
		el.style.transition = '';
	};
	function reveal() {
		const els = $$('[data-reveal]');
		if (!els.length || reduced || !('IntersectionObserver' in window)) return null;
		const io = new IntersectionObserver((entries) => {
			for (const en of entries) {
				if (en.isIntersecting) en.target.classList.add('is-in');
				else if (en.boundingClientRect.top > 0) en.target.classList.remove('is-in');   // below the screen again
			}
		}, { rootMargin: '0px 0px -4% 0px', threshold: 0 });
		for (const el of els) {
			el.classList.add('pending');
			const r = el.getBoundingClientRect();
			if (r.top < innerHeight * 0.96) el.classList.add('is-in');
			io.observe(el);
		}
		// jumping to a part of the page shows what lands on screen at once
		const showAt = (target) => {
			if (!target) return;
			const top = target.getBoundingClientRect().top + scrollY;
			for (const el of $$('[data-reveal].pending:not(.is-in)')) {
				const y = el.getBoundingClientRect().top + scrollY;
				if (y > top - innerHeight * 0.5 && y < top + innerHeight * 1.3) showNow(el);
			}
		};
		const byHash = (hash) => { try { return hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null; } catch { return null; } };
		const onClick = (e) => { const a = e.target.closest('a[href*="#"]'); if (a && a.pathname === location.pathname) showAt(byHash(a.hash)); };
		const onHash = () => showAt(byHash(location.hash));
		const onFocus = (e) => { const el = e.target.closest?.('[data-reveal].pending'); if (el) showNow(el); };
		on(document, 'click', onClick);
		on(document, 'focusin', onFocus);
		addEventListener('hashchange', onHash);
		onHash();
		return () => { io.disconnect(); document.removeEventListener('click', onClick); document.removeEventListener('focusin', onFocus); removeEventListener('hashchange', onHash); };
	}

	/* photos: until a photo has loaded, its frame shows the tiny preview of it (data-ph, made by the photo
	   tool); the photo then fades in over it. Photos already loaded are left alone. */
	function photos() {
		for (const im of $$('main img[data-ph]')) {
			if (im.complete && im.naturalWidth) continue;
			const box = im.parentElement;
			// the preview moves to the frame around the photo, so the photo itself can fade in
			if (!box || Math.abs(box.clientWidth - im.clientWidth) > 2 || Math.abs(box.clientHeight - im.clientHeight) > 2) continue;
			const cs = getComputedStyle(im);
			Object.assign(box.style, { backgroundColor: cs.backgroundColor, backgroundImage: cs.backgroundImage, backgroundSize: 'cover', backgroundPosition: cs.backgroundPosition, backgroundRepeat: 'no-repeat' });
			im.classList.add('ph-wait');
			const shown = () => { im.classList.remove('ph-wait'); if (!reduced) im.classList.add('ph-in'); };
			im.addEventListener('load', shown, { once: true });
			im.addEventListener('error', () => im.classList.remove('ph-wait'), { once: true });
		}
		return null;
	}

	/* the hero's photographs: a new one every 5 seconds, the ring round the current circle counting
	   down. The circles jump to a photo and a swipe moves one either way; the timer then starts again.
	   It waits while the keyboard is on the circles and while the tab is hidden. */
	function slideshow() {
		const media = $('[data-slides]');
		if (!media) return null;
		const stage = $('.hero__media', media), cap = $('[data-caption]', media), dots = $$('.dot', media);
		const SIZES = '(min-width: 1000px) 720px, 92vw', EVERY = 5000, FADE = 800;
		let index = 0, busy = false, wanted = null, focus = false, timer = 0, ring = null;
		const held = () => focus || document.hidden;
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
		// the ring round the current circle fills up until the next photo; it is the timer itself, so it
		// waits with it (keyboard on the circles, tab hidden). A photo chosen by hand starts it again.
		const schedule = () => {
			clearTimeout(timer); ring?.cancel(); ring = null;
			if (reduced) return;
			const c = $('.dot__ring circle', dots[index]);
			if (!c?.animate) { timer = setTimeout(tick, EVERY); return; }
			ring = c.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: EVERY, easing: 'linear', fill: 'forwards' });
			ring.onfinish = () => { if (held()) timer = setTimeout(tick, 400); else go(index + 1); };
			if (held()) ring.pause();
		};
		const wait = () => { if (!ring) return; if (held()) ring.pause(); else if (ring.playState === 'paused') ring.play(); };
		const choose = (i) => { clearTimeout(timer); ring?.cancel(); ring = null; go(i); };
		const tick = () => { if (held()) timer = setTimeout(tick, 400); else go(index + 1); };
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
		let sx = null, sy = 0;   // swipe on touch screens (the photo lets the page scroll up and down only)
		on(stage, 'pointerdown', (e) => { if (e.pointerType !== 'mouse') { sx = e.clientX; sy = e.clientY; } });
		on(stage, 'pointerup', (e) => {
			if (sx === null) return;
			const dx = e.clientX - sx, dy = e.clientY - sy;
			sx = null;
			if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) choose((wanted ?? index) + (dx < 0 ? 1 : -1));
		});
		on(stage, 'pointercancel', () => { sx = null; });
		// the keyboard on the circles holds the photo (a tap or a click does not)
		on(media, 'focusin', (e) => { focus = Boolean(e.target.matches?.(':focus-visible')); wait(); });
		on(media, 'focusout', (e) => { if (!media.contains(e.relatedTarget)) { focus = false; wait(); } });
		on(document, 'visibilitychange', wait);
		if (!reduced) media.classList.add('is-timed');
		schedule();
		idle(() => { if (alive) image(dots[1] ?? dots[0]); });
		return () => { alive = false; clearTimeout(timer); ring?.cancel(); };
	}

	/* the statement lights up as it is read (follows the scroll, both ways) */
	function statement() {
		const el = $('[data-moment="words"]');
		if (!el || reduced || !CSS.supports('color', 'color-mix(in srgb, red 50%, blue)')) return null;
		el.classList.add('lit');
		lightUp = () => {
			if (!el.isConnected) return;
			const r = el.getBoundingClientRect();
			const p = clamp((innerHeight * 0.88 - r.top) / (r.height * 0.6), 0, 1).toFixed(3);
			if (p !== el.dataset.p) { el.dataset.p = p; el.style.setProperty('--p', p); }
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
		let shown = 0, drawn = -1, raf = 0, last = 0;
		const frame = (now) => {
			raf = 0;
			const dt = last ? Math.min(64, now - last) / 1000 : 1 / 60;
			last = now;
			const r = box.getBoundingClientRect();
			const want = clamp((innerHeight * 0.92 - r.top) / (innerHeight * 0.55), 0, 1);
			shown += (want - shown) * (1 - Math.exp(-dt * 4.8));
			if (Math.abs(want - shown) < 0.0005) shown = want;
			if (shown === drawn) { last = 0; return; }   // settled: nothing to change
			drawn = shown;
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
	   It eases to a stop under the pointer or the keyboard and off
	   screen. The mouse can drag it; on touch screens it stops while touched or swiped and carries on
	   a moment later. For visitors who ask for less motion it stays still: a row to swipe or scroll. */
	function newsRow() {
		const row = $('[data-drift]'), list = $('.ncards', row ?? document);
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
		if (reduced) return null;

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

		let speed = 0, last = 0, set = row.scrollLeft, over = false, focused = false, seen = true;
		// touch: the row stops while a finger is on it or it is swiped, and carries on a moment later
		let touching = false, holdUntil = 0, resume = 0;
		const hold = (ms) => {
			holdUntil = performance.now() + ms;
			speed = 0;
			clearTimeout(resume);
			resume = setTimeout(kick, ms + 50);
		};
		on(row, 'touchstart', () => { touching = true; speed = 0; }, { passive: true });
		on(row, 'touchend', () => { touching = false; hold(2500); }, { passive: true });
		on(row, 'touchcancel', () => { touching = false; hold(2500); }, { passive: true });
		on(row, 'scroll', () => { if (Math.abs(row.scrollLeft - set) > 1 && !drag) hold(touching ? 2500 : 1500); }, { passive: true });
		const frame = (now) => {
			raf = 0;
			const dt = last ? Math.min(64, now - last) / 1000 : 0;
			last = now;
			if (touching || now < holdUntil) { pos = row.scrollLeft; set = pos; last = 0; return; }   // the reader moves it
			const target = over || focused || drag || !seen ? 0 : SPEED;
			speed += (target - speed) * Math.min(1, dt * 3.2);   // eases to a stop and back
			if (Math.abs(row.scrollLeft - set) > 1) pos = row.scrollLeft;   // scrolled by hand
			if (!drag) setLeft(pos + speed * dt);
			set = row.scrollLeft;
			if (target || speed > 0.05) raf = requestAnimationFrame(frame);
		};
		on(row, 'pointerenter', (e) => { if (e.pointerType === 'mouse') over = true; });
		on(row, 'pointerleave', () => { over = false; kick(); });
		on(row, 'focusin', (e) => { focused = Boolean(e.target.matches?.(':focus-visible')); });
		on(row, 'focusout', (e) => { if (!row.contains(e.relatedTarget)) { focused = false; kick(); } });
		on(window, 'resize', measure);
		const io = new IntersectionObserver(([en]) => { seen = en.isIntersecting; kick(); });
		io.observe(row);
		kick();
		return () => { cancelAnimationFrame(raf); clearTimeout(resume); io.disconnect(); };
	}

	/* research areas: each card holds the points that
	   make its line drawing (nodes and members from
	   data-art, on a 16 x 10 grid): as a row of cards reaches the middle of the screen they gather into
	   the drawing; as the row leaves at the top they burst and drift loose again. It follows the scroll
	   both ways, and a finished drawing keeps moving a little. Each card draws on its own canvas, so
	   the drawing moves exactly with the card while the page scrolls. Without the script, or with
	   reduced motion, the cards show the drawing as a still SVG. Trying other drawings:
	   index.html?art=ABBAC (one letter per area; the options are in data/research-art.json and, for
	   this, in the page). */
	function researchArt() {
		const sec = $('.research'), stages = $$('.area__art[data-art]', sec ?? document);
		if (!sec || !stages.length || reduced) return null;
		const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
		const PALETTE = ['#ebd99f', '#ddb945', '#cfb991', '#ffffff', '#f7f4ee'].map(hex);   // as behind the hero
		const INK = hex('#f3efe6'), GOLD = hex('#ddb945'), LINK = hex('#d9c58f');
		const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
		const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;
		const TAU = Math.PI * 2;
		// where an element sits on the page (ignores transforms)
		const place = (el) => { let x = 0, y = 0; for (let e = el; e; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return { x, y, w: el.offsetWidth, h: el.offsetHeight }; };

		// the drawings; ?art=ABBAC shows other options (they are in the page for this)
		const arts = stages.map((s) => JSON.parse(s.dataset.art));
		const pick = new URL(location.href).searchParams.get('art');
		if (pick && /^[a-c]{1,5}$/i.test(pick)) {
			try {
				const all = JSON.parse($('#research-art')?.textContent ?? '{}');
				stages.forEach((st, i) => {
					const o = all[st.closest('[data-area]')?.dataset.area]?.find((x) => x.id === pick[i]?.toUpperCase());
					if (o) arts[i] = { n: o.n, m: o.m };
				});
			} catch { /* keep the picked drawings */ }
		}

		const dpr = Math.min(2, devicePixelRatio || 1);
		const layer = (cls, parent) => { const c = document.createElement('canvas'); c.className = cls; c.setAttribute('aria-hidden', 'true'); parent.prepend(c); return c; };
		const cards = stages.map((st, i) => {
			const area = st.closest('.area'), cv = layer('area__fx', area);
			return { st, area, cv, ctx: cv.getContext('2d'), art: arts[i], pts: [], members: [], X: null, Y: null, w: 0, h: 0, row: 0, drawn: false };
		});

		const point = (rnd, x0, y0, w, h, reach) => ({
			hx: x0 + rnd() * w, hy: y0 + rnd() * h,   // home, and a slow wander around it
			ax: reach * (0.4 + rnd() * 0.6), ay: reach * (0.3 + rnd() * 0.5), wx: 0.05 + rnd() * 0.08, wy: 0.04 + rnd() * 0.08, ph: rnd() * 7, pv: rnd() * 7,
			qx: 0.1 + rnd() * 0.1, qy: 0.09 + rnd() * 0.1, qp: rnd() * 7,   // the slight motion once in a drawing (a few seconds a sway)
			r: 1 + rnd() * 1.8, c: PALETTE[Math.floor(rnd() * PALETTE.length)], a: 0.3 + rnd() * 0.65, tw: rnd() * 7,
		});
		// how far a row should be drawn, from where its centre is on the screen
		const formed = (centre) => { const c = (centre - scrollY) / innerHeight; return sstep(0.97, 0.66, c) * sstep(-0.04, 0.26, c); };
		const sizeKey = () => `${sec.offsetWidth}|${cards.map((cd) => `${cd.area.offsetWidth}x${cd.area.offsetHeight}@${Math.round(place(cd.st).y)}`).join(',')}`;

		let rows = [], small = false, key = '';
		function layout() {
			let seed = 5;
			const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
			small = innerWidth < 700;
			key = sizeKey();
			const groups = [];
			for (const cd of cards) {
				const b = place(cd.st), g = groups[groups.length - 1];
				if (g && Math.abs(g.y - b.y) < 4) g.cards.push(cd); else groups.push({ y: b.y, centre: b.y + b.h / 2, cards: [cd] });
				// the card's canvas, in the card's own coordinates
				cd.w = cd.area.offsetWidth; cd.h = cd.area.offsetHeight;
				cd.cv.width = Math.round(cd.w * dpr); cd.cv.height = Math.round(cd.h * dpr);
				const sx = cd.st.offsetLeft, sy = cd.st.offsetTop, sw = cd.st.offsetWidth, sh = cd.st.offsetHeight;
				const k = Math.min(sw / 16, sh / 10), ox = sx + (sw - 16 * k) / 2, oy = sy + (sh - 10 * k) / 2;
				const cx = sx + sw / 2, cy = sy + sh / 2, amp = clamp(sw * 0.0024, 0.5, 1.3);
				// one point per node, spread through the card; each node takes one of the three nearest
				cd.pts = cd.art.n.map(() => point(rnd, 8, 8, cd.w - 16, cd.h - 16, 26));
				const free = new Set(cd.pts.keys()), of = [];
				const nodes = cd.art.n.map(([x, y, c]) => ({ x: ox + x * k, y: oy + y * k, c: c === 'g' ? GOLD : INK }));
				for (const n of nodes.map((_, j) => j).sort(() => rnd() - 0.5)) {
					const nd = nodes[n], near = [];
					for (const j of free) {
						const d = (cd.pts[j].hx - nd.x) ** 2 + (cd.pts[j].hy - nd.y) ** 2;
						if (near.length < 3 || d < near[near.length - 1][0]) { near.push([d, j]); near.sort((a, z) => a[0] - z[0]); if (near.length > 3) near.pop(); }
					}
					const best = near[Math.floor(rnd() * near.length)][1];
					free.delete(best);
					of[n] = best;
					const p = cd.pts[best], ang = Math.atan2(nd.y - cy, nd.x - cx) + (rnd() - 0.5) * 1.2, burst = sw * (0.12 + rnd() * 0.2);
					Object.assign(p, { node: nd, amp, bx: Math.cos(ang) * burst, by: Math.sin(ang) * burst });
				}
				cd.members = cd.art.m.map(([a, z, c, dash]) => ({ a: of[a], b: of[z], c: c === 'g' ? GOLD : INK, dash: Boolean(dash) }));
				cd.X = new Float32Array(cd.pts.length); cd.Y = new Float32Array(cd.pts.length);
				cd.drawn = false;
			}
			const old = rows;
			rows = groups.map((g, ri) => {
				for (const cd of g.cards) cd.row = ri;
				return { centre: g.centre, k: old[ri]?.k ?? formed(g.centre), burst: 0.3 };
			});
		}

		// near points link up like the network behind the page titles
		function links(ctx, idx, X, Y, weight) {
			const LD = small ? 110 : 150, LD2 = LD * LD;
			ctx.lineWidth = 1.1;
			for (let a = 0; a < idx.length; a++) {
				const i = idx[a];
				for (let b = a + 1; b < idx.length; b++) {
					const j = idx[b], dx = X[j] - X[i], dy = Y[j] - Y[i], d2 = dx * dx + dy * dy;
					if (d2 >= LD2) continue;
					const al = 0.3 * (1 - Math.sqrt(d2) / LD) * weight(i, j);
					if (al < 0.01) continue;
					ctx.strokeStyle = rgba(LINK, al);
					ctx.beginPath(); ctx.moveTo(X[i], Y[i]); ctx.lineTo(X[j], Y[j]); ctx.stroke();
				}
			}
		}
		// a card: its points, loose or gathered into the drawing
		function card(cd, t) {
			const box = cd.area.getBoundingClientRect();
			if (box.bottom < -80 || box.top > innerHeight + 80) {
				if (cd.drawn) { cd.ctx.clearRect(0, 0, cd.cv.width, cd.cv.height); cd.drawn = false; }
				return;
			}
			cd.drawn = true;
			const ctx = cd.ctx, row = rows[cd.row], k = row.k, e = k * k * (3 - 2 * k), bump = 4 * k * (1 - k) * row.burst;
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			ctx.clearRect(0, 0, cd.w, cd.h);
			const { pts, X, Y } = cd;
			for (let i = 0; i < pts.length; i++) {
				const p = pts[i];
				let x = p.hx + p.ax * Math.sin(t * p.wx * TAU + p.ph), y = p.hy + p.ay * Math.sin(t * p.wy * TAU + p.pv);
				if (e > 0.0005) {
					const nx = p.node.x + p.amp * Math.sin(t * p.qx * TAU + p.qp), ny = p.node.y + p.amp * Math.cos(t * p.qy * TAU + p.qp * 1.3);
					x += (nx - x) * e + p.bx * bump;
					y += (ny - y) * e + p.by * bump;
				}
				X[i] = x; Y[i] = y;
			}
			if (e < 0.98) links(ctx, pts.map((_, i) => i), X, Y, () => (1 - e) * (1 - e));
			const ka = sstep(0.55, 1, k);
			if (ka > 0.01) {
				for (const m of cd.members) {
					ctx.strokeStyle = rgba(m.c, ka * (m.c === GOLD ? 0.92 : 0.78));
					ctx.lineWidth = m.c === GOLD ? 1.7 : 1.35;
					ctx.setLineDash(m.dash ? [4, 5] : []);
					ctx.beginPath(); ctx.moveTo(X[m.a], Y[m.a]); ctx.lineTo(X[m.b], Y[m.b]); ctx.stroke();
				}
				ctx.setLineDash([]);
			}
			for (let i = 0; i < pts.length; i++) {
				const p = pts[i], nc = p.node.c;
				const c = e > 0 ? p.c.map((v, q) => v + (nc[q] - v) * e) : p.c;
				ctx.fillStyle = rgba(c, p.a * (0.75 + 0.25 * Math.sin(t * 0.7 + p.tw)) * (1 - e) * 0.85 + e);
				ctx.beginPath(); ctx.arc(X[i], Y[i], p.r + ((nc === GOLD ? 2.6 : 2.1) - p.r) * e, 0, TAU); ctx.fill();
			}
		}

		let raf = 0, last = 0, seen = false, fresh = true;
		function frame(now) {
			raf = 0;
			const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
			last = now;
			const t = now / 1000;
			for (const r of rows) {   // gathers as the row rises into the middle of the screen, bursts as it leaves at the top
				const c = (r.centre - scrollY) / innerHeight;
				r.k = fresh ? formed(r.centre) : r.k + (formed(r.centre) - r.k) * (1 - Math.exp(-dt * 4.5));
				r.burst = 0.3 + 0.7 * sstep(0.55, 0.28, c);   // a wider burst on the way out; it changes smoothly
			}
			fresh = false;
			for (const cd of cards) card(cd, t);
			if (seen) raf = requestAnimationFrame(frame);
			else last = 0;
		}
		const kick = () => { if (!raf && seen) raf = requestAnimationFrame(frame); };
		layout();
		// lay out again only when the cards really moved or changed size (not for every small resize)
		let pending = 0;
		const ro = new ResizeObserver(() => { cancelAnimationFrame(pending); pending = requestAnimationFrame(() => { if (sizeKey() !== key) layout(); }); });
		ro.observe(sec);
		const io = new IntersectionObserver(([en]) => { seen = en.isIntersecting; kick(); }, { rootMargin: '200px 0px' });
		io.observe(sec);
		return () => { cancelAnimationFrame(raf); cancelAnimationFrame(pending); ro.disconnect(); io.disconnect(); bg.remove(); for (const cd of cards) cd.cv.remove(); };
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
	// the particles: behind the hero and behind each page title, the top of the page only
	// (the counts are per 1440 x 900 of area)
	const particleOptions = (kind) => {
		const small = innerWidth < 700;
		const count = kind === 'hero' ? (small ? 55 : 125) : (small ? 36 : 83);
		return {
			fullScreen: { enable: false },
			fpsLimit: small ? 30 : 60,
			detectRetina: true,
			pauseOnBlur: true,
			pauseOnOutsideViewport: true,
			background: { color: { value: 'transparent' } },
			particles: {
				number: { value: count, density: { enable: true, width: 1440, height: 900 } },
				color: { value: ['#ebd99f', '#ddb945', '#cfb991', '#ffffff', '#f7f4ee'] },
				opacity: { value: { min: 0.3, max: 0.95 }, animation: { enable: true, speed: 0.35, sync: false } },
				size: { value: { min: 1, max: 2.8 } },
				links: { enable: true, distance: small ? 120 : 160, color: { value: '#d9c58f' }, opacity: 0.3, width: 1.1 },
				move: { enable: true, speed: 0.45, direction: 'none', random: false, straight: false, outModes: { default: 'out' } },
			},
			interactivity: {
				detectsOn: 'window',
				events: { onHover: { enable: finePointer && !small, mode: 'grab' }, resize: { enable: true } },
				modes: { grab: { distance: 220, links: { opacity: 0.7, color: '#ebd99f' } } },
			},
		};
	};
	function particles() {
		const hosts = $$('main [data-particles]');
		if (!hosts.length || reduced || slow) return null;
		const options = particleOptions;
		let alive = true;
		const made = [];
		// a page title's particles also run behind the controls just below it (the publication filters,
		// the news search and categories); they follow that block's size as topics open and close
		const head = $('main .page-head'), fx = head && $('.page-head__fx', head), ctl = $('main .pubs__bar, main .news-side');
		let ro = null;
		if (fx && ctl) {
			const reach = () => {
				const below = ctl.parentElement.getBoundingClientRect().top + ctl.offsetHeight - head.getBoundingClientRect().bottom;
				fx.style.bottom = below > 0 ? `${-Math.round(below)}px` : '';
			};
			reach();
			ro = new ResizeObserver(reach);
			ro.observe(ctl);
		}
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
		else if (particlesLib) setTimeout(start, 300);
		else idle(start);
		firstLoad = false;
		return () => { alive = false; ro?.disconnect(); made.forEach((c) => c?.destroy()); };
	}

	/* the sticky bars (publication filters; news search and categories on smaller screens) are solid
	   black, so the page never shows through them once they stick under the header. Only while a bar
	   sits in its place, well below the point where it sticks, is it see-through over the title's
	   particles; it turns solid before it sticks, so even a fast scroll never shows the page under it. */
	function stuckBars() {
		const bars = $$('main .pubs__bar, main .news-side');
		if (!bars.length) return null;
		let raf = 0;
		const check = () => {
			raf = 0;
			for (const b of bars) {
				const top = parseFloat(getComputedStyle(b).top);   // not a number when the bar does not stick
				b.classList.toggle('is-free', !Number.isFinite(top) || b.getBoundingClientRect().top > top + 120);
			}
		};
		const soon = () => { raf ||= requestAnimationFrame(check); };
		on(window, 'scroll', check, { passive: true });   // at once, in the same frame as the scroll
		on(window, 'resize', soon);
		check();
		return () => cancelAnimationFrame(raf);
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
				pcard.addEventListener('click', (ev) => { if (ev.target === pcard || ev.target.closest('[data-close]')) shut(); });
				pcard.addEventListener('cancel', (ev) => { ev.preventDefault(); shut(); });   // Escape
				pcard.addEventListener('close', () => {
					pcard.getAnimations({ subtree: true }).forEach((a) => a.cancel());
					pcard.classList.remove('is-closing');
					if (pcard._from) { pcard._from.style.visibility = ''; pcard._from.focus({ preventScroll: true }); }
				});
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
			if (!reduced) grow(b, false);
		});
		// the card grows out of the person's tile: it starts on the tile and opens up to its place while the
		// photo moves from the tile's photo to its own; the words come in once it has room
		const EASE = 'cubic-bezier(.2, .8, .2, 1)';
		function grow(b, back) {
			const from = b.getBoundingClientRect(), to = pcard.getBoundingClientRect();
			const pic = $('.pcard__photo', pcard), p0 = $('.person__photo', b)?.getBoundingClientRect(), p1 = pic.getBoundingClientRect();
			if (!p0 || from.bottom < 0 || from.top > innerHeight || !p1.width) return null;   // the tile is not on screen
			const dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height / 2 - (to.top + to.height / 2);
			const ix = Math.max(0, (to.width - from.width) / 2), iy = Math.max(0, (to.height - from.height) / 2);
			const way = (k) => (back ? [...k].reverse() : k);
			const time = back ? 380 : 560;
			b.style.visibility = 'hidden';
			const runs = [
				pcard.animate(way([{ transform: `translate(${dx}px, ${dy}px)`, clipPath: `inset(${iy}px ${ix}px round 20px)` }, { transform: 'none', clipPath: 'inset(0px 0px round 30px)' }]), { duration: time, easing: EASE, fill: 'both' }),
				pic.animate(way([{ transform: `translate(${p0.left - p1.left - dx}px, ${p0.top - p1.top - dy}px) scale(${p0.width / p1.width}, ${p0.height / p1.height})` }, { transform: 'none' }]), { duration: time, easing: EASE, fill: 'both' }),
				...$$('.pcard__body, .pcard__close', pcard).map((el) => el.animate(way([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }]), back ? { duration: 160, easing: 'ease-in', fill: 'both' } : { duration: 380, delay: 170, easing: EASE, fill: 'both' })),
			];
			if (!back) Promise.all(runs.map((a) => a.finished)).then(() => runs.forEach((a) => a.cancel())).catch(() => {});
			return runs;
		}
		function shut() {
			if (!pcard?.open || pcard.classList.contains('is-closing')) return;
			pcard.getAnimations({ subtree: true }).forEach((a) => a.cancel());
			const runs = reduced ? null : pcard._from && grow(pcard._from, true);
			if (!runs) { pcard.close(); return; }
			pcard.classList.add('is-closing');
			Promise.all(runs.map((a) => a.finished)).then(() => pcard.close()).catch(() => {});
		}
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
		for (const el of $$('[data-reveal].pending:not(.is-in)')) { const r = el.getBoundingClientRect(); if (r.top < innerHeight * 0.96 && r.bottom > 0) showNow(el); }
	}

	// two groups: the filters first (they set the page's length), then what depends on the scroll position
	const layoutFeatures = [tabsInView, pubs, people, news, photos];
	const scrollFeatures = [reveal, slideshow, statement, seismo, researchArt, newsRow, stuckBars, particles];
	let cleanups = [];
	const run = (list) => list.map((f) => { try { return f(); } catch (err) { console.error(err); return null; } }).filter(Boolean);
	function mount(part = 'all') {
		if (part !== 'scroll') { life = new AbortController(); cleanups = run(layoutFeatures); }
		if (part !== 'layout') cleanups.push(...run(scrollFeatures));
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
			const a = set[at], img = $('img', box), thumb = $('img', a);
			// the large photo opens from its thumbnail, already loaded, and sharpens when it arrives
			img.removeAttribute('src');
			img.removeAttribute('srcset');
			const w = thumb?.getAttribute('width'), h = thumb?.getAttribute('height');
			if (w && h) { img.width = +w; img.height = +h; } else { img.removeAttribute('width'); img.removeAttribute('height'); }
			img.style.backgroundImage = thumb?.currentSrc ? `url("${thumb.currentSrc}")` : '';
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
	let depth = history.state?.at ?? 0;   // how far into this tab's history we are, to tell back from forward
	const arrive = (main, cls) => {
		main.classList.add(cls);
		const end = () => main.classList.remove(cls);
		main.addEventListener('animationend', end, { once: true });
		setTimeout(end, 400);
	};
	// A page change: the header stays and only the page below it moves (see "page changes" in site.css).
	// The page is fetched first, so a slow network never leaves an empty screen. Back and Forward put the
	// new page in at once (on a phone a swipe back has already moved the page) and let it settle.
	async function go(u, { push, scroll = 0, back = false, pop = false }) {
		const ticket = ++navigating;
		clearTimeout(saving);
		setMenu(false, false);
		closeLightbox();
		if (pcard?.open) pcard.close();
		let html;
		try { html = await get(u); } catch { location.href = u.href; return; }
		if (ticket !== navigating) return;
		const doc = new DOMParser().parseFromString(html, 'text/html');
		const next = { header: doc.querySelector('header.site-header'), main: doc.querySelector('main'), footer: doc.querySelector('footer.site-footer') };
		if (!next.main || !next.header) { location.href = u.href; return; }
		const old = $('main');
		if (!pop && !reduced && old) {
			old.classList.add('is-leaving');
			await wait(110);
			if (ticket !== navigating) { old.classList.remove('is-leaving'); return; }
		}
		if (push) {
			history.replaceState({ ...(history.state ?? {}), scroll: scrollY, at: depth }, '');
			history.pushState({ scroll: 0, at: ++depth }, '', u.href);
		}
		swapping = true;
		unmount();
		document.title = doc.title;
		root.dataset.page = doc.documentElement.dataset.page ?? '';
		const d = doc.querySelector('meta[name="description"]'), m = $('meta[name="description"]');
		if (d && m) m.setAttribute('content', d.getAttribute('content'));
		const icon = doc.querySelector('link[rel="icon"]'), here = $('link[rel="icon"]');
		if (icon && here) here.href = new URL(icon.getAttribute('href'), u).href;
		syncHeader(next.header);
		next.main.classList.add('is-swapped');   // its own entrance animations are for a first visit only
		old?.replaceWith(document.adoptNode(next.main));
		for (const v of $$('video, audio', next.main)) v.load();   // media parsed off-screen failed to load; try again here
		if (next.footer) $('footer.site-footer')?.replaceWith(document.adoptNode(next.footer));
		shown = keyOf(u);
		shownSearch = u.search;
		mount('layout');   // the filters restore themselves first, so the page has its real length
		const target = u.hash.length > 1 ? document.getElementById(decodeURIComponent(u.hash.slice(1))) : null;
		root.style.scrollBehavior = 'auto';   // no smooth scrolling here, also where 'instant' is not known
		void getComputedStyle(root).scrollBehavior;
		if (target) target.scrollIntoView({ block: 'start', behavior: 'instant' });
		else scrollTo({ top: scroll, behavior: 'instant' });
		root.style.scrollBehavior = '';
		$('[data-header]')?.classList.toggle('is-scrolled', scrollY > 8);
		lastY = scrollY;
		travel = 0;
		// photos on the first screen load at once rather than when the browser gets round to them
		for (const im of $$('img[loading="lazy"]', next.main)) { const r = im.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) im.loading = 'eager'; }
		mount('scroll');   // what depends on the scroll position starts from the right place
		settle();
		swapping = false;
		if (!reduced) arrive(next.main, !pop ? 'is-arriving' : back ? 'is-back' : 'is-forward');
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
			// a link to the page already shown just goes back to its top
			if (keyOf(u) === shown && u.search === shownSearch) { scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' }); return; }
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
			const at = e.state?.at ?? 0, back = at < depth;
			depth = at;
			go(u, { push: false, scroll: e.state?.scroll ?? 0, back, pop: true });
		});
		// fetch a page as soon as the pointer or the keyboard rests on its link
		let hoverTimer = 0;
		const warm = (e) => {
			const a = e.target.closest?.('a[href]');
			if (!a || a.hasAttribute('data-lightbox')) return;
			const u = new URL(a.href, location.href);
			if (!isPage(u) || keyOf(u) === keyOf(new URL(location.href))) return;
			clearTimeout(hoverTimer);
			// a finger that starts scrolling over a link does not fetch its page
			hoverTimer = setTimeout(() => get(u).catch(() => {}), e.type === 'focusin' ? 0 : e.pointerType === 'mouse' ? 60 : 140);
		};
		document.addEventListener('pointerover', warm, { passive: true });
		document.addEventListener('focusin', warm);
		document.addEventListener('touchmove', () => clearTimeout(hoverTimer), { passive: true });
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
