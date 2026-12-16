/* The day: one wall painting, eight stops wide. Scrolling drives the cart. */
(() => {
  'use strict';
  const { lerp, clamp, rng, Ink, pose, plant } = Warli;
  const { put, memo, pal, far, surface, add, calm, HALDI, RICE } = KS;
  const TAU = Math.PI * 2, { sin, cos, min, max, floor, round, abs } = Math;
  const sec = document.querySelector('.journey'), stage = sec.querySelector('.stage'), wall = stage.querySelector('.wall');
  const caps = [...stage.querySelectorAll('.cap')], LAST = caps.length - 1;
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const WALLS = ['#7a2e1b', '#7d3419', '#20223f', '#80531c', '#5b5524', '#2b3540', '#86401c', '#7a2e1b'].map(hex);
  //            x, y, strength at each stop (laptop), then the same for a phone
  const SUN = [[0.84, 0.21, 1], [0.83, 0.2, 1], [0.95, 0.78, 0], [0.92, 0.2, 1], [0.65, 0.215, 1], [0.62, 0.1, 0], [0.8, 0.22, 1], [0.64, 0.21, 1]];
  const SUNT = [[0.83, 0.52, 1], [0.84, 0.46, 1], [0.9, 0.6, 0], [0.18, 0.46, 1], [0.45, 0.42, 1], [0.2, 0.45, 0], [0.86, 0.46, 1], [0.2, 0.45, 1]];
  const mix = (arr, p) => { const i = clamp(floor(p), 0, arr.length - 2), u = clamp(p - i); return arr[i].map((v, k) => lerp(v, arr[i + 1][k], u)); };
  const ease = u => u * u * u * (u * (u * 6 - 15) + 10);
  const frameOf = (n, k = 10) => ((round((((n % TAU) + TAU) % TAU) / TAU * k) % k) + k) % k;

  /* ---------- layout ---------- */
  function build(W, H) {
    const tall = W < H * 0.85;
    const S = tall ? clamp(W / 520, 0.6, 1.25) : clamp(min(H / 720, W / 1080), 0.5, 1.9);
    const PW = W * (tall ? 1.3 : 1.05), Y1 = H * (tall ? 0.655 : 0.7), Y2 = H * (tall ? 0.805 : 0.885);
    const G = { W, H, S, PW, Y1, Y2, tall, far: [], mid: [], main: [], near: [] };
    const pick = v => (Array.isArray(v) ? v[tall ? 1 : 0] : v);
    G.at = (i, sx, f = 1) => sx * W + i * PW * f;
    const obj = (list, x, ink, q = {}) => list.push({ f: 1, flip: 1, a: 1, w: 150, dur: 0.8, t: calm ? 1 : 0, y: Y1, ...q, x, ink, s: (q.s || 1) * S });
    const P = (i, sx, ink, q = {}) => {
      const v = pick(sx);
      if (v == null) return;
      const f = q.f || 1, o = { ...q, y: (q.y === undefined ? Y1 : q.y) + (q.dy || 0) * S };
      if (i === 0 && !calm) o.t = -v * 0.9;
      obj(G.main, G.at(i, v, f) + (q.dx || 0) * S, ink, o);
    };
    const R = rng(5);

    /* far hills, middle trees, grass, near plants */
    for (let x = -120, n = 0, end = W + LAST * PW * 0.3 + 400; x < end; x += 450 * S, n++) obj(G.far, x, memo('hill' + (n % 3), () => Warli.hills({ seed: 60 + n, n: 4 + (n % 2), w: 430 + (n % 3) * 60, h: 150 })), { f: 0.3, s: 1.0, a: 0.34, w: 330, t: 1 });
    for (let x = -40, n = 0, end = W + LAST * PW * 0.6 + 300; x < end; x += R.n(230, 520) * S, n++) {
      const v = n % 5, ink = memo('mid' + v, () => v === 2 ? Warli.palm({ h: 125, seed: 70 }) : v === 4 ? Warli.roundTree({ h: 120, R: 52, n: 11, seed: 71 }) : Warli.tree({ h: 118 + v * 9, seed: 72 + v, n: 10, leaf: 7, step: 6 }));
      obj(G.mid, x, ink, { f: 0.6, a: 0.46, t: 1 });
    }
    for (let x = -W * 0.3, end = W * 1.4 + LAST * PW; x < end; x += R.n(34, 110) * S) obj(G.main, x, memo('g' + floor(R() * 5), () => plant.grass({ seed: 1 + floor(x) })), { a: 0.75, w: 20, dur: 0.3, y: Y1 + R.n(-1, 3), z: -1 });
    for (let x = -60, n = 0, end = W + LAST * PW * 1.28 + 300; x < end; x += R.n(240, 620) * S, n++) if (!tall || x > W * 1.05) obj(G.near, x, memo('near' + (n % 3), () => (n % 3 ? plant.paddy({ seed: 80 + n }) : plant.onion({ seed: 80 + n }))), { f: 1.28, s: tall ? 1.7 : 1.45, y: H + 5, w: 60, t: 1 });

    const tree = (n, o) => memo('t' + n, () => (n < 4 ? Warli.tree(o) : n < 6 ? Warli.roundTree(o) : Warli.palm(o)));

    /* stop 0: the village */
    P(0, [0.94, 0.965], tree(6, { h: 300 }), { w: 110, dur: 1.4 });
    P(0, [0.795, 0.7], memo('hut0', () => Warli.hut()), { s: 1.16, w: 130, dur: 1.5 });
    P(0, [0.662, null], memo('gran', () => Warli.granary()), { s: 1.1, w: 60, dur: 1.2 });
    P(0, [0.555, 0.34], null, { fn: pounding, w: 80 });
    P(0, [0.715, 0.5], null, { fn: hens, w: 60 });
    P(0, [0.885, null], memo('kid', () => Warli.person({ child: 1, arms: [[-2.3, -2.6], [0.5, 0.2]] })), {});
    P(0, [1.04, 1.2], tree(0, { h: 185, seed: 31 }), { w: 130, dur: 1.4 });

    /* stop 1: ploughing */
    P(1, [0.52, 0.28], null, { fn: ploughing, w: 320 });
    P(1, [0.93, null], tree(4, { h: 250, R: 100, seed: 33 }), { w: 140, dur: 1.5 });
    P(1, [0.83, 0.93], memo('walker', () => pose.pot({ seed: 8 }, 0.9)), {});
    P(1, [1.07, 1.18], tree(1, { h: 180, seed: 9, spread: 0.5 }), { w: 130, dur: 1.4 });

    /* stop 2: asleep */
    P(2, [0.8, 0.72], memo('hut2', () => Warli.hut({ seed: 64, w: 190 })), { s: 1.12, w: 150, dur: 1.4 });
    P(2, [0.635, 0.3], memo('cot', () => Warli.cot()), { s: 1.1, w: 70 });
    P(2, [0.8, 0.72], null, { fn: rooster, dy: -205, w: 40 });
    P(2, [0.94, null], tree(7, { h: 270, bend: -26, seed: 36 }), { w: 110, dur: 1.4 });
    P(2, [0.715, 0.5], memo('dogsleep', () => Warli.dog({ ph: 0 })), {});
    P(2, [0.83, 0.26], null, { fn: moon, y: H * (tall ? 0.45 : 0.22), f: 0.25, w: 60 });
    P(2, [0.5, 0.5], null, { fn: stars, f: 0.18, y: 0, w: W, dur: 2.2 });
    P(2, [1.07, 1.17], tree(5, { h: 175, R: 70, seed: 38 }), { w: 130 });

    /* stop 3: the satellite over the field */
    const row = (i, a, b, gap, key, mk, q = {}) => { for (let sx = a, n = 0; sx <= b; sx += (gap * S) / W, n++) P(i, sx, memo(key + (n % 3), () => mk(n % 3)), { w: 40, dur: 0.6, ...q }); };
    row(3, tall ? 0.12 : 0.555, tall ? 0.98 : 0.85, 58, 'tom', n => plant.tomato({ seed: 41 + n }));
    P(3, [0.945, null], null, { fn: hoeing, w: 80, z: 2 });
    P(3, [0.72, 0.62], null, { fn: overhead, f: 0.8, y: H * (tall ? 0.475 : 0.215), w: W, dur: 0.6, z: 3 });
    P(3, [0.72, 0.62], null, { fn: squares, w: 260, dur: 0.4 });
    P(3, [1.085, 1.18], tree(2, { h: 190, seed: 14 }), { w: 130 });

    /* stop 4: the leaf */
    row(4, tall ? 0.1 : 0.58, tall ? 0.45 : 0.72, 104, 'bigtom', n => plant.tomato({ seed: 46 + n, h: 104 }), { s: 1.7, w: 80 });
    P(4, [0.755, 0.52], memo('squat', () => pose.squat({ face: -1, arms: [[-0.8, -1.2], [-1.0, -1.7]], lean: -0.3, legs: [[-1.5, 0.35], [-1.75, 0.5]] })), { s: 1.15 });
    P(4, [0.885, 0.8], null, { fn: photo, w: 150, y: H * (tall ? 0.6 : 0.56), z: 2, dur: 1.2 });
    P(4, [1.07, 1.18], tree(3, { h: 185, seed: 22, spread: 0.46 }), { w: 130 });

    /* stop 5: hail */
    P(5, [0.72, 0.6], null, { fn: alertArea, w: W, z: 4, dur: 0.5 });
    [[0.9, 0.215, 4], [0.665, 0.235, 5], [1.0, 0.31, 4], [0.79, 0.3, 4]].forEach((c, n) => P(5, [c[0], [0.2, 0.62, 0.95, null][n]], null, { fn: cloudy, cloud: memo('cl' + n, () => Warli.cloud({ n: c[2], R: 34 + n * 2, seed: 71 + n })), y: H * (tall ? [0.5, 0.485, 0.53, 0][n] : c[1]), f: 0.82, s: tall ? 0.8 : 1.05, w: 200, z: 3 }));
    row(5, tall ? 0.52 : 0.8, tall ? 0.95 : 0.98, 50, 'tomlow', n => plant.tomato({ seed: 141 + n, h: 70 }));
    P(5, [0.89, 0.74], null, { fn: cover, w: 190, z: 2 });
    P(5, [0.62, 0.24], null, { fn: ringing, w: 90, z: 2 });
    P(5, [1.085, 1.18], tree(1, { h: 180, seed: 9, spread: 0.5 }), { w: 130 });

    /* stop 6: market */
    P(6, [0.575, 0.2], memo('st0', () => Warli.stall({ c: 'mark', w: 160 })), { s: 1.05, w: 120, dur: 1.2 });
    P(6, [0.815, 0.72], memo('st1', () => Warli.stall({ c: 'fruit', w: 170, seed: 4 })), { s: 1.12, w: 130, dur: 1.2 });
    P(6, [0.56, 0.2], null, { fn: sacks, w: 80 });
    P(6, [0.8, 0.72], null, { fn: weighing, w: 80 });
    P(6, [0.69, 0.46], memo('buyer', () => pose.point({ seed: 12 })), { z: 1 });
    P(6, [0.958, null], memo('carry', () => pose.pot({ seed: 18, face: -1 }, 2.2)), { flip: -1, z: 1 });
    P(6, [0.725, null], memo('lad', () => Warli.person({ child: 1, seed: 3 })), { z: 1 });
    P(6, [1.015, 1.17], tree(2, { h: 190, seed: 14 }), { w: 110 });

    /* stop 7: the next morning */
    row(7, tall ? 0.08 : 0.52, tall ? 0.5 : 0.68, 56, 'sad', n => plant.tomato({ seed: 241 + n, droop: 0.75 }));
    P(7, [0.77, 0.66], null, { fn: answering, w: 90, z: 2 });
    P(7, [0.915, 0.9], memo('hut7', () => Warli.hut({ seed: 69, w: 150, rh: 80 })), { s: 0.95, w: 130, dur: 1.3 });
    P(7, [0.83, 0.8], null, { fn: hours, w: 120, y: H * (tall ? 0.43 : 0.245), z: 2, dur: 1.4 });
    P(7, [1.12, 1.25], tree(0, { h: 185, seed: 31 }), { w: 130 });

    G.main.sort((a, b) => (a.z || 0) - (b.z || 0));
    return G;
  }

  /* ---------- small living scenes ---------- */
  const at = (ctx, x, y, s, fn) => { ctx.save(); ctx.translate(x, y); ctx.scale(s, s); fn(ctx); ctx.restore(); };
  const inAt = (ctx, ink, x, y = 0, s = 1, flip = 1, t = 1, p = pal) => put(ctx, ink, p, x, y, s, flip, t);

  function pounding(ctx, o) {
    const u = o.beat % 10, a = u / 10 * TAU;
    at(ctx, o.sx, o.y, o.s, c => {
      inAt(c, memo('mortar', () => pose.mortar()), 0, 0, 1, 1, o.p);
      inAt(c, memo('pnd' + u, () => pose.pound({ seed: 4 }, a)), -36, 0, 1, 1, o.p);
      inAt(c, memo('pnd2' + u, () => pose.pound({ seed: 9 }, a + Math.PI)), 36, 0, 1, -1, o.p);
    });
  }
  function hens(ctx, o) {
    const k = (floor(o.beat / 3) % 4) === 1 ? 1 : 0, k2 = (floor(o.beat / 4) % 3) === 1 ? 1 : 0;
    at(ctx, o.sx, o.y, o.s, c => {
      inAt(c, memo('hen' + k, () => Warli.hen({ peck: k, comb: 'fruit' })), 0, 0, 1.1, 1, o.p);
      inAt(c, memo('henb' + k2, () => Warli.hen({ peck: k2, seed: 9, comb: 'fruit' })), 44, 2, 0.95, -1, o.p);
      [70, 84, 96].forEach((x, i) => inAt(c, memo('chick', () => Warli.hen({ seed: 3 })), x, 3, 0.4, (o.beat + i * 3) % 14 < 7 ? 1 : -1, o.p));
    });
  }
  function rooster(ctx, o) { at(ctx, o.sx, o.y, o.s, c => inAt(c, memo('roost', () => Warli.hen({ comb: 'fruit', seed: 14 })), 0, 0, 1.35, 1, o.p)); }
  function ploughing(ctx, o) {
    const go = (o.cam - o.G.PW) * 0.1 / o.s, ph = frameOf(go / 13), x0 = clamp(go, -170, 190);
    at(ctx, o.sx, o.y, o.s, c => {
      inAt(c, memo('plow' + ph, () => pose.plough({ turban: 'main' }, ph / 10 * TAU)), x0, 0, 1, 1, o.p);
      inAt(c, memo('pox' + ph, () => Warli.ox({ ph: ph / 10 * TAU + 1, seed: 31 })), x0 + 212, -5, 1, 1, o.p, far);
      inAt(c, memo('poy' + ph, () => Warli.ox({ ph: ph / 10 * TAU, seed: 32 })), x0 + 196, 0, 1, 1, o.p);
      c.strokeStyle = pal.main; c.lineWidth = 2; c.globalAlpha = 0.8;
      for (let i = 0; i < 9; i++) { const x = x0 + 18 - i * 22; c.beginPath(); c.moveTo(x, 7 + (i % 2) * 3); c.lineTo(x - 13, 3 + (i % 2) * 3); c.stroke(); }
    });
  }
  function moon(ctx, o) { put(ctx, memo('moon', () => Warli.moon(46)), pal, o.sx, o.y, o.s, 1, o.p, clamp(1.45 - abs(o.pos - 2) * 1.9)); }
  function cloudy(ctx, o) { put(ctx, o.o.cloud, pal, o.sx, o.y + sin(o.beat * 0.25 + o.o.x) * 1.5, o.s, 1, o.p, clamp(1.7 - abs(o.pos - 5) * 2)); }
  function stars(ctx, o) {
    const r = rng(8), { W, H, tall } = o.G;
    ctx.fillStyle = RICE;
    for (let i = 0; i < 70; i++) {
      const x = o.sx + r.j(W * 0.95), y = H * r.n(tall ? 0.43 : 0.06, tall ? 0.6 : 0.55), q = r.n(1, 2.6), tw = (i + o.beat) % 23 === 0 ? 0.3 : 1;
      if (i / 70 > o.p) break;
      ctx.globalAlpha = r.n(0.45, 1) * tw * clamp(1.5 - abs(o.pos - 2) * 1.7);
      ctx.beginPath();
      if (i % 4) ctx.arc(x, y, q, 0, TAU); else { ctx.moveTo(x - q * 2, y); ctx.lineTo(x + q * 2, y); ctx.moveTo(x, y - q * 2); ctx.lineTo(x, y + q * 2); ctx.strokeStyle = RICE; ctx.lineWidth = 1.4; ctx.stroke(); }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function hoeing(ctx, o) {
    const u = [0, 0, 1, 2, 3, 4, 5, 5, 4, 3, 2, 1][o.beat % 12], ph = -Math.PI / 2 + u / 5 * Math.PI;
    at(ctx, o.sx, o.y + 4, o.s * 1.12, c => inAt(c, memo('hoe' + u, () => pose.hoe({ seed: 6, face: -1 }, ph)), 0, 0, 1, -1, o.p));
  }
  function overhead(ctx, o) {
    const { G } = o, fade = clamp(1.6 - abs(o.pos - 3) * 2.2), gx = G.at(3, G.tall ? 0.62 : 0.72) - o.cam, hw = (G.tall ? 120 : 165) * o.s, y = o.y + sin(o.beat * 0.4) * 1.5;
    if (o.p > 0.5) {
      ctx.save();
      ctx.strokeStyle = HALDI; ctx.lineWidth = 2.4 * o.s; ctx.setLineDash([3 * o.s, 9 * o.s]); ctx.lineDashOffset = -o.beat * 4;
      for (const q of [-1, -0.5, 0, 0.5, 1]) { ctx.globalAlpha = (abs(q) === 1 ? 1 : 0.5) * fade; ctx.beginPath(); ctx.moveTo(o.sx, y + 42 * o.s); ctx.lineTo(gx + q * hw, G.Y1 + 16 * o.s); ctx.stroke(); }
      ctx.restore();
    }
    put(ctx, memo('sat', () => Warli.satellite()), pal, o.sx, y, o.s * (G.tall ? 0.85 : 1.15), 1, o.p, fade, -0.1);
  }
  function squares(ctx, o) {
    const { G } = o, q = (G.tall ? 24 : 34) * o.s, n = floor(clamp((o.pos - 2.62) / 0.42) * 27);
    const r = rng(3);
    for (let i = 0; i < 27; i++) {
      const cx = i % 9, ry = floor(i / 9), x = o.sx + (cx - 4) * q, y = G.Y1 + 20 * o.s + ry * q * 0.72;
      ctx.globalAlpha = i < n ? r.n(0.35, 1) : 0.0; r();
      ctx.fillStyle = pal.mark;
      ctx.fillRect(x - q * 0.43, y, q * 0.86, q * 0.6);
    }
    ctx.globalAlpha = 1;
  }
  function photo(ctx, o) {
    const g = o.G, s = o.s * (g.tall ? 0.62 : 1), w = 172, h = 258;
    const wx = g.at(4, g.tall ? 0.52 : 0.755) - o.cam - 25 * o.s, wy = g.Y1 - 46 * o.s;
    ctx.save(); ctx.fillStyle = HALDI; ctx.translate(wx, wy); ctx.rotate(-0.2); ctx.fillRect(-5 * o.s, -9 * o.s, 10 * o.s, 17 * o.s); ctx.restore();
    if (o.p > 0.4) { ctx.save(); ctx.strokeStyle = HALDI; ctx.lineWidth = 2.2 * o.s; ctx.setLineDash([3 * o.s, 8 * o.s]); ctx.lineDashOffset = -o.beat * 3; for (const d of [-h * 0.96, -8]) { ctx.beginPath(); ctx.moveTo(wx + 8 * o.s, wy); ctx.lineTo(o.sx - (w / 2) * s, o.y + d * s); ctx.stroke(); } ctx.restore(); }
    at(ctx, o.sx, o.y, s, c => {
      inAt(c, memo('ph4', () => Warli.phoneSet({ w, h, c: 'mark' })), 0, 0, 1, 1, 1);
      inAt(c, memo('lf4', () => Warli.leaf({ L: 168, spots: [[-0.12, 0.5, 0.09], [0.14, 0.34, 0.065], [0.06, 0.7, 0.06]] })), 2, -52, 1, 1, o.p);
      if (o.p >= 1) { c.strokeStyle = HALDI; c.lineWidth = 2.6; const b = 60 + (o.beat % 8 < 4 ? 2 : 0); for (const [a, d] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { c.beginPath(); c.moveTo(a * b, -138 + d * 72); c.lineTo(a * b, -138 + d * 92); c.lineTo(a * (b - 20), -138 + d * 92); c.stroke(); } }
    });
  }
  function arcs(c, x, y, n, dir = 1) {
    c.strokeStyle = HALDI; c.lineWidth = 3.4;
    for (let i = 0; i < n; i++) { c.beginPath(); c.arc(x, y, 14 + i * 10, -0.95 + (dir < 0 ? Math.PI : 0), 0.35 + (dir < 0 ? Math.PI : 0)); c.stroke(); }
  }
  function ringing(ctx, o) {
    at(ctx, o.sx, o.y, o.s * 1.15, c => {
      const ink = memo('ph5', () => pose.phone({ seed: 5, turban: 'main' }));
      inAt(c, ink, 0, 0, 1, 1, o.p);
      if (o.p >= 1) { const h = ink.at.hands[1]; arcs(c, h[0] + 3, h[1] - 6, o.beat % 4); arcs(c, h[0] - 3, h[1] - 6, 0); }
    });
  }
  function answering(ctx, o) {
    at(ctx, o.sx, o.y, o.s * 1.15, c => {
      const ink = memo('ph7', () => pose.phone({ seed: 15, turban: 'main' }));
      inAt(c, ink, 0, 0, 1, 1, o.p);
      if (o.p >= 1) { const h = ink.at.hands[1]; arcs(c, h[0] + 3, h[1] - 6, floor(o.beat / 2) % 4); }
      inAt(c, memo('wife7', () => Warli.person({ woman: 1, seed: 16, arms: [[-0.5, 0.9], [0.4, 0.1]] })), -52, 0, 0.96, 1, o.p);
    });
  }
  function cover(ctx, o) {
    const f = [0, 1, 2, 1][o.beat % 4];
    at(ctx, o.sx, o.y, o.s, c => {
      inAt(c, memo('cv1', () => pose.shout({ seed: 2, arms: [[-0.5, -0.4], [2.1, 2.5]] })), -98, 0, 1.08, 1, o.p);
      inAt(c, memo('cv2', () => pose.shout({ seed: 3, woman: 1, arms: [[-2.1, -2.5], [0.5, 0.4]] })), 98, 0, 1.08, 1, o.p);
      if (o.p > 0.6) {
        const k = memo('tarp' + f, () => { const n = new Ink(f + 1), hs = []; n.cut([[-72, -116], [0, -104 - f * 3], [72, -116], [90, -78], [0, -84 + f * 2], [-90, -78]]); n.line([[-72, -116], [-36, -108 - f * 2], [0, -104 - f * 3], [36, -108 - f * 2], [72, -116], [92, -78], [46, -84 + f * 2], [0, -82 - f], [-46, -84 + f * 2], [-92, -78], [-72, -116]], 3); for (let i = -6; i <= 6; i++) hs.push([i * 11.5, -108 - f, i * 14, -84]); n.hairs(hs, 1.8); return n; });
        inAt(c, k, 0, 0, 1, 1, 1);
      }
    });
  }
  function alertArea(ctx, o) {
    const { W, H, S, Y1, Y2, tall } = o.G, l = o.sx - W * (tall ? 0.52 : 0.245), r = o.sx + W * (tall ? 0.36 : 0.265), t = H * (tall ? 0.465 : 0.36), b = lerp(Y1, Y2, 0.42);
    if (o.p <= 0) return;
    const pts = [[l + 20 * S, t + 46 * S], [lerp(l, r, 0.22), t], [lerp(l, r, 0.52), t + 26 * S], [lerp(l, r, 0.8), t - 8 * S], [r, t + 60 * S], [r - 14 * S, lerp(t, b, 0.6)], [r + 8 * S, b - 8 * S], [lerp(l, r, 0.6), b], [lerp(l, r, 0.25), b - 10 * S], [l, b + 6 * S], [l + 10 * S, lerp(t, b, 0.5)]];
    ctx.save();
    ctx.strokeStyle = HALDI; ctx.lineWidth = 3 * S; ctx.setLineDash([13 * S, 10 * S]); ctx.lineDashOffset = -o.beat * 3;
    ctx.globalAlpha = clamp(1 - abs(o.pos - 5) * 1.5) * o.p;
    ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.stroke();
    ctx.restore();
  }
  function sacks(ctx, o) {
    at(ctx, o.sx, o.y, o.s, c => {
      [[-44, 0, 1], [-4, 0, 1.08], [38, 0, 0.98], [-24, -38, 0.92], [18, -40, 0.95]].forEach((q, i) => inAt(c, memo('sack' + i, () => Warli.sack({ seed: 80 + i })), q[0], q[1], q[2], 1, o.p));
      inAt(c, memo('sell', () => Warli.person({ seed: 23, arms: [[-0.3, 0.2], [1.2, 2.2]] })), 86, 0, 1, -1, o.p);
    });
  }
  function weighing(ctx, o) {
    const t = [0.2, 0.15, 0.06, -0.04, -0.08, -0.04, 0.06, 0.15][floor(o.beat / 2) % 8];
    at(ctx, o.sx, o.y, o.s, c => {
      const k = memo('beam' + t, () => Warli.scaleBeam({ tilt: t }));
      inAt(c, k, 10, 0, 0.92, 1, o.p);
      if (o.p >= 1) { c.fillStyle = pal.fruit; const q = k.at.l; [[-9, 40], [0, 38], [9, 40], [-4, 32], [5, 32]].forEach(d => { c.beginPath(); c.arc(10 + (q[0] + d[0]) * 0.92, (q[1] + d[1]) * 0.92, 5, 0, TAU); c.fill(); }); }
    });
  }
  function hours(ctx, o) {
    const R = (o.G.tall ? 62 : 92) * o.s, n = round(72 * o.p), left = 53;
    ctx.save(); ctx.translate(o.sx, o.y); ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 - (i / 72) * TAU, gone = i >= left, note = i === 24 || i === 48, r1 = R * (note ? 0.72 : 0.82), r2 = R * (note ? 1.12 : 1);
      ctx.strokeStyle = note ? HALDI : RICE; ctx.globalAlpha = gone ? 0.22 : 1; ctx.lineWidth = (note ? 4.4 : 2.8) * o.s;
      ctx.beginPath(); ctx.moveTo(cos(a) * r1, sin(a) * r1); ctx.lineTo(cos(a) * r2, sin(a) * r2); ctx.stroke();
    }
    if (o.p > 0.7) { ctx.globalAlpha = 1; ctx.fillStyle = RICE; ctx.textAlign = 'center'; ctx.font = `${R * 0.62}px "Yatra One"`; ctx.fillText('53', 0, R * 0.14); ctx.font = `${max(13, R * 0.2)}px Mukta`; ctx.fillText('hours left', 0, R * 0.42); }
    ctx.restore();
  }

  /* ---------- cart ---------- */
  function cart(ctx, G, cam, beat, dt) {
    const s = G.S * (G.tall ? 0.9 : 1.06), x = G.W * (G.tall ? 0.31 : 0.2), y = G.Y2 + 4 * G.S;
    const go = cam / (s * 42), f = frameOf(go), moving = dt > 0.004, tail = [0, 3, 5, 2][floor(beat / 2) % 4];
    const oxen = (seed, off) => { const q = (f + off) % 10; return memo(`ox${seed}-${q}-${tail}`, () => Warli.ox({ ph: q / 10 * TAU, seed, tail, bell: 'mark', horn: 'mark' })); };
    const bump = [0, -1, -1.6, -1, 0, 0.4, 0, -0.6, -1, -0.4][f];
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    if (moving) { ctx.fillStyle = pal.main; const r = rng(beat); for (let i = 0; i < 9; i++) { ctx.globalAlpha = r.n(0.2, 0.7); ctx.beginPath(); ctx.arc(-52 - r() * 78, -r() * 16, r.n(1, 2.6), 0, TAU); ctx.fill(); } ctx.globalAlpha = 1; }
    inAt(ctx, oxen(33, 4), 268, -8, 1, 1, 1, far);
    put(ctx, memo('whf', () => Warli.wheel(36)), far, -20, -39, 1, 1, 1, 1, cam / (36 * s) + 0.2);
    inAt(ctx, memo('body', () => Warli.cartBody()), 0, bump * 0.6);
    const dr = memo('drv' + (f % 3), () => Warli.driver({ sway: (f % 3) - 1 }));
    inAt(ctx, dr, 46, -52 + bump * 0.6);
    put(ctx, memo('whn', () => Warli.wheel(37, { hub: 'mark' })), pal, -8, -37, 1, 1, 1, 1, cam / (37 * s));
    const nx = oxen(34, 0), hand = dr.at.hands[0];
    ctx.strokeStyle = pal.main; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(46 + hand[0], -52 + hand[1]); ctx.quadraticCurveTo(190, -62, 254 + 70, -66); ctx.stroke();
    inAt(ctx, nx, 254, 0);
    const d = frameOf(cam / (s * 17), 8);
    inAt(ctx, memo('dog' + d, () => Warli.dog({ ph: d / 8 * TAU })), -62, 0, 0.92);
    ctx.restore();
  }

  /* ---------- ground that repeats ---------- */
  const TILE = 420;
  function ground(ctx, G, cam) {
    const { W, S, Y1, Y2, H } = G, tw = TILE * S;
    const l1 = memo('l1', () => { const k = new Ink(3), p = []; for (let x = 0; x <= TILE; x += 14) p.push([x, x === 0 || x === TILE ? 0 : k.r.j(1.6)]); return k.line(p, 3.4); });
    const band = memo('band' + round((Y2 - Y1) / S), () => { const k = new Ink(5), hs = [], d = (Y2 - Y1) / S; for (let row = 0; row < 4; row++) for (let x = (row % 2) * 13; x < TILE; x += 26) { const y = 24 + row * (d - 40) / 3.4; hs.push([x + k.r.j(2), y, x + 6 + k.r.j(2), y - 9 - k.r() * 3]); } return k.hairs(hs, 1.8); });
    const road = memo('road', () => { const k = new Ink(7), p = [], q = []; for (let x = 0; x <= TILE; x += 14) { const e = x === 0 || x === TILE; p.push([x, e ? 4 : 4 + k.r.j(1.3)]); q.push([x, e ? 15 : 15 + k.r.j(1)]); } k.line(p, 4); k.line(q, 2); for (let x = 8; x < TILE; x += 30) k.dot(x + k.r.j(6), 25 + k.r.j(2), k.r.n(1.2, 2.6)); return k; });
    const earth = memo('earth', () => { const k = new Ink(9), hs = []; for (let row = 0; row < 7; row++) { const y = 42 + row * 24; if (row % 2) for (let x = 10; x < TILE; x += 20) k.dot(x, y, 2); else { let up = 0; for (let x = 0; x < TILE; x += 10, up ^= 1) hs.push([x, y + (up ? -8 : 0), x + 10, y + (up ? 0 : -8)]); } } return k.hairs(hs, 1.9, undefined, 42); });
    for (let x = -(((cam % tw) + tw) % tw); x < W; x += tw) {
      put(ctx, band, pal, x, Y1, S, 1, 1, 0.34);
      put(ctx, l1, pal, x, Y1, S);
      put(ctx, earth, pal, x, Y2, S, 1, 1, 0.42);
      put(ctx, road, pal, x, Y2, S);
    }
  }

  /* ---------- weather ---------- */
  function storm(ctx, G, pos, beat) {
    const k = clamp(1 - abs(pos - 5) / 0.62);
    if (k <= 0) return 0;
    const { W, H, S, Y2 } = G, n = round(130 * k), r = rng(44);
    ctx.strokeStyle = RICE; ctx.fillStyle = RICE; ctx.lineWidth = 1.7 * S;
    ctx.globalAlpha = 0.55 * k; ctx.beginPath();
    for (let i = 0; i < n; i++) { const x0 = r() * W * 1.2, v = r.n(54, 78), y = ((r() * Y2 + beat * v) % Y2), x = ((x0 - y * 0.16) % W + W) % W; if (G.tall ? y < H * 0.44 : x < W * 0.46 && y < H * 0.62) continue; ctx.moveTo(x, y); ctx.lineTo(x - 3.4 * S, y + 19 * S); }
    ctx.stroke();
    ctx.globalAlpha = k;
    for (let i = 0; i < 34 * k; i++) { const x0 = r() * W * 1.1, v = r.n(80, 104), y = (r() * Y2 + beat * v) % Y2, x = ((x0 - y * 0.1) % W + W) % W; if (G.tall ? y < H * 0.44 : x < W * 0.46 && y < H * 0.62) continue; ctx.beginPath(); ctx.arc(x, y, r.n(2.2, 4) * S, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = 1;
    if (k > 0.45 && beat % 27 < 2) { put(ctx, memo('bolt', () => Warli.bolt({ c: 'mark' })), pal, W * (G.tall ? 0.62 : 0.725), H * (G.tall ? 0.475 : 0.19), S * (G.tall ? 0.8 : 1.35)); return 0.1; }
    return 0;
  }
  function birds(ctx, G, cam, pos, beat) {
    const a = clamp(1 - abs(pos - 0.4) * 0.9) + clamp(1 - abs(pos - 6.6) * 1.2);
    if (a <= 0 || G.tall) return;
    [[0.72, 0.15, 1], [0.745, 0.115, 0.8], [0.69, 0.1, 0.7], [0.75, 0.19, 0.75], [0.675, 0.18, 0.6]].forEach((b, i) => {
      const f = [0, 0.5, 1, 0.5][(floor(beat / 2) + i) % 4];
      put(ctx, memo('bird' + f, () => Warli.bird({ flap: f })), pal, G.W * (b[0] - (pos < 3 ? 0 : 0.2)) - (pos < 3 ? cam : cam - 6.2 * G.PW) * 0.12 + beat % 400 * 0.25, G.H * b[1], G.S * 1.25 * b[2], 1, 1, clamp(a));
    });
  }

  /* ---------- one frame ---------- */
  function render(c, G, cam, beat, dt, speed, still) {
    const ctx = c.ctx, pos = cam / G.PW;
    c.clear();
    let busy = false;
    const s = mix(G.tall ? SUNT : SUN, pos), R = (G.tall ? 44 : 84) * G.S;
    if (s[2] > 0.02) put(ctx, memo('sun', () => Warli.sun(70)), pal, s[0] * G.W, s[1] * G.H, R / 70, 1, 1, s[2], beat * 0.012 + cam * 0.0004);
    birds(ctx, G, cam, pos, beat);
    const list = L => {
      for (const o of L) {
        const x = o.x - cam * o.f;
        if (x < -o.w * G.S * 1.7 - 40 || x > G.W + o.w * G.S * 1.7 + 40) continue;
        if (o.t < 1) { if (still) o.t = 1; else if (x < G.W * 0.97) { o.t = min(1, o.t + dt / o.dur); busy = true; } }
        if (o.t <= 0) continue;
        if (o.fn) { o.fn(ctx, { G, o, sx: x, y: o.y, s: o.s, p: clamp(o.t), beat, pos, cam }); ctx.globalAlpha = 1; } else put(ctx, o.ink, pal, x, o.y, o.s, o.flip, o.t, o.a);
      }
    };
    list(G.far); list(G.mid);
    ground(ctx, G, cam);
    list(G.main);
    cart(ctx, G, cam, beat, speed);
    list(G.near);
    const flash = storm(ctx, G, pos, beat);
    const w = mix(WALLS, pos).map(v => round(lerp(v, 255, flash)));
    return { busy, color: `rgb(${w.join()})` };
  }

  /* ---------- wire up ---------- */
  if (calm) {
    caps.forEach((cap, i) => {
      const box = document.createElement('div'), cv = document.createElement('canvas');
      box.className = 'still'; cap.before(box); box.append(cv, cap);
      const c = surface(cv);
      add(box, { surf: [c], layout() { this.G = build(c.w, c.h); }, draw() { const r = render(c, this.G, i * this.G.PW, 3, 1, 0, true); box.style.backgroundColor = r.color; } });
    });
    stage.querySelector('.mural').remove();
  } else {
    const c = surface(stage.querySelector('.mural'));
    let last = -1;
    const cue = stage.querySelector('.cue');
    add(sec, {
      mode: 'pin', live: true, k: 8, surf: [c],
      layout() { this.G = build(c.w, c.h); last = -1; },
      draw(p, beat, dt, me) {
        const G = this.G, v = p * LAST, i = min(LAST - 1, floor(v)), u = v - i, cam = (i + lerp(u, ease(u), 0.74)) * G.PW;
        const speed = last < 0 ? 0 : abs(cam - last) / G.W; last = cam;
        const r = render(c, G, cam, beat, dt, speed, false);
        me.busy = r.busy;
        cue.classList.toggle('gone', p > 0.012);
        stage.style.backgroundColor = r.color;
        wall.style.transform = `translate3d(${-(cam % 640)}px,0,0)`;
        caps.forEach((el, n) => { const dx = n * G.PW - cam, on = abs(dx) < G.W * 1.15; el.style.visibility = on ? '' : 'hidden'; if (on) el.style.transform = `translate3d(${dx}px,0,0)`; });
      },
    });
  }
})();
