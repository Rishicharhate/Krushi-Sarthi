/* The farm: one big wooden wheel, eight stops, a cart that drives it, and a sky hung on strings.
   Each stop has set({...}) so the page and the film can both direct it. */
(() => {
  'use strict';
  const X = window.Toys, { T, C, M, col, rng, clamp, lerp, part, soft, pop, Kit, turn, ball, cyl, pill, ringg, tube, block, cut, leafGeo, TAU, PI } = X;
  const { sin, cos, min, max, abs, floor, round, sqrt } = Math;
  const R = 10, STEP = TAU / 8;
  const put = (g, o, x = 0, y = 0, z = 0, ry = 0, s = 1) => { o.position.set(x, y, z); o.rotation.y = ry; o.scale.multiplyScalar(s); g.add(o); return o; };
  const rand = (seed, n, fn) => { const r = rng(seed), a = []; for (let i = 0; i < n; i++) a.push(fn(r, i)); return a; };
  const hop = (o, b, i = 0, k = 0.05) => { const f = (b + i * 3) % 10; o.position.y = (o.y0 || 0) + [0, 0.5, 1, 0.6, 0, 0, 0, 0, 0, 0][f] * k; o.rotation.z = [0, 0.05, 0, -0.05, 0, 0, 0, 0, 0, 0][f]; };

  /* ---------- the wheel ---------- */
  function disc() {
    const g = new T.Group(), k = new Kit(), r = rng(5);
    /* ground, painted like the land at each stop */
    const land = ['#e0bb82', '#6b452d', '#86a843', '#c39456', '#7b5334', '#8b633b', '#dba568', '#bd8850'], G = 2048, u = G / (R * 2.02);
    const gc = X.board(G, G, (x, w) => {
      x.translate(w / 2, w / 2);
      const at = (a, d) => [sin(a) * d * u, cos(a) * d * u];
      x.fillStyle = '#9a6b3c'; x.beginPath(); x.arc(0, 0, R * 1.005 * u, 0, TAU); x.fill();
      for (let i = 0; i < 8; i++) {
        const a0 = (i - 0.5) * STEP, a1 = (i + 0.5) * STEP;
        x.fillStyle = land[i]; x.beginPath(); x.moveTo(0, 0); for (let q = 0; q <= 20; q++) x.lineTo(...at(lerp(a0, a1, q / 20), 8.5)); x.closePath(); x.fill();
        const base = new T.Color(land[i]);
        for (let q = 0; q < 420; q++) { const a = r.n(a0 + 0.02, a1 - 0.02), d = sqrt(r()) * 8.4, p0 = at(a, d), c = base.clone().multiplyScalar(r() < 0.5 ? r.n(0.84, 0.95) : r.n(1.05, 1.16)); x.strokeStyle = '#' + c.getHexString(); x.globalAlpha = 0.75; x.lineWidth = r.n(2, 6); x.lineCap = 'round'; x.beginPath(); x.moveTo(...p0); x.lineTo(...at(a + r.n(0.006, 0.03) * 6 / max(2, d), d + r.j(0.05))); x.stroke(); }
        x.globalAlpha = 1;
      }
      for (let i = 0; i < 8; i++) { const a = (i + 0.5) * STEP; x.strokeStyle = '#f3e3bd'; x.lineWidth = 9; x.beginPath(); x.moveTo(...at(a, 3)); x.lineTo(...at(a, 8.5)); x.stroke(); for (let d = 3.4; d < 8.4; d += 0.36) { x.fillStyle = C.red; x.beginPath(); x.arc(...at(a, d), 7, 0, TAU); x.fill(); } }
      const ring = (d0, d1, c) => { x.fillStyle = c; x.beginPath(); x.arc(0, 0, d1 * u, 0, TAU); x.arc(0, 0, d0 * u, 0, TAU, true); x.fill(); };
      ring(8.46, 9.78, '#e3c08d'); ring(8.46, 8.53, '#f6e8c6'); ring(9.7, 9.78, '#f6e8c6');
      for (const d of [8.88, 9.36]) for (let i = 0; i < 260; i++) { const a = i / 260 * TAU; x.strokeStyle = r() < 0.5 ? '#cfa56d' : '#c79a60'; x.lineWidth = r.n(7, 13); x.beginPath(); x.moveTo(...at(a, d + r.j(0.015))); x.lineTo(...at(a + 0.022, d + r.j(0.015))); x.stroke(); }
      for (let i = 0; i < 700; i++) { const a = r() * TAU, d = r.n(8.56, 9.68); x.fillStyle = r() < 0.5 ? '#d3ab74' : '#eed3a6'; x.beginPath(); x.arc(...at(a, d), r.n(1.5, 4), 0, TAU); x.fill(); }
      ring(0, 3.0, '#7f9c45'); ring(2.86, 3.0, '#f3e3bd');
    });
    const gt = new T.CanvasTexture(gc); gt.colorSpace = T.SRGBColorSpace; gt.anisotropy = 12;
    const dg = new T.CircleGeometry(R, 120); dg.rotateX(-PI / 2); const uv = dg.attributes.uv, dp = dg.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + dp.getX(i) * u / G, 0.5 - dp.getZ(i) * u / G);
    const top = new T.Mesh(dg, new T.MeshStandardMaterial({ map: gt, roughness: 0.82, envMapIntensity: 0.5 })); top.receiveShadow = true; g.add(top);
    /* lacquered rim with painted petals */
    const cv = X.board(256, 128, (x, w, h) => {
      x.fillStyle = C.red; x.fillRect(0, 0, w, h);
      x.fillStyle = C.black; x.fillRect(0, 0, w, 10); x.fillRect(0, h - 12, w, 12);
      x.fillStyle = C.yellow; x.fillRect(0, 10, w, 7); x.fillRect(0, h - 19, w, 7);
      for (let i = 0; i < 2; i++) {
        const cx = 64 + i * 128, cy = 63;
        x.fillStyle = C.yellow; for (let q = 0; q < 8; q++) { x.save(); x.translate(cx, cy); x.rotate(q * PI / 4); x.beginPath(); x.ellipse(0, -21, 8, 15, 0, 0, TAU); x.fill(); x.restore(); }
        x.fillStyle = i ? C.white : C.green; x.beginPath(); x.arc(cx, cy, 10, 0, TAU); x.fill();
        x.fillStyle = C.green; for (const s of [-1, 1]) for (const d of [-1, 1]) { x.save(); x.translate(cx + s * 64, cy); x.rotate(d * 0.9 * s); x.beginPath(); x.ellipse(0, d * 18, 7, 17, 0, 0, TAU); x.fill(); x.restore(); }
        x.fillStyle = C.white; for (let q = 0; q < 8; q++) { const a = q * PI / 4 + PI / 8; x.beginPath(); x.arc(cx + cos(a) * 36, cy + sin(a) * 36, 3.4, 0, TAU); x.fill(); }
        x.beginPath(); x.arc(cx + 64, cy, 6, 0, TAU); x.fill();
      }
    });
    const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; tx.wrapS = T.RepeatWrapping; tx.repeat.x = 30; tx.anisotropy = 8;
    const rim = new T.Mesh(new T.CylinderGeometry(R + 0.06, R + 0.06, 0.98, 160, 1, true), new T.MeshStandardMaterial({ map: tx, roughness: 0.32 })); rim.position.y = -0.56; rim.receiveShadow = true; g.add(rim);
    const rk = new Kit();
    rk.add('lac', turn([[C.yellow, [[R + 0.06, -0.08], [R + 0.1, -0.05], [R + 0.1, 0.02], [R + 0.02, 0.05], [R - 0.12, 0.05], [R - 0.16, 0]], 2]], 160));
    rk.add('lac', turn([[C.black, [[R + 0.05, -1.4], [R + 0.16, -1.28], [R + 0.16, -1.1], [R + 0.06, -1.03]], 2]], 160));
    rk.add('wood', turn([[C.wood, [[0, -2.4], [R - 1, -2.4], [R - 0.4, -2.2], [R + 0.05, -1.4]]]], 80));
    const rm = rk.make(); rm.traverse(o => { if (o.isMesh || o.geometry) o.castShadow = false; }); g.add(rm);
    /* milestones and tufts along the road */
    for (let i = 0; i < 40; i++) { const a = i / 40 * TAU + 0.04, ms = i % 5 === 0; k.add('lac', X.once(ms ? 'mile' : 'peg', () => ms ? turn([[C.white, [[0, 0], [0.11, 0], [0.11, 0.2]]], [C.yellow, [[0.11, 0.2], [0.11, 0.28], [0.07, 0.35], [0, 0.36]], 3]], 14) : turn([[C.red, [[0, 0], [0.05, 0], [0.045, 0.1]]], [C.white, [[0.045, 0.1], [0.03, 0.16], [0, 0.17]], 2]], 10)), null, { p: [sin(a) * 9.86, 0.04, cos(a) * 9.86] }); }
    g.add(k.make());
    g.add(X.rowOf(X.crops.tuft(1), rand(3, 130, r => { const a = r() * TAU, d = r.n(3.6, 8.3); return [sin(a) * d, 0, cos(a) * d, r() * 6, r.n(0.5, 1)]; })));
    g.add(X.rowOf(X.crops.tuft(2, C.lime), rand(9, 90, r => { const a = r() * TAU, d = r.n(3.4, 8.3); return [sin(a) * d, 0, cos(a) * d, r() * 6, r.n(0.6, 1.2)]; })));
    return g;
  }
  /* plywood hills, one set behind every stop; they rise out of the wheel as the stop arrives */
  const TINT = [['#3f8a4a', '#6fae52', '#4e9aa0'], ['#2f7440', '#5a9a44', '#86b84e'], ['#2f7f6e', '#4d9a98', '#3f78b0'], ['#8f4f2a', '#c07a34', '#d9a03e'], ['#2a3a52', '#3a4e69', '#4d6480'], ['#7e3f3a', '#b0604c', '#c9803f'], ['#8c2f1c', '#b9501f', '#d97a22'], ['#281a4d', '#3f2a6b', '#573b86']];
  function hills(s) {
    const g = new T.Group(), k = new Kit(), r = rng(40 + s * 7);
    for (let L = 0; L < 3; L++) {
      const W = 9.2 - L * 0.9, H = [1.15, 2.2, 3.3][L], ms = [], n = [5, 4, 3][L];
      for (let i = 0; i < n; i++) { const c = -W / 2 + (i + 0.5 + r.j(0.22)) * W / n, h = H * r.n(0.72, 1.12) * (1 - abs(c) / W * 0.62), w = W / n * r.n(0.95, 1.35); ms.push([c, w, h, r() < 0.55 ? r.n(0.16, 0.3) : 0.03]); }
      const y = x => max(0.16, ...ms.map(([c, w, h, f]) => { const d = abs(x - c) / w; return h * (d < f ? 1 - d * 0.12 : max(0, 1 - f * 0.12 - (d - f) * 1.35 / (1 - f * 0.6))); })) * part(W / 2 - abs(x), 0, 0.12);
      const pts = [[-W / 2, -0.1]]; for (let i = 0; i <= 64; i++) { const x = -W / 2 + i / 64 * W; pts.push([x, y(x) + 0.02]); } pts.push([W / 2, -0.1]);
      const z = 3.05 - L * 0.4;
      k.add('wood', cut(pts, 0.09, 0.016), null, { p: [0, 0, z], paint: (px, py, pz) => abs(pz) < 0.03 ? C.wood : TINT[s][L], ao: [0, 0.4, 0.75], uv: [0.5, 0.5] });
      for (let i = 0; i < 26 - L * 5; i++) { const x = -W / 2 + 0.3 + i * (W - 0.6) / (25 - L * 5), yy = y(x) - 0.17; if (yy > 0.2) k.add('lac', X.once('hdot', () => ball(0.034, 8, 6)), i % 2 ? '#fff6de' : C.lemon, { p: [x, yy, z + 0.05], s: [1.25, 1.25, 0.4] }); }
    }
    if (s === 0 || s === 5 || s === 2) k.at({ p: [[-2.15, 0, 2.6, 0, 0, -2.3][s], [1.55, 0, 1.5, 0, 0, 1.6][s], 2.42], s: 0.66 }, q => { q.add('lac', block(0.9, 0.7, 0.5, 0.03), C.white, { p: [0, 0, 0] }); q.add('lac', turn([[C.white, [[0.42, 0.3], [0.4, 0.5], [0.3, 0.9], [0.16, 1.2], [0.1, 1.28]], 3], [C.brass, [[0.1, 1.28], [0.13, 1.34], [0.05, 1.42], [0, 1.5]], 2]], 12)); q.add('lac', cyl(0.018, 0.018, 0.7, 6), C.dark, { p: [0.16, 1.5, 0] }); q.add('cloth', cut([[0, 0], [0.46, 0.06], [0.3, 0.15], [0.46, 0.27], [0, 0.3]], 0.02, 0), C.orange, { p: [0.17, 1.52, 0] }); q.add('lac', block(0.24, 0.4, 0.06, 0.02), C.red, { p: [0, -0.08, 0.24] }); });
    g.add(k.make());
    return g;
  }
  const ridges = (k, x0, x1, z0, dz, n, c = C.soil, r = 0.17) => { for (let i = 0; i < n; i++) k.add('matte', X.once('ridge' + (x1 - x0) + r, () => new T.CapsuleGeometry(r, x1 - x0, 4, 10)), i % 2 ? c : C.soil2, { p: [(x0 + x1) / 2, 0, z0 + i * dz], r: [0, 0, PI / 2], s: [0.5, 1, 1] }); };
  const fieldSpots = (x0, x1, dx, z0, dz, n, seed = 1, s = 1) => { const r = rng(seed), a = []; for (let j = 0; j < n; j++) for (let x = x0 + (j % 2) * dx * 0.4; x <= x1; x += dx) a.push([x + r.j(0.03), 0.07, z0 + j * dz + r.j(0.03), r() * TAU, s * r.n(0.88, 1.1), j, r()]); return a; };

  /* ---------- stops ---------- */
  const stops = [];
  function stop(k, build) { stops[k] = build; }

  /* 0: home */
  stop(0, g => {
    const pops = [], P = (o, ...a) => { put(g, o, ...a); o.s0 = o.scale.x; o.y0 = o.position.y; pops.push(o); return o; };
    const hut = P(X.hut({ lamp: 1 }), 1.75, 0, 5.35, -0.32);
    P(X.mango({ seed: 2 }), -1.5, 0, 4.65, 0.4, 0.95); P(X.palm(), 3.35, 0, 5.0, 0.6, 0.9); P(X.tulsi(), 0.55, 0, 6.75, 0, 0.9); P(X.well(), -2.6, 0, 6.2, 0.3, 0.86);
    const fr = P(X.farmer(), -0.75, 0, 7.15, 0.18, 1.12), wf = P(X.wife(), 0.0, 0, 7.5, -0.08, 1.08), kid = P(X.child(), 0.75, 0, 7.75, -0.3, 1.1);
    const pt = X.pot(); pt.position.y = 0.39; wf.head.add(pt);
    const h1 = P(X.hen(), 1.35, 0, 7.9, 2.2), h2 = P(X.hen(C.brick), 1.75, 0, 7.5, 0.6, 0.9);
    const bk = new Kit(); ridges(bk, -3.6, -1.6, 7.35, 0.42, 3); g.add(bk.make());
    const cab = X.rowOf(X.crops.cabbage(), fieldSpots(-3.5, -1.7, 0.44, 7.35, 0.42, 3, 4)); g.add(cab);
    const bananas = P(X.banana({}), -3.4, 0, 5.2, 0, 0.9);
    return {
      pops,
      set(s, b) {
        const w = (b >> 1) % 6; X.pose(fr, { R: [0.2, 2.5 + [0, 0.2, 0.35, 0.2, 0, -0.1][w], 0.45, 0], L: [0.1, 0.24, 0.35], head: [0, -0.1, [0, 0.04, 0.06, 0.04, 0, 0][w]] });
        X.pose(wf, { R: [0.1, 2.62, 0.5, 0.2], L: [0.15, 0.3, 0.5] });
        hop(kid, b, 1, 0.2); X.pose(kid, { L: [0, 2.4, 0.2], R: [0, 2.4, 0.2] });
        h1.rotation.z = (b % 9) < 2 ? -0.5 : 0; h2.rotation.z = ((b + 4) % 11) < 2 ? -0.5 : 0;
        cab.set((i, q) => ({ k: pop(part(s.in, 0.3 + q[6] * 0.3, 0.75 + q[6] * 0.25)), rz: sin(b * 0.3 + i) * 0.03 }));
        M.glow.emissiveIntensity = s.lamp || 0; hut.lamp.visible = (s.lamp || 0) > 0.05;
      },
    };
  });

  /* 1: the leaf */
  function bigLeaf() {
    const g = new T.Group(), k = new Kit(), L = 2.75, n = 22, wd = t => 1.0 * Math.pow(max(0, sin(PI * Math.pow(t, 0.72))), 0.85), a = [], bb = [];
    for (let i = 1; i < n; i++) { const t = i / n, w = wd(t); a.push([w, t * L]); a.push([w * 0.9, (t + 0.4 / n) * L]); bb.unshift([-w, t * L]); bb.unshift([-w * 0.9, (t + 0.4 / n) * L]); }
    k.add('lac', cut([[0, 0], ...a, [0, L * 1.02], ...bb], 0.14, 0.03), C.leaf, { paint: (x, y, z) => abs(z) < 0.05 ? '#3d6f25' : null });
    k.add('lac', tube([[0.02, -0.75, 0.0], [0, -0.3, 0.04], [0, 0.4, 0.07], [0, 1.6, 0.075], [0, L * 0.96, 0.065]], 0.055, 30, 10), '#c5d96c');
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const t = 0.1 + i * 0.11, w = wd(t + 0.1) * 0.86; k.add('lac', tube([[0, t * L, 0.07], [s * w * 0.5, (t + 0.05) * L, 0.075], [s * w, (t + 0.13) * L, 0.068]], 0.024, 12, 8), '#c5d96c'); }
    g.add(k.make());
    g.spots = [[-0.42, 1.35, 0.25], [0.44, 1.72, 0.2], [0.3, 0.92, 0.16], [-0.24, 2.02, 0.13], [0.6, 1.2, 0.1]].map(([x, y, q], i) => {
      const s = new T.Group(), sk = new Kit();
      sk.add('lac', turn([[C.halo, [[0, 0], [q * 1.36, 0], [q * 1.36, 0.02], [q * 1.28, 0.03]]], [C.spot, [[q * 1.28, 0.03], [q, 0.045], [q * 0.8, 0.045]]], ['#8a4a26', [[q * 0.8, 0.045], [q * 0.66, 0.05]]], [C.spot, [[q * 0.66, 0.05], [q * 0.44, 0.05]]], ['#8a4a26', [[q * 0.44, 0.05], [q * 0.3, 0.054]]], [C.spot, [[q * 0.3, 0.054], [0, 0.056]]]], 26, [0, TAU], 0.004), null, { r: [PI / 2, 0, 0] });
      s.add(sk.make()); s.position.set(x, y, 0.07); g.add(s); s.q = q;
      const rk = new Kit(); rk.add('lac', ringg(q * 1.6, 0.035, 10, 40), C.red); const rg = rk.make(); rg.position.set(x, y, 0.16); g.add(rg); s.ring = rg;
      return s;
    });
    return g;
  }
  function bigPhone(w = 1.75, h = 3.05, t = 0.16) {
    const rr = (W, H, r) => { const s = new T.Shape(); s.moveTo(-W / 2 + r, -H / 2); s.lineTo(W / 2 - r, -H / 2); s.quadraticCurveTo(W / 2, -H / 2, W / 2, -H / 2 + r); s.lineTo(W / 2, H / 2 - r); s.quadraticCurveTo(W / 2, H / 2, W / 2 - r, H / 2); s.lineTo(-W / 2 + r, H / 2); s.quadraticCurveTo(-W / 2, H / 2, -W / 2, H / 2 - r); s.lineTo(-W / 2, -H / 2 + r); s.quadraticCurveTo(-W / 2, -H / 2, -W / 2 + r, -H / 2); return s; };
    const o = rr(w, h, 0.2), hole = rr(w - 0.3, h - 0.62, 0.08); o.holes.push(hole);
    const k = new Kit(); k.add('lac', cut(o, t, 0.035, 8), C.yellow);
    k.add('lac', turn([[C.red, [[0, 0], [0.1, 0], [0.1, 0.03], [0.07, 0.04], [0, 0.045]]]], 20), null, { p: [0, -h / 2 + 0.17, t / 2], r: [PI / 2, 0, 0] });
    k.add('lac', pill(0.03, 0.3, 8), C.black, { p: [0, h / 2 - 0.15, t / 2], r: [0, 0, PI / 2] });
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { k.add('lac', block(0.26, 0.045, 0.045, 0.01), C.red, { p: [x * (w / 2 - 0.36), y * (h / 2 - 0.5), t / 2 - 0.02] }); k.add('lac', block(0.045, 0.26, 0.045, 0.01), C.red, { p: [x * (w / 2 - 0.24), y * (h / 2 - 0.61), t / 2 - 0.02] }); }
    return k.make();
  }
  stop(1, g => {
    const pops = [], P = (o, ...a) => { put(g, o, ...a); o.s0 = o.scale.x; o.y0 = o.position.y; pops.push(o); return o; };
    const bk = new Kit(); ridges(bk, -2.6, 3.4, 4.35, 0.62, 5); g.add(bk.make());
    const spots = fieldSpots(-2.4, 3.3, 0.62, 4.35, 0.62, 4, 6).filter(q => !(q[2] > 5.9 && q[0] > -0.6 && q[0] < 2.2));
    const good = X.rowOf(X.crops.tomato(1, 2), spots), sick = X.rowOf(X.crops.sick(3), spots); g.add(good, sick);
    const hold = new T.Group(); put(g, hold, 0.85, 0, 6.75, -0.1);
    const st = new Kit(); st.add('lac', turn([[C.red, [[0, 0], [0.42, 0], [0.42, 0.06], [0.3, 0.12]], 2], [C.yellow, [[0.3, 0.12], [0.16, 0.2], [0.1, 0.34]], 3]], 28)); const stand = st.make(); hold.add(stand);
    const leaf = bigLeaf(); leaf.position.y = 0.9; hold.add(leaf);
    const fr = P(X.farmer(), -1.15, 0, 7.45, 0.75, 1.14), ph = X.phone(C.yellow, 1.25); ph.position.set(0, -0.06, 0.05); ph.rotation.x = -1.2; fr.arms.R.hand.add(ph);
    const hoe = X.hoe(); hoe.position.set(0.02, -0.2, 0.02); hoe.rotation.x = PI - 0.3; fr.arms.L.hand.add(hoe); hoe.visible = false;
    const n1 = P(X.doll({ hat: 'topi', stache: '#e6e0d4', top: C.white, shawl: C.yellow, trim: C.green }), -2.2, 0, 7.2, 0.85, 1.08), n2 = P(X.doll({ hatc: C.pink, hat2: C.yellow, top: C.blue, trim: C.yellow, shawl: C.green }), -0.1, 0, 7.25, -0.85, 1.08);
    const frame = bigPhone(); hold.add(frame);
    const tag = X.sign(['Early blight'], { w: 1.5, h: 0.42, bg: C.red, ink: '#fff8e6', border: C.yellow }); hold.add(tag);
    const tl = X.threads([[-0.6, 0.2, 0, 9], [0.6, 0.2, 0, 9]]); tag.add(tl);
    return {
      pops, hold, leaf, fr, n1, n2,
      set(s, b) {
        good.set((i, q) => ({ k: pop(part(s.grow, q[6] * 0.5, 0.5 + q[6] * 0.5)) * (1 - soft(part(s.sick || 0, q[6] * 0.6, q[6] * 0.6 + 0.4))), rz: sin(b * 0.25 + q[0] * 2) * 0.035 }));
        sick.set((i, q) => ({ k: soft(part(s.sick || 0, q[6] * 0.6, q[6] * 0.6 + 0.4)) * 0.94, rz: sin(b * 0.25 + q[0] * 2) * 0.03 }));
        const lg = pop(part(s.leaf, 0, 1)); hold.visible = lg > 0.01; leaf.scale.setScalar(max(0.001, lg)); stand.scale.setScalar(max(0.001, min(1, lg * 1.2)));
        leaf.rotation.z = sin(b * 0.2) * 0.02 + (s.shake || 0) * sin(b * 2) * 0.05;
        leaf.spots.forEach((q, i) => { q.scale.setScalar(max(0.001, pop(part(s.spots, i * 0.17, i * 0.17 + 0.3)))); q.ring.scale.setScalar(max(0.001, pop(part(s.rings || 0, i * 0.17, i * 0.17 + 0.3)))); q.ring.rotation.z = b * 0.2; });
        const f = soft(s.frame || 0); frame.visible = f > 0.01; frame.position.set(lerp(3.4, 0.05, f), 2.2, 0.5); frame.rotation.y = lerp(-1.2, 0, f); frame.rotation.z = lerp(-0.35, 0, f);
        const tg = soft(s.tag || 0); tag.visible = tg > 0.01; tag.position.set(0.05, lerp(6.4, 4.1, tg), 0.42); tag.rotation.z = sin(b * 0.4) * 0.03 * (1 - 0.5 * tg);
        hoe.visible = !!s.hoe; const dig = [0, 0.35, 0.8, 1.15, 0.5, 0.05][b % 6];
        X.pose(fr, s.hoe ? { R: [1.0 + dig * 0.8, 0.0, 0.35], L: [1.2 + dig * 0.9, 0.05, 0.25], head: [0.22 - dig * 0.1, 0, 0] } : s.ask ? { R: [0.9, 0.5, 1.6, 0.4], L: [0.3, 0.9, 1.9], head: [0.05, s.ask === 1 ? -0.65 : s.ask === 2 ? 0.65 : 0.25, sin(b * 0.5) * 0.06] } : { R: [1.45, -0.1, 0.35], L: [0.4, 0.2, 0.9], head: [-0.1, 0, 0] });
        ph.visible = !s.ask && !s.hoe; fr.rotation.x = s.hoe ? 0.06 + dig * -0.05 : 0; fr.rotation.y = s.hoe ? 1.3 : s.ask ? 0.05 : 0.75;
        n1.visible = n2.visible = !!s.talk; if (s.talk) { const a1 = s.ask === 1 ? [0, 0.3, 0.5, 0.25][b % 4] : 0, a2 = s.ask === 2 ? [0, 0.3, 0.5, 0.25][b % 4] : 0; X.pose(n1, { R: [0.5 + a1 * 1.6, 0.35, 0.6], L: [0.2, 0.3, 0.4], head: [a1 * -0.2, 0, a1 * 0.2 - 0.05] }); X.pose(n2, { L: [0.5 + a2 * 1.6, 0.35, 0.6], R: [0.2, 0.3, 0.4], head: [a2 * -0.2, 0, 0.05 - a2 * 0.2] }); }
      },
    };
  });

  /* 2: the satellite and its 81 squares */
  const RAMP = [[0.1, '#efe3b4'], [0.3, '#d9cf82'], [0.45, '#a9bf55'], [0.62, '#6f9c3a'], [0.8, '#3d7028'], [0.95, '#1d4a1c']].map(q => [q[0], col(q[1])]);
  const green = (v, out) => { for (let i = 1; i < RAMP.length; i++) if (v <= RAMP[i][0] || i === RAMP.length - 1) { const a = RAMP[i - 1], b = RAMP[i]; return out.copy(a[1]).lerp(b[1], clamp((v - a[0]) / (b[0] - a[0]))); } };
  const MONTH = ['', '', '', '', '', '', '', '', 'August', 'September', 'October', 'November', 'December'];
  stop(2, g => {
    const F = window.FIELD, pops = [], P = (o, ...a) => { put(g, o, ...a); o.s0 = o.scale.x; o.y0 = o.position.y; pops.push(o); return o; };
    const tray = new T.Group(); put(g, tray, 0.75, 0.12, 6.55, -0.06);
    const q = 0.385, side = q * 9, tk = new Kit();
    tk.add('lac', block(side + 0.4, 0.14, side + 0.4, 0.04), C.red, { p: [0, -0.1, 0] }); tk.add('lac', block(side + 0.16, 0.06, side + 0.16, 0.02), C.black, { p: [0, -0.02, 0] });
    for (const s of [-1, 1]) tk.add('lac', block(side + 0.5, 0.14, 0.12, 0.03), C.yellow, { p: [0, 0, s * (side / 2 + 0.14)] }), tk.add('lac', block(0.12, 0.14, side + 0.5, 0.03), C.yellow, { p: [s * (side / 2 + 0.14), 0, 0] });
    tray.add(tk.make());
    const legs = new Kit(); for (const s of [-1, 1]) legs.add('lac', cyl(0.05, 0.05, 2.4, 10), C.green, { p: [s * 1.2, -1.2, 0] }); const prop = legs.make(); tray.add(prop); prop.position.z = -1.5;
    X.mix();
    const tile = new T.InstancedMesh(block(q * 0.93, 0.1, q * 0.93, 0.02), new T.MeshStandardMaterial({ roughness: 0.4 }), 81); tile.castShadow = tile.receiveShadow = true; tile.frustumCulled = false; tray.add(tile);
    const tuft = X.rowOf(X.once('tilecrop', () => { const k = new Kit(), lg = leafGeo(0.26, 0.07, { n: 4, m: 2, curl: 0.9, c: '#6f9c3a', rib: '#a9c95a' }); for (let i = 0; i < 7; i++) k.add('leaf', lg, null, { p: [cos(i * 2.4) * 0.07, 0.04, sin(i * 2.4) * 0.07], r: [0.35 + (i % 3) * 0.2, i * 2.4, 0], ord: 'YXZ' }); return k.geo('leaf'); }), Array.from({ length: 81 }, (_, i) => [0, 0, 0, i * 2.1, 1])); tray.add(tuft);
    const date = X.sign(['15 September'], { w: 1.7, h: 0.36, bg: C.black, ink: '#ffe9b0', border: 0, fs: 0.66 }); date.position.set(0, 0.06, side / 2 + 0.26); date.rotation.x = -0.35; tray.add(date);
    let shown = '';
    const sat = new T.Group(), sm = X.satellite(); sat.add(sm); sat.add(X.threads([[-0.16, 0.24, 0, 9], [0.16, 0.24, 0, 9]])); g.add(sat);
    const beam = new T.InstancedMesh(new T.CylinderGeometry(0.012, 0.012, 1, 5), new T.MeshStandardMaterial({ color: col(C.yellow), roughness: 0.6, emissive: col(C.yellow), emissiveIntensity: 0.25 }), 5); beam.frustumCulled = false; g.add(beam);
    const fr = P(X.farmer(), -1.75, 0, 7.6, 0.6, 1.12);
    P(X.palm({ seed: 9 }), 3.5, 0, 4.7, 0, 0.86); P(X.mango({ seed: 5, fruit: null }), -2.5, 0, 4.7, 0, 0.8);
    const m = new T.Matrix4(), e = new T.Euler(), qt = new T.Quaternion(), v = new T.Vector3(), one = new T.Vector3(1, 1, 1), cc = new T.Color(), white = col('#f4f1e6'), A = new T.Vector3(), B = new T.Vector3(), up = new T.Vector3(0, 1, 0);
    return {
      pops, tray, sat, fr,
      /* s.day is a position in the list of 30 passes; s.sat moves the satellite from 0 to 1 */
      set(s, b) {
        const i = clamp(floor(s.day), 0, 29), u = s.day - i, n = min(29, i + 1), a = F[i], z = F[n];
        tray.rotation.x = lerp(0, 0.82, soft(s.tilt)); tray.position.y = lerp(0.12, 1.62, soft(s.tilt));
        prop.rotation.x = -tray.rotation.x * 1.15;
        const up0 = pop(part(s.in, 0.1, 0.8));
        for (let k = 0; k < 81; k++) {
          const row = floor(k / 9), c9 = k % 9, t = clamp(u * 2.2 - row / 8 * 1.1), rec = t < 0.5 ? a : z, flip = (a.v ? 0 : PI) + ((z.v ? 0 : PI) - (a.v ? 0 : PI)) * soft(t);
          const val = a.v && z.v ? lerp(a.v[k], z.v[k], soft(t)) / 100 : rec.v ? rec.v[k] / 100 : 0;
          const x = (c9 - 4) * q, zz = (row - 4) * q, lift = sin(clamp(t) * PI) * (a.v && z.v ? 0.03 : 0.16);
          e.set(flip + (a.v && z.v ? 0 : 0), 0, 0); m.compose(v.set(x, 0.05 + lift, zz), qt.setFromEuler(e), one.setScalar(max(0.001, up0))); tile.setMatrixAt(k, m);
          const faceUp = cos(flip) > 0; if (faceUp && rec.v) green(val, cc); else cc.copy(white);
          tile.setColorAt(k, cc);
          const sp = tuft.spots[k]; sp[0] = x; sp[1] = 0.1 + lift; sp[2] = zz; sp[4] = faceUp && rec.v ? clamp((val - 0.12) * 1.15) * up0 : 0;
        }
        one.setScalar(1);
        tile.instanceMatrix.needsUpdate = true; if (tile.instanceColor) tile.instanceColor.needsUpdate = true;
        tuft.set((k, sp) => ({ k: 1, rz: sin(b * 0.3 + k) * 0.04 }));
        const d = F[round(s.day)].d.split('-'), txt = `${+d[2]} ${MONTH[+d[1]]}`;
        if (txt !== shown) { shown = txt; const t = X.sign([txt], { w: 1.7, h: 0.36, bg: C.black, ink: '#ffe9b0', border: 0, fs: 0.66 }); date.face.material.map.dispose(); date.face.material.map = t.face.material.map; date.face.material.needsUpdate = true; }
        sat.position.set(lerp(4.6, -1.4, s.sat), 4.35 + sin(b * 0.2) * 0.03, 6.1); sm.rotation.z = -0.1 + sin(b * 0.17) * 0.04; sm.rotation.y = 0.25;
        sat.visible = s.sat > 0.001 && s.sat < 0.999;
        const bm = (s.beam === undefined ? 1 : s.beam) * (1 - part(abs(s.sat - 0.55), 0.3, 0.42));
        beam.visible = bm > 0.02 && sat.visible; tray.updateMatrix();
        [[-4.4, -4.4], [4.4, -4.4], [-4.4, 4.4], [4.4, 4.4], [0, 0]].forEach((p, j) => { A.copy(sat.position); A.y -= 0.36; B.set(p[0] * q, 0.08, p[1] * q).applyMatrix4(tray.matrix); const L = A.distanceTo(B) * bm; v.copy(B).sub(A).normalize(); qt.setFromUnitVectors(up, v); m.compose(A.clone().addScaledVector(v, L / 2), qt, new T.Vector3(1, max(0.001, L), 1)); beam.setMatrixAt(j, m); });
        beam.instanceMatrix.needsUpdate = true;
        X.pose(fr, { R: [0.3, 2.3, 0.6, 0.6], L: [0.1, 0.25, 0.4], head: [-0.28, 0.2, 0] });
      },
    };
  });

  /* 3: soil without a sensor */
  stop(3, g => {
    const pops = [], P = (o, ...a) => { put(g, o, ...a); o.s0 = o.scale.x; o.y0 = o.position.y; pops.push(o); return o; };
    const slab = new T.Group(); put(g, slab, 0.95, 0, 6.35, -0.12);
    const W = 3.1, H = 2.25, k = new Kit(), r = rng(15);
    const layer = y => y > H - 0.1 ? C.grass : y > H - 0.66 ? '#4b2e1f' : y > H - 1.22 ? '#6d452c' : y > H - 1.78 ? '#9a683f' : '#c08f58';
    const gg = new T.BoxGeometry(W, H, 1.0, 48, 110, 3); gg.translate(0, H / 2, 0);
    k.add('matte', gg, null, { paint: (x, y, z) => layer(y + sin(x * 5) * 0.05 + sin(x * 13 + 1) * 0.02), uv: [2, 2] });
    for (let i = 0; i < 46; i++) { const y = r.n(0.1, H - 0.4), q = r.n(0.03, 0.09) * (y < H * 0.5 ? 1.3 : 0.8); k.add('lac', ball(1, 10, 8), r.of(['#8d8378', '#b7a68e', '#6d6258', C.wood]), { p: [r.j(W / 2 - 0.1), y, 0.5], s: [q, q * 0.7, q * 0.5] }); }
    for (let i = 0; i < 3; i++) k.add('lac', tube([[r.j(1.2), 0.5 + i * 0.4, 0.51], [r.j(1.2) * 0.2 + [-0.9, 0.8, -0.3][i], 0.56 + i * 0.4, 0.53], [[-0.7, 1.0, -0.1][i], 0.5 + i * 0.4, 0.51]].sort((a, b) => a[0] - b[0]), 0.025, 14, 8), '#d98a7a');
    /* a frame of lacquered wood holds the slice */
    for (const s of [-1, 1]) k.add('lac', block(0.14, H + 0.2, 1.16, 0.04), C.red, { p: [s * (W / 2 + 0.06), H / 2, 0] });
    k.add('lac', block(W + 0.26, 0.14, 1.16, 0.04), C.red, { p: [0, 0.02, 0] });
    slab.add(k.make());
    const tuft = X.rowOf(X.crops.tuft(3), rand(4, 22, q => [q.j(W / 2 - 0.15), H - 0.02, q.j(0.4), q() * 6, q.n(0.7, 1.2)])); slab.add(tuft);
    const plant = X.rowOf(X.crops.tomato(1, 5), [[0, H - 0.04, 0.2, 0.4, 1.5]]); slab.add(plant);
    const roots = [], mk = (pts, rad) => { const t = new T.Mesh(tube(pts, rad, 22, 7), new T.MeshStandardMaterial({ color: col('#f3e6cc'), roughness: 0.6 })); t.castShadow = true; slab.add(t); roots.push(t); };
    mk([[0, H, 0.5], [0.03, H - 0.5, 0.53], [-0.03, H - 1.1, 0.53], [0.04, H - 1.72, 0.52]], 0.042);
    [[-1, 0.22, 0.95, 0.5], [1, 0.22, 1.05, 0.55], [-1, 0.5, 0.75, 0.75], [1, 0.55, 0.8, 0.75], [-1, 0.85, 0.5, 0.75], [1, 0.95, 0.55, 0.62]].forEach(([s, y, w, d]) => { mk([[0, H - y, 0.52], [s * w * 0.35, H - y - 0.08, 0.54], [s * w * 0.75, H - y - d * 0.45, 0.53], [s * w, H - y - d, 0.51]], 0.026); mk([[s * w * 0.5, H - y - 0.16, 0.53], [s * w * 0.5 + s * 0.05, H - y - 0.34, 0.54], [s * w * 0.42, H - y - 0.56, 0.52]], 0.015); });
    /* the four-inch stick */
    const inch = 0.4, sk = new Kit(); sk.add('lac', block(0.16, 1.95, 0.08, 0.02), C.yellow, { p: [0, -0.8, 0] });
    for (let i = 0; i <= 4; i++) sk.add('lac', block(i === 4 ? 0.3 : 0.2, i === 4 ? 0.06 : 0.035, 0.1, 0.01), i === 4 ? C.red : C.black, { p: [0, -i * inch, 0.01] });
    const stick = new T.Group(); stick.add(sk.make()); stick.position.set(1.12, H, 0.6); slab.add(stick);
    const lab = X.sign(['4 inches'], { w: 0.72, h: 0.26, bg: C.red, ink: '#fff8e6', border: 0, fs: 0.7 }); lab.position.set(0.0, -4 * inch, 0.08); stick.add(lab);
    const fr = P(X.farmer(), -1.6, 0, 7.75, 0.55, 1.14);
    const bk = new Kit(); bk.add('lac', ball(0.085, 20, 16), '#4a2c1c', { s: [1.1, 0.95, 1.05] }); const clod = bk.make(); clod.position.set(0, -0.06, 0.07); fr.arms.R.hand.add(clod);
    /* three kinds of soil on a low table */
    const tb = new Kit(); tb.add('wood', block(1.9, 0.07, 0.6, 0.02), C.wood, { p: [0, 0.4, 0] }); for (const s of [-1, 1]) for (const q of [-1, 1]) tb.add('lac', cyl(0.04, 0.03, 0.4, 10), C.green, { p: [s * 0.85, 0.2, q * 0.22] });
    const table = P(tb.make(), -0.35, 0, 8.3, 0.06);
    const kinds = ['wet', 'medium', 'dry'].map((n, i) => { const q = new Kit(), rr = rng(5 + i); if (i === 0) { q.add('lac', ball(0.19, 26, 18), '#38211a', { p: [0, 0.18, 0] }); for (let j = 0; j < 6; j++) q.add('lac', ball(0.032, 10, 8), '#8fd0ea', { p: [cos(j) * 0.17, 0.12 + (j % 3) * 0.09, abs(sin(j)) * 0.14 + 0.07], s: [1, 1.4, 1] }); } else if (i === 1) q.add('matte', ball(0.19, 26, 18), '#6b442c', { p: [0, 0.18, 0], s: [1.04, 0.94, 1] }); else for (let j = 0; j < 46; j++) { const a = rr() * TAU, d = sqrt(rr()) * 0.24; q.add('matte', ball(rr.n(0.02, 0.06), 7, 6), rr.of(['#b98a5c', '#a5764b', '#caa072']), { p: [cos(a) * d, 0.03 + (0.24 - d) * rr.n(0.1, 0.7), sin(a) * d] }); } const o = q.make(); o.position.set(-0.6 + i * 0.6, 0.44, 0); table.add(o); return o; });
    P(X.mango({ seed: 11, fruit: null }), -2.7, 0, 4.9, 0, 0.8); P(X.banana({ seed: 8 }), 3.4, 0, 5.1, 0.5, 0.95);
    return {
      pops, slab, fr,
      set(s, b) {
        slab.position.y = lerp(-H - 0.12, 0.02, soft(s.rise)); slab.visible = s.rise > 0.01;
        const gr = clamp(s.roots); roots.forEach((m, i) => { const f = i === 0 ? part(gr, 0, 0.6) : part(gr, 0.12 + i * 0.045, 0.5 + i * 0.042), n = m.geometry.index.count; m.geometry.setDrawRange(0, floor(n * f / 3) * 3); });
        stick.position.y = H + lerp(1.75, 0.02, soft(s.stick)); stick.visible = s.stick > 0.01;
        kinds.forEach((o, i) => o.scale.setScalar(max(0.001, pop(part(s.kinds, i * 0.25, i * 0.25 + 0.45))) * (s.pick === i ? 1.18 + sin(b * 0.6) * 0.04 : 1)));
        X.pose(fr, { R: [1.25, 0.1, 1.0 + sin(b * 0.7) * 0.12], L: [0.5, 0.3, 1.1], head: [0.24, 0.1, 0] });
        clod.scale.set(1 + sin(b * 0.7) * 0.06, 1 - sin(b * 0.7) * 0.08, 1); clod.visible = s.kinds > 0.05;
        plant.set(() => ({ k: 1, rz: sin(b * 0.2) * 0.02 }));
      },
    };
  });

  /* 4: hail, and the phone that rings before it */
  stop(4, g => {
    const pops = [], P = (o, ...a) => { put(g, o, ...a); o.s0 = o.scale.x; o.y0 = o.position.y; pops.push(o); return o; };
    const bk = new Kit(); ridges(bk, -2.4, 3.3, 4.4, 0.6, 3); g.add(bk.make());
    const plants = X.rowOf(X.crops.tomato(1, 3), fieldSpots(-2.2, 3.2, 0.6, 4.4, 0.6, 3, 9)); g.add(plants);
    const heap = new T.Group(); put(g, heap, 1.45, 0, 6.75, -0.1);
    const cr = [[-0.72, 0, 0.1, 0.1], [0, 0, 0.05, -0.06], [0.72, 0, 0.12, 0.08], [-0.38, 0.29, 0.08, 0.04], [0.36, 0.29, 0.06, -0.05], [0, 0.58, 0.08, 0.1]].map(([x, y, z, ry], i) => put(heap, X.crate(C.red, 18, 5 + i), x, y, z, ry, 1.15));
    const loose = X.rowOf(X.once('tomball', () => { const k = new Kit(); k.add('lac', ball(0.07, 12, 9), C.red, { s: [1, 0.88, 1] }); return k.geo('lac'); }), rand(8, 26, r => [r.j(1.5), 0.06, r.n(0.3, 1.3), r() * 6, 1]), 'lac'); heap.add(loose);
    /* the yellow sheet */
    const tg = new T.PlaneGeometry(3.3, 2.2, 36, 24); tg.rotateX(-PI / 2);
    const tc = new Float32Array(tg.attributes.position.count * 3), ty = col('#f2b01e'), tb = col(C.red); for (let i = 0; i < tg.attributes.position.count; i++) { const x = tg.attributes.position.getX(i), z = tg.attributes.position.getZ(i), q = abs(x) > 1.46 || abs(z) > 0.93 ? tb : ty; tc.set([q.r, q.g, q.b], i * 3); }
    tg.setAttribute('color', new T.Float32BufferAttribute(tc, 3));
    X.mix(); const tarp = new T.Mesh(tg, M.cloth); tarp.castShadow = tarp.receiveShadow = true; heap.add(tarp);
    const base = tg.attributes.position.array.slice();
    const fall = (x, z) => { const ax = abs(x), az = abs(z - 0.08); const h = ax < 0.4 && az < 0.26 ? 0.98 : ax < 0.8 && az < 0.28 ? 0.69 : ax < 1.14 && az < 0.3 ? 0.4 : 0; return h; };
    const drape = (x, z) => { let h = 0, w = 0; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const q = fall(x + i * 0.11, z + j * 0.11); h = max(h, q - (abs(i) + abs(j)) * 0.055); } return max(h, 0.03 + 0.02 * sin(x * 9) * cos(z * 8)) + 0.03; };
    const fr = P(X.farmer(), -1.35, 0, 7.5, 0.35, 1.14), ph = X.phone(C.yellow, 1.5); ph.position.set(0, -0.05, 0.06); ph.rotation.set(0.1, 0, 0); fr.arms.R.hand.add(ph);
    const wf = P(X.wife(), 3.0, 0, 7.0, -0.7, 1.08), hp = P(X.doll({ hatc: C.pink, hat2: C.yellow, top: C.blue, trim: C.yellow, shawl: C.green }), -0.1, 0, 6.95, 0.5, 1.08);
    const rk = [0.2, 0.32, 0.44].map(q => { const k = new Kit(); k.add('lac', new T.TorusGeometry(q, 0.026, 8, 22, 1.3), C.yellow, { r: [0, 0, -0.65] }); const o = k.make(); put(g, o, -1.0, 1.28, 7.62); return o; });
    /* the warning area, a rope of yellow beads on the ground */
    const loop = Array.from({ length: 64 }, (_, i) => { const a = i / 64 * TAU, e = 0.62, f = v => Math.sign(v) * Math.pow(abs(v), e); return [0.45 + f(cos(a)) * 3.1, 0.07, 6.15 + f(sin(a)) * 2.1, 0, 1]; });
    const rope = X.rowOf(X.once('bead', () => { const k = new Kit(); k.add('lac', ball(0.085, 14, 10), C.yellow); return k.geo('lac'); }), loop, 'lac'); g.add(rope);
    /* clouds on strings */
    const clouds = [[-0.6, 0, 5.6, 1.05, 0.2], [1.7, 0.35, 5.0, 1.25, 0], [3.4, -0.1, 6.2, 0.95, 0.35], [0.7, 0.15, 6.9, 0.85, 0.5]].map(([x, y, z, s, d], i) => { const c = new T.Group(); c.add(X.cloudToy({ c: ['#5f6f86', '#54647b', '#6a7a90', '#7a899c'][i], line: '#aebdd0', seed: i, dark: 1 })); c.add(X.threads([[-0.5, 0.2, 0, 9], [0.5, 0.2, 0, 9]])); put(g, c, x, 0, z, 0, s); c.y1 = 3.95 + y; c.d = d; return c; });
    const blt = new T.Group(); blt.add(X.bolt()); blt.add(X.threads([[0.05, 0.6, 0, 6]])); put(g, blt, 2.5, 2.9, 5.9, -0.1, 1.05);
    const hail = X.rowOf(X.once('hail', () => { const k = new Kit(); k.add('lac', ball(0.06, 10, 8), '#f7fbff'); return k.geo('lac'); }), rand(6, 90, r => [r.n(-3, 4.2), 0, r.n(4.2, 8.2), 0, r.n(0.7, 1.2), r(), r.n(0.8, 1.25)]), 'lac'); g.add(hail);
    const rain = X.rowOf(X.once('drop', () => { const k = new Kit(); k.add('lac', cyl(0.012, 0.018, 0.34, 6), '#bfe0f2'); return k.geo('lac'); }), rand(16, 120, r => [r.n(-3.2, 4.4), 0, r.n(4.0, 8.4), 0, 1, r(), r.n(0.8, 1.2)]), 'lac'); g.add(rain);
    return {
      pops, fr, wf, hp, heap, clouds,
      /* ring, warn, clouds, rain, hail, tarp, hurt: all 0 to 1 */
      set(s, b) {
        plants.set((i, q) => { const hurt = soft(part(s.hurt || 0, q[6] * 0.5, q[6] * 0.5 + 0.5)); return { k: pop(part(s.in, q[6] * 0.3, 0.6 + q[6] * 0.4)), rz: hurt * (q[6] > 0.5 ? 1.25 : -1.25) + sin(b * 0.4 + i) * (0.03 + 0.1 * (s.rain || 0)) * (1 - hurt), rx: 0 }; });
        const near = part(s.in, 0.1, 0.7); cr.forEach((c, i) => { const t = soft(s.hurt || 0); c.scale.setScalar(1.15 * max(0.001, pop(part(near, i * 0.08, i * 0.08 + 0.5)))); c.rotation.z = t * [0, 0, 0, 0.5, -0.7, 1.4][i]; c.position.y = [0, 0, 0, 0.29, 0.29, 0.58][i] - t * [0, 0, 0, 0.16, 0.14, 0.36][i]; c.position.x = [-0.72, 0, 0.72, -0.38, 0.36, 0][i] + t * [0, 0, 0, -0.5, 0.75, 0.5][i]; });
        loose.set((i, q) => ({ k: (s.hurt || 0) > i / 26 ? 1 : 0, y: (b + i) % 5 === 0 && s.hail > 0.4 ? 0.06 : 0 }));
        const tp = s.tarp || 0; tarp.visible = tp > 0.01;
        if (tarp.visible && (tarp.was !== tp || tp < 1)) { tarp.was = tp; const pa = tg.attributes.position, d = soft(part(tp, 0.35, 1)), f = soft(part(tp, 0, 0.35)); for (let i = 0; i < pa.count; i++) { const x = base[i * 3], z = base[i * 3 + 2], sag = (1 - d) * (0.12 * sin(x * 2.2 + b * 0.9) + 0.06 * cos(z * 4 + b)); pa.setXYZ(i, lerp(x * 0.2, x, f), lerp(1.75 + sag + x * x * 0.02, drape(x, z), d), lerp(z * 0.4 + 0.1, z, f) + 0.04); } pa.needsUpdate = true; tg.computeVertexNormals(); }
        const ring = s.ring || 0; rk.forEach((o, i) => { o.visible = ring > 0.05 && (b % 6) > i; }); ph.rotation.z = ring > 0.05 && b % 2 ? 0.16 : 0;
        X.pose(fr, ring > 0.5 || s.call ? { R: [1.85, 0.3, 1.75, 0.12], L: [0.15, 0.3, 0.5], head: [0, -0.1, -0.1] } : s.up ? { R: [0.5, 2.0, 1.7, 0.3], L: [0.1, 0.25, 0.4], head: [-0.38, 0.1, 0] } : s.duck ? { R: [0.4, 2.35, 1.5, 0.5], L: [0.4, 2.35, 1.5, 0.5], head: [0.3, 0, 0] } : { R: [0.15, 0.25, 0.4], L: [0.1, 0.25, 0.4], head: [0, 0, 0] });
        ph.visible = !s.up && !s.duck;
        const busy = tp > 0.02 && tp < 0.98; X.pose(wf, busy ? { L: [0.5, 2.5, 0.3], R: [0.5, 2.2, 0.3] } : { L: [0.2, 0.3, 0.5], R: [0.2, 0.3, 0.5], head: [(s.hurt || 0) * 0.35, 0, 0] }); X.pose(hp, busy ? { L: [0.5, 2.2, 0.3], R: [0.5, 2.5, 0.3] } : { L: [0.2, 0.3, 0.5], R: [0.2, 0.3, 0.5] });
        hp.visible = wf.visible = !s.alone;
        rope.set((i, q) => ({ k: pop(part(s.warn || 0, i / 64 * 0.8, i / 64 * 0.8 + 0.2)) * ((b + i) % 8 < 2 ? 1.25 : 1) }));
        clouds.forEach((c, i) => { const t = soft(part(s.clouds || 0, c.d * 0.6, c.d * 0.6 + 0.65)); c.position.y = lerp(8.4, c.y1, t) + sin(b * 0.15 + i) * 0.03; c.visible = t > 0.005; c.rotation.z = sin(b * 0.13 + i * 2) * 0.02; });
        blt.visible = s.bolt === undefined ? (s.hail || 0) > 0.3 && b % 22 < 3 : !!s.bolt; blt.position.y = 2.75;
        const fallAt = (q, sp) => { const f = (b * sp * q[6] + q[5] * 40) % 40 / 40; return f; };
        hail.set((i, q) => { if (q[5] > (s.hail || 0)) return 0; const f = fallAt(q, 3.4), on = tp > 0.8 && abs(q[0] - 1.45) < 1.1 && abs(q[2] - 6.8) < 0.45 ? 0.95 : 0.06; return f < 0.72 ? { k: 1, y: lerp(4.2, on, f / 0.72) } : { k: 1, y: on + sin((f - 0.72) / 0.28 * PI) * (on > 0.5 ? 0.55 : 0.28), x: (f - 0.72) * (q[5] - 0.5) * 3, z: on > 0.5 ? (f - 0.72) * 2 : 0 }; });
        rain.set((i, q) => { if (q[5] > (s.rain || 0)) return 0; const f = fallAt(q, 2.6); return { k: 1, y: lerp(4.4, 0.2, f), rz: 0.06 }; });
      },
    };
  });

  /* 5: the next morning, 72 hours to report */
  stop(5, g => {
    const pops = [], P = (o, ...a) => { put(g, o, ...a); o.s0 = o.scale.x; o.y0 = o.position.y; pops.push(o); return o; };
    const bk = new Kit(); ridges(bk, -2.4, 3.3, 4.4, 0.6, 3); g.add(bk.make());
    const spots = fieldSpots(-2.2, 3.2, 0.6, 4.4, 0.6, 3, 9), plants = X.rowOf(X.crops.tomato(1, 3), spots), down = X.rowOf(X.crops.sick(3), spots); g.add(plants, down);
    const dial = new T.Group(); put(g, dial, 1.25, 2.02, 6.3, -0.1);
    const k = new Kit(), RR = 1.5;
    k.add('lac', turn([[C.navy, [[0, -0.1], [RR + 0.14, -0.1], [RR + 0.2, -0.05], [RR + 0.2, 0.02]]], [C.yellow, [[RR + 0.2, 0.02], [RR + 0.18, 0.07], [RR + 0.08, 0.07]]], [C.navy, [[RR + 0.08, 0.07], [0.82, 0.05]]], [C.yellow, [[0.82, 0.05], [0.8, 0.08], [0.76, 0.08]]], [C.red, [[0.76, 0.08], [0, 0.09]]]], 72), null, { r: [PI / 2, 0, 0] });
    for (const s of [-1, 1]) k.add('lac', cyl(0.07, 0.09, 2.3, 12), C.red, { p: [s * 0.95, -1.05, -0.16], r: [0, 0, s * -0.16] });
    dial.add(k.make());
    const pegG = turn([[C.white, [[0.05, 0], [0.058, 0.04], [0.058, 0.13], [0.03, 0.17], [0, 0.175]], 2]], 12); X.mix();
    const pegs = new T.InstancedMesh(pegG, new T.MeshStandardMaterial({ roughness: 0.35 }), 72); pegs.castShadow = true; pegs.frustumCulled = false; dial.add(pegs);
    let shown = -1; const num = X.sign(['72', 'hours left'], { w: 1.0, h: 0.9, bg: C.red, ink: '#fff3d6', border: 0 }); num.children[0].visible = false; num.position.z = 0.075; dial.add(num);
    const label = n => { if (n === shown) return; shown = n; const cv = X.board(256, 230, (x, w, h) => { x.fillStyle = C.red; x.fillRect(0, 0, w, h); x.fillStyle = '#fff3d6'; x.textAlign = 'center'; x.font = '800 132px "Anek Devanagari"'; x.fillText(n, w / 2, 130); x.font = '600 42px "Anek Devanagari"'; x.fillText('hours left', w / 2, 186); }); const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; num.face.material.map.dispose(); num.face.material.map = t; num.face.material.needsUpdate = true; };
    const fr = P(X.farmer(), -1.25, 0, 7.5, 0.4, 1.14), ph = X.phone(C.yellow, 1.5); ph.position.set(0, -0.05, 0.06); ph.rotation.x = 0.1; fr.arms.R.hand.add(ph);
    const wf = P(X.wife(), -2.1, 0, 7.2, 0.5, 1.08);
    const rk = [0.2, 0.32, 0.44].map(q => { const kk = new Kit(); kk.add('lac', new T.TorusGeometry(q, 0.026, 8, 22, 1.3), C.yellow, { r: [0, 0, -0.65] }); const o = kk.make(); put(g, o, -0.9, 1.28, 7.62); return o; });
    P(X.palm({ seed: 13 }), 3.5, 0, 4.9, 0.3, 0.86);
    const m = new T.Matrix4(), q4 = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), sc = new T.Vector3(), cc = new T.Color();
    return {
      pops, dial, fr, wf,
      set(s, b) {
        dial.position.y = lerp(-1.9, 2.02, soft(part(s.in, 0, 0.75))); dial.visible = s.in > 0.02;
        const left = round(s.left); label(left);
        for (let i = 0; i < 72; i++) {
          const a = PI / 2 - i / 72 * TAU, gone = i >= left, note = i === 48 || i === 24, big = note ? 1.75 : 1;
          q4.setFromEuler(e.set(PI / 2, 0, 0)); m.compose(v.set(cos(a) * 1.22, sin(a) * 1.22, 0.06), q4, sc.set(big * (gone ? 0.8 : 1), gone ? 0.22 : big * (note && b % 6 < 3 ? 1.12 : 1), big * (gone ? 0.8 : 1)));
          pegs.setMatrixAt(i, m); pegs.setColorAt(i, cc.set(gone ? '#4a5a86' : note ? '#ffc62e' : '#ffffff'));
        }
        pegs.instanceMatrix.needsUpdate = true; pegs.instanceColor.needsUpdate = true;
        const bad = s.bad === undefined ? 0.55 : s.bad;
        plants.set((i, q) => q[6] < bad ? 0 : { k: pop(part(s.in, q[6] * 0.3, 0.6 + q[6] * 0.4)), rz: sin(b * 0.3 + i) * 0.03 });
        down.set((i, q) => q[6] >= bad ? 0 : { k: pop(part(s.in, q[6] * 0.3, 0.6 + q[6] * 0.4)), rz: (i % 2 ? 1 : -1) * 1.1 });
        const ring = s.call ? 1 : 0; rk.forEach((o, i) => { o.visible = !!ring && (floor(b / 2) % 5) > i; }); ph.visible = !!ring;
        X.pose(fr, ring ? { R: [1.85, 0.3, 1.75, 0.12], L: [0.15, 0.3, 0.5], head: [0, -0.1, -0.1] } : { R: [0.25, 0.3, 0.4], L: [0.25, 0.3, 0.4], head: [0.4, 0, 0] });
        X.pose(wf, { L: [0.6, 0.2, 1.4], R: [0.6, 0.2, 1.4], head: [ring ? 0 : 0.3, 0.3, 0] });
      },
    };
  });

  /* 6: the market, as an abacus of prices */
  function stall(c1, c2) {
    const k = new Kit(), W = 1.7, D = 1.1;
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.add('lac', cyl(0.04, 0.05, 1.5, 10), C.yellow, { p: [x * W / 2, 0.75, z * D / 2] });
    k.add('wood', block(W + 0.1, 0.08, 0.62, 0.02), C.wood, { p: [0, 0.52, 0.28] }); k.add('wood', block(W, 0.46, 0.05, 0.01), C.wood2, { p: [0, 0.27, 0.54] });
    for (let i = 0; i < 10; i++) { const x = -W / 2 - 0.12 + (i + 0.5) * (W + 0.24) / 10; k.add('cloth', block((W + 0.24) / 10, 0.03, 0.82, 0.008), i % 2 ? c1 : c2, { p: [x, 1.66, 0.36], r: [0.42, 0, 0] }); k.add('cloth', block((W + 0.24) / 10, 0.03, 0.82, 0.008), i % 2 ? c1 : c2, { p: [x, 1.66, -0.36], r: [-0.42, 0, 0] }); k.add('cloth', cyl(0.1, 0.1, 0.025, 14), i % 2 ? c1 : c2, { p: [x, 1.45, 0.74], r: [PI / 2, 0, 0] }); }
    for (let i = 0; i < 24; i++) k.add('lac', ball(0.075, 12, 9), i % 5 ? C.red : C.orange, { p: [-0.62 + (i % 6) * 0.24, 0.6 + (i > 11 ? 0.09 : 0), 0.14 + (floor(i / 6) % 2) * 0.22], s: [1, 0.88, 1] });
    return k.make();
  }
  function balance() {
    const g = new T.Group(), k = new Kit(); k.add('lac', turn([[C.red, [[0, 0], [0.2, 0], [0.2, 0.05], [0.06, 0.1]], 2], [C.yellow, [[0.06, 0.1], [0.035, 0.3], [0.035, 1.0], [0.06, 1.05], [0, 1.1]], 2]], 18)); g.add(k.make());
    const b = new T.Group(), q = new Kit(); q.add('brass', cyl(0.022, 0.022, 1.1, 8), C.brass, { r: [0, 0, PI / 2] }); b.add(q.make()); b.position.y = 1.02; g.add(b);
    g.pans = [-1, 1].map(s => { const p = new T.Group(), pk = new Kit(); pk.add('brass', turn([[C.brass, [[0, -0.42], [0.16, -0.4], [0.2, -0.34], [0.19, -0.34], [0.15, -0.38], [0, -0.39]], 1]], 20)); for (let i = 0; i < 3; i++) pk.add('thread', cyl(0.006, 0.006, 0.4, 4), null, { p: [sin(i * 2.1) * 0.09, -0.18, cos(i * 2.1) * 0.09], r: [cos(i * 2.1) * -0.42, 0, sin(i * 2.1) * 0.42] }); if (s < 0) for (let i = 0; i < 4; i++) pk.add('lac', ball(0.07, 12, 9), C.red, { p: [cos(i * 1.6) * 0.07, -0.33 + (i === 3 ? 0.09 : 0), sin(i * 1.6) * 0.07] }); else pk.add('lac', cyl(0.07, 0.08, 0.14, 14), C.black, { p: [0, -0.32, 0] }); const o = pk.make(); p.add(o); b.add(p); p.position.x = s * 0.53; return p; });
    g.tip = a => { b.rotation.z = a; g.pans.forEach(p => { p.rotation.z = -a; }); };
    return g;
  }
  stop(6, g => {
    const pops = [], P = (o, ...a) => { put(g, o, ...a); o.s0 = o.scale.x; o.y0 = o.position.y; pops.push(o); return o; };
    const pickm = ['Mumbai', 'Hingna', 'Bhusaval', 'Rahata', 'Chandrapur', 'Dharashiv'], list = pickm.map(q => window.RATES.find(m => m[0] === q)), n = list.length, W = 4.35, H = 2.5, top = 1600;
    const ab = new T.Group(); put(g, ab, 1.15, 0, 6.35, -0.1); ab.s0 = 1; ab.y0 = 0; pops.push(ab);
    const k = new Kit();
    k.add('lac', block(W + 0.3, 0.42, 0.42, 0.05), C.red, { p: [0, 0.22, 0] }); k.add('lac', block(W + 0.3, 0.16, 0.3, 0.05), C.red, { p: [0, H + 0.5, 0] });
    for (const s of [-1, 1]) { k.add('lac', block(0.18, H + 0.6, 0.36, 0.05), C.red, { p: [s * (W / 2 + 0.12), H / 2 + 0.28, 0] }); k.add('lac', ball(0.16, 18, 14), C.yellow, { p: [s * (W / 2 + 0.12), H + 0.7, 0] }); }
    const beads = list.map((m, i) => {
      const x = -W / 2 + (i + 0.5) * W / n; k.add('brass', cyl(0.02, 0.02, H, 8), C.brass, { p: [x, H / 2 + 0.4, 0] });
      const o = new T.Group(), bk = new Kit(); bk.add('lac', turn([[C.yellow, [[0.02, -0.12], [0.16, -0.08], [0.21, 0], [0.16, 0.08], [0.02, 0.12]], 3]], 24)); o.add(bk.make());
      const t = X.sign(['₹' + m[2].toLocaleString('en-IN')], { w: 0.64, h: 0.27, bg: '#fff8e6', border: 0, fs: 0.78, edge: C.wood2 }); t.position.set(0, 0.33, 0.04); o.add(t);
      put(ab, o, x, 0.55, 0); o.h = m[2] / top * (H - 0.62); o.x = x;
      const nm = X.sign([m[0]], { w: 0.67, h: 0.27, bg: C.black, ink: '#ffe9b0', border: 0, fs: 0.66, edge: C.black }); nm.position.set(x, 0.22, 0.22); ab.add(nm);
      return o;
    });
    ab.add(k.make());
    const st = P(stall(C.red, C.white), -2.4, 0, 5.5, 0.3, 1), tr = P(X.doll({ hatc: C.purple, hat2: C.yellow, top: C.yellow, trim: C.red, shawl: C.purple }), -2.35, 0, 5.2, 0.3, 1.08), bl = P(balance(), -1.98, 0.56, 5.78, 0.3, 0.5), fr = P(X.farmer(), -1.5, 0, 7.35, 0.75, 1.14);
    P(X.sack(C.straw, 1.2), 3.75, 0, 7.15, 0.3); P(X.sack('#c99b3f', 1.1), 3.4, 0, 7.5, 1); P(X.sack(C.straw, 1.0), 3.95, 0, 7.6, 2); P(X.crate(C.red, 18, 4), 0.9, 0, 7.85, 0.2, 1.1); P(X.crate(C.red, 18, 9), 0.15, 0, 7.8, -0.15, 1.1);
    return {
      pops, fr, ab, beads, bl,
      set(s, b) {
        beads.forEach((o, i) => { const t = pop(part(s.beads, i * 0.06, i * 0.06 + 0.45)); o.position.y = 0.55 + o.h * t; o.rotation.y = (1 - t) * 4; const hi = s.pick === i; o.scale.setScalar(hi ? 1.25 : 1); });
        bl.tip(s.in >= 0.5 ? sin(b * 0.35) * 0.16 : 0.1);
        X.pose(tr, { R: [1.0, 0.4, 0.7], L: [0.6, 0.4, 0.8], head: [0, 0.2, 0] });
        X.pose(fr, s.sad ? { R: [0.2, 0.2, 0.4], L: [0.2, 0.2, 0.4], head: [0.42, 0, 0] } : { R: [0.5, 2.1 + sin(b * 0.4) * 0.08, 0.4], L: [0.2, 0.3, 0.5], head: [-0.2, 0.2, 0] });
      },
    };
  });

  /* 7: five look, one speaks */
  stop(7, g => {
    const pops = [], P = (o, ...a) => { put(g, o, ...a); o.s0 = o.scale.x; o.y0 = o.position.y; pops.push(o); return o; };
    const k = new Kit(), r = rng(3);
    k.add('matte', turn([['#a6998a', [[0, 0], [1.3, 0], [1.3, 0.32]]], ['#c9bba6', [[1.3, 0.32], [1.22, 0.38], [0, 0.38]]]], 36), null, { ao: [0, 0.3, 0.65] });
    for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; k.add('matte', block(0.29, 0.14, 0.06, 0.02), r.of(['#b5a692', '#9b8d7c', '#c4b49c']), { p: [sin(a) * 1.3, 0.1 + (i % 2) * 0.14, cos(a) * 1.3], r: [0, a, 0] }); }
    const paar = P(k.make(), 0.95, 0, 5.55), tree = P(X.mango({ seed: 21, h: 1.55, fruit: null }), 0.95, 0.36, 5.3, 0.2, 1.12);
    const adv = P(X.doll({ hat: 'topi', stache: '#f1ede2', top: C.yellow, sleeve: C.yellow, low: C.white, shawl: C.red, trim: C.red }), 0.95, 0.38, 6.2, 0, 1.22);
    const who = [
      [-2.35, 5.6, 0.5, { hatc: C.blue, hat2: C.white, top: C.sky, trim: C.blue, shawl: C.white }, () => { const o = X.sunToy(); o.scale.setScalar(0.42); return o; }],
      [-1.6, 6.3, 0.4, { hatc: C.brick, hat2: C.straw, top: C.soil2, trim: C.straw, shawl: C.straw }, () => X.pot(C.brick, 1.3)],
      [-0.85, 7.0, 0.3, { kind: 'woman', low: C.green, top: C.lime, trim: C.yellow, stache: null, hat: null }, () => { const q = new Kit(); q.add('leaf', leafGeo(0.62, 0.44, { n: 14, m: 6, fold: 0.15, saw: 0.16, c: C.leaf, rib: '#d7e58a' }), null, { p: [0, -0.1, 0] }); q.add('lac', ball(0.06, 10, 8), C.spot, { p: [0.08, 0.2, 0.04], s: [1, 1, 0.4] }); q.add('lac', ball(0.045, 10, 8), C.spot, { p: [-0.08, 0.06, 0.04], s: [1, 1, 0.4] }); return q.make(); }],
      [2.2, 7.25, -0.36, { hatc: C.navy, hat2: C.yellow, top: C.navy, trim: C.yellow, shawl: C.yellow }, () => { const o = X.satellite(); o.scale.setScalar(0.5); return o; }],
      [3.75, 6.2, -0.5, { hatc: C.pink, hat2: C.yellow, top: C.purple, trim: C.pink, shawl: C.pink }, () => { const o = balance(); o.scale.setScalar(0.62); o.position.y = -0.25; return o; }],
    ].map(([x, z, ry, cfg, mk], i) => { const d = P(X.doll(cfg), x, 0, z, ry, 1.04), e = new T.Group(), q = new Kit(); q.add('lac', cyl(0.022, 0.022, 1.5, 8), C.yellow, { p: [0, 0.75, 0] }); e.add(q.make()); const em = mk(); const h = new T.Group(); h.add(em); h.position.y = i === 1 ? 1.64 : 1.88; e.add(h); const nm = X.sign([['Weather', 'Soil', 'Leaf', 'Satellite', 'Market'][i]], { w: 0.66, h: 0.22, bg: C.black, ink: '#ffe9b0', border: 0, fs: 0.7, edge: C.black }); nm.position.set(0, 1.36, 0.04); e.add(nm); put(g, e, x + (i < 3 ? -0.44 : 0.46), 0, z - 0.04); e.rotation.y = ry * 0.3 - 0.15; d.em = h; d.e = e; return d; });
    const gate = P(X.doll({ hatc: C.crimson, hat2: C.yellow, top: C.crimson, low: C.black, trim: C.yellow, shawl: null }), 1.25, 0, 8.0, -0.6, 1.1);
    const sk = new Kit(); sk.add('lac', cyl(0.025, 0.025, 1.7, 8), C.yellow, { p: [0, 0.4, 0] }); sk.add('brass', ball(0.07, 14, 10), C.brass, { p: [0, 1.28, 0] }); const staff = sk.make(); staff.position.set(0.0, -0.45, 0.06); gate.arms.L.hand.add(staff);
    const fr = P(X.farmer(), -0.3, 0, 8.25, 0.95, 1.12);
    const thread = who.map(() => { const m = new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({ color: col(C.yellow), emissive: col(C.yellow), emissiveIntensity: 0.45, roughness: 0.6 })); g.add(m); return m; });
    who.forEach((d, i) => { const a = [d.e.position.x, 1.84, d.e.position.z], b = [0.95, 1.9, 6.3]; thread[i].geometry = tube([a, [(a[0] + b[0]) / 2, 2.5, (a[2] + b[2]) / 2], b], 0.018, 26, 6); });
    const lamps = new Kit(); for (const [x, z] of [[-0.1, 6.75], [2.0, 6.75]]) { lamps.add('brass', turn([[C.brass, [[0, 0], [0.1, 0], [0.04, 0.05], [0.03, 0.34], [0.12, 0.4], [0.12, 0.43], [0, 0.42]], 1]], 16), null, { p: [x, z > 6.5 ? 0.0 : 0.0, z] }); lamps.add('glow', ball(0.05, 10, 8), C.lemon, { p: [x, 0.5, z], s: [0.8, 1.6, 0.8] }); } g.add(lamps.make());
    return {
      pops, who, adv, gate,
      /* s.turn runs 0 to 7: question, five helpers, advisor, gatekeeper */
      set(s, b) {
        const at = floor(s.turn);
        who.forEach((d, i) => { const on = at === i + 1; d.em.position.y = (i === 1 ? 1.64 : 1.88) + (on ? 0.14 + sin(b * 0.6) * 0.04 : 0); d.em.scale.setScalar(on ? 1.3 : 1); d.em.rotation.y = on ? b * 0.18 : 0; if (on) hop(d, b, 0, 0.12); else { d.position.y = 0; d.rotation.z = 0; } X.pose(d, on ? { L: [0.4, 2.3, 0.3], R: [0.4, 2.3, 0.3] } : { L: [0.1, 0.25, 0.4], R: [0.1, 0.25, 0.4] });
          const t = at > i + 1 ? 1 : on ? part(s.turn - at, 0, 0.6) : 0, m = thread[i], n = m.geometry.index.count; m.visible = t > 0 && at < 7; m.geometry.setDrawRange(0, floor(n * t / 3) * 3); d.e.scale.setScalar(max(0.001, pop(part(s.in, 0.3 + i * 0.08, 0.8 + i * 0.04)))); });
        X.pose(adv, at === 6 ? { R: [1.0 + sin(b * 0.5) * 0.15, 0.6, 0.6], L: [0.9, 0.5, 0.7], head: [0, sin(b * 0.3) * 0.2, 0] } : { R: [0.4, 0.2, 1.2], L: [0.4, 0.2, 1.2], head: [0.05, at > 0 && at < 6 ? [0.5, 0.35, 0, -0.35, -0.5][at - 1] * -1 : 0, 0] });
        X.pose(gate, at === 7 ? { L: [0.4, 0.7, 0.9], R: [1.2, 0.8, 0.3], head: [0, -0.4, 0] } : { L: [0.4, 0.4, 0.9], R: [0.1, 0.2, 0.3] }); if (at === 7) hop(gate, b, 0, 0.08); else gate.position.y = 0;
        X.pose(fr, at === 0 ? { R: [1.0, 0.9, 1.0], L: [0.2, 0.3, 0.4] } : { R: [0.2, 0.25, 0.4], L: [0.2, 0.25, 0.4] });
      },
    };
  });

  /* ---------- light through the day, one row per stop, then night ---------- */
  //          sky        key colour  key  hemi sky   hemi ground hemi env  sun dir
  const row = d => [col(d[0]), col(d[1]), d[2], col(d[3]), col(d[4]), d[5], d[6], new T.Vector3(...d[7])];
  const DAY = [
    ['#9fd6d4', '#fff0d2', 2.7, '#e6f4ff', '#c59a62', 0.75, 0.6, [-6, 8, 8]],
    ['#bfdf9d', '#fff3d8', 2.7, '#eefadf', '#a88a50', 0.75, 0.6, [-5, 9, 8]],
    ['#86c4e6', '#ffffff', 2.8, '#e4f3ff', '#c5a878', 0.8, 0.65, [-3, 11, 7]],
    ['#f1c877', '#ffeec8', 2.6, '#fff4da', '#b98a50', 0.75, 0.6, [-5, 9, 8]],
    ['#45566c', '#c9dcf5', 1.5, '#a9bfdd', '#4d4a4a', 0.62, 0.42, [-4, 9, 8]],
    ['#eeb08a', '#ffe6c4', 2.4, '#ffeedd', '#a5704a', 0.7, 0.55, [-8, 6, 8]],
    ['#f3a24a', '#ffd79a', 2.7, '#ffeccb', '#b5733a', 0.65, 0.55, [-9, 5.5, 7]],
    ['#3b2a68', '#ffcf9a', 1.35, '#8d7fd6', '#5b3a4a', 0.7, 0.4, [-5, 7, 9]],
    ['#171c44', '#b9c8ff', 0.95, '#6f7fd0', '#3a2d44', 0.6, 0.32, [-4, 8, 9]],
  ].map(row);
  //        x, y, z, scale, shown
  const SUN = [[5.2, 4.9, 1.5, 0.95, 1], [5.6, 5.2, 1.5, 0.9, 1], [5.0, 5.3, 0, 0.8, 1], [5.2, 5.2, 1, 0.95, 1], [5, 9, 1, 0.9, 0], [5.2, 4.6, 1, 1, 1], [5.6, 4.0, 1, 1.05, 1], [6, 8.5, 1, 1, 0], [6, 8.5, 1, 1, 0]];
  const MOON = [[5, 9, 1, 1, 0], [5, 9, 1, 1, 0], [5, 9, 1, 1, 0], [5, 9, 1, 1, 0], [5, 9, 1, 1, 0], [5, 9, 1, 1, 0], [5, 9, 1, 1, 0], [4.6, 5.3, 1, 0.95, 1], [4.4, 5.2, 1, 1, 1]];
  const WHITE = [1, 0.8, 1, 0.7, 0, 0.8, 0.6, 0, 0];
  const mix = (arr, p) => { const i = clamp(floor(p), 0, arr.length - 2), u = clamp(p - i); return arr[i].map((v, k) => lerp(v, arr[i + 1][k], u)); };

  /* ---------- put it all together ---------- */
  function build(o) {
    const F = { stops: [], X, R, STEP };
    const ren = F.renderer = new T.WebGLRenderer({ canvas: o.canvas, antialias: true, alpha: !!o.alpha, powerPreference: 'high-performance', preserveDrawingBuffer: !!o.keep });
    ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFShadowMap; ren.toneMapping = T.NeutralToneMapping; ren.toneMappingExposure = 1.0;
    X.detail(o.detail || 0.62); X.mix();
    const sc = F.scene = new T.Scene(); sc.environment = X.studio(ren); sc.background = new T.Color('#9fd6d4'); sc.fog = new T.Fog('#9fd6d4', 27, 46);
    F.camera = new T.PerspectiveCamera(24, 1, 0.5, 90);
    const key = F.key = new T.DirectionalLight('#fff', 2.6); key.castShadow = true; key.shadow.mapSize.setScalar(o.shadow || 2048); Object.assign(key.shadow.camera, { left: -7.5, right: 7.5, top: 7.5, bottom: -6, near: 1, far: 32 }); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.025; key.shadow.radius = o.soft || 3.2; sc.add(key, key.target);
    const hemi = F.hemi = new T.HemisphereLight('#fff', '#b58a5a', 0.75); sc.add(hemi);
    const lamp = F.lamp = new T.PointLight('#ffb454', 0, 9, 1.6); sc.add(lamp);
    const wheel = F.wheel = new T.Group(); sc.add(wheel);
    wheel.add(disc());
    stops.forEach((fn, i) => { const g = new T.Group(), s = fn(g); s.hills = hills(i); g.add(s.hills); g.rotation.y = i * STEP; wheel.add(g); s.g = g; F.stops[i] = s; });
    /* sky */
    const sky = F.sky = new T.Group(); sc.add(sky);
    const hang = (toy, n) => { const g = new T.Group(); g.add(toy); g.add(X.threads(n)); sky.add(g); return g; };
    F.sun = hang(X.sunToy(), [[0, 0.6, 0, 9]]); F.moon = hang(X.moonToy(), [[-0.1, 0.5, 0, 9]]);
    F.clouds = [[-6.4, 5.0, 0.5, 0.72], [0.2, 5.5, 0, 0.6], [7.9, 5.0, 1, 0.8]].map(([x, y, z, s], i) => { const c = hang(X.cloudToy({ seed: i }), [[-0.5, 0.2, 0, 9], [0.5, 0.2, 0, 9]]); c.scale.setScalar(s); c.home = [x, y, z]; return c; });
    F.birds = [[2.6, 5.0, 3], [3.4, 4.6, 3.4], [1.9, 4.75, 2.6]].map(([x, y, z]) => { const b = X.bird(), g = hang(b, [[0, 0.06, 0, 8]]); g.home = [x, y, z]; g.b = b; return g; });
    F.stars = rand(6, 22, r => { const s = hang(X.starToy(r.n(0.07, 0.15)), [[0, 0.06, 0, 8]]); s.home = [r.n(-7.5, 8), r.n(3.4, 7.2), r.n(-2, 2)]; return s; });
    /* the cart never leaves the front of the wheel: it is what turns it */
    const makeCart = F.makeCart = load => {
      const c = new T.Group(), body = X.cart({ load }), o1 = X.ox(), o2 = X.ox({ jhool: C.blue, horn: C.green, bead: C.red }), dr = X.farmer(); c.add(body);
      put(body, o1, 1.5, 0, 0.45); put(body, o2, 1.5, 0, -0.45); put(body, dr, 0.62, 0.84, 0, PI / 2, 0.92);
      const stick = new Kit(); stick.add('wood', cyl(0.012, 0.016, 1.2, 6), C.wood2, { p: [0, 0.5, 0] }); const wh = stick.make(); wh.rotation.x = 0.3; dr.arms.R.hand.add(wh); X.pose(dr, { R: [1.2, 0.3, 0.2], L: [1.0, 0.1, 0.5] });
      c.roll = (roll, go, b) => {
        for (const w of body.wheels) w.rotation.z = -roll / 0.52;
        const st = go > 0.02 ? b : 0, k = go > 0.02 ? 1 : 0;
        o1.position.y = k * [0, 0.03, 0.05, 0.02][st % 4]; o2.position.y = k * [0.05, 0.02, 0, 0.03][st % 4]; o1.rotation.z = k * [0.02, 0, -0.02, 0][st % 4]; o2.rotation.z = k * [-0.02, 0, 0.02, 0][st % 4];
        o1.head.rotation.z = sin(b * 0.35) * 0.07; o2.head.rotation.z = sin(b * 0.35 + 1.4) * 0.07;
        dr.rotation.z = k * [0.04, 0, -0.04, 0][st % 4]; dr.arms.R.rotation.x = -1.2 - (k && b % 18 < 3 ? 0.4 : 0);
      };
      c.driver = dr; c.oxen = [o1, o2]; c.body = body; return c;
    };
    const cart = F.cart = makeCart('hay');
    sc.add(cart);

    const tmp = new T.Color(), v = new T.Vector3();
    /* pos: 0 to 8, which stop is at the front. off: turn the stop a little to one side. */
    F.turn = (pos, off = 0) => { wheel.rotation.y = -pos * STEP + off; F.pos = pos; F.off = off; };
    F.mood = (a, b, u) => {
      sc.background.copy(a[0]).lerp(b[0], u); sc.fog.color.copy(sc.background);
      key.color.copy(a[1]).lerp(b[1], u); key.intensity = lerp(a[2], b[2], u); hemi.color.copy(a[3]).lerp(b[3], u); hemi.groundColor.copy(a[4]).lerp(b[4], u); hemi.intensity = lerp(a[5], b[5], u); sc.environmentIntensity = lerp(a[6], b[6], u);
      v.copy(a[7]).lerp(b[7], u); key.target.position.set(0.8, 0.4, 5.6); key.position.copy(v).multiplyScalar(1.5).add(key.target.position);
    };
    F.light = (pos) => { const i = clamp(floor(pos), 0, 7); F.mood(DAY[i], DAY[i + 1], soft(clamp(pos - i))); F.night = clamp(pos - 6.2); };
    F.skyAt = (pos, b, show = 1) => {
      const s = mix(SUN, pos), m = mix(MOON, pos), cl = mix(WHITE.map(q => [q]), pos)[0];
      F.sun.position.set(s[0], s[1] + (1 - show) * 5, s[2]); F.sun.scale.setScalar(s[3]); F.sun.visible = s[4] > 0.02; F.sun.children[0].rotation.z = sin(b * 0.1) * 0.1;
      F.moon.position.set(m[0], m[1] + (1 - show) * 5, m[2]); F.moon.scale.setScalar(m[3]); F.moon.visible = m[4] > 0.02; F.moon.rotation.z = sin(b * 0.12) * 0.03;
      F.clouds.forEach((c, i) => { c.position.set(c.home[0] + sin(b * 0.03 + i) * 0.1, c.home[1] + (1 - cl) * 4.5 + (1 - show) * 4, c.home[2]); c.rotation.z = sin(b * 0.1 + i * 2) * 0.02; c.visible = cl > 0.02; });
      const bd = clamp(1 - abs(pos - 0.2) * 1.3) + clamp(1 - abs(pos - 5.6) * 1.2);
      F.birds.forEach((g, i) => { g.visible = bd > 0.02; g.position.set(g.home[0] + (b % 200) * 0.004, g.home[1] + (1 - bd) * 4 + sin(b * 0.2 + i) * 0.05, g.home[2]); const w = [0.5, 0.1, -0.35, 0.1][(b + i) % 4]; g.b.wings[0].rotation.x = w; g.b.wings[1].rotation.x = -w; });
      const nt = F.night; F.stars.forEach((g, i) => { const t = soft(part(nt, i / 30, i / 30 + 0.3)); g.visible = t > 0.01; g.position.set(g.home[0], g.home[1] + (1 - t) * 6, g.home[2]); g.rotation.y = sin(b * 0.15 + i) * 0.5; });
    };
    /* roll: how far the cart has travelled; go: is it moving */
    F.drive = cart.roll;
    /* toys stand up as their stop arrives */
    F.raise = (i, t) => { const s = F.stops[i]; s.g.visible = t > 0.01; s.hills.position.y = lerp(-4.2, 0, soft(part(t, 0, 0.85))); s.pops.forEach((q, k) => { const u = pop(part(t, k * 0.035, 0.5 + k * 0.035)); q.scale.setScalar(max(0.0001, q.s0 * u)); if (!q.keepY) q.position.y = q.y0; }); };
    return F;
  }
  window.Farm = { build, put, row, DAY, bigLeaf, bigPhone, stall, balance, R, STEP };
})();
