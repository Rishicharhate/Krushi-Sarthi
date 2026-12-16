/* Everything after the day: leaf, satellite field, soil, market, dance, proof, doors, footer. */
(() => {
  'use strict';
  const { lerp, clamp, rng, paint, Ink, pose, plant, seg } = Warli;
  const { add, put, memo, surface, pal, far, calm, RICE, HALDI } = KS;
  const TAU = Math.PI * 2, { sin, cos, min, max, floor, round, abs, PI } = Math;
  const $ = (q, e = document) => e.querySelector(q), $$ = (q, e = document) => [...e.querySelectorAll(q)];
  const part = (p, a, b) => clamp((p - a) / (b - a));
  const soft = t => t * t * (3 - 2 * t);
  const INK = '#2b130b', GERU = '#7a2e1b';

  /* marks and bars grow the first time they come into view */
  function grow(els, gap = 90, dur = 900) {
    if (calm || !('IntersectionObserver' in window)) return;
    els.forEach(e => e.style.setProperty('--g', 0));
    const io = new IntersectionObserver(list => list.forEach(x => {
      if (!x.isIntersecting) return;
      io.unobserve(x.target);
      const t0 = performance.now() + (els.indexOf(x.target) % 10) * gap;
      const step = now => { const t = clamp((now - t0) / dur), v = 1 - Math.pow(1 - t, 3); x.target.style.setProperty('--g', round(v * 24) / 24); if (t < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }), { rootMargin: '0px 0px -12% 0px' });
    els.forEach(e => io.observe(e));
  }

  /* ---------------- leaf ---------------- */
  {
    const sec = $('#leaf'), c = surface($('canvas', sec)), x = c.ctx;
    const P = { main: paint('#2f5220'), vein: paint('#2f5220'), lite: paint('#86a53f'), mid: paint('#5f8a30'), brown: paint('#5b2513'), halo: paint('#d9a92f'), geru: paint(GERU), red: paint('#a8281a') };
    const wd = t => Math.pow(sin(PI * Math.pow(clamp(t), 0.78)), 0.82) * 0.37;
    const spots = [[-0.17, 0.46, 0.085], [0.16, 0.6, 0.07], [0.1, 0.3, 0.055], [-0.09, 0.7, 0.045], [0.23, 0.42, 0.036]];
    const big = memo('bigleaf', () => {
      const L = 1000, k = new Ink(7), r = k.r;
      k.line([[14, 240], [4, 120], [0, 0]], 17, 'vein');
      const pts = [];
      for (let i = 0; i < 20; i++) pts.push([[0, -L * (i / 19) * 0.985], [0, -L * (i / 19) * 0.985]]);
      k.line([[0, 0], [5, -L * 0.3], [-4, -L * 0.62], [0, -L * 0.97]], 13, 'vein');
      /* rows of dashes between the side veins, base to tip */
      const V = 9;
      for (let i = 0; i < V; i++) for (const s of [-1, 1]) {
        const t0 = 0.05 + i * 0.098, rise = 0.17 * (1 - i * 0.045);
        const at = (u, off) => { const t = t0 + off + rise * Math.pow(u, 1.35), w = wd(t + 0.02) * 0.95; return [s * u * w * L, -L * t]; };
        const vein = [];
        for (let q = 0; q <= 10; q++) vein.push(at(q / 10, 0));
        k.line(vein, 7 - i * 0.3, 'vein');
        for (let row = 1; row < 5; row++) {
          const off = row * 0.0196, hs = [];
          for (let u = 0.05 + (row % 2) * 0.03; u < 0.95; u += 0.072 + i * 0.002) {
            const a = at(u, off), b = at(min(1, u + 0.042), off);
            if (row === 2) k.dot(a[0], a[1], 5.2, 'lite'); else hs.push([a[0] + r.j(2), a[1] + r.j(2), b[0] + r.j(2), b[1] + r.j(2)]);
          }
          if (hs.length) k.hairs(hs, 7.5, row === 1 || row === 4 ? 'lite' : 'mid', 4);
        }
      }
      const edge = s => { const e = []; for (let i = 0; i <= 26; i++) { const t = i / 26, w = wd(t) * L; e.push([s * w, -L * t]); if (i < 26 && i > 0) e.push([s * (w * 0.9 - 4), -L * (t + 0.017)]); } return e; };
      k.line(edge(-1), 11, 'vein'); k.line(edge(1), 11, 'vein');
      return k;
    });
    const spotInk = spots.map((q, n) => memo('spot' + n, () => {
      const k = new Ink(20 + n), R = q[2] * 1000;
      k.dot(0, 0, R * 1.32, 'halo'); k.dot(0, 0, R, 'brown');
      [0.74, 0.5, 0.26].forEach(f => { const m = round(R * f * 0.42); for (let i = 0; i < m; i++) { const a = i / m * TAU; k.dot(cos(a) * R * f, sin(a) * R * f, 3.4, 'halo'); } });
      return k;
    }));
    const loop = memo('loop', () => { const k = new Ink(3), p = []; for (let i = 0; i <= 44; i++) { const a = -2.2 + i / 44 * (TAU + 0.5), R = 100 + i * 0.5; p.push([cos(a) * R, sin(a) * R * 0.96]); } return p; });
    add(sec, {
      mode: 'pin', live: true, surf: [c],
      draw(p, beat, dt, me) {
        c.clear();
        const { w, h } = c, narrow = w < 560 || h < 520, L = min(h * (narrow ? 0.74 : 0.66), w * 0.86), s = L / 1000;
        const ox = w * (narrow ? 0.56 : 0.545), oy = h * (narrow ? 0.86 : 0.79), born = soft(part(me.en, 0.25, 1)) , sway = calm ? 0 : sin(beat * 0.35) * 0.008;
        x.save(); x.translate(ox, oy); x.rotate(-0.13 + sway); x.scale(s, s);
        big.draw(x, P, born);
        const sp = part(p, 0.3, 0.5) * spots.length;
        spots.forEach((q, i) => { const t = clamp(sp - i); if (t > 0) { x.save(); x.translate(q[0] * 1000, -q[1] * 1000); const g = 0.6 + 0.4 * soft(t); x.scale(g, g); spotInk[i].draw(x, P, t); x.restore(); } });
        /* circles round the marks */
        const ci = part(p, 0.46, 0.6);
        if (ci > 0) [[0, 0], [1, 0.35]].forEach(([i, d]) => {
          const t = clamp((ci - d) / 0.6), n = floor(loop.length * t);
          if (n < 2) return;
          const q = spots[i], g = q[2] * 16.5;
          x.save(); x.translate(q[0] * 1000, -q[1] * 1000); x.scale(g / 10, g / 10);
          x.strokeStyle = P.red; x.lineWidth = 60 / g; x.beginPath(); loop.slice(0, n).forEach((v, j) => (j ? x.lineTo(v[0], v[1]) : x.moveTo(v[0], v[1]))); x.stroke(); x.restore();
        });
        x.restore();
        /* camera corners while the photo is checked */
        const cam = min(part(p, 0.08, 0.18), 1 - part(p, 0.4, 0.5));
        if (cam > 0) {
          const bw = min(w * 0.45, L * 0.5), y1 = oy - L * 1.06, y2 = oy + L * 0.1, a = 34 * max(0.7, s * 1.6);
          x.globalAlpha = cam; x.strokeStyle = P.geru; x.lineWidth = 5;
          const sh = beat % 8 < 4 ? 0 : 2;
          for (const [sx, sy, yy] of [[-1, 1, y1], [1, 1, y1], [-1, -1, y2], [1, -1, y2]]) { const X = ox - L * 0.06 + sx * (bw + sh); x.beginPath(); x.moveTo(X, yy + sy * a); x.lineTo(X, yy); x.lineTo(X - sx * a, yy); x.stroke(); }
          x.globalAlpha = 1;
        }
        /* three photos it will not take */
        const bad = min(part(p, 0.13, 0.24), 1 - part(p, 0.36, 0.44));
        if (bad > 0) {
          const z = narrow ? min(62, w * 0.17) : 88, gap = narrow ? 12 : 44, y1 = h * 0.5 - (z * 3 + gap * 2) / 2;
          ['Too dark', 'Blurred', 'Too small'].forEach((name, i) => {
            const t = clamp(bad * 3 - i * 0.6), X = 0, y0 = y1 + i * (z + gap);
            if (t <= 0) return;
            x.globalAlpha = min(1, t);
            x.fillStyle = i === 0 ? '#20170f' : '#f4f8f8'; x.fillRect(X, y0, z, z);
            x.strokeStyle = INK; x.lineWidth = 2; x.strokeRect(X, y0, z, z);
            const mini = memo('mini', () => Warli.leaf({ L: 100 })), M = i === 2 ? z * 0.0022 : z * 0.0066;
            if (i === 1) for (const d of [-5, -2.5, 0, 2.5, 5]) put(x, mini, P, X + z / 2 + d, y0 + z * (i === 2 ? 0.6 : 0.8) + d * 0.5, M, 1, 1, 0.2);
            else put(x, mini, i === 0 ? { main: '#3a3222' } : P, X + z / 2, y0 + z * (i === 2 ? 0.6 : 0.8), M);
            if (t >= 1.2 || bad >= 1) { x.strokeStyle = P.red; x.lineWidth = z * 0.06; x.beginPath(); x.moveTo(X + z * 0.14, y0 + z * 0.16); x.lineTo(X + z * 0.87, y0 + z * 0.85); x.moveTo(X + z * 0.86, y0 + z * 0.13); x.lineTo(X + z * 0.13, y0 + z * 0.87); x.stroke(); }
            if (!narrow) { x.fillStyle = INK; x.font = '16px Mukta'; x.textAlign = 'center'; x.fillText(name, X + z / 2, y0 + z + 22); }
          });
          x.globalAlpha = 1;
        }
        /* notes beside the circles */
        const note = part(p, 0.56, 0.64);
        if (note > 0) {
          const cs = cos(-0.13), sn = sin(-0.13), pt = q => [ox + (q[0] * 1000 * cs + q[1] * 1000 * sn) * s, oy + (q[0] * 1000 * sn - q[1] * 1000 * cs) * s];
          x.globalAlpha = note; x.fillStyle = INK; x.strokeStyle = P.red; x.lineWidth = 3; x.font = `600 ${narrow ? 15 : 18}px Mukta`;
          const a = pt(spots[0]), b = pt(spots[1]), ra = spots[0][2] * 165 * s * 10 / 10, rb = spots[1][2] * 165 * s;
          x.beginPath(); x.moveTo(a[0] - ra * 9.2, a[1] - ra * 2); x.lineTo(narrow ? 34 : 44, a[1] - L * 0.1); x.stroke();
          x.beginPath(); x.moveTo(b[0] + rb * 9.4, b[1] - rb * 3); x.lineTo(min(w - 14, b[0] + L * 0.26), b[1] - L * 0.1); x.stroke();
          x.textAlign = 'left'; x.fillText('rings like', 4, a[1] - L * 0.115 - (narrow ? 17 : 21)); x.fillText('a target', 4, a[1] - L * 0.115);
          x.textAlign = 'right'; if (narrow) { x.fillText('yellow', w - 2, b[1] - L * 0.125 - 17); x.fillText('around it', w - 2, b[1] - L * 0.125); } else { x.textAlign = 'left'; x.fillText('yellow around it', min(w - 124, b[0] + L * 0.2), b[1] - L * 0.135); }
          x.globalAlpha = 1;
        }
      },
    });
    grow($$('.sure > div'), 160, 1100);
  }

  /* ---------------- satellite field ---------------- */
  {
    const sec = $('#satellite'), g = surface($('#fgrid')), l = surface($('#fline')), D = window.FIELD, N = D.length;
    const when = $('#fdate'), read = $('#fread'), capt = $('#fcap'), tip = capt.textContent;
    const day = d => { const [y, m, q] = d.split('-').map(Number); return Date.UTC(y, m - 1, q) / 864e5; };
    const nice = d => { const [, m, q] = d.split('-').map(Number); return q + ' ' + ['', '', '', '', '', '', '', '', 'August', 'September', 'October', 'November', 'December'][m]; };
    const t0 = day(D[0].d), t1 = day(D[N - 1].d), iSep = D.findIndex(q => q.d === '2026-09-15'), iOct = D.findIndex(q => q.d === '2026-10-15'), iEnd = D.findIndex(q => q.d === '2026-11-29');
    const RAMP = [[0.15, 236, 224, 178], [0.3, 214, 209, 136], [0.45, 168, 188, 88], [0.62, 112, 152, 58], [0.8, 62, 108, 38], [0.95, 28, 66, 24]];
    const colour = v => { for (let i = 1; i < RAMP.length; i++) if (v <= RAMP[i][0] || i === RAMP.length - 1) { const a = RAMP[i - 1], b = RAMP[i], u = clamp((v - a[0]) / (b[0] - a[0])); return `rgb(${[1, 2, 3].map(k => round(lerp(a[k], b[k], u))).join()})`; } };
    const r0 = rng(12), cells = Array.from({ length: 81 }, () => { const j = [...Array(8)].map(() => r0.j(0.022)); return { j, hs: Array.from({ length: 16 }, () => [r0.n(0.12, 0.88), r0.n(0.24, 0.94), r0.j(0.05), r0.n(0.1, 0.19)]) }; });
    /* scroll position to date: show a clear day, go back to August, then run forward */
    const stops = [[0, iSep], [0.13, iSep], [0.2, 0], [0.43, iSep - 1], [0.5, iSep], [0.74, iOct], [0.97, iEnd], [1, iEnd]];
    const dateAt = p => { for (let i = 1; i < stops.length; i++) if (p <= stops[i][0]) { const a = stops[i - 1], b = stops[i]; return lerp(a[1], b[1], (p - a[0]) / (b[0] - a[0] || 1)); } return iEnd; };
    let f = iSep, pick = -1, held = null;
    const cell = () => { const z = min(g.w, g.h), q = z / 9; return { q, x0: (g.w - z) / 2, y0: (g.h - z) / 2 }; };
    function drawGrid() {
      g.clear();
      const x = g.ctx, { q, x0, y0 } = cell(), i = min(N - 1, floor(f + 1e-6)), u = f - i, n = min(N - 1, i + 1);
      for (let k = 0; k < 81; k++) {
        const ry = floor(k / 9), cx = k % 9, rec = u > 0.02 && ry < u * 9.5 ? D[n] : D[i], X = x0 + cx * q, Y = y0 + ry * q, c = cells[k], m = q * 0.035, j = c.j;
        x.beginPath(); x.moveTo(X + m + j[0] * q, Y + m + j[1] * q); x.lineTo(X + q - m + j[2] * q, Y + m + j[3] * q); x.lineTo(X + q - m + j[4] * q, Y + q - m + j[5] * q); x.lineTo(X + m + j[6] * q, Y + q - m + j[7] * q); x.closePath();
        if (!rec.v) {
          x.fillStyle = '#f7fbfc'; x.fill();
          x.strokeStyle = '#8fa6b0'; x.lineWidth = max(1, q * 0.026);
          for (const [ax, ay] of [[0.3, 0.52], [0.7, 0.52], [0.5, 0.86]]) for (const rr of [0.2, 0.11]) { x.beginPath(); x.arc(X + ax * q, Y + ay * q, rr * q, PI, TAU); x.stroke(); }
        } else {
          const v = rec.v[k] / 100;
          x.fillStyle = colour(v); x.fill();
          const cnt = round(c.hs.length * clamp((v - 0.12) / 0.75));
          x.strokeStyle = v > 0.55 ? 'rgba(226,236,190,.62)' : 'rgba(64,88,28,.62)'; x.lineWidth = max(1, q * 0.034); x.lineCap = 'round';
          x.beginPath(); for (let a = 0; a < cnt; a++) { const hh = c.hs[a]; x.moveTo(X + hh[0] * q, Y + hh[1] * q); x.lineTo(X + (hh[0] + hh[2]) * q, Y + (hh[1] - hh[3]) * q); } x.stroke();
        }
        if (k === pick) { x.strokeStyle = GERU; x.lineWidth = max(2.5, q * 0.06); x.strokeRect(X + m, Y + m, q - 2 * m, q - 2 * m); }
      }
    }
    function drawLine() {
      l.clear();
      const x = l.ctx, { w, h } = l, pad = 14, base = h - 24, top = 20, X = d => pad + (day(d) - t0) / (t1 - t0) * (w - pad * 2), Y = v => base - v * (base - top), cur = round(f);
      x.strokeStyle = 'rgba(43,19,11,.35)'; x.lineWidth = 1; x.beginPath(); x.moveTo(0, base); x.lineTo(w, base); x.stroke();
      x.font = '13px Mukta'; x.fillStyle = INK; x.textAlign = 'left';
      [['2026-08-03', 'Aug'], ['2026-09-01', 'Sep'], ['2026-10-01', 'Oct'], ['2026-11-01', 'Nov'], ['2026-12-01', 'Dec']].forEach(([d, t], i) => { x.textAlign = i === 4 ? 'right' : 'left'; x.fillText(t, i === 4 ? w : X(d) - (i ? 0 : 6), h - 6); });
      D.forEach((q, i) => {
        const a = X(q.d);
        if (q.m) { x.strokeStyle = x.fillStyle = '#3f6b25'; x.lineWidth = 2; x.beginPath(); x.moveTo(a, base); x.lineTo(a, Y(q.m)); x.stroke(); x.beginPath(); x.arc(a, Y(q.m), 4, 0, TAU); x.fill(); }
        else { x.strokeStyle = '#6f8791'; x.lineWidth = 1.6; for (const rr of [5.5, 2.6]) { x.beginPath(); x.arc(a, base - 3, rr, PI, TAU); x.stroke(); } }
        if (i === cur) { x.fillStyle = GERU; x.beginPath(); const yy = q.m ? Y(q.m) - 8 : base - 14; x.moveTo(a, yy); x.lineTo(a - 6, yy - 10); x.lineTo(a + 6, yy - 10); x.closePath(); x.fill(); }
      });
      x.fillStyle = INK; x.font = '600 13px Mukta';
      if (cur !== iSep) { x.textAlign = 'center'; x.fillText('0.92', X(D[iSep].d), Y(0.918) - 8); }
      if (abs(cur - iOct) > 0) { x.textAlign = 'center'; x.fillText('0.25', X(D[iOct].d), Y(0.25) - 9); }
    }
    function label() {
      const rec = D[round(f)];
      when.textContent = nice(rec.d);
      read.textContent = rec.m ? 'NDVI ' + rec.m.toFixed(2) : 'Hidden by cloud';
      if (pick >= 0) capt.textContent = rec.v ? `This square: ${(rec.v[pick] / 100).toFixed(2)}, ${['bare or nearly bare', 'thin', 'good', 'thick and green'][rec.v[pick] < 20 ? 0 : rec.v[pick] < 40 ? 1 : rec.v[pick] < 60 ? 2 : 3]}` : 'This square: no view, cloud';
      else capt.textContent = tip;
    }
    const redraw = () => { drawGrid(); drawLine(); label(); };
    add(sec, { mode: 'pin', surf: [g, l], layout: redraw, draw(p) { const want = dateAt(p); if (held !== null && abs(p - held.p) < 0.01) return; held = null; f = want; redraw(); this.lastP = p; } });
    const me = () => scenesP();
    const scenesP = () => { const r = sec.getBoundingClientRect(); return clamp(-r.top / max(1, r.height - innerHeight)); };
    const cv = g.canvas;
    const hover = e => { const b = cv.getBoundingClientRect(), { q, x0, y0 } = cell(), a = floor((e.clientX - b.left - x0) / q), d = floor((e.clientY - b.top - y0) / q), n = a >= 0 && a < 9 && d >= 0 && d < 9 ? d * 9 + a : -1; if (n !== pick) { pick = n; drawGrid(); label(); } };
    cv.addEventListener('pointermove', hover); cv.addEventListener('pointerdown', hover);
    cv.addEventListener('pointerleave', () => { pick = -1; drawGrid(); label(); });
    cv.addEventListener('keydown', e => { const m = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -9, ArrowDown: 9 }[e.key]; if (!m) return; e.preventDefault(); pick = pick < 0 ? 40 : clamp(pick + m, 0, 80); drawGrid(); label(); });
    cv.addEventListener('blur', () => { pick = -1; drawGrid(); label(); });
    l.canvas.style.cursor = 'pointer';
    l.canvas.addEventListener('click', e => { const b = l.canvas.getBoundingClientRect(), d = t0 + (e.clientX - b.left - 14) / (b.width - 28) * (t1 - t0); let best = 0; D.forEach((q, i) => { if (abs(day(q.d) - d) < abs(day(D[best].d) - d)) best = i; }); held = { p: me() }; f = best; redraw(); });
  }

  /* ---------------- soil ---------------- */
  {
    const sec = $('#soil'), c = surface($('.stage > canvas', sec)), x = c.ctx, box = $('.feel', sec), ans = $('#feela');
    const says = { wet: 'Wait. There is enough water for the next few days.', medium: 'Water today. Three dry days would leave too little.', dry: 'Water today. The roots are already short of water.' };
    let feel = null, G = null;
    const water = paint('#9fc6d6');
    const P = { ...pal, water, brown: paint('#8d5a3a') };
    function build() {
      const { w, h } = c, tall = w < h * 0.85, inch = h * (tall ? 0.072 : 0.112), r = rng(19), roots = [];
      const X = w * (tall ? 0.6 : 0.735), S = tall ? clamp(w / 480, 0.7, 1.2) : clamp(min(h / 760, w / 1150), 0.5, 1.7);
      const branch = (px, py, a, len, wd, gen) => {
        let X0 = px, Y0 = py, ang = a; const n = max(3, round(len / (inch * 0.16)));
        for (let i = 0; i < n; i++) {
          ang += r.j(0.22) + (gen ? (0.5 * PI - ang) * 0.015 : (0.5 * PI - ang) * 0.35);
          const X1 = X0 + cos(ang) * len / n, Y1 = Y0 + sin(ang) * len / n;
          roots.push([X0, Y0, X1, Y1, wd * (1 - i / n * 0.65)]);
          if (gen < 2 && r() < (gen ? 0.36 : 0.85) && i > 0) branch(X1, Y1, ang + (r() < 0.5 ? -1 : 1) * r.n(0.7, 1.25), len * (gen ? r.n(0.2, 0.4) : r.n(0.22, 0.46) * (1.1 - i / n * 0.5)), wd * 0.52, gen + 1);
          X0 = X1; Y0 = Y1;
        }
      };
      branch(0, 0, PI / 2, inch * 4.5, 6 * S, 0); branch(0, 4, PI / 2 + 0.75, inch * 2.9, 3.6 * S, 1); branch(0, 4, PI / 2 - 0.75, inch * 3.1, 3.6 * S, 1); branch(0, 2, PI / 2 + 1.2, inch * 1.9, 3 * S, 1); branch(0, 2, PI / 2 - 1.2, inch * 2.1, 3 * S, 1);
      roots.sort((a, b) => a[1] - b[1]);
      const stones = Array.from({ length: tall ? 26 : 46 }, () => [r() * w, r.n(0.25, 6.4) * inch, r.n(3, 12) * S, floor(r() * 3), r() * TAU]);
      G = { w, h, tall, inch, X, S, roots, stones };
    }
    $$('.clods button', sec).forEach(b => {
      const kind = b.dataset.feel, cv = document.createElement('canvas'), span = document.createElement('span');
      span.textContent = b.textContent; b.textContent = ''; b.append(cv, span);
      cv.width = 208; cv.height = 168;
      const q = cv.getContext('2d'); q.scale(2, 2); q.lineCap = 'round';
      const k = new Ink(4), r = k.r, hs = [];
      if (kind === 'dry') for (let i = 0; i < 34; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 34; k.dot(52 + cos(a) * d * 1.15, 46 + sin(a) * d * 0.72, r.n(2, 7), i % 3 ? 'main' : 'brown'); }
      else { k.dot(52, 42, 31, 'brown'); for (let i = 0; i < 40; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 26; hs.push([52 + cos(a) * d, 42 + sin(a) * d, 52 + cos(a) * d + 4, 42 + sin(a) * d - 3]); } k.hairs(hs, 2); if (kind === 'wet') [[30, 72], [46, 80], [62, 78], [76, 70]].forEach(d => k.poly([[d[0], d[1] - 10], [d[0] + 4, d[1]], [d[0], d[1] + 4], [d[0] - 4, d[1]]], 'water')); else k.ring(52, 42, 31, 2.4); }
      k.draw(q, P);
      b.addEventListener('click', () => { feel = kind; $$('.clods button', sec).forEach(o => o.setAttribute('aria-pressed', o === b)); ans.textContent = says[kind]; scene.first = true; });
    });
    const scene = add(sec, {
      mode: 'pin', live: true, calmP: 1, surf: [c], layout: build,
      draw(p, beat) {
        c.clear();
        const { w, h, tall, inch, X, S, roots, stones } = G, dig = soft(part(p, 0.02, 0.72)), y0 = lerp(h * (tall ? 0.6 : 0.58), h * (tall ? 0.46 : 0.395), dig), depth = dig * 4.35 * inch;
        const hx = w * (tall ? 0.2 : 0.555);
        /* sky above the ground */
        x.fillStyle = '#7a2e1b'; x.beginPath(); x.moveTo(0, 0); x.lineTo(w, 0);
        const r = rng(31); let yy = 0; for (let q = w; q >= 0; q -= 16) { yy = clamp(yy + r.j(2.4), -5, 5); x.lineTo(q, y0 + yy); } x.lineTo(0, y0 + yy); x.closePath(); x.fill();
        put(x, memo('soilplant', () => plant.tomato({ seed: 44, h: 150 })), P, X, y0, S * (tall ? 0.8 : 1.15));
        for (let q = 14, n = 0; q < w; q += 46 * S, n++) if (abs(q - hx) > 80 * S && (tall || q > w * 0.46)) put(x, memo('sg' + (n % 4), () => plant.grass({ seed: 60 + n })), P, q, y0 + 2, S, 1, 1, 0.8);
        const busy = p < 0.72 && p > 0.02 ? floor(p * 90) % 2 : 0;
        put(x, memo('dig' + busy, () => pose.squat({ seed: 5, woman: 0, turban: 'main', face: 1, lean: 0.5, arms: busy ? [[0.5, 0.75], [0.6, 0.9]] : [[0.75, 1.1], [0.85, 1.25]] })), P, hx - 62 * S, y0, S * 1.2);
        /* stones, worms, seeds */
        x.lineWidth = 1.7; x.strokeStyle = P.main; x.fillStyle = P.main;
        for (const [sx, sy, sr, k, a] of stones) {
          const Y = y0 + sy; if (Y > h + 20) continue;
          if (abs(sx - hx) < 70 * S && sy < depth + 10) continue;
          x.globalAlpha = 0.3;
          x.beginPath();
          if (k === 0) { x.ellipse(sx, Y, sr, sr * 0.65, a, 0, TAU); x.stroke(); x.beginPath(); x.ellipse(sx, Y, sr * 0.5, sr * 0.3, a, 0, TAU); x.stroke(); }
          else if (k === 1) { x.arc(sx, Y, 1.8, 0, TAU); x.arc(sx + 7, Y + 4, 1.4, 0, TAU); x.fill(); }
          else { x.moveTo(sx - sr, Y); for (let i = 0; i <= 8; i++) x.lineTo(sx - sr + i * sr / 4, Y + sin(i * 1.1 + beat * 0.12 + a) * sr * 0.28); x.stroke(); }
        }
        x.globalAlpha = 1;
        /* inch lines */
        const rx = w * (tall ? 0.9 : 0.915);
        x.strokeStyle = RICE; x.lineWidth = 2; x.beginPath(); x.moveTo(rx, y0); x.lineTo(rx, y0 + depth); x.stroke();
        x.font = `${tall ? 14 : 18}px Mukta`; x.textAlign = 'right';
        for (let i = 1; i <= 8; i++) {
          const d = i * 0.5 * inch; if (d > depth) break;
          const full = i % 2 === 0, four = i === 8;
          x.strokeStyle = four ? HALDI : RICE; x.lineWidth = four ? 4 : 2; x.beginPath(); x.moveTo(rx, y0 + d); x.lineTo(rx - (full ? 20 : 11), y0 + d); x.stroke();
          if (full) { x.fillStyle = four ? HALDI : RICE; if (four) x.font = `600 ${tall ? 15 : 20}px Mukta`; x.fillText(i / 2 + (i === 2 ? ' inch' : ' inches'), rx - 28, y0 + d + 6); }
        }
        if (depth >= 4 * inch) { x.strokeStyle = HALDI; x.lineWidth = 2; x.setLineDash([3, 8]); x.beginPath(); x.moveTo(hx + 40 * S, y0 + 4 * inch); x.lineTo(rx - (tall ? 84 : 112), y0 + 4 * inch); x.stroke(); x.setLineDash([]); }
        /* roots grow as you go down */
        x.strokeStyle = P.main; let lw = -1;
        x.save(); x.beginPath(); x.rect(hx, 0, w, h); x.clip();
        for (const q of roots) { const t = clamp((depth * 1.08 - q[1]) / (inch * 0.25)); if (t <= 0) break; if (q[4] !== lw) x.lineWidth = lw = q[4]; x.beginPath(); x.moveTo(X + q[0], y0 + q[1]); x.lineTo(X + lerp(q[0], q[2], t), y0 + lerp(q[1], q[3], t)); x.stroke(); }
        x.restore();
        /* the hole */
        const top = (tall ? 46 : 74) * S, bot = (tall ? 22 : 34) * S;
        if (depth > 2) {
          x.fillStyle = '#4d2c1c'; x.beginPath(); x.moveTo(hx - top, y0); x.lineTo(hx - bot, y0 + depth); x.lineTo(hx + bot, y0 + depth); x.lineTo(hx + top, y0); x.closePath(); x.fill();
          const hk = new Ink(2); hk.line([[hx - top, y0], [hx - bot, y0 + depth], [hx + bot, y0 + depth], [hx + top, y0]], 3.4); hk.draw(x, P);
          const tool = memo('khurpi', () => { const k = new Ink(8); k.line([[0, -46], [0, -10]], 5); k.line([[0, -70], [0, -46]], 9, 'brown'); k.poly([[-10, -12], [10, -12], [12, 4], [0, 20], [-12, 4]]); return k; });
          if (dig < 1) put(x, tool, P, hx + (busy ? 5 : -3), y0 + depth - 16 * S, S, 1, 1, 1, busy ? 0.12 : -0.1);
          const heap = rng(6), n = round(26 * dig); x.fillStyle = P.brown; for (let i = 0; i < n; i++) { const a = heap() * PI, d = Math.sqrt(heap()) * 34 * S; x.beginPath(); x.arc(hx + top + 30 * S + cos(a) * d, y0 - sin(a) * d * 0.62, heap.n(2, 5) * S, 0, TAU); x.fill(); }
        }
        /* what the farmer found */
        if (feel && dig > 0.9) {
          const q = rng(9), by = y0 + depth;
          if (feel === 'dry') { x.strokeStyle = P.main; x.lineWidth = 2; for (let i = 0; i < 9; i++) { let cx = X + q.j(120 * S), cy = by - q.n(0, inch * 1.6); x.beginPath(); x.moveTo(cx, cy); for (let j = 0; j < 4; j++) { cx += q.j(16 * S); cy += 10 * S; x.lineTo(cx, cy); } x.stroke(); } }
          const n = feel === 'wet' ? 46 : feel === 'medium' ? 16 : 0; x.fillStyle = water;
          for (let i = 0; i < n; i++) { const cx = X + q.j(150 * S), cy = y0 + q.n(0.4, 4.2) * inch; x.beginPath(); x.arc(cx, cy, q.n(2, 4.4) * S, 0, TAU); x.fill(); }
          if (feel !== 'wet') for (let i = 0; i < 26; i++) { const sx = X + q.j(150 * S), v = q.n(0.06, 0.11), cy = y0 - 120 * S + (((beat * v + q()) % 1) * (120 * S + (tall ? 2.6 : 2.2) * inch)); x.beginPath(); x.moveTo(sx, cy - 7 * S); x.lineTo(sx + 3 * S, cy); x.lineTo(sx, cy + 4 * S); x.lineTo(sx - 3 * S, cy); x.closePath(); x.fill(); }
        }
        box.classList.toggle('on', p > 0.66); sec.classList.toggle('asked', p > 0.66);
      },
    });
  }

  /* ---------------- rates, threads, crop names ---------------- */
  {
    const body = $('#ratebody'), rs = v => '₹' + v.toLocaleString('en-IN');
    window.RATES.slice().sort((a, b) => b[2] - a[2]).forEach(([m, a, b, c]) => {
      const tr = document.createElement('tr'), th = document.createElement('th'), td = document.createElement('td'), val = document.createElement('td'), d = document.createElement('div');
      th.scope = 'row'; th.textContent = m; td.className = 'rng'; d.className = 'range'; d.title = `${rs(a)} to ${rs(c)}`;
      d.style.cssText = `--a:${a / 20};--b:${b / 20};--c:${c / 20}`;
      d.setAttribute('role', 'img'); d.setAttribute('aria-label', `${rs(a)} to ${rs(c)}`);
      d.append(document.createElement('i'), document.createElement('u')); td.append(d); val.textContent = rs(b);
      tr.append(th, td, val); body.append(tr);
    });
    grow($$('#ratebody .range'), 70);

    const dl = $('.threads'), NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
    dl.append(svg);
    let paths = [];
    const weave = () => {
      svg.textContent = ''; paths = [];
      const b = dl.getBoundingClientRect(), r = rng(3);
      $$(':scope > div', dl).forEach(d => {
        const q = $('dt', d), k = $('dd', d), rg = document.createRange(); rg.selectNodeContents(q);
        const qb = q.getBoundingClientRect(), kb = k.getBoundingClientRect(), tr = [...rg.getClientRects()].pop();
        const x1 = min(qb.right - b.left + 4, max(tr.right - b.left + 12, qb.right - b.left - 60)), y1 = tr.top + tr.height / 2 - b.top, x2 = kb.left - b.left - 12, y2 = kb.top + kb.height / 2 - b.top, m = (x1 + x2) / 2;
        const p = document.createElementNS(NS, 'path');
        p.setAttribute('d', `M${x1} ${y1}C${m + r.j(14)} ${y1 + r.j(8)} ${m + r.j(14)} ${y2 + r.j(8)} ${x2} ${y2}`);
        p.setAttribute('fill', 'none'); p.setAttribute('stroke', GERU); p.setAttribute('stroke-width', 3); p.setAttribute('stroke-linecap', 'round');
        svg.append(p);
        const L = p.getTotalLength(), dot = document.createElementNS(NS, 'circle');
        p.style.strokeDasharray = L; dot.setAttribute('cx', x2); dot.setAttribute('cy', y2); dot.setAttribute('r', 5); dot.setAttribute('fill', GERU); svg.append(dot);
        paths.push({ p, L, dot });
      });
    };
    add(dl, { layout: weave, draw(p, b, d, me) { if (!paths.length || me.w0 !== dl.clientWidth) { me.w0 = dl.clientWidth; weave(); } const t = calm ? 1 : part(p, 0.22, 0.52) * 1.6; paths.forEach((o, i) => { const u = clamp(t - i * 0.2); o.p.style.strokeDashoffset = o.L * (1 - u); o.dot.style.opacity = u >= 1 ? 1 : 0; }); } });

    const box = $('.crops'), lines = $$('p', box);
    add(box, { draw(p) { if (calm) return; const w = box.clientWidth; lines.forEach((e, i) => { const over = max(0, e.scrollWidth - w) , span = over + w * 0.12; e.style.transform = `translate3d(${i % 2 ? -span * (1 - p) : -span * p}px,0,0)`; }); } });
    if (calm) lines.forEach(e => { e.style.whiteSpace = 'normal'; e.style.width = 'auto'; e.style.paddingRight = 'var(--gut)'; });
  }

  /* ---------------- the dance ---------------- */
  {
    const sec = $('#answers'), st = $('.stage', sec), c = surface($('.stage > canvas', sec)), x = c.ctx, li = $$('.said li', sec), wall = $('.wall', sec);
    const lit = { ...pal, main: paint(HALDI) }, dimP = { ...pal, main: pal.dim };
    const tarpa = f => memo('tarpa' + f, () => {
      const k = Warli.person({ seed: 11, turban: 'main', lean: -0.1 - f * 0.05, legs: [[-0.35, -0.1], [0.4, 0.15]], arms: [[0.9, 2.0], [0.75, 1.45]] }), h = k.at.head;
      k.curve(h[0] + 7, h[1] + 3, h[0] + 34, h[1] + 14, h[0] + 46, h[1] + 44, 5);
      k.poly([[h[0] + 42, h[1] + 38], [h[0] + 51, h[1] + 37], [h[0] + 74, h[1] + 62], [h[0] + 42, h[1] + 72]]);
      k.dot(h[0] + 27, h[1] + 12, 6.5);
      k.at.bell = [h[0] + 62, h[1] + 70];
      return k;
    });
    const dancer = (f, w) => memo('dn' + f + w, () => pose.dance({ seed: 3 + w, woman: w }, f / 4 * TAU));
    const sign = [
      () => { const k = Warli.sun(30, { n: 20 }); return k; },
      () => { const k = new Ink(5), hs = []; for (let i = 0; i < 4; i++) { const y = -18 + i * 13; k.line([[-30, y], [-10, y + (i % 2 ? 3 : -3)], [10, y + (i % 2 ? -3 : 3)], [30, y]], 3); for (let q = -26; q < 28; q += 9) hs.push([q + i * 2, y + 4, q + i * 2 + 3, y + 8]); } return k.hairs(hs, 1.7); },
      () => { const k = Warli.leaf({ L: 50, spots: [[-0.1, 0.5, 0.09], [0.14, 0.32, 0.07]] }); return k; },
      () => Warli.satellite(),
      () => Warli.scaleBeam({ tilt: 0.14 }),
    ];
    const signPut = [[1, 0], [1, 0], [0.95, 22], [0.5, 0], [0.5, 34]];
    const gate = memo('gate', () => { const k = Warli.person({ seed: 17, arms: [[-0.4, -0.15], [1.2, 1.9]] }), h = k.at.hands[1]; k.line([[h[0] + 1, 0], [h[0] + 1, -112]], 3.6); k.tri(h[0] - 6, -108, h[0] + 8, -108, h[0] + 1, -126); return k; });
    const asker = memo('asker', () => pose.phone({ seed: 25, turban: 'main' }));
    add(sec, {
      mode: 'pin', live: true, calmP: 0.8, k: 9, surf: [c],
      draw(p, beat, dt, me) {
        const n = li.length, at = min(n - 1, floor(clamp(p * 0.999) * n));
        li.forEach((e, i) => e.classList.toggle('on', i === at));
        c.clear();
        const { w, h } = c, tall = w < h * 0.85;
        const R = tall ? min(w * 0.36, h * 0.2) : min(h * 0.29, w * 0.182), cx = w * (tall ? 0.5 : 0.665), cy = h * (tall ? 0.66 : 0.54), S = R / 285;
        const born = part(me.en, 0.45, 1);
        const fx = tall ? w * 0.88 : min(w - 70, cx + R * 2.02), fy = tall ? cy + R * 1.62 : cy + R * 1.3, gx = lerp(cx, fx, tall ? 0.66 : 0.76), gy = fy;
        /* outer chain, one long spiral turning with the scroll */
        const turn = p * 3.4 + (calm ? 0 : beat * 0.012), M = 34;
        for (let i = 0; i < M * born; i++) {
          const a = turn + i / M * TAU * 1.12, rr = R * (1.3 + i / M * 0.17), ax = cx + cos(a) * rr, ay = cy + sin(a) * rr;
          if (ax > gx - 70 * S && ay > gy - 250 * S) continue;
          x.save(); x.translate(cx + cos(a) * rr, cy + sin(a) * rr); x.rotate(a + PI / 2);
          put(x, dancer((beat + i) % 4, i % 2), pal, 0, 0, S * 0.62, 1, 1, 0.62); x.restore();
        }
        /* five helpers */
        const spot = i => { const a = -PI / 2 + i / 5 * TAU; return [cx + cos(a) * R * 0.78, cy + sin(a) * R * 0.74 + R * 0.12]; };
        const adv = [cx - 6 * S, cy + R * 0.2];
        for (let i = 0; i < 5; i++) {
          const q = spot(i), on = at === i + 1, past = at > i + 1 && at < 7, show = on || past || at === 6;
          if (show) {
            x.strokeStyle = HALDI; x.lineWidth = (on ? 3.2 : 2) * max(S, 0.7); x.globalAlpha = on ? 1 : at === 6 ? 0.95 : 0.45; x.setLineDash([3, 8]); x.lineDashOffset = -beat * 4;
            x.beginPath(); x.moveTo(q[0], q[1] - 50 * S); x.quadraticCurveTo((q[0] + adv[0]) / 2, (q[1] + adv[1]) / 2 - 60 * S, adv[0], adv[1] - 60 * S); x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
          }
        }
        for (let i = 0; i < 5; i++) {
          const q = spot(i), on = at === i + 1, t = clamp(born * 5 - i * 0.6), al = at === 0 || on || at === 6 ? 1 : 0.6;
          const f = on ? beat % 4 : floor(beat / 2) % 4, k = on ? 1.5 : 1.28;
          put(x, dancer(f, i % 2), on ? lit : pal, q[0], q[1], S * k, 1, t, al);
          const g = signPut[i];
          put(x, memo('sign' + i, sign[i]), on ? lit : pal, q[0], q[1] - (100 * k + 34) * S + (g[1] * S * k) - (on ? (beat % 4 < 2 ? 3 : 0) : 0), S * k * g[0], 1, t, al, i === 0 ? beat * 0.03 : 0);
        }
        /* the one who speaks */
        const sp = at === 6 || at === 7;
        put(x, tarpa(sp ? beat % 2 : 0), at === 6 ? lit : pal, adv[0], adv[1], S * (at === 6 ? 1.75 : 1.55), 1, born, at === 0 || sp ? 1 : 0.75);
        /* farmer and gatekeeper */
        put(x, asker, pal, fx, fy, S * 1.45, -1, born, at === 0 || at >= 6 ? 1 : 0.55);
        put(x, gate, at === 7 ? lit : pal, gx, gy, S * 1.4, 1, born, at === 7 ? 1 : 0.55);
        const dash = (a, b, bend, dir) => { x.strokeStyle = HALDI; x.lineWidth = 3.2 * max(S, 0.7); x.setLineDash([3, 9]); x.lineDashOffset = dir * beat * 4; x.beginPath(); x.moveTo(a[0], a[1]); x.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + bend, b[0], b[1]); x.stroke(); x.setLineDash([]); };
        const bell = [adv[0] + 95 * S, adv[1] - 10 * S];
        if (at === 0) dash([fx - 26 * S, fy - 120 * S], [cx + R * 0.2, cy + R * 0.1], -R * 0.35, 1);
        if (at === 7) { dash(bell, [gx - 20 * S, gy - 70 * S], R * 0.12, -1); dash([gx + 62 * S, gy - 80 * S], [fx - 34 * S, fy - 80 * S], -12, -1); }
        if (sp) { x.strokeStyle = HALDI; x.lineWidth = 3; for (let i = 0; i < beat % 4; i++) { x.beginPath(); x.arc(adv[0] + 80 * S, adv[1] - 46 * S, (26 + i * 16) * S, -0.35, 1.1); x.stroke(); } }
        wall.style.transform = `translate3d(${-(p * 320) % 640}px,0,0)`;
      },
    });
  }

  /* ---------------- proof ---------------- */
  {
    const box = $('#bars');
    window.MODELS.forEach(([name, kind, v, claim], i) => {
      const r = document.createElement('div'); r.className = 'row' + (i ? '' : ' best'); r.setAttribute('role', 'row');
      const a = document.createElement('div'); a.className = 'name'; a.setAttribute('role', 'cell'); a.textContent = name;
      const k = document.createElement('span'); k.textContent = 'learned from ' + kind; a.append(k);
      const t = document.createElement('div'); t.className = 'track'; t.setAttribute('role', 'cell'); t.style.cssText = `--n:${v * 0.9};--c:${(claim || 0) * 0.9}`;
      t.title = `${name}: ${v}% of 215 field photos` + (claim ? `, advertised ${claim}%` : '');
      const fill = document.createElement('i'); fill.className = 'fill';
      const val = document.createElement('span'); val.className = 'val'; val.textContent = v.toFixed(1) + '%';
      if (claim) { const c = document.createElement('i'); c.className = 'claim'; const s = document.createElement('span'); s.className = 'said99'; s.textContent = 'advertised 99.83%'; t.append(c, s); }
      t.append(fill, val); r.append(a, t); box.append(r);
    });
    grow($$('.track', box), 80, 1100);
  }

  /* ---------------- doors ---------------- */
  {
    const sec = $('#reach'), c = surface($('canvas', sec)), x = c.ctx, cols = $$('.doors > div', sec);
    const sky = { ...pal };
    add(sec, {
      live: true, surf: [c],
      draw(p, beat) {
        c.clear();
        const b = c.canvas.getBoundingClientRect(), { w } = c, dr = $('.doors', sec).getBoundingClientRect(), stacked = cols[0].getBoundingClientRect().top !== cols[1].getBoundingClientRect().top;
        const base = cols[0].getBoundingClientRect().top - b.top - (stacked ? 30 : 46), L = dr.left - b.left, W = dr.width, cxs = cols.map((e, i) => stacked ? L + W * (0.18 + i * 0.32) : (() => { const q = e.getBoundingClientRect(); return q.left - b.left + min(150, q.width * 0.36); })());
        const top = dr.top - b.top, H = base - top, wallH = H * 0.5, s = H / 400, dh = wallH * 0.7, dw = min(dh * 0.58, W * 0.12);
        /* night */
        const r = rng(14); x.fillStyle = RICE;
        for (let i = 0; i < 60; i++) { const sx = r() * w, sy = r() * (top + H * 0.3), tw = (i * 7 + beat) % 31 === 0 ? 0.25 : 1; x.globalAlpha = r.n(0.35, 0.95) * tw; if (sx < w * 0.62 && sy < top * 0.95) continue; x.beginPath(); x.arc(sx, sy, r.n(0.9, 2.2), 0, TAU); x.fill(); }
        x.globalAlpha = 1;
        put(x, memo('moon2', () => Warli.moon(46)), sky, w * (stacked ? 0.84 : 0.86), top * (stacked ? 0.55 : 0.5), min(1.2, s * 1.3));
        /* house */
        const x0 = L - (stacked ? 4 : 30), x1 = stacked ? L + W + 4 : min(w - 30, max(...cxs) + W * 0.2), eave = base - wallH, ridge = base - H * (stacked ? 0.88 : 0.95);
        const house = memo(`house${round(W)}-${round(H)}-${round(x1)}`, () => {
          const k = new Ink(6), hs = [], rf = [];
          for (let q = x0; q <= x1; q += 11) if (!cxs.some(cx => abs(q - cx) < dw / 2 + 12)) hs.push([q + k.r.j(1), base, q + k.r.j(1), eave]);
          k.hairs(hs, 2, undefined, 6);
          k.line([[x0, base], [x0, eave]], 5); k.line([[x1, base], [x1, eave]], 5);
          const inL = x0 + (x1 - x0) * 0.09, inR = x1 - (x1 - x0) * 0.09, ov = stacked ? 8 : 26;
          k.line([[x0 - ov, eave + 8], [inL, ridge], [inR, ridge], [x1 + ov, eave + 8], [x0 - ov, eave + 8]], 5);
          const rows = 7;
          for (let i = 1; i < rows; i++) { const t = i / rows, y = lerp(ridge, eave + 8, t), a = lerp(inL, x0 - ov, t) + 8, z = lerp(inR, x1 + ov, t) - 8; for (let q = a; q < z; q += 13) rf.push([q, y - 10, q + (i % 2 ? 8 : -8), y]); }
          k.hairs(rf, 2, undefined, 14);
          let tri = []; for (let q = inL; q < inR - 12; q += 24) k.tri(q, ridge - 2, q + 20, ridge - 2, q + 10, ridge - 18);
          return k;
        });
        house.draw(x, sky, part(p, 0.12, 0.42));
        x.strokeStyle = pal.main; x.lineWidth = 4; x.beginPath(); x.moveTo(0, base + 2); for (let q = 0; q <= w; q += 22) x.lineTo(q, base + 2 + sin(q * 0.07) * 1.4); x.stroke();
        /* doors: ajar, open, shut */
        const open = [0.5, 1, 0].map((v, i) => v * soft(part(p, 0.3 + i * 0.05, 0.5 + i * 0.05)));
        cxs.forEach((cx, i) => {
          const o = open[i], l = cx - dw / 2, rr = cx + dw / 2, ty = base - dh;
          x.fillStyle = '#12182f'; x.fillRect(l, ty, dw, dh);
          if (o > 0.02) {
            x.fillStyle = HALDI; x.globalAlpha = 0.95; x.fillRect(l + dw * (1 - o), ty, dw * o, dh);
            x.globalAlpha = 0.22; x.beginPath(); x.moveTo(l + dw * (1 - o), base); x.lineTo(rr, base); x.lineTo(rr + dw * 0.9 * o, base + 44); x.lineTo(l + dw * (1 - o) - dw * 0.5 * o, base + 44); x.closePath(); x.fill(); x.globalAlpha = 1;
          }
          const k = memo(`dr${i}-${round(dw)}-${round(dh)}-${round(cx)}-${round(o * 12)}-${round(base)}`, () => {
            const q = new Ink(30 + i), hs = [], e = l + dw * (1 - o * 0.86);
            q.line([[l, base], [l, ty], [rr, ty], [rr, base]], 5);
            q.line([[l, ty], [e, ty + (o * dh) * 0.05], [e, base - (o * dh) * 0.03 + o * 8], [l, base]], 3.4);
            for (let m = 1; m < 4; m++) hs.push([lerp(l, e, m / 4), ty + 4, lerp(l, e, m / 4), base - 3]);
            hs.push([l, ty + dh * 0.33, e, ty + dh * 0.34], [l, ty + dh * 0.67, e, ty + dh * 0.67]);
            return q.hairs(hs, 1.8, undefined, 3);
          });
          k.draw(x, sky, part(p, 0.2 + i * 0.05, 0.4 + i * 0.05));
          /* sign over each door */
          const sy = ty - 16 * s, z = s * (stacked ? 0.68 : 0.8);
          if (i === 0) put(x, memo('hand', () => { const q = new Ink(3); q.curve(-26, 0, 0, -26, 26, 0, 8, 'mark'); q.poly([[-34, -4], [-18, -8], [-16, 8], [-33, 10]], 'mark'); q.poly([[34, -4], [18, -8], [16, 8], [33, 10]], 'mark'); return q; }), sky, cx, sy - 8 * z, z * 0.8);
          if (i === 1) put(x, memo('mob', () => Warli.phoneSet({ w: 30, h: 50, c: 'mark' })), sky, cx, sy + 8 * z, z * 0.85);
          if (i === 2) put(x, memo('plane', () => { const q = new Ink(4); q.poly([[-32, -6], [34, -24], [12, 24], [0, 6]], 'mark'); q.path('M34-24 0 6-4 22', 2.4, 'mark'); return q; }), sky, cx, sy - 4 * z, z * 0.75);
        });
        /* people at the doors */
        const fs = min(1.25, s * 1.06), off = dw * 0.5 + 34 * fs;
        put(x, memo('rp1', () => pose.phone({ seed: 41, turban: 'main' })), sky, cxs[0] + off, base, fs, -1, part(p, 0.28, 0.42));
        if (!stacked) put(x, memo('rp2', () => Warli.person({ woman: 1, seed: 42, arms: [[-0.4, 0.5], [0.6, 1.9]] })), sky, cxs[1] + off, base, fs, -1, part(p, 0.31, 0.45));
        put(x, memo('rp3', () => Warli.person({ child: 1, seed: 43, arms: [[-0.3, -0.1], [2.2, 2.7]] })), sky, cxs[2] + off * 0.9, base, fs * 1.05, -1, part(p, 0.34, 0.48));
      },
    });
  }

  /* ---------------- footer ---------------- */
  {
    const sec = $('.foot'), c = surface($('canvas', sec)), x = c.ctx;
    add(sec, {
      live: true, surf: [c],
      draw(p, beat) {
        c.clear();
        const { w, h } = c, y = h - 26, S = clamp(h / 330, 0.72, 1.35) * (w < 620 ? 0.74 : 1), r = rng(21);
        x.fillStyle = RICE;
        for (let i = 0; i < 90; i++) { x.globalAlpha = r.n(0.3, 1) * ((i * 5 + beat) % 29 === 0 ? 0.2 : 1); x.beginPath(); x.arc(r() * w, r() * h * 0.62, r.n(0.9, 2.2), 0, TAU); x.fill(); }
        x.globalAlpha = 1;
        for (let q = -60, n = 0; q < w + 300; q += 400 * S, n++) put(x, memo('fh' + (n % 3), () => Warli.hills({ seed: 90 + n, n: 4, w: 430, h: 120 })), pal, q, y, S, 1, 1, 0.26);
        put(x, memo('fpalm', () => Warli.palm({ h: 210, seed: 37 })), pal, w * 0.945, y, S, -1);
        put(x, memo('fhut', () => Warli.hut({ seed: 66 })), pal, w * (w < 620 ? 0.76 : 0.83), y, S * 1.05);
        const hx = w * (w < 620 ? 0.76 : 0.83) + 170 * 0.12 * S * 1.05; x.fillStyle = HALDI; x.globalAlpha = 0.9; x.fillRect(hx - 18 * S, y - 70 * S, 36 * S, 70 * S); x.globalAlpha = 1;
        /* the cart, parked */
        const cx = w * (w < 620 ? 0.26 : 0.2);
        x.save(); x.translate(cx, y); x.scale(S, S);
        put(x, memo('whf', () => Warli.wheel(36)), far, -20, -39); put(x, memo('body', () => Warli.cartBody()), pal, 0, 0); put(x, memo('whn', () => Warli.wheel(37, { hub: 'mark' })), pal, -8, -37);
        x.restore();
        if (w > 760) { put(x, memo('fox', () => Warli.ox({ still: 1, seed: 35, bell: 'mark', horn: 'mark' })), pal, cx + 272 * S, y, S * 0.96, -1); }
        /* fire */
        const fx = w * (w < 620 ? 0.5 : 0.63), f = beat % 4;
        put(x, memo('fire' + f, () => { const k = new Ink(50 + f); k.line([[-22, 0], [18, -7]], 5); k.line([[22, 0], [-18, -7]], 5); for (let i = -2; i <= 2; i++) k.tri(i * 7 - 5, -6, i * 7 + 5, -6, i * 6 + k.r.j(5), -22 - k.r.n(0, 24) + abs(i) * 6, 'mark'); return k; }), pal, fx, y, S);
        put(x, memo('fs1', () => pose.squat({ seed: 61, woman: 0, turban: 'mark', legs: [[1.7, -0.45], [1.45, -0.3]] })), pal, fx - 58 * S, y, S);
        if (w > 620) put(x, memo('fs2', () => pose.squat({ seed: 62 })), pal, fx + 60 * S, y, S, -1);
        put(x, memo('dogf', () => Warli.dog({ ph: 0, seed: 8 })), pal, fx - 108 * S, y, S * 0.9, 1);
        x.strokeStyle = pal.main; x.lineWidth = 4; x.beginPath(); x.moveTo(0, y + 2); for (let q = 0; q <= w; q += 20) x.lineTo(q, y + 2 + sin(q * 0.06) * 1.5); x.stroke();
        for (let q = 10, n = 0; q < w; q += 70 * S, n++) put(x, memo('fg' + (n % 4), () => plant.grass({ seed: 30 + n })), pal, q, y + 2, S, 1, 1, 0.7);
      },
    });
  }

  /* Fill these in when they exist. Empty ones stay hidden. */
  const LINKS = { 'Get the app': '', 'Open Telegram': '', 'See the code': '', 'Write to us': '' };
  const more = $('.extra');
  Object.entries(LINKS).filter(([, u]) => u).forEach(([t, u], i) => { const a = document.createElement('a'); a.href = u; a.textContent = t; if (i) more.append('  '); more.append(a); more.hidden = false; });

  KS.start();
})();
