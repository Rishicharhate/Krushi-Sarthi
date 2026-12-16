/* The page. Scrolling turns the wheel; each stop answers one question. */
(() => {
  'use strict';
  const doc = document.documentElement, $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { sin, cos, abs, min, max, floor, round, PI, atan, atan2, tan, exp } = Math;
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, part = (p, a, b) => clamp((p - a) / (b - a)), soft = t => t * t * (3 - 2 * t);

  /* ---------- small things that need no 3D ---------- */
  const nav = $('#nav'), menu = $('.menu');
  const open = v => { nav.classList.toggle('open', v); menu.setAttribute('aria-expanded', v); };
  menu.addEventListener('click', () => open(!nav.classList.contains('open')));
  nav.addEventListener('click', () => open(false));
  addEventListener('keydown', e => { if (e.key === 'Escape') { open(false); } });

  const video = $('.screen video'), screenBox = $('.screen');
  const roll = () => { video.controls = true; screenBox.classList.add('on'); video.play().catch(() => {}); };
  $('.start').addEventListener('click', () => { roll(); video.focus(); });
  $('.play').addEventListener('click', e => { e.preventDefault(); screenBox.scrollIntoView({ block: 'center', behavior: still ? 'instant' : 'smooth' }); roll(); video.focus({ preventScroll: true }); });
  video.addEventListener('ended', () => { screenBox.classList.remove('on'); video.controls = false; video.load(); });
  if (innerWidth <= 800) { const s = $('source', video); s.src = s.getAttribute('src').replace('.mp4', '-720.mp4'); video.load(); }
  new IntersectionObserver(([e]) => { if (!e.isIntersecting && !video.paused) video.pause(); }).observe(video);

  const SAY = ['Wait. There is enough water for the next few days.', 'Water today. Three dry days would leave too little.', 'Water today. The roots are already short of water.'];
  let pick = -1;
  $$('.feel button').forEach(b => { b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => { pick = +b.dataset.k; $$('.feel button').forEach(q => q.setAttribute('aria-pressed', q === b)); $('.answer').textContent = SAY[pick]; wake(); }); });

  /* the abacus of models: one bead is one photo in 100 */
  const rods = $('.rods');
  const bars = window.MODELS.map(([name, kind, v], i) => {
    const r = document.createElement('div'); r.className = 'rod' + (i ? '' : ' kept'); r.setAttribute('role', 'row');
    r.innerHTML = `<span class="nm" role="rowheader">${name}<small>learned from ${kind}</small></span><canvas aria-hidden="true"></canvas><span class="pc" role="cell">${v.toFixed(1)}%<small>${round(v * 2.15)} of 215</small></span>`;
    rods.append(r); return { r, c: $('canvas', r), v, n: round(v), i, t: still ? 1 : 0 };
  });
  function bead(q) {
    const c = q.c, w = c.clientWidth, h = c.clientHeight, d = min(2, devicePixelRatio || 1); if (!w) return;
    if (c.width !== round(w * d)) { c.width = round(w * d); c.height = round(h * d); }
    const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h);
    x.fillStyle = '#c9992f'; x.fillRect(0, h / 2 - 1.5, w, 3);
    const bw = w * 0.9 / 100, left = q.i ? '#f6eedd' : '#f2a71b', shade = q.i ? '#cfc0a0' : '#b3700f';
    for (let k = 0; k < 100; k++) {
      const go = k < q.n ? soft(part(q.t, k / q.n * 0.6, k / q.n * 0.6 + 0.4)) : 0, px = bw * k + (1 - go) * w * 0.1, on = k < q.n;
      x.fillStyle = on ? shade : '#3f2a1b'; x.beginPath(); x.ellipse(px + bw / 2, h / 2, max(0.8, bw * 0.5 - 0.25), h * 0.46, 0, 0, 7); x.fill();
      x.fillStyle = on ? left : '#6b4527'; x.beginPath(); x.ellipse(px + bw * 0.44, h / 2 - h * 0.04, max(0.6, bw * 0.33), h * 0.38, 0, 0, 7); x.fill();
    }
  }
  const beadsDraw = () => bars.forEach(bead);
  const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { seen.disconnect(); const t0 = performance.now(); const run = now => { let more = false; bars.forEach(q => { q.t = still ? 1 : part(now - t0, q.i * 130, q.i * 130 + 1300); if (q.t < 1) more = true; bead(q); }); if (more) requestAnimationFrame(run); }; requestAnimationFrame(run); } }), { threshold: 0.25 });
  seen.observe(rods);

  /* which section the beam should mark */
  const links = $$('.beam nav a').map(a => [a, $(a.getAttribute('href'))]);

  /* ---------- the seven stops: words ---------- */
  const stage = $('.stage'), canvas = $('canvas', stage), hero = $('.hero'), film = $('.film'), farm = $('.farm'), more = $('.more'), foot = $('.foot'), footIn = $('.foot .in');
  const stops = $$('.stop').map((el, i) => { const n = +el.dataset.steps; el.style.setProperty('--n', n); return { el, i: i + 1, n, say: $('.say', el), steps: [...$('.steps', el).children], at: -2 }; });
  const vine = document.createElement('nav'); vine.className = 'vine'; vine.setAttribute('aria-label', 'The seven questions');
  const VH = 470, leafY = i => 34 + i * 67, stemX = y => 22 + sin(y / 62) * 7;
  let stem = `M${stemX(0)} 0`; for (let y = 6; y <= VH; y += 6) stem += `L${stemX(y).toFixed(1)} ${y}`;
  const leafD = 'M0 0C6-11 20-13 30-4C24 6 10 9 0 0Z';
  vine.innerHTML = `<svg viewBox="0 0 44 ${VH}" aria-hidden="true"><path d="${stem}" fill="none" stroke="#211512" stroke-width="3" stroke-linecap="round"/><path class="st0" d="${stem}" fill="none" stroke="#211512" stroke-width="8" stroke-linecap="round"/><path class="st" d="${stem}" fill="none" stroke="#6fae3c" stroke-width="3.4" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1"/>${stops.map((s, i) => `<g class="lf" transform="translate(${stemX(leafY(i)).toFixed(1)} ${leafY(i)})"><g><path d="${leafD}" fill="#6fae3c" stroke="#211512" stroke-width="3" stroke-linejoin="round"/><path d="M3 -1C12-4 20-5 27-4" fill="none" stroke="#e6f0a8" stroke-width="1.6" stroke-linecap="round"/></g></g>`).join('')}</svg>` + stops.map((s, i) => `<a href="#${s.el.id}" style="top:${(leafY(i) / VH * 100).toFixed(2)}%">${$('h2', s.el).textContent}</a>`).join('');
  document.body.append(vine);
  const leaves = $$('.lf>g', vine), stemEl = $('.st', vine), stem0 = $('.st0', vine); stem0.setAttribute('pathLength', 1); stem0.setAttribute('stroke-dasharray', '1 1');
  leaves.forEach(g => { g.k = -1; });
  vine.addEventListener('click', e => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); const s = stops.find(q => '#' + q.el.id === a.getAttribute('href')); scrollTo({ top: s.top + 2, behavior: still ? 'instant' : 'smooth' }); });
  /* links to a stop land where its words are showing */
  $$('a[href="#farm"]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); scrollTo({ top: stops[0].top + 2, behavior: still ? 'instant' : 'smooth' }); }));
  addEventListener('focusin', e => { const s = stops.find(q => q.say.contains(e.target)); if (s && !s.say.classList.contains('on')) scrollTo({ top: s.top + (s.h - H) * 0.9, behavior: 'instant' }); });

  let W = innerWidth, H = innerHeight, G = {};
  function measure() {
    W = doc.clientWidth; H = stage.clientHeight;
    const top = el => el.getBoundingClientRect().top + scrollY;
    stops.forEach(s => { s.top = top(s.el); s.h = s.el.offsetHeight; });
    G = { film: top(film), farm: top(farm), more: top(more), foot: top(foot), beam: $('.beam').offsetHeight };
  }
  /* where are we? */
  function place(y) {
    const vh = innerHeight, o = { pos: 0, stop: null, p: 0, hero: 1 - clamp(y / (vh * 0.85)), hidden: false, foot: 0 };
    if ((G.film - y <= G.beam && G.farm - y >= H) || (G.more - y <= G.beam && G.foot - y >= H)) o.hidden = true;
    if (y < G.farm - vh) return o;
    o.hero = 0;
    if (y >= G.foot - vh) { o.pos = 8; o.foot = part(y, G.foot - vh, G.foot); return o; }
    for (const s of stops) {
      const a = s.top, z = s.top + s.h - vh, prev = s.i === 1 ? G.farm - vh : stops[s.i - 2].top + stops[s.i - 2].h - vh;
      if (y < a) { o.pos = s.i - 1 + (s.i === 1 ? 0.2 + 0.8 * part(y, prev, a) : part(y, prev, a)); o.tr = part(y, prev, a); if (s.i > 1 && o.tr < 0.2) { o.stop = stops[s.i - 2]; o.p = 1; o.out = part(o.tr, 0, 0.2); } else if (o.tr > (s.i === 1 ? 1 - (G.beam + 6) / vh : 0.78)) { o.stop = s; o.p = 0; } return o; }
      if (y <= z) { o.pos = s.i; o.stop = s; o.p = part(y, a, z); return o; }
    }
    o.pos = 7; o.stop = stops[6]; o.p = 1; o.out = part(y, stops[6].top + stops[6].h - vh, stops[6].top + stops[6].h - vh * 0.75); return o;
  }
  let shown = null;
  function words(o, y) {
    const s = o.stop && !(o.out >= 1) ? o.stop : null;
    if (s !== shown) { if (shown) { shown.say.classList.remove('on'); shown.say.style.opacity = shown.say.style.transform = ''; } if (s) s.say.classList.add('on'); shown = s; }
    if (s) {
      const k = min(s.n - 1, floor(o.p * s.n * 0.9999));
      if (k !== s.at) { s.steps.forEach((e, i) => e.classList.toggle('on', i === k)); s.at = k; }
      s.say.style.opacity = o.out ? 1 - o.out : ''; s.say.style.transform = o.out ? `translateY(${-30 * o.out}px)` : '';
    }
    const on = y > G.farm - innerHeight * 0.25 && y < G.more - innerHeight * 0.9; vine.classList.toggle('on', on);
    if (on) {
      const pr = clamp((o.pos - 1 + (o.stop && o.pos === o.stop.i ? o.p * 0.5 : 0)) / 6.5), y1 = (leafY(0) + pr * (leafY(6) - leafY(0)) + 14) / VH;
      stemEl.style.strokeDashoffset = stem0.style.strokeDashoffset = 1 - y1;
      leaves.forEach((g, i) => { const k = round(soft(part(o.pos, i + 0.45, i + 1)) * 6) / 6, cur = o.stop && o.stop.i === i + 1; const key = k * 10 + (cur ? 1 : 0); if (g.k === key) return; g.k = key; g.setAttribute('transform', `scale(${(i % 2 ? -1 : 1) * (0.3 + k * 0.7) * (cur ? 1.2 : 0.9)} ${(0.3 + k * 0.7) * (cur ? 1.2 : 0.9)}) rotate(${-10 - 40 * (1 - k)})`); g.firstChild.setAttribute('fill', cur ? '#f2a71b' : k > 0.5 ? '#6fae3c' : '#3f7a35'); });
    }
    doc.style.setProperty('--roll', round(y / 6) + 'deg');
    footIn.classList.toggle('on', o.foot > 0.8);
    let cur = null; for (const [a, el] of links) if (el.getBoundingClientRect().top < innerHeight * 0.45) cur = a; if (o.foot > 0.5) cur = null;
    if (cur !== words.cur) { if (words.cur) words.cur.removeAttribute('aria-current'); if (cur) cur.setAttribute('aria-current', 'true'); words.cur = cur; }
  }

  /* ---------- without 3D: one picture per stop ---------- */
  function flat() {
    doc.classList.add('flat'); const im = $('img', stage); let was = 0; $$('source', stage).forEach(s => s.remove());
    const run = () => { measure(); const o = place(scrollY), k = round(o.pos); if (k !== was) { was = k; im.src = k ? `img/stop-${k}.webp` : 'img/home.webp'; } words(o, scrollY); };
    addEventListener('scroll', run, { passive: true }); addEventListener('resize', () => { run(); beadsDraw(); }); run(); beadsDraw();
  }
  let wake = () => {};

  /* ---------- the farm ---------- */
  const X = window.Toys, { C, pop, rng } = X, T = X.T;
  async function start() {
    const small = min(screen.width, screen.height) < 600 || innerWidth < 640;
    let base = 16.7; const pace = []; const pulse = new Promise(r => { let l = 0; const f = n => { if (l) pace.push(n - l); l = n; if (pace.length < 14) requestAnimationFrame(f); else r(); }; requestAnimationFrame(f); setTimeout(r, 900); });
    try { await Promise.race([Promise.all([pulse, document.fonts.load('800 20px "Anek Devanagari"', 'Ag'), document.fonts.load('800 20px "Anek Devanagari"', '₹')]), new Promise(r => setTimeout(r, 1800))]); } catch {}
    if (pace.length > 6) base = clamp(pace.sort((a, b) => a - b)[pace.length >> 1], 6, 60);
    let F; try { F = Farm.build({ canvas, detail: small ? 0.5 : 0.62, shadow: small ? 1024 : 2048, soft: 3.2 }); } catch (e) { flat(); return; }
    const ren = F.renderer, cam = F.camera, ST = F.stops; F.scene.add(cam); ren.shadowMap.autoUpdate = false;
    window.KS = F; F.base = base;

    /* letters and the leaf garland hang from the beam, in front of the camera */
    const DEP = 11, rig = new T.Group(); cam.add(rig);
    const word = X.letters('latin', { size: 1, colours: [C.red, C.blue, C.green, C.crimson, C.orange, C.purple, C.red, C.green, C.blue, C.crimson, C.orange, C.green] }); rig.add(word);
    word.items.forEach((it, i) => { const b = it.box; it.add(X.threads([[(b.min.x + b.max.x) / 2, b.max.y - 0.02, -0.02, 14]])); it.x0 = it.position.x; it.hi = b.max.y; it.w0 = it.x0 + b.min.x; it.w1 = it.x0 + b.max.x; it.i = i; });
    const toran = new T.Group(); rig.add(toran);
    const NT = 84, leafK = new X.Kit(); leafK.add('leaf', X.leafGeo(66, 21, { n: 10, m: 4, fold: 0.3, curl: 0.25, c: '#2f7a35', rib: '#a9c95a' }), null, { r: [PI, 0, 0] });
    const tSpots = [], fSpots = [], rr = rng(4);
    for (let i = 0; i < NT; i++) { const k = i % 4, x = (i - NT / 2) * 40, sag = -12 * sin((k / 4) * PI); if (k === 0) { const n = 2 + (i % 8 === 0 ? 1 : 0); for (let j = 0; j < n; j++) fSpots.push([x, -13 - j * 23, 0, rr() * 6, 1 - j * 0.06, j, i]); } else { tSpots.push([x - 5, sag, 0, 0.5 + rr.j(0.2), rr.n(0.86, 1.06), i]); tSpots.push([x + 7, sag, -3, -0.6 + rr.j(0.2), rr.n(0.74, 0.92), i]); } }
    const tLeaf = X.rowOf(leafK.geo('leaf'), tSpots, 'leaf');
    const fk = new X.Kit(); fk.add('lac', X.ball(9.5, 12, 9), C.orange); const bud = new T.IcosahedronGeometry(4.6, 0); for (let i = 0; i < 22; i++) { const z = 1 - (i + 0.5) / 11, q = Math.sqrt(1 - z * z), a = i * 2.4; fk.add('lac', bud, i % 3 ? C.orange : C.yellow, { p: [cos(a) * q * 8.6, z * 8.2, sin(a) * q * 8.6] }); }
    const tFl = X.rowOf(fk.geo('lac'), fSpots, 'lac');
    const sk = new X.Kit(), sp = []; for (let i = 0; i <= NT; i++) sp.push([(i - NT / 2) * 40, i % 4 === 0 ? 0 : -12 * sin((i % 4) / 4 * PI), 0]); for (let i = 0; i < NT / 12; i++) sk.add('thread', X.tube(sp.slice(i * 12, i * 12 + 13), 1.4, 36, 5), '#efe3c8');
    const string = sk.make(); toran.add(tLeaf, tFl, string);
    [word, toran].forEach(g => g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } }));

    /* ---------- camera: far enough to fit, low enough to show the painted rim ---------- */
    let dpr = min(devicePixelRatio || 1, small ? 2 : 1.6), V = {}; const floorDpr = min(dpr, small ? 1.2 : 0.8);
    const aim = (fov, z, y, rim) => { const t = tan(fov * PI / 360), th = atan2(y + 0.56, z - 10.06) - atan(-rim * t); return { fov, z, y, th }; };
    function size() {
      measure(); const a = W / H; ren.setPixelRatio(dpr); ren.setSize(W, H, false); cam.aspect = a;
      const port = a < 0.85;
      if (port) { const z = 6.8 + 3.05 / (0.268 * a); V = { port, pz: z, farm: aim(30, z, 8.0, -0.94), hero: aim(30, z + 1.5, 7.2, -0.97), foot: aim(30, z, 7.4, -0.9), off: 0.03, ph: -0.3, side: 0 }; }
      else { const d = max(16.9, 5.75 / (0.2126 * a)), z = 6.5 + d, y = 4.3 * Math.pow(d / 16.9, 0.75); V = { port, farm: aim(24, z, y, -1.0), hero: aim(24, z + 3.4, y + 0.1, -0.99), foot: aim(24, z + 2.2, y, -0.98), off: a > 1.15 ? 0.2 : 0.1, ph: -0.43, side: 0 }; }
      /* letters */
      const lines = port ? [[0, 6], [6, 12]] : [[0, 12]], wPx = port ? min(W * 0.8, 420) : min(W * 0.6, 1000, H * 1.12);
      let span = 0; lines.forEach(([p, q]) => { const it = word.items.slice(p, q); span = max(span, max(...it.map(o => o.w1)) - min(...it.map(o => o.w0))); });
      const S = wPx / span, lead = 1.02; word.S = S;
      lines.forEach(([p, q], l) => { const it = word.items.slice(p, q), c = (max(...it.map(o => o.w1)) + min(...it.map(o => o.w0))) / 2; it.forEach(o => { o.px = o.x0 - c; o.py = -l * lead; o.position.z = -l * 0.12; }); });
      const cap = 0.74, topPx = G.beam + (port ? H * 0.115 : max(84, H * 0.135)); word.topPx = topPx; word.px = -(topPx + cap * S);
      const bottom = topPx + (cap + (lines.length - 1) * lead) * S; hero.style.setProperty('--ty', round(bottom + (port ? 26 : max(20, H * 0.034))) + 'px');
      V.small = H < 720; beadsDraw(); dirty = 3;
    }

    /* ---------- scroll ---------- */
    let sy = scrollY, last = 0, beat = -1, dirty = 3, vel = 0, born = 0, mx = 0, my = 0, px = 0, py = 0, wind = 0, slow = 0, frames = 0, rolled = 0;
    if (matchMedia('(hover: hover)').matches && !still) addEventListener('pointermove', e => { mx = e.clientX / W - 0.5; my = e.clientY / H - 0.5; }, { passive: true });
    wake = () => { dirty = 2; };
    const pt = new T.Vector3(), dir = new T.Vector3(), PZ = [1, 1, 1.04, 1.05, 1.1, 1.06, 1.12, 1.26], PO = [0.02, 0.03, -0.05, -0.05, -0.1, -0.07, -0.16, -0.12], along = (a, p) => { const i = clamp(floor(p), 0, 6); return lerp(a[i], a[i + 1], soft(clamp(p - i))); };

    function draw(o, now, b, newBeat) {
      const t = now - born, inn = still ? 1 : clamp(t / 1400), pos = o.pos, h = o.hero, on8 = pos > 7.5 ? 1 : 0;
      /* camera */
      const A = V.farm, Bq = on8 ? V.foot : V.hero, k = on8 ? 1 : soft(clamp(1 - pos * 3)), fov = lerp(A.fov, Bq.fov, k), z = lerp(A.z, Bq.z, k) + (on8 ? 0 : (1 - h) * 0), y = lerp(A.y, Bq.y, k), th = lerp(A.th, Bq.th, k) + (on8 ? (1 - o.foot) * 0.03 : 0);
      cam.fov = fov; cam.position.set(px * 0.7, y - py * 0.35, z); dir.set(0, -sin(th), -cos(th)); cam.lookAt(cam.position.x * 0.35, cam.position.y + dir.y * 20, cam.position.z + dir.z * 20); cam.updateProjectionMatrix();
      if (V.port && k < 1 && !on8) { const q = aim(30, lerp(6.8 + (V.pz - 6.8) * along(PZ, pos), V.hero.z, k), lerp(8, V.hero.y, k), -0.94); cam.position.z = q.z; dir.set(0, -sin(lerp(q.th, V.hero.th, k)), -cos(lerp(q.th, V.hero.th, k))); cam.lookAt(cam.position.x * 0.35, cam.position.y + dir.y * 20, cam.position.z + dir.z * 20); cam.updateProjectionMatrix(); }
      /* wheel, cart, light */
      const off = on8 ? (V.port ? 0.02 : 0.13) : lerp(V.port ? along(PO, pos) : V.off - 0.04 * part(pos, 6, 7), V.port ? 0.02 : 0.06, k); F.turn(pos, off); F.light(pos); F.skyAt(pos, b, 1);
      if (k > 0.5 && !on8) { F.sun.position.set(6.7, 4.5, 0); F.sun.scale.setScalar(0.85); F.sun.visible = !V.port; F.clouds.forEach((c, i) => { c.visible = !V.port && i !== 1; c.position.x = [-7.4, 0, 8.6][i]; c.position.y = [3.9, 0, 5.6][i] + 0; }); F.birds.forEach(q => { q.visible = false; }); }
      if (!V.port && k <= 0.5) { F.clouds[0].visible = false; F.sun.position.y -= 0.95 * (1 - part(pos, 5.2, 6)); F.sun.position.y += 5 * soft(clamp(1.5 - abs(pos - 2) * 1.5)); F.birds.forEach(q => { q.position.y -= 0.5; }); }
      if (pos > 6) { cam.updateMatrixWorld(); F.stars.forEach(g => { if (!g.visible) return; pt.copy(g.position).project(cam); if (V.port ? pt.y > (on8 ? -0.2 : 0.44) : pt.x < 0.02 && pt.y > -0.1) g.visible = false; }); }
      X.M.thread.opacity = V.port && k < 0.5 ? 0.3 : 1; if (X.M.thread.transparent !== V.port) { X.M.thread.transparent = V.port; X.M.thread.needsUpdate = true; }
      if (!V.port) { if (!on8) F.moon.position.y -= 1.15 * part(pos, 5.5, 6.5); }
      if (V.port && k <= 0.5) { F.clouds.forEach(c => { c.visible = false; }); F.sun.visible = false; F.birds.forEach(q => { q.visible = false; }); F.moon.position.x = 2.2; }
      const ph = V.port ? lerp(-0.37, V.ph, k) : V.ph; F.cart.position.set(9.1 * sin(ph), 0.03, 9.1 * cos(ph)); F.cart.rotation.y = ph; F.cart.scale.setScalar(V.port ? 0.76 : 0.86);
      F.drive(pos * 7.15, abs(vel), b);
      /* toys */
      ST.forEach((s, i) => { let d = abs(pos - i); if (i === 0) d = min(d, abs(pos - 8)); const up = i === 0 && h > 0 ? inn : part(1 - d, 0.18, 0.82); F.raise(i, up); if (i === 0 && k > 0.5 && !on8) s.hills.position.y -= 0.35; if (up > 0.01) s.set(act(i, o, up, t), b); if (i === 1) s.hills.position.y -= 1.35 * soft(part(here1(o), 1.7, 2.05)); });
      F.lamp.position.set(1.9, 1.25, 7.2); F.lamp.intensity = on8 ? 14 : 0; X.M.glow.emissiveIntensity = on8 ? 1.5 : pos > 6 ? part(pos, 6.3, 7) * 1.4 : 0;
      /* letters and garland */
      const u = 2 * tan(fov * PI / 360) * DEP / H; rig.position.set(0, 0, -DEP); rig.scale.setScalar(u); rig.visible = h > 0.001 || on8 === 1;
      if (rig.visible) {
        const lift = on8 ? 0 : soft(1 - h) * (H * 0.62); word.visible = !on8; word.scale.setScalar(word.S); word.position.set(0, H / 2 + word.px + lift, 0);
        word.items.forEach((it, i) => { const q = still ? 1 : part(t, 500 + i * 110, 1150 + i * 110); it.visible = q > 0; it.position.x = it.px; it.position.y = it.py + (1 - pop(q)) * 5 * (q > 0 ? 1 : 1); const sw = still ? 0 : 1; it.rotation.z = sw * sin(b * 0.33 + i * 1.3) * (0.022 + wind * 0.12); it.rotation.y = sw * sin(b * 0.21 + i) * 0.06; });
        const drop = on8 ? soft(o.foot) : (still ? 1 : soft(part(t, 0, 700))), gap = on8 ? (1 - drop) * 130 : (1 - drop) * 130 + soft(1 - h) * 150; toran.position.set(0, H / 2 - G.beam - 3 + gap, 30);
        tLeaf.set((i, s) => ({ rz: (still ? 0 : sin(b * 0.4 + s[5] * 0.7 + i) * (0.06 + wind * 0.3)) - wind * 0.2, rx: -0.12 + (still ? 0 : sin(b * 0.31 + i * 1.7) * 0.07) }));
        tFl.set((i, s) => ({ x: still ? 0 : sin(b * 0.3 + s[6]) * (0.6 + wind * 5) * (s[5] + 0.5), rz: 0 }));
      }
      F.scene.fog.near = cam.position.z + 3.6; F.scene.fog.far = cam.position.z + 22.6; if (ST[6].fr) ST[6].fr.visible = !V.port;
      ren.shadowMap.needsUpdate = newBeat || abs(vel) > 0.0005 || dirty > 0;
      ren.render(F.scene, cam);
    }
    /* what each stop is doing */
    function act(i, o, up, t) {
      const here = o.stop && o.stop.i === i ? 1 : 0, p = here ? (o.pos === i ? o.p : o.pos > i ? 1 : 0) : o.pos > i ? 1 : 0, st = i ? stops[i - 1].n : 1, at = p * st;
      switch (i) {
        case 0: return { in: up, lamp: o.pos > 7.5 ? 1.5 : 0 };
        case 1: return { in: 1, grow: part(up, 0.2, 1), leaf: part(up, 0.45, 1), spots: part(up, 0.8, 1) * 0.35 + part(at, 0.05, 0.45) * 0.65, frame: part(at, 0.3, 0.85), rings: part(at, 1.1, 1.6), tag: part(at, 1.6, 1.95) };
        case 2: return { in: part(up, 0.3, 1), tilt: part(up, 0.2, 1), day: at < 1 ? 11 : at < 2 ? 11 + step2(part(at, 1.05, 1.6)) : at < 3 ? (at < 2.15 ? 13 + part(at, 2, 2.15) : lerp(14, 18, part(at, 2.25, 2.85))) : lerp(18, 21, part(at, 3.05, 3.5)), sat: lerp(0.06, 0.94, (at * 0.62) % 1), beam: 1 };
        case 3: return { in: 1, rise: part(up, 0.3, 1), roots: part(at, 0.1, 0.8), stick: part(at, 1.0, 1.45), kinds: part(at, 1.5, 2.0), pick: at > 2 ? pick : -1 };
        case 4: return { in: part(up, 0.2, 0.9), warn: part(at, 0.1, 0.8), clouds: part(up, 0.6, 1) * 0.4 + part(at, 0.2, 1) * 0.6, ring: at > 1.05 && at < 1.9 ? 1 : 0, call: at > 1.3 && at < 2.05 ? 1 : 0, rain: part(at, 1.6, 2.2), tarp: part(at, 1.9, 2.5), hail: part(at, 2.35, 2.75) * 0.85 };
        case 5: { const left = at < 1 ? lerp(72, 53, part(at, 0.1, 0.55)) : lerp(53, 16, part(at, 1.1, 1.95)); return { in: part(up, 0.2, 0.95), left, call: (at > 0.15 && at < 0.9) || abs(left - 48) < 3 && at > 1 || abs(left - 24) < 3 ? 1 : 0, bad: 0.55 }; }
        case 6: return { in: part(up, 0.4, 0.9), beads: part(up, 0.75, 1) * 0.3 + part(at, 0.05, 0.5) * 0.7, pick: at < 0.55 ? -1 : at < 0.8 ? 5 : at < 1.1 ? 0 : -1 };
        case 7: return { in: part(up, 0.4, 1), turn: min(7.99, at) };
      }
    }
    const here1 = o => o.stop && o.stop.i === 1 ? (o.pos > 1 ? 3 * (1 - clamp((o.pos - 1) * 4)) : o.p * 3) : 0;
    const step2 = v => { const k = min(1, floor(v * 2)); return k + soft(part(v * 2 - k, 0.1, 0.9)); };

    function tick(now) {
      requestAnimationFrame(tick);
      const dt = min(0.1, (now - last) / 1000) || 0.016; last = now;
      const y = scrollY; if (abs(y - sy) > innerHeight * 3 || still) sy = y; else sy += (y - sy) * (1 - exp(-dt * 11)); if (abs(y - sy) < 0.3) sy = y;
      const raw = place(y); if (raw.hidden) { sy = y; words(place(y), y); vel = 0; return; }
      const o = place(sy); o.hidden = false; words(o, sy);
      const moved = abs(o.pos - (tick.pos || 0)) > 1e-5 || abs(sy - (tick.y || 0)) > 0.2; vel = lerp(vel, (o.pos - (tick.pos || 0)) / dt, 0.4); if (abs(vel) < 0.002) vel = 0; wind = lerp(wind, clamp(abs(sy - (tick.y || 0)) / dt / 4200), 0.12); if (wind < 0.004) wind = 0; tick.pos = o.pos; tick.y = sy;
      px += (mx - px) * (1 - exp(-dt * 4)); py += (my - py) * (1 - exp(-dt * 4)); const peek = abs(mx - px) + abs(my - py) > 0.002;
      const b = still ? 4 : floor(now / 83.34), newBeat = b !== beat; beat = b;
      if (!moved && !newBeat && !peek && dirty <= 0) return;
      draw(o, now, b, newBeat); if (dirty > 0) dirty--;
      /* if the machine cannot keep up, draw fewer pixels */
      if (moved && dt < 0.15) { frames++; slow += dt * 1000 > max(base * 1.45, 24) ? 1 : 0; if (frames >= 50) { if (slow > 28 && dpr > floorDpr) { dpr = max(floorDpr, dpr * 0.82); size(); } frames = slow = 0; } }
    }
    size(); addEventListener('resize', () => { if (abs(W - doc.clientWidth) > 1 || abs(H - stage.clientHeight) > 1) size(); else measure(); });
    addEventListener('load', () => { measure(); dirty = 3; }); new ResizeObserver(() => { measure(); }).observe(document.body);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); doc.classList.remove('live'); });
    canvas.addEventListener('webglcontextrestored', () => { doc.classList.add('live'); dirty = 3; });
    /* get every stop onto the graphics card before anyone sees it */
    F.cart.position.set(0, 0, 9); F.light(0); ST.forEach((s, i) => F.raise(i, 1)); F.turn(0); cam.position.set(0, 5, 24); cam.lookAt(0, 2, 3);
    try { await ren.compileAsync(F.scene, cam); } catch {}
    ST.forEach((s, i) => F.raise(i, i ? 0 : 1));
    born = performance.now(); last = born; sy = scrollY; const o0 = place(sy); if (o0.hero < 1) born -= 9000;
    draw(o0, born, 0, true); doc.classList.add('live'); beat = -1; requestAnimationFrame(tick);
    /* the other stops go up one at a time, while nothing else is happening */
    const wait = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 1500 }) : f => setTimeout(f, 120);
    const rt = new T.WebGLRenderTarget(16, 16), cam2 = cam.clone(); let k = 1;
    const warm = () => { if (k > 7) { rt.dispose(); return; } const q = ST.map(s => s.g.visible), g = rig.visible; ST.forEach((s, i) => { s.g.visible = i === k; }); ST[k].set(act(k, { pos: k, stop: stops[k - 1], p: 0.5 }, 1, 0), 0); ren.setRenderTarget(rt); ren.render(F.scene, cam2); ren.setRenderTarget(null); ST.forEach((s, i) => { s.g.visible = q[i]; }); rig.visible = g; k++; dirty = 1; wait(warm); };
    setTimeout(() => wait(warm), 2600);
  }
  measure(); words(place(scrollY), scrollY); beadsDraw();
  if (!window.THREE || !window.Farm) flat(); else start();
})();
