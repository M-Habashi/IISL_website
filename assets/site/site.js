/* IISL website behaviour. No libraries. Everything here adds to pages that already work without it. */
(() => {
	'use strict';
	const root = document.documentElement;
	const $ = (s, c = document) => c.querySelector(s);
	const $$ = (s, c = document) => [...c.querySelectorAll(s)];
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
	const design = () => root.getAttribute('data-design');

	/* ---------- menu on small screens ---------- */
	const toggle = $('.nav-toggle');
	if (toggle) {
		const set = (open) => {
			root.classList.toggle('nav-open', open);
			toggle.setAttribute('aria-expanded', String(open));
			toggle.textContent = open ? 'Close' : 'Menu';
		};
		toggle.addEventListener('click', () => set(!root.classList.contains('nav-open')));
		addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
		$$('.site-nav a').forEach((a) => a.addEventListener('click', () => set(false)));
	}

	/* a round pause/play button: returns a function that says whether it is paused */
	function pauseControl(btn, label) {
		let paused = false;
		btn?.addEventListener('click', () => {
			paused = !paused;
			btn.setAttribute('aria-pressed', String(paused));
			btn.setAttribute('aria-label', `${paused ? 'Play' : 'Pause'} the ${label}`);
		});
		return () => paused;
	}

	/* ---------- hero, design "Signal": a quiet seismograph trace ----------
	   A single-storey structure (one mass on a spring with a little damping) rides on ground that
	   trembles faintly. Moving the pointer adds a little motion to the ground. The pen draws the response. */
	function seismograph(canvas) {
		const ctx = canvas.getContext('2d');
		const btn = $('[data-pause]');
		const isPaused = pauseControl(btn, 'animation');
		const STEP = 3, SPEED = 52, DT = 1 / 120;      // px per sample, px per second, simulation step
		const W1 = 2 * Math.PI * 0.9, W2 = 2 * Math.PI * 2.7, Z = 0.05;
		let w = 0, h = 0, buf = new Float32Array(0), raf = 0, last = 0, acc = 0, sample = 0;
		let t = 0, x1 = 0, v1 = 0, x2 = 0, v2 = 0, kick = 0, on = false, seen = true, px = null, py = null;

		const ground = () => {
			const tremor = 0.34 * Math.sin(t * 1.9) + 0.24 * Math.sin(t * 4.7 + 1) + 0.2 * Math.sin(t * 9.3 + 2);
			const swell = 1.1 * Math.sin(t * 5.4) * Math.max(0, Math.sin(t * 0.21)) ** 6;   // a slow, occasional rise
			const shake = kick * Math.sin(t * 7.3);
			kick *= 0.988;
			return tremor + swell + shake;
		};
		const step = () => {
			const a = ground();
			v1 += (-2 * Z * W1 * v1 - W1 * W1 * x1 - a) * DT; x1 += v1 * DT;
			v2 += (-2 * Z * W2 * v2 - W2 * W2 * x2 - a) * DT; x2 += v2 * DT;
			t += DT; sample += DT;
			if (sample >= STEP / SPEED) {
				sample -= STEP / SPEED;
				buf.copyWithin(0, 1);
				buf[buf.length - 1] = x1 * 2.2 + x2 * 7;
			}
		};
		const draw = () => {
			const mid = h * 0.52, amp = h * 0.44, css = getComputedStyle(root);
			ctx.clearRect(0, 0, w, h);
			ctx.lineWidth = 1;
			ctx.strokeStyle = css.getPropertyValue('--line').trim() || 'rgba(255,255,255,.12)';
			ctx.beginPath(); ctx.moveTo(0, mid); ctx.lineTo(w, mid); ctx.stroke();
			ctx.strokeStyle = css.getPropertyValue('--accent').trim() || '#cfb991';
			ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
			ctx.beginPath();
			for (let i = 0; i < buf.length; i++) {
				const y = mid - Math.tanh(buf[i]) * amp;
				if (i) ctx.lineTo(i * STEP, y); else ctx.moveTo(0, y);
			}
			ctx.stroke();
		};
		const resize = () => {
			const r = canvas.getBoundingClientRect();
			if (!r.width) return;
			const dpr = Math.min(devicePixelRatio || 1, 1.5);
			w = Math.round(r.width); h = Math.round(r.height);
			canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			const n = Math.ceil(w / STEP) + 1;
			if (buf.length !== n) {
				// fill the strip with a recorded past, so the trace is whole from the first frame
				buf = new Float32Array(n);
				t = 0; x1 = v1 = x2 = v2 = 0; sample = 0;
				for (let i = Math.round((n * STEP / SPEED) / DT); i > 0; i--) step();
			}
			draw();
		};
		const frame = (now) => {
			raf = requestAnimationFrame(frame);
			const dt = Math.min((now - last) / 1000, 0.1); last = now;
			if (isPaused()) return;
			acc += dt;
			while (acc >= DT) { step(); acc -= DT; }
			if (seen) draw();
		};
		const move = (e) => {
			if (px !== null) kick = Math.min(kick + Math.hypot(e.clientX - px, e.clientY - py) * 0.01, 4.5);
			px = e.clientX; py = e.clientY;
		};
		const io = new IntersectionObserver(([en]) => { seen = en.isIntersecting; });
		return {
			start() {
				if (on) return; on = true;
				resize();
				addEventListener('resize', resize);
				if (reduced) { if (btn) btn.hidden = true; return; }
				io.observe(canvas);
				addEventListener('pointermove', move, { passive: true });
				last = performance.now(); raf = requestAnimationFrame(frame);
			},
			stop() {
				if (!on) return; on = false;
				cancelAnimationFrame(raf); io.disconnect();
				removeEventListener('resize', resize); removeEventListener('pointermove', move);
			},
		};
	}

	/* ---------- hero, design "Test frame": a four-storey frame on a shake table ----------
	   A shear building: four floors joined by springs and dampers. Moving the pointer across the
	   panel moves the table a little; the floors follow as the equations of motion say, then settle. */
	function shakeTable(el) {
		const floors = $$('[data-floor]', el), table = $('[data-table]', el), brace = $('[data-damper-line]', el);
		const cols = Object.fromEntries($$('[data-col]', el).map((c) => [c.dataset.col, c]));
		const N = 4, K = 300, C0 = 2.4, CD = 26, DT = 1 / 240;
		const u = new Float64Array(N), v = new Float64Array(N), a = new Float64Array(N);
		let xg = 0, vg = 0, target = 0, raf = 0, last = 0, acc = 0, on = false, timers = [];

		const step = () => {
			const ag = 64 * (target - xg) - 16 * vg;     // the table follows the pointer slowly, without jerks
			vg += ag * DT; xg += vg * DT;
			for (let i = 0; i < N; i++) {
				const ub = i ? u[i - 1] : 0, vb = i ? v[i - 1] : 0, c = C0 + (i === 0 ? CD : 0);
				let f = -K * (u[i] - ub) - c * (v[i] - vb);
				if (i < N - 1) f += K * (u[i + 1] - u[i]) + C0 * (v[i + 1] - v[i]);
				a[i] = f - ag;
			}
			for (let i = 0; i < N; i++) { v[i] += a[i] * DT; u[i] += v[i] * DT; }
		};
		const draw = () => {
			const xs = [xg, ...Array.from(u, (d) => xg + clamp(d, -60, 60))];
			table.setAttribute('transform', `translate(${xs[0].toFixed(2)})`);
			floors.forEach((f, i) => f.setAttribute('transform', `translate(${xs[i + 1].toFixed(2)})`));
			for (let i = 0; i < N; i++) {
				for (const [side, x] of [['l', 112], ['r', 248]]) {
					cols[i + side].setAttribute('x1', (x + xs[i]).toFixed(2));
					cols[i + side].setAttribute('x2', (x + xs[i + 1]).toFixed(2));
				}
			}
			brace.setAttribute('x1', (112 + xs[0]).toFixed(2));
			brace.setAttribute('x2', (248 + xs[1]).toFixed(2));
		};
		const moving = () => {
			let e = Math.abs(target - xg) + Math.abs(vg) * 0.02;
			for (let i = 0; i < N; i++) e += Math.abs(u[i]) + Math.abs(v[i]) * 0.05;
			return e > 0.02;
		};
		const frame = (now) => {
			const dt = Math.min((now - last) / 1000, 0.05); last = now;
			acc += dt;
			while (acc >= DT) { step(); acc -= DT; }
			draw();
			raf = moving() ? requestAnimationFrame(frame) : 0;   // rest once everything has settled
		};
		const wake = () => { if (!raf && on) { last = performance.now(); acc = 0; raf = requestAnimationFrame(frame); } };
		const move = (e) => {
			const r = el.getBoundingClientRect();
			target = clamp((e.clientX - r.left) / r.width - 0.5, -0.5, 0.5) * 36;
			wake();
		};
		const leave = () => { target = 0; wake(); };
		return {
			start() {
				if (on) return; on = true;
				draw();
				if (reduced) return;
				el.addEventListener('pointermove', move);
				el.addEventListener('pointerleave', leave);
				// one small push on load, so the frame shows that it moves
				timers = [[500, 9], [900, -5], [1300, 0]].map(([ms, x]) => setTimeout(() => { target = x; wake(); }, ms));
			},
			stop() {
				if (!on) return; on = false;
				cancelAnimationFrame(raf); raf = 0; timers.forEach(clearTimeout);
				el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave);
			},
		};
	}

	/* ---------- hero, design "Field": a slow slideshow of the lab's photographs ----------
	   Changes by itself every few seconds; the circles jump to a photo; it waits while the pointer or
	   the keyboard is on it, while the tab is hidden, and when the pause button is pressed. */
	function slideshow(media) {
		const dots = $$('.dot', media), btn = $('[data-slides-pause]', media);
		const isPaused = pauseControl(btn, 'slideshow');
		const EVERY = 6500, FADE = 950;
		let index = 0, timer = 0, held = false, busy = false, on = false;

		const go = (i) => {
			if (i === index || busy) return;
			busy = true; index = i;
			const d = dots[i];
			dots.forEach((x) => x.setAttribute('aria-pressed', String(x === d)));
			const next = new Image();
			next.className = 'hero__photo hero__photo--in';
			next.alt = d.dataset.alt; next.sizes = 'min(100vw, 1200px)';
			if (d.dataset.srcset) next.srcset = d.dataset.srcset;
			next.src = d.dataset.photo;
			const show = () => {
				const old = $$('.hero__photo', media);
				media.prepend(next);
				old.forEach((o) => media.prepend(o));           // the new photo sits above the old one
				requestAnimationFrame(() => requestAnimationFrame(() => next.classList.add('is-in')));
				setTimeout(() => {
					old.forEach((o) => o.remove());
					next.classList.remove('hero__photo--in', 'is-in'); next.style.animation = 'none';
					busy = false;
				}, reduced ? 0 : FADE);
			};
			next.decode().then(show, show);
		};
		const tick = () => { if (!held && !isPaused() && !document.hidden) go((index + 1) % dots.length); };
		const pick = (e) => { const d = e.target.closest('.dot'); if (d) go(dots.indexOf(d)); };
		const hold = () => { held = true; };
		const release = () => { held = false; };
		return {
			start() {
				if (on) return; on = true;
				media.addEventListener('click', pick);
				if (reduced) { if (btn) btn.hidden = true; return; }
				media.addEventListener('pointerenter', hold); media.addEventListener('pointerleave', release);
				media.addEventListener('focusin', hold); media.addEventListener('focusout', release);
				timer = setInterval(tick, EVERY);
			},
			stop() {
				if (!on) return; on = false;
				clearInterval(timer);
				media.removeEventListener('click', pick);
				media.removeEventListener('pointerenter', hold); media.removeEventListener('pointerleave', release);
				media.removeEventListener('focusin', hold); media.removeEventListener('focusout', release);
			},
		};
	}

	const heroes = {};
	const canvas = $('[data-seismo]'), rig = $('[data-rig]'), media = $('.hero__media');
	if (canvas) heroes.a = seismograph(canvas);
	if (rig) heroes.b = shakeTable(rig);
	if (media) heroes.c = slideshow(media);
	const activate = () => {
		for (const [id, h] of Object.entries(heroes)) if (id !== design()) h.stop();
		heroes[design()]?.start();
	};
	activate();

	/* ---------- the statement lights up as it is read (follows the scroll, both ways) ---------- */
	const statement = $('[data-moment="words"]');
	let lightUp = () => {};
	if (statement && !reduced && CSS.supports('color', 'color-mix(in srgb, red 50%, blue)')) {
		statement.classList.add('lit');
		let queued = false;
		lightUp = () => {
			queued = false;
			const r = statement.getBoundingClientRect();
			statement.style.setProperty('--p', clamp((innerHeight * 0.82 - r.top) / (r.height * 0.72), 0, 1).toFixed(3));
		};
		addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(lightUp); } }, { passive: true });
		addEventListener('resize', lightUp);
		lightUp();
	}

	/* ---------- design switcher (preview only) ---------- */
	const switcher = $('.switcher');
	if (switcher) {
		const sync = () => $$('button', switcher).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setDesign === design())));
		sync();
		switcher.addEventListener('click', (e) => {
			const b = e.target.closest('[data-set-design]');
			const old = $('#design-css');
			if (!b || !old || b.dataset.setDesign === design()) return;
			const id = b.dataset.setDesign;
			const link = old.cloneNode();
			link.href = old.href.replace(/design-\w+\.css/, `design-${id}.css`);
			link.onload = () => {
				root.setAttribute('data-design', id);
				old.remove();
				sync(); activate(); lightUp();
			};
			old.after(link);
			try { localStorage.setItem('iisl-design', id); } catch { /* private mode */ }
			const u = new URL(location.href);
			if (u.searchParams.has('design')) { u.searchParams.set('design', id); history.replaceState(null, '', u); }
		});
	}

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
			for (const g of groups) g.hidden = !g.querySelector('.pub:not([hidden])');
			count.textContent = words.length ? `${shown} of ${rows.length}` : '';
			empty.hidden = shown > 0;
		};
		filter.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 90); });
	}

	/* ---------- news photos open large ---------- */
	if (window.HTMLDialogElement) {
		document.addEventListener('click', (e) => {
			const a = e.target.closest('a[data-lightbox]');
			if (!a) return;
			e.preventDefault();
			let box = $('.lightbox');
			if (!box) {
				box = document.createElement('dialog');
				box.className = 'lightbox';
				box.innerHTML = '<img alt="" /><form method="dialog"><button>Close</button></form>';
				box.addEventListener('click', (ev) => { if (ev.target === box) box.close(); });
				document.body.append(box);
			}
			const img = $('img', box);
			img.src = a.href;
			img.alt = $('img', a)?.alt ?? '';
			box.showModal();
		});
	}
})();
