/* IISL website behaviour. Everything here adds to pages that already work without it.
   The only library is tsParticles (assets/vendor), loaded after the page is idle. */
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

	/* ---------- menu on small screens ---------- */
	const toggle = $('.nav-toggle');
	const behind = () => [$('main'), $('.site-footer'), $('.skip')].filter(Boolean);
	const setMenu = (open) => {
		if (open === root.classList.contains('nav-open')) return;
		root.classList.toggle('nav-open', open);
		if (open) { $('[data-header]')?.classList.remove('is-away'); root.classList.remove('header-away'); }
		toggle?.setAttribute('aria-expanded', String(open));
		const t = $('.nav-toggle__text', toggle ?? document);
		if (t) t.textContent = open ? 'Close' : 'Menu';
		behind().forEach((el) => { el.inert = open; });
		if (open) $('.site-nav a')?.focus({ preventScroll: true });
		else toggle?.focus({ preventScroll: true });
	};
	if (toggle) {
		toggle.addEventListener('click', () => setMenu(!root.classList.contains('nav-open')));
		addEventListener('keydown', (e) => {
			if (!root.classList.contains('nav-open')) return;
			if (e.key === 'Escape') setMenu(false);
			if (e.key === 'Tab') {   // keep the keyboard inside the open menu
				const items = [$('.brand'), toggle, ...$$('.site-nav a')].filter(Boolean);
				const i = items.indexOf(document.activeElement);
				const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i === items.length - 1 ? 0 : i + 1);
				e.preventDefault(); items[next].focus();
			}
		});
		$$('.site-nav a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
		matchMedia('(min-width: 901px)').addEventListener('change', (m) => { if (m.matches) setMenu(false); });
	}

	/* ---------- header: solid once the page scrolls; steps aside while reading down ---------- */
	const header = $('[data-header]');
	const progress = $('.progress');
	const progressByScript = progress && !CSS.supports('animation-timeline: scroll()');
	let lastY = scrollY, queued = false;
	const onScrollFrame = () => {
		queued = false;
		const y = scrollY;
		if (header) {
			header.classList.toggle('is-scrolled', y > 8);
			if (Math.abs(y - lastY) > 6) {
				const away = y > 320 && y > lastY && !root.classList.contains('nav-open') && !header.contains(document.activeElement);
				header.classList.toggle('is-away', away);
				root.classList.toggle('header-away', away);
				lastY = y;
			}
		}
		if (progressByScript) {
			const max = document.documentElement.scrollHeight - innerHeight;
			progress.style.setProperty('--scroll', max > 0 ? (y / max).toFixed(4) : '0');
		}
		lightUp();
	};
	addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(onScrollFrame); } }, { passive: true });
	header?.addEventListener('focusin', () => { header.classList.remove('is-away'); root.classList.remove('header-away'); });

	/* ---------- things fade in as they come into view ---------- */
	// Only what starts below the fold waits; what is on screen at load is shown at once.
	const reveals = $$('[data-reveal]');
	if (reveals.length && !reduced && 'IntersectionObserver' in window) {
		const io = new IntersectionObserver((entries) => {
			for (const en of entries) if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
		}, { rootMargin: '0px 0px -4% 0px', threshold: 0 });
		const fold = innerHeight * 0.95;
		const below = reveals.filter((el) => el.getBoundingClientRect().top > fold);
		below.forEach((el) => { el.classList.add('pending'); io.observe(el); });
		// Jumping to a part of the page: show what lands on screen at once, without the fade.
		const showAt = (target) => {
			if (!target) return;
			const top = target.getBoundingClientRect().top + scrollY;
			for (const el of $$('[data-reveal].pending:not(.is-in)')) {
				const y = el.getBoundingClientRect().top + scrollY;
				if (y > top - innerHeight * 0.5 && y < top + innerHeight * 1.3) { el.classList.remove('pending'); io.unobserve(el); }
			}
		};
		const fromHash = () => { try { showAt(location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)))); } catch { /* not an id */ } };
		document.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'); if (a && a.hash.length > 1) showAt(document.getElementById(decodeURIComponent(a.hash.slice(1)))); });
		addEventListener('hashchange', fromHash);
		fromHash();
	}

	/* ---------- hero: the lab's photographs ----------
	   Each photo is shown whole, on the black page. The ring around the current circle fills
	   while the photo is shown; when it is full the next photo comes in. The ring waits while the pointer
	   or keyboard is on the photos, while the tab is hidden, and when the pause button is pressed. */
	function slideshow(media) {
		const dots = $$('.dot', media), btn = $('[data-slides-pause]', media), cap = $('[data-caption]', media);
		const SIZES = '(min-width: 1300px) 1000px, 92vw';
		const stage = $('.hero__media', media);
		// the caption and the circles line up with the edges of the photo on show
		const fit = () => { const f = $$('.slide__frame', stage).at(-1); if (f) media.style.setProperty("--pw", `${f.offsetWidth}px`); };
		fit();
		addEventListener('resize', fit);
		let index = 0, busy = false, wanted = null, paused = false, hover = false, focus = false;
		const sync = () => media.classList.toggle('is-held', paused || hover || focus || document.hidden);
		const image = (d, cls, alt) => {
			const im = new Image();
			im.className = cls; im.alt = alt; im.sizes = SIZES; im.decoding = 'async';
			if (d.dataset.srcset) im.srcset = d.dataset.srcset;
			im.src = d.dataset.photo;
			return im;
		};
		const go = (i) => {
			i = (i + dots.length) % dots.length;
			if (busy) { wanted = i; return; }
			if (i === index) return;
			busy = true; index = i;
			const d = dots[i];
			const fig = document.createElement('figure');
			fig.className = 'slide slide--in';
			const frame = document.createElement('span');
			frame.className = 'slide__frame';
			frame.style.setProperty('--ar', d.dataset.ar || '1.7778');
			const fg = image(d, 'slide__img', d.dataset.alt);
			frame.append(fg);
			fig.append(frame);
			const show = () => {
				const old = $$('.slide', stage);
				old.at(-1).after(fig);
				dots.forEach((x) => { if (x === d) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); });
				if (document.activeElement?.classList.contains('dot') && media.contains(document.activeElement) && wanted === null) d.focus({ preventScroll: true });
				cap.classList.add('is-changing');
				setTimeout(() => { cap.textContent = d.dataset.caption; cap.classList.remove('is-changing'); }, reduced ? 0 : 320);
				fit();
				requestAnimationFrame(() => requestAnimationFrame(() => fig.classList.add('is-in')));
				setTimeout(() => {
					old.forEach((o) => o.remove());
					fig.classList.remove('slide--in', 'is-in');
					busy = false;
					if (wanted !== null) { const w = wanted; wanted = null; go(w); return; }
					idle(() => image(dots[(index + 1) % dots.length], '', ''));   // fetch the next photo early
				}, reduced ? 0 : 1150);
			};
			fg.decode().then(show, show);
		};
		media.addEventListener('animationend', (e) => { if (e.animationName === 'slide-progress') go(index + 1); });
		media.addEventListener('click', (e) => { const d = e.target.closest('.dot'); if (d) go(dots.indexOf(d)); });
		media.addEventListener('keydown', (e) => {
			if (!e.target.closest('.hero__dots')) return;
			if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
				e.preventDefault();
				go((wanted ?? index) + (e.key === 'ArrowRight' ? 1 : -1));
				dots[wanted ?? index]?.focus();
			}
		});
		// swipe on touch screens
		let sx = null, sy = 0;
		stage.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') { sx = e.clientX; sy = e.clientY; } });
		stage.addEventListener('pointerup', (e) => {
			if (sx === null) return;
			const dx = e.clientX - sx, dy = e.clientY - sy;
			sx = null;
			if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) go(index + (dx < 0 ? 1 : -1));
		});
		btn?.addEventListener('click', () => {
			paused = !paused;
			btn.setAttribute('aria-pressed', String(paused));
			btn.setAttribute('aria-label', `${paused ? 'Play' : 'Pause'} the slideshow`);
			sync();
		});
		if (reduced) { if (btn) btn.hidden = true; return; }
		media.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hover = true; sync(); } });
		media.addEventListener('pointerleave', () => { hover = false; sync(); });
		media.addEventListener('focusin', () => { focus = true; sync(); });
		media.addEventListener('focusout', (e) => { if (!media.contains(e.relatedTarget)) { focus = false; sync(); } });
		document.addEventListener('visibilitychange', sync);
		idle(() => image(dots[1] ?? dots[0], '', ''));
	}
	const slides = $('[data-slides]');
	if (slides) slideshow(slides);

	/* ---------- the statement lights up as it is read (follows the scroll, both ways) ---------- */
	const statement = $('[data-moment="words"]');
	let lightUp = () => {};
	if (statement && !reduced && CSS.supports('color', 'color-mix(in srgb, red 50%, blue)')) {
		statement.classList.add('lit');
		lightUp = () => {
			const r = statement.getBoundingClientRect();
			statement.style.setProperty('--p', clamp((innerHeight * 0.88 - r.top) / (r.height * 0.6), 0, 1).toFixed(3));
		};
		addEventListener('resize', lightUp);
		lightUp();
	}

	/* ---------- particles: a slow network of points behind the page title ----------
	   tsParticles (MIT licence) is loaded only after the page has finished loading, only where it is
	   wanted, and never for visitors who ask for less motion or to save data. */
	function particles() {
		const hosts = $$('[data-particles]');
		const me = $('script[src*="assets/site/site.js"]');
		if (!hosts.length || !me || reduced || navigator.connection?.saveData) return;
		const small = innerWidth < 700;
		const options = (kind) => ({
			fullScreen: { enable: false },
			fpsLimit: small ? 30 : 60,
			detectRetina: true,
			pauseOnBlur: true,
			pauseOnOutsideViewport: true,
			background: { color: { value: 'transparent' } },
			particles: {
				number: { value: kind === 'hero' ? (small ? 26 : 64) : (small ? 16 : 40), density: { enable: true, width: 1440, height: 900 } },
				color: { value: ['#ebd99f', '#ddb945', '#cfb991', '#f7f4ee', '#5fc4b1'] },
				opacity: { value: { min: 0.15, max: 0.7 }, animation: { enable: true, speed: 0.3, sync: false } },
				size: { value: { min: 0.8, max: 2.2 } },
				links: { enable: true, distance: small ? 110 : 150, color: { value: '#cfb991' }, opacity: 0.12, width: 1 },
				move: { enable: true, speed: 0.32, direction: 'none', random: false, straight: false, outModes: { default: 'out' } },
			},
			interactivity: {
				detectsOn: 'window',
				events: { onHover: { enable: finePointer, mode: 'grab' }, resize: { enable: true } },
				modes: { grab: { distance: 200, links: { opacity: 0.42, color: '#ebd99f' } } },
			},
		});
		const start = () => {
			const s = document.createElement('script');
			s.src = me.src.replace(/assets\/site\/site\.js.*$/, 'assets/vendor/tsparticles-3.9.1/tsparticles.bundle.min.js');
			s.async = true;
			s.onload = async () => {
				const w = window;
				if (!w.tsParticles || !w.loadBasic) return;
				try {
					await w.loadBasic(w.tsParticles);
					await w.loadParticlesLinksInteraction?.(w.tsParticles);
					await w.loadExternalGrabInteraction?.(w.tsParticles);
					for (const [i, el] of hosts.entries()) {
						el.id ||= `particles-${i}`;
						await w.tsParticles.load({ id: el.id, element: el, options: options(el.dataset.particles) });
						requestAnimationFrame(() => el.classList.add('is-on'));
					}
				} catch { /* the page is complete without them */ }
			};
			document.head.append(s);
		};
		if (document.readyState === 'complete') idle(start);
		else addEventListener('load', () => idle(start), { once: true });
	}
	particles();

	/* ---------- publications: filter the list as you type ---------- */
	const filter = $('[data-filter]');
	if (filter) {
		const rows = $$('[data-filter-list] .pub').map((el) => ({ el, text: el.textContent.toLowerCase(), group: el.closest('[data-group]') }));
		rows.forEach((r) => { r.text += ` ${r.group.querySelector('h2').textContent.toLowerCase()}`; });
		const groups = $$('[data-group]');
		const count = $('[data-filter-count]'), empty = $('[data-filter-empty]');
		let timer = 0;
		const run = () => {
			const words = filter.value.toLowerCase().split(/\s+/).filter(Boolean);
			let shown = 0;
			for (const r of rows) {
				const ok = words.every((w) => r.text.includes(w));
				r.el.hidden = !ok;
				if (ok) shown++;
			}
			for (const g of groups) { g.hidden = !g.querySelector('.pub:not([hidden])'); g.classList.remove('pending'); }
			const pubs = $('.pubs');
			if (pubs && pubs.getBoundingClientRect().top < 0) pubs.scrollIntoView({ block: 'start' });
			count.textContent = words.length ? `${shown} of ${rows.length}` : '';
			$('.pubs')?.classList.toggle('is-filtering', words.length > 0);
			empty.hidden = shown > 0;
		};
		filter.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 90); });
	}

	/* ---------- news photos open large; arrows move between the photos of one item ---------- */
	if (window.HTMLDialogElement) {
		let box = null, set = [], at = 0;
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
			box.setAttribute('aria-label', 'Photo');
			box.innerHTML = '<img alt="" /><p class="lightbox__caption"></p><div class="lightbox__bar"><button type="button" data-step="-1" aria-label="Previous photo">&larr;</button><span class="lightbox__count"></span><button type="button" data-step="1" aria-label="Next photo">&rarr;</button><a class="lightbox__full" target="_blank" rel="noopener">Full size</a><button type="button" data-close>Close</button></div>';
			box.addEventListener('click', (ev) => {
				if (ev.target === box || ev.target.closest('[data-close]')) box.close();
				const step = ev.target.closest('[data-step]');
				if (step) { at = (at + Number(step.dataset.step) + set.length) % set.length; show(); }
			});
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
			const group = a.closest('.news-item__photos') ?? a.parentElement;
			set = $$('a[data-lightbox]', group);
			at = Math.max(0, set.indexOf(a));
			show();
			box.showModal();
			$('[data-close]', box)?.focus();
		});
	}
})();
