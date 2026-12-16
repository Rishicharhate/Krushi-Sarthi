/* Scroll engine. Each scene gets a number from 0 to 1 for how far the page has moved through it,
   and a slow clock (8 beats a second) so small movements look hand drawn, frame by frame. */
(() => {
  'use strict';
  const { clamp, lerp, paint } = Warli;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calm) document.documentElement.classList.add('calm');
  const scenes = [];
  let vw = innerWidth, vh = innerHeight, prev = 0;

  function surface(canvas) {
    const ctx = canvas.getContext('2d'), s = { ctx, canvas, w: 0, h: 0 };
    s.fit = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight, d = Math.min(devicePixelRatio || 1, w * h > 1.6e6 ? 1.5 : 2);
      if (w === s.w && h === s.h && d === s.d) return false;
      s.w = w; s.h = h; s.d = d;
      canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
      return true;
    };
    s.clear = () => { ctx.setTransform(s.d, 0, 0, s.d, 0, 0); ctx.globalAlpha = 1; ctx.clearRect(0, 0, s.w, s.h); ctx.lineCap = ctx.lineJoin = 'round'; };
    return s;
  }
  function put(ctx, ink, pal, x, y, s = 1, flip = 1, t = 1, a = 1, rot = 0) {
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.scale(s * flip, s);
    if (a !== 1) ctx.globalAlpha = a;
    ink.draw(ctx, pal, t);
    ctx.restore();
  }
  const store = new Map();
  const memo = (key, make) => { let v = store.get(key); if (!v) store.set(key, (v = make())); return v; };

  function add(el, o) {
    const s = { el, p: 0, k: 10, first: true, beat: -1, mode: 'pass', live: false, busy: false, surf: [], ...o };
    scenes.push(s);
    return s;
  }
  function measure() {
    vw = innerWidth; vh = innerHeight;
    for (const s of scenes) {
      const r = s.el.getBoundingClientRect();
      s.top = r.top + scrollY; s.h = r.height;
      let changed = false;
      for (const f of s.surf) changed = f.fit() || changed;
      if (changed && s.layout) s.layout();
      s.first = true;
    }
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - prev) / 1000) || 0.016, y = scrollY, beat = Math.floor(now / 125);
    prev = now;
    for (const s of scenes) {
      if (y + vh < s.top - 60 || y > s.top + s.h + 60) continue;
      const en = clamp(1 - (s.top - y) / vh), want = calm && s.calmP !== undefined ? s.calmP : s.mode === 'pin' ? clamp((y - s.top) / Math.max(1, s.h - vh)) : clamp((y + vh - s.top) / (s.h + vh)), was = s.p;
      s.p = s.first || calm ? want : lerp(s.p, want, 1 - Math.exp(-dt * s.k));
      if (Math.abs(want - s.p) < 0.0002) s.p = want;
      if (s.first || s.p !== was || en !== s.en || s.busy || (s.live && !calm && s.beat !== beat)) {
        s.first = false; s.beat = beat; s.en = en;
        s.draw(s.p, calm ? 3 : beat, dt, s);
      }
    }
    const hd = document.querySelector('.top');
    if (hd && !hd.classList.contains('open')) {
      let tone = 'dark';
      let bar = '';
      for (const t of tones) { const r = t.getBoundingClientRect(); if (r.top <= 46 && r.bottom > 46) { tone = t.dataset.tone; if (!t.querySelector('.stage,.pane')) bar = t.style.getPropertyValue('--bar') || getComputedStyle(t).backgroundColor; } }
      if (hd.dataset.tone !== tone) hd.dataset.tone = tone;
      if (hd.dataset.bar !== bar) { hd.dataset.bar = bar; hd.style.backgroundColor = bar; }
    }
    if (wheels && !calm) wheels.style.transform = `rotate(${y * 0.12}deg)`;
    requestAnimationFrame(frame);
  }
  let tones = [], wheels = null;
  function start() {
    tones = [...document.querySelectorAll('section[data-tone],footer[data-tone]')];
    wheels = document.querySelector('.mark .wheel');
    edges(); measure();
    let w = innerWidth, h = innerHeight, timer;
    addEventListener('resize', () => {
      if (innerWidth === w && Math.abs(innerHeight - h) < 130) return; // a phone's address bar coming or going
      w = innerWidth; h = innerHeight;
      clearTimeout(timer); timer = setTimeout(() => { edges(); measure(); }, 120);
    });
    addEventListener('load', measure);
    if (document.fonts) document.fonts.ready.then(measure);
    requestAnimationFrame(frame);
    const menu = document.querySelector('.menu'), hd = document.querySelector('.top');
    const set = on => { hd.classList.toggle('open', on); menu.setAttribute('aria-expanded', on); menu.textContent = on ? 'Close' : 'Menu'; };
    menu.addEventListener('click', () => set(!hd.classList.contains('open')));
    hd.querySelectorAll('nav a').forEach(a => a.addEventListener('click', () => set(false)));
    addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
  }
  /* brush-painted top edge for each new wall */
  function edges() {
    document.querySelectorAll('.edge').forEach(e => e.remove());
    const r = Warli.rng(17);
    document.querySelectorAll('#leaf,.soil,.ochre,.answers,.proof,.reach').forEach(sec => {
      let d = 'M0 40', y = 18;
      for (let x = 0; x <= 1200; x += 10) { y = clamp(y + r.j(5.5) + (19 - y) * 0.12, 4, 33); d += `L${x} ${y.toFixed(1)}`; }
      const wrap = document.createElement('div');
      wrap.innerHTML = `<svg class="edge" viewBox="0 0 1200 40" preserveAspectRatio="none" aria-hidden="true"><path d="${d}L1200 40Z" fill="${getComputedStyle(sec).backgroundColor}"/></svg>`;
      sec.prepend(wrap.firstChild);
    });
  }
  const RICE = '#fbf3e4', HALDI = '#f4b41a', GERU = '#7a2e1b';
  const pal = { main: paint(RICE), mark: paint(HALDI), fruit: paint('#e2503a'), dim: paint('#d8c0ad') };
  const far = { ...pal, main: pal.dim };
  window.KS = { add, start, surface, put, memo, measure, calm, pal, far, RICE, HALDI, GERU };
})();
