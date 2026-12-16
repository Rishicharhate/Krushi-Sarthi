/* The toy workshop. Every toy on this farm is turned, carved and painted here, from code.
   1 unit is a little less than the height of one wooden farmer. */
(() => {
  'use strict';
  const T = THREE;
  const { PI, sin, cos, min, max, abs, floor, sqrt, round, pow } = Math, TAU = PI * 2;
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const part = (p, a, b) => clamp((p - a) / (b - a));
  const soft = t => t * t * (3 - 2 * t);
  const pop = t => { t = clamp(t); if (t <= 0) return 0; if (t >= 1) return 1; const k = 1.9, u = t - 1; return 1 + (k + 1) * u * u * u + k * u * u; };
  const rng = seed => {
    let s = (seed * 2654435761) >>> 0 || 1;
    const f = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    f.n = (a, b) => a + (b - a) * f(); f.j = v => (f() - 0.5) * 2 * v; f.of = a => a[floor(f() * a.length)];
    return f;
  };
  const C = {
    red: '#c22c1c', crimson: '#8f1a22', orange: '#e0621a', yellow: '#f2a71b', lemon: '#f6c945', green: '#2d7a3c', leaf: '#5a9c34', lime: '#9cbc3c', deep: '#1f5a35',
    blue: '#24509e', navy: '#1c2c5e', teal: '#1f8d8c', sky: '#8ecbdc', white: '#f6eedd', ivory: '#eadcc0', black: '#211715', pink: '#d8487a', purple: '#5d3187',
    wood: '#d6a468', wood2: '#b57f49', dark: '#5f3b23', skin: '#8d5130', skin2: '#a9683d', brick: '#b7552f', brick2: '#9d4426', soil: '#5c3b28', soil2: '#70492f', soil3: '#3d271b', sand: '#d8b27a', grass: '#86a843', straw: '#dcb75a', brass: '#c9992f', grey: '#8d8f93', ash: '#5d6268', spot: '#5b2612', halo: '#e2b43a',
  };
  const colours = new Map();
  const col = h => { if (h && h.isColor) return h; let c = colours.get(h); if (!c) colours.set(h, (c = new T.Color(h))); return c; };

  /* ---------- paint ---------- */
  const board = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
  const tex = (cv, rep, srgb) => { const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]); t.anisotropy = 8; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; return t; };
  const M = {};
  function mix() {
    if (M.lac) return M;
    const r = rng(7);
    /* fine rings left by the chisel on the lathe */
    const rings = tex(board(4, 512, (c, w, h) => { let v = 128; for (let y = 0; y < h; y++) { v += r.j(26) + (128 - v) * 0.3; c.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`; c.fillRect(0, y, w, 1); } }));
    /* grain of unpainted wood */
    const grain = tex(board(256, 256, (c, w, h) => {
      c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 210; i++) { const y = r() * h, a = r.n(0.03, 0.17); c.strokeStyle = `rgba(${r() < 0.7 ? '90,50,20' : '255,240,215'},${a})`; c.lineWidth = r.n(0.6, 2.6); c.beginPath(); const p = r() * 6, q = r.n(1, 5); for (let x = -4; x <= w + 4; x += 8) { const yy = y + sin(x / w * TAU + p) * q; x < 0 ? c.moveTo(x, yy) : c.lineTo(x, yy); } c.stroke(); }
    }), null, true);
    const gritCv = board(128, 128, (c, w, h) => { c.fillStyle = '#f0f0f0'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const v = r.n(196, 255) | 0; c.fillStyle = `rgba(${v},${v},${v},.5)`; c.fillRect(r() * w, r() * h, r.n(0.6, 2), r.n(0.6, 2)); } });
    const grit = tex(gritCv, null, true);
    const std = o => new T.MeshStandardMaterial({ vertexColors: true, metalness: 0, ...o });
    M.lac = std({ roughness: 0.36, bumpMap: rings, bumpScale: 0.5, envMapIntensity: 1 });
    M.leaf = std({ roughness: 0.42, side: T.DoubleSide, envMapIntensity: 0.9 });
    M.wood = std({ roughness: 0.62, map: grain, envMapIntensity: 0.7 });
    M.matte = std({ roughness: 0.95, map: grit, envMapIntensity: 0.45 });
    M.cloth = std({ roughness: 0.8, side: T.DoubleSide, envMapIntensity: 0.6 });
    M.brass = std({ roughness: 0.28, metalness: 0.75, envMapIntensity: 1.2 });
    M.thread = new T.MeshStandardMaterial({ color: col('#efe3c8'), roughness: 0.9 });
    M.glow = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: col('#ffb13a'), emissiveIntensity: 0 });
    return M;
  }

  /* ---------- joinery: many shapes glued into one toy ---------- */
  const v3 = new T.Vector3(), n3 = new T.Vector3(), m4 = new T.Matrix4(), nm = new T.Matrix3(), q4 = new T.Quaternion(), e3 = new T.Euler(), s3 = new T.Vector3();
  const place = (o, out = new T.Matrix4()) => { const p = o.p || [0, 0, 0], r = o.r || [0, 0, 0], s = o.s === undefined ? 1 : o.s; return out.compose(v3.set(p[0], p[1], p[2]), q4.setFromEuler(e3.set(r[0], r[1], r[2], o.ord || 'XYZ')), typeof s === 'number' ? s3.set(s, s, s) : s3.set(s[0], s[1], s[2])); };
  class Kit {
    constructor() { this.b = {}; this.base = new T.Matrix4(); }
    at(o, fn) { const was = this.base.clone(); this.base.multiply(place(o)); fn(this); this.base.copy(was); return this; }
    /* add(material, geometry, colour, where) */
    add(mat, g, c, o = {}) {
      const b = this.b[mat] || (this.b[mat] = { p: [], n: [], u: [], c: [], i: [], v: 0 });
      const m = m4.copy(this.base).multiply(place(o, new T.Matrix4())); nm.getNormalMatrix(m);
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, K = g.attributes.color, base = c ? col(c) : null;
      const flip = m.determinant() < 0, ao = o.ao || null, us = o.uv || [1, 1];
      for (let i = 0; i < P.count; i++) {
        v3.fromBufferAttribute(P, i).applyMatrix4(m); n3.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
        let cr = 1, cg = 1, cb = 1;
        if (K) { cr = K.getX(i); cg = K.getY(i); cb = K.getZ(i); }
        if (base) { cr *= base.r; cg *= base.g; cb *= base.b; }
        if (o.paint) { const q = o.paint(P.getX(i), P.getY(i), P.getZ(i), v3, U ? U.getX(i) : 0, U ? U.getY(i) : 0); if (q) { const k = col(q); cr = k.r; cg = k.g; cb = k.b; } }
        if (ao) { const t = lerp(ao[2], 1, soft(part(v3.y, ao[0], ao[1]))); cr *= t; cg *= t; cb *= t; }
        b.p.push(v3.x, v3.y, v3.z); b.n.push(n3.x, n3.y, n3.z); b.u.push(U ? U.getX(i) * us[0] : 0, U ? U.getY(i) * us[1] : 0); b.c.push(cr, cg, cb);
      }
      const I = g.index, cnt = I ? I.count : P.count;
      for (let i = 0; i < cnt; i += 3) { const a = I ? I.getX(i) : i, d = I ? I.getX(i + 1) : i + 1, e = I ? I.getX(i + 2) : i + 2; if (flip) b.i.push(b.v + a, b.v + e, b.v + d); else b.i.push(b.v + a, b.v + d, b.v + e); }
      b.v += P.count;
      return this;
    }
    geo(mat) {
      const b = this.b[mat], g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(b.u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(b.c, 3));
      g.setIndex(b.i);
      return g;
    }
    make(o = {}) {
      mix();
      const keys = Object.keys(this.b), g = new T.Group();
      for (const k of keys) { const m = new T.Mesh(this.geo(k), M[k]); m.castShadow = o.cast !== false; m.receiveShadow = o.receive !== false; g.add(m); }
      return keys.length === 1 ? g.children[0] : g;
    }
  }

  /* ---------- the lathe ---------- */
  /* bands: [colour, [[radius, height], ...], smooth steps] from bottom to top */
  function turn(bands, seg = 30, phi = [0, TAU], groove = 0.007) {
    seg = sg(seg, 8);
    const P = [], N = [], U = [], K = [], I = []; let v = 0, run = 0;
    bands.forEach((band, bi) => {
      let pts = band[1].map(p => [p[0], p[1]]);
      if (band[2]) band = [band[0], band[1], max(1, round(band[2] * min(1, D * 1.2)))];
      if (band[2] > 1 && pts.length > 2) {
        const out = [], L = pts.length;
        for (let i = 0; i < L - 1; i++) {
          const a = pts[max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[min(L - 1, i + 2)];
          for (let k = 0; k < band[2]; k++) { const t = k / band[2], t2 = t * t, t3 = t2 * t; out.push([0, 1].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3))); }
        }
        out.push(pts[L - 1]); pts = out.map(p => [max(0, p[0]), p[1]]);
      }
      if (groove && bi && pts[0][0] > 0.02) { const a = pts[0], b = pts[1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / l, ty = (b[1] - a[1]) / l; if (l > groove * 2.5) { pts.splice(1, 0, [a[0] + tx * groove, a[1] + ty * groove]); pts[0] = [a[0] - ty * groove, a[1] + tx * groove]; } }
      if (groove && bi < bands.length - 1 && pts[pts.length - 1][0] > 0.02) { const n = pts.length, a = pts[n - 1], b = pts[n - 2], l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, tx = (a[0] - b[0]) / l, ty = (a[1] - b[1]) / l; if (l > groove * 2.5) { pts.splice(n - 1, 0, [a[0] - tx * groove, a[1] - ty * groove]); pts[n] = [a[0] - ty * groove, a[1] + tx * groove]; } }
      const n = pts.length, k = col(band[0]);
      for (let j = 0; j < n; j++) {
        const a = pts[max(0, j - 1)], b = pts[min(n - 1, j + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nr = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l;
        if (j) run += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]);
        for (let i = 0; i <= seg; i++) {
          const th = phi[0] + i / seg * phi[1], s = sin(th), c = cos(th);
          P.push(pts[j][0] * s, pts[j][1], pts[j][0] * c); N.push(nr * s, ny, nr * c); U.push(i / seg, run * 0.9); K.push(k.r, k.g, k.b);
        }
      }
      for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = v + j * (seg + 1) + i, b = a + seg + 1; if (pts[j][0] > 1e-5) I.push(a, a + 1, b); if (pts[j + 1][0] > 1e-5) I.push(a + 1, b + 1, b); }
      v += n * (seg + 1);
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setAttribute('color', new T.Float32BufferAttribute(K, 3));
    g.setIndex(I);
    return g;
  }
  let D = 1;
  const detail = v => { D = v; memo.clear(); };
  const sg = (n, lo) => max(lo, round(n * D));
  const memo = new Map();
  const once = (k, fn) => { let v = memo.get(k); if (!v) memo.set(k, (v = fn())); return v; };
  const ball = (r = 1, a = 20, b = 14) => once(`b${r}-${a}-${b}`, () => new T.SphereGeometry(r, sg(a, 5), sg(b, 4)));
  const cyl = (a, b, h, s = 14) => once(`c${a}-${b}-${h}-${s}`, () => new T.CylinderGeometry(a, b, h, sg(s, 5)));
  const pill = (r, l, s = 12) => once(`p${r}-${l}-${s}`, () => new T.CapsuleGeometry(r, l, sg(5, 2), sg(s, 6)));
  const ringg = (R, r, a = 10, b = 30, arc = TAU) => once(`t${R}-${r}-${a}-${b}-${arc}`, () => new T.TorusGeometry(R, r, sg(a, 5), sg(b, 12), arc));
  const tube = (pts, r, n = 20, s = 8, closed) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)), !!closed), n, r, sg(s, 5), !!closed);
  /* a box with softened edges */
  function block(w, h, d, r = 0.03, n = 2) {
    return once(`x${w}-${h}-${d}-${r}`, () => {
      const g = new T.BoxGeometry(w, h, d, n * 2 + 1, n * 2 + 1, n * 2 + 1), p = g.attributes.position, nn = g.attributes.normal, H = [w / 2, h / 2, d / 2], a = new T.Vector3(), c = new T.Vector3();
      const D = n * 2 + 1;
      for (let i = 0; i < p.count; i++) {
        a.fromBufferAttribute(p, i);
        [['x', 0], ['y', 1], ['z', 2]].forEach(([k, q]) => { const t = round((a[k] / (2 * H[q]) + 0.5) * D); a[k] = t <= n ? -H[q] + r * t / n : H[q] - r * (D - t) / n; c[k] = clamp(a[k], -H[q] + r, H[q] - r); });
        const nx = a.clone().sub(c); if (nx.lengthSq() > 1e-9) { nx.normalize(); nn.setXYZ(i, nx.x, nx.y, nx.z); a.copy(c).addScaledVector(nx, r); }
        p.setXYZ(i, a.x, a.y, a.z);
      }
      const uv = g.attributes.uv, per = uv.count / 6, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (let i = 0; i < uv.count; i++) { const f = dims[floor(i / per)], turnd = f[1] > f[0]; const u = uv.getX(i) * f[0], v = uv.getY(i) * f[1]; uv.setXY(i, turnd ? v : u, turnd ? u : v); }
      return g;
    });
  }
  /* cloth wrapped over a barrel lying along x: angle 0 is the top */
  function wrap(x0, x1, half, R, sq = 0.9, n = 26, m = 48) {
    const P = [], N = [], U = [], I = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= m; i++) { const x = lerp(x0, x1, j / n), a = lerp(-half, half, i / m), r = R(x); P.push(x, cos(a) * r, sin(a) * r * sq); N.push(0, cos(a), sin(a)); U.push(i / m, j / n); }
    for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = j * (m + 1) + i, b = a + m + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I);
    return g;
  }
  /* flat shape cut from plywood */
  function cut(pts, depth = 0.08, bevel = 0.015, curved = 6) {
    const s = pts instanceof T.Shape ? pts : new T.Shape(pts.map(p => new T.Vector2(p[0], p[1])));
    const g = new T.ExtrudeGeometry(s, { depth: max(0.001, depth - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: curved });
    g.translate(0, 0, -depth / 2 + bevel);
    return g;
  }
  /* a carved leaf: along +y, curling towards +z */
  function leafGeo(L, W, o = {}) {
    const n = o.n || 7, m = o.m || 4, curl = o.curl || 0, fold = o.fold === undefined ? 0.25 : o.fold, P = [], N = [], U = [], K = [], I = [], rib = col(o.rib || '#ffffff'), skin = col(o.c || C.leaf);
    const wd = t => W * 0.5 * pow(max(0, sin(PI * pow(clamp(t, 0.0001, 0.9999), o.belly || 0.72))), o.sharp || 0.9);
    for (let j = 0; j <= n; j++) {
      const t = j / n, w = max(0.0006, wd(t)), an = curl * t, y = curl ? sin(an) / curl * L : t * L, z = curl ? (1 - cos(an)) / curl * L : 0;
      for (let i = 0; i <= m; i++) {
        const u = i / m * 2 - 1, saw = o.saw && abs(u) === 1 ? 1 - o.saw * (j % 2) : 1, x = u * w * saw, zz = z + abs(x) * fold;
        P.push(x, y, zz); N.push(-u * fold * 0.8, -sin(an) * 0.4, 1); U.push(i / m, t);
        const c = abs(u) < 0.12 ? rib : skin, q = 0.86 + 0.14 * abs(u); K.push(c.r * q, c.g * q, c.b * q);
      }
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = j * (m + 1) + i, b = a + m + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setAttribute('color', new T.Float32BufferAttribute(K, 3)); g.setIndex(I);
    return g;
  }

  /* ---------- people ---------- */
  function arm(o, side) {
    const sh = new T.Group(), el = new T.Group(), up = new Kit(), lo = new Kit();
    sh.position.set(side * 0.185, 0.655, 0.01);
    up.add('lac', ball(0.066), o.sleeve);
    up.add('lac', cyl(0.052, 0.05, 0.16, 14), o.sleeve, { p: [0, -0.09, 0] });
    up.add('lac', ringg(0.05, 0.011, 8, 20), o.trim, { p: [0, -0.168, 0], r: [PI / 2, 0, 0] });
    up.add('lac', ball(0.047, 16, 12), o.skin, { p: [0, -0.185, 0] });
    lo.add('lac', cyl(0.042, 0.036, 0.15, 12), o.skin, { p: [0, -0.085, 0] });
    lo.add('lac', ball(0.054, 16, 12), o.skin, { p: [0, -0.185, 0], s: [0.9, 1.1, 0.9] });
    lo.add('lac', ball(0.02, 10, 8), o.skin, { p: [-side * 0.04, -0.18, 0.03] });
    if (o.kind === 'woman') for (const y of [-0.125, -0.142]) lo.add('lac', ringg(0.044, 0.009, 6, 18), y < -0.13 ? C.green : C.red, { p: [0, y, 0], r: [PI / 2, 0, 0] });
    el.position.y = -0.185;
    const hand = new T.Group(); hand.position.y = -0.19;
    sh.add(up.make()); el.add(lo.make(), hand); sh.add(el);
    sh.el = el; sh.hand = hand; sh.side = side;
    return sh;
  }
  /* pose(doll, {L:[forward, out, elbow], R:[...], head:[nod, turn, tilt]}) */
  function pose(d, o) {
    for (const k of ['L', 'R']) if (o[k]) { const a = d.arms[k], s = a.side, v = o[k]; a.rotation.set(-v[0], 0, s * (v[1] || 0)); a.el.rotation.set(-(v[2] || 0), 0, -s * (v[3] || 0)); }
    if (o.head) d.head.rotation.set(o.head[0], o.head[1] || 0, o.head[2] || 0);
    return d;
  }
  function doll(q = {}) {
    const o = { kind: 'man', skin: C.skin, top: C.white, low: C.white, trim: C.red, hat: 'pheta', hatc: C.orange, hat2: C.yellow, stache: C.black, hair: C.black, shawl: C.red, ...q };
    o.sleeve = o.sleeve || o.top;
    const g = new T.Group(), k = new Kit(), ao = [0, 0.16, 0.62];
    if (o.kind === 'woman') {
      k.add('lac', turn([
        [o.trim, [[0, 0], [0.24, 0], [0.285, 0.012], [0.298, 0.045], [0.294, 0.075]], 3],
        [o.low, [[0.294, 0.075], [0.27, 0.2], [0.232, 0.34], [0.2, 0.44]], 4],
        [o.trim, [[0.2, 0.44], [0.192, 0.475]]],
        [o.top, [[0.192, 0.475], [0.19, 0.55], [0.178, 0.63], [0.14, 0.695], [0.085, 0.735], [0.062, 0.748]], 4],
        [o.skin, [[0.062, 0.748], [0.056, 0.8]]],
      ]), null, { ao });
      /* the pallu over the shoulder */
      k.add('cloth', turn([[o.trim, [[0.262, 0.2], [0.252, 0.235]]], [o.low, [[0.252, 0.235], [0.226, 0.4], [0.212, 0.56], [0.2, 0.66], [0.185, 0.72]], 4]], 24, [PI * 0.62, PI * 0.98], 0), null, {});
      k.add('lac', ringg(0.205, 0.017, 8, 30, PI * 1.05), o.trim, { p: [0, 0.585, 0.0], r: [0.2, 0.9, 0.85] });
      k.add('brass', ringg(0.072, 0.011, 8, 22), C.brass, { p: [0, 0.742, 0.012], r: [PI / 2 - 0.25, 0, 0] });
    } else {
      k.add('lac', turn([
        [o.low, [[0, 0], [0.2, 0], [0.246, 0.012], [0.264, 0.05], [0.258, 0.14], [0.239, 0.27]], 4],
        [o.trim, [[0.239, 0.27], [0.234, 0.315]]],
        [o.top, [[0.234, 0.315], [0.222, 0.43], [0.205, 0.54], [0.185, 0.62], [0.148, 0.69], [0.09, 0.733], [0.064, 0.748]], 4],
        [o.skin, [[0.064, 0.748], [0.058, 0.8]]],
      ]), null, { ao });
      [0.43, 0.52, 0.6].forEach((y, i) => k.add('brass', ball(0.016, 10, 8), C.brass, { p: [0, y, [0.226, 0.213, 0.196][i]] }));
      if (o.shawl) k.add('cloth', tube([[-0.13, 0.44, 0.2], [-0.145, 0.58, 0.165], [-0.125, 0.7, 0.06], [0, 0.74, -0.075], [0.125, 0.7, 0.06], [0.14, 0.6, 0.165], [0.13, 0.5, 0.195]], 0.036, 34, 8), o.shawl, { s: [1.04, 1, 1.04], paint: (x, y, z, w, u) => (u < 0.05 || u > 0.95) ? o.hat2 : null });
    }
    g.add(k.make());
    /* head */
    const h = new T.Group(), hk = new Kit(); h.position.y = 0.78;
    hk.add('lac', ball(0.17, 28, 20), o.skin, { p: [0, 0.15, 0], s: [1, 1.07, 0.98] });
    for (const s of [-1, 1]) {
      hk.add('lac', ball(0.036, 12, 10), o.skin, { p: [s * 0.168, 0.14, 0], s: [0.5, 1, 0.8] });
      hk.add('lac', ball(0.034, 14, 10), C.white, { p: [s * 0.06, 0.172, 0.142], s: [1, 0.86, 0.5] });
      hk.add('lac', ball(0.021, 12, 10), C.black, { p: [s * 0.06, 0.17, 0.158], s: [1, 1.1, 0.6] });
      hk.add('lac', pill(0.0085, 0.05, 8), o.hair, { p: [s * 0.062, 0.22, 0.145], r: [0, 0, PI / 2 - s * (o.kind === 'woman' ? 0.02 : 0.12)] });
      if (o.stache) { hk.add('lac', pill(0.021, 0.055, 10), o.stache, { p: [s * 0.046, 0.096, 0.15], r: [0, 0, PI / 2 + s * 0.42] }); hk.add('lac', ball(0.014, 8, 8), o.stache, { p: [s * 0.089, 0.1, 0.133] }); }
    }
    hk.add('lac', ball(0.027, 12, 10), o.skin2 || C.skin2, { p: [0, 0.135, 0.168], s: [0.9, 1, 0.9] });
    if (!o.stache) hk.add('lac', ball(0.026, 12, 8), C.crimson, { p: [0, 0.074, 0.146], s: [1.2, 0.42, 0.5] });
    if (o.kind === 'woman') {
      hk.add('lac', new T.SphereGeometry(0.178, 26, 12, 0, TAU, 0, 1.18), o.hair, { p: [0, 0.155, -0.008], r: [-0.32, 0, 0], s: [1, 1.06, 1] });
      hk.add('cloth', new T.SphereGeometry(0.197, 30, 18, PI * 0.93, PI * 1.14, 0, PI * 0.9), o.low, { p: [0, 0.152, -0.02], s: [1.02, 1.08, 1] });
      hk.add('cloth', tube(Array.from({ length: 15 }, (_, i) => { const a = lerp(-0.84, 0.84, i / 14) * PI; return [sin(a) * 0.196, 0.152 + cos(a) * 0.21, 0.022]; }), 0.016, 34, 6), o.trim);
      hk.add('lac', ball(0.017, 10, 8), C.red, { p: [0, 0.228, 0.152], s: [1, 1, 0.5] });
      for (const s of [-1, 1]) hk.add('brass', ball(0.018, 8, 8), C.brass, { p: [s * 0.166, 0.092, 0.03] });
      hk.add('brass', ball(0.009, 8, 8), C.brass, { p: [0.027, 0.13, 0.182] });
    } else if (o.hat === 'pheta') {
      hk.add('cloth', ringg(0.128, 0.066, 12, 30), o.hatc, { p: [0, 0.262, -0.004], r: [PI / 2 + 0.07, 0.1, 0] });
      hk.add('cloth', ringg(0.11, 0.06, 12, 30), o.hat2, { p: [0, 0.318, -0.006], r: [PI / 2 - 0.12, -0.14, 0], s: [1, 1, 0.6] });
      hk.add('cloth', ringg(0.098, 0.062, 12, 30), o.hatc, { p: [0.004, 0.356, -0.01], r: [PI / 2 + 0.06, -0.08, 0] });
      hk.add('cloth', ball(0.112, 20, 14), o.hatc, { p: [0, 0.36, -0.012], s: [1, 0.62, 1] });
      const fan = []; for (let i = 0; i <= 10; i++) { const a = PI * (0.16 + i / 10 * 0.68); fan.push([cos(a) * (0.13 + (i % 2) * 0.016), sin(a) * (0.13 + (i % 2) * 0.016)]); } fan.push([0, -0.02]);
      hk.add('cloth', cut(fan, 0.028, 0.006), o.hat2, { p: [-0.085, 0.37, 0.07], r: [-0.12, -0.3, 0.42] });
      hk.add('cloth', pill(0.05, 0.16, 10), o.hatc, { p: [0.1, 0.14, -0.155], r: [0.25, 0, 0.16], s: [1, 1, 0.42] });
    } else if (o.hat === 'topi') {
      hk.add('cloth', ball(0.16, 22, 12), C.white, { p: [0, 0.29, -0.01], s: [0.92, 0.62, 1.12] });
      hk.add('cloth', ringg(0.15, 0.022, 8, 28), C.ivory, { p: [0, 0.255, -0.005], r: [PI / 2 + 0.08, 0, 0], s: [0.94, 1.1, 1.6] });
    } else if (o.hat === 'cap') {
      hk.add('lac', new T.SphereGeometry(0.178, 24, 12, 0, TAU, 0, 1.4), o.hatc, { p: [0, 0.165, -0.005], s: [1, 1.04, 1] });
      hk.add('lac', cyl(0.14, 0.14, 0.02, 20), o.hatc, { p: [0, 0.225, 0.12], s: [1, 1, 0.75], r: [0.12, 0, 0] });
    } else hk.add('lac', new T.SphereGeometry(0.177, 26, 12, 0, TAU, 0, 1.32), o.hair, { p: [0, 0.16, -0.01], r: [-0.34, 0, 0], s: [1, 1.04, 1] });
    h.add(hk.make());
    g.add(h);
    const L = arm(o, -1), R = arm(o, 1);
    g.add(L, R);
    g.head = h; g.arms = { L, R }; g.kind = o.kind;
    pose(g, { L: [0.08, 0.24, 0.35], R: [0.08, 0.24, 0.35] });
    if (o.kind === 'child') g.scale.setScalar(0.66);
    return g;
  }
  const farmer = () => doll({ hatc: C.orange, hat2: C.yellow, shawl: C.red, trim: C.red });
  const wife = () => doll({ kind: 'woman', low: C.green, top: C.crimson, trim: C.yellow, stache: null, hat: null });
  const child = () => doll({ kind: 'child', low: C.blue, top: C.yellow, trim: C.red, hat: null, stache: null, shawl: null });

  function pot(c = C.brick, s = 1) {
    const k = new Kit();
    k.add('lac', turn([[c, [[0, 0], [0.06, 0], [0.115, 0.04], [0.138, 0.1], [0.125, 0.155]], 4], [C.white, [[0.125, 0.155], [0.112, 0.175]]], [c, [[0.112, 0.175], [0.075, 0.205], [0.06, 0.225], [0.066, 0.25], [0.085, 0.262], [0.075, 0.268], [0.05, 0.262], [0.045, 0.22], [0, 0.2]], 3]], 24), null, { s });
    return k.make();
  }
  function hoe() {
    const k = new Kit();
    k.add('wood', cyl(0.018, 0.02, 0.86, 10), C.wood2, { p: [0, 0.1, 0] });
    k.add('brass', block(0.17, 0.03, 0.14, 0.008), C.ash, { p: [0, 0.52, 0.06], r: [0.35, 0, 0] });
    return k.make();
  }
  function phone(c = C.yellow, s = 1) {
    const k = new Kit();
    k.add('lac', block(0.11, 0.2, 0.03, 0.012), c, { s });
    k.add('lac', block(0.085, 0.13, 0.012, 0.004), C.navy, { s, p: [0, 0.016 * s, 0.012 * s] });
    k.add('lac', ball(0.011, 8, 6), C.black, { s, p: [0, -0.075 * s, 0.014 * s] });
    return k.make();
  }

  /* ---------- bullocks and cart ---------- */
  function ox(q = {}) {
    const o = { hide: C.white, jhool: C.red, edge: C.yellow, horn: C.red, tip: C.yellow, bead: C.orange, ...q };
    const g = new T.Group(), k = new Kit(), Y = 0.585, aoB = [0.2, 0.75, 0.66];
    const rad = x => 0.262 - 0.018 * cos((x + 0.05) * 9) * 0.5 - max(0, abs(x) - 0.3) * 0.5;
    k.add('lac', turn([[o.hide, [[0, -0.55], [0.12, -0.545], [0.2, -0.5], [0.246, -0.4], [0.26, -0.24], [0.256, -0.05], [0.262, 0.15], [0.28, 0.32], [0.262, 0.44], [0.18, 0.52], [0, 0.56]], 4]], 32), null, { p: [0, Y, 0], r: [0, 0, -PI / 2], s: [1, 1, 0.9], ao: aoB });
    k.add('lac', ball(0.19, 22, 16), o.hide, { p: [0.27, Y + 0.245, 0], s: [1.1, 0.95, 0.66] });
    k.add('lac', turn([[o.hide, [[0.25, 0], [0.235, 0.14], [0.19, 0.3], [0.165, 0.42], [0.1, 0.5], [0, 0.52]], 3]], 24), null, { p: [0.36, Y + 0.02, 0], r: [0, 0, -0.95], s: [1, 1, 0.76] });
    k.add('lac', ball(0.17, 20, 14), o.hide, { p: [0.53, Y - 0.05, 0], s: [0.62, 1.2, 0.24], r: [0, 0, 0.35], ao: aoB });
    for (const [x, z] of [[-0.36, 0.14], [-0.36, -0.14], [0.35, 0.14], [0.35, -0.14]]) k.add('lac', turn([[C.black, [[0, 0], [0.076, 0], [0.084, 0.02], [0.072, 0.075]], 2], [o.hide, [[0.072, 0.075], [0.058, 0.15], [0.064, 0.22], [0.09, 0.34], [0.12, 0.46]], 3]], 18), null, { p: [x, 0, z], ao: [0, 0.2, 0.62] });
    k.add('lac', tube([[-0.53, Y + 0.1, 0], [-0.6, Y + 0.06, 0.01], [-0.62, Y - 0.16, 0.02], [-0.6, Y - 0.32, 0.03]], 0.022, 16, 8), o.hide);
    k.add('lac', ball(0.05, 10, 10), C.black, { p: [-0.598, Y - 0.36, 0.03], s: [0.8, 1.6, 0.8] });
    /* blanket and beads for Pola, the bullocks' festival */
    if (o.jhool) {
      k.add('cloth', wrap(-0.36, 0.14, 1.95, x => 0.276 + 0.004 * cos(x * 12)), null, { p: [0, Y, 0], paint: (x, y, z, w, u, v) => (u < 0.05 || u > 0.95 || v < 0.1 || v > 0.9) ? o.edge : (u < 0.1 || u > 0.9 || v < 0.19 || v > 0.81) ? C.black : o.jhool });
      for (const s of [-1, 1]) for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) k.add('brass', ball(0.019, 10, 8), C.brass, { p: [-0.27 + i * 0.105 + j * 0.05 - 0.02, Y + cos(0.75 + j * 0.42) * 0.278, s * sin(0.75 + j * 0.42) * 0.252] });
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.add('lac', ball(0.024, 8, 8), i % 2 ? C.yellow : C.green, { p: [-0.33 + i * 0.088, Y + cos(1.97) * 0.29, s * sin(1.97) * 0.256] });
    }
    for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; k.add('lac', ball(0.038, 10, 8), i % 2 ? o.bead : C.yellow, { p: [0.545 + cos(a) * 0.085, Y + 0.14 + cos(a) * 0.215, sin(a) * 0.2] }); }
    k.add('brass', turn([[C.brass, [[0, 0], [0.05, 0], [0.056, 0.02], [0.04, 0.065], [0.014, 0.095], [0, 0.1]], 3]], 16), null, { p: [0.63, Y - 0.2, 0] });
    g.add(k.make());
    /* head */
    const h = new T.Group(), hk = new Kit(); h.position.set(0.79, Y + 0.36, 0);
    hk.add('lac', turn([['#5a4a44', [[0, -0.36], [0.06, -0.356], [0.098, -0.33], [0.108, -0.28]], 3], [o.hide, [[0.108, -0.28], [0.108, -0.22], [0.118, -0.12], [0.142, 0], [0.145, 0.08], [0.11, 0.14], [0, 0.165]], 4]], 26), null, { r: [0, 0, 0.72], s: [0.92, 1, 1] });
    for (const s of [-1, 1]) {
      hk.add('lac', ball(0.04, 14, 10), C.white, { p: [0.055, 0.0, s * 0.122], s: [1, 1, 0.55] });
      hk.add('lac', ball(0.03, 12, 10), C.black, { p: [0.062, -0.004, s * 0.135], s: [1, 1.1, 0.5] });
      hk.add('lac', ball(0.085, 14, 10), o.hide, { p: [-0.045, 0.03, s * 0.215], s: [0.5, 0.5, 1.15], r: [s * -0.25, 0, 0] });
      hk.add('lac', ball(0.06, 12, 8), C.pink, { p: [-0.028, 0.032, s * 0.222], s: [0.34, 0.4, 1.1], r: [s * -0.25, 0, 0] });
      hk.add('lac', tube([[-0.05, 0.11, s * 0.085], [-0.075, 0.16, s * 0.2], [-0.05, 0.3, s * 0.295], [0.03, 0.46, s * 0.27], [0.08, 0.53, s * 0.22]], 0.037, 56, 12), null, { paint: (x, y, z, w, u) => u < 0.14 ? o.tip : u < 0.5 ? o.horn : u < 0.62 ? C.green : u < 0.9 ? o.horn : o.tip });
      hk.add('brass', ball(0.045, 14, 10), C.brass, { p: [0.085, 0.545, s * 0.216] });
      hk.add('lac', ball(0.019, 8, 8), C.black, { p: [0.262, -0.235, s * 0.05] });
    }
    for (let i = 0; i < 9; i++) hk.add('lac', ball(0.026, 10, 8), i % 2 ? C.yellow : C.red, { p: [0.085 - abs(i - 4) * 0.018, 0.105 + abs(i - 4) * 0.004, (i - 4) * 0.034] });
    hk.add('lac', ball(0.04, 12, 8), C.green, { p: [0.135, 0.06, 0] }); hk.add('lac', ball(0.026, 10, 8), C.yellow, { p: [0.155, 0.018, 0] });
    h.add(hk.make());
    g.add(h); g.head = h;
    return g;
  }
  function wheel(R = 0.5, o = {}) {
    const k = new Kit(), n = o.spokes || 12, rim = o.rim || C.red;
    k.add('lac', ringg(R - 0.045, 0.05, 12, 44), rim, { s: [1, 1, 1.15] });
    k.add('brass', ringg(R - 0.006, 0.016, 8, 44), C.ash, { s: [1, 1, 2.6] });
    k.add('lac', ringg(R - 0.1, 0.014, 6, 40), C.yellow, {});
    for (let i = 0; i < n; i++) { const a = i / n * TAU; k.add('lac', once('spoke' + R, () => turn([[C.yellow, [[0.016, 0], [0.026, 0.05], [0.018, 0.1]], 2], [C.green, [[0.018, 0.1], [0.026, (R - 0.1) * 0.6], [0.018, R - 0.16]], 3], [C.yellow, [[0.018, R - 0.16], [0.024, R - 0.1], [0.02, R - 0.06]], 2]], 8)), null, { r: [0, 0, a] }); }
    k.add('lac', turn([[C.black, [[0, -0.12], [0.05, -0.12], [0.06, -0.1]]], [C.red, [[0.06, -0.1], [0.085, -0.06], [0.1, 0], [0.085, 0.06], [0.06, 0.1]], 3], [C.yellow, [[0.06, 0.1], [0.05, 0.125], [0, 0.13]]]], 20), null, { r: [PI / 2, 0, 0] });
    return k.make();
  }
  function cart(q = {}) {
    const g = new T.Group(), k = new Kit(), R = 0.52;
    k.add('wood', block(1.5, 0.07, 0.82, 0.02), C.wood, { p: [-0.1, 0.66, 0] });
    for (let i = 0; i < 6; i++) k.add('wood', block(0.2, 0.02, 0.86, 0.008), i % 2 ? C.wood2 : C.wood, { p: [-0.73 + i * 0.25, 0.7, 0] });
    for (const z of [-0.4, 0.4]) {
      k.add('lac', cyl(0.028, 0.028, 1.5, 10), C.red, { p: [-0.1, 1.08, z], r: [0, 0, PI / 2] });
      for (let i = 0; i < 7; i++) k.add('lac', once('cpost', () => turn([[C.yellow, [[0, 0], [0.03, 0], [0.024, 0.06]]], [C.green, [[0.024, 0.06], [0.036, 0.16], [0.024, 0.28]], 3], [C.yellow, [[0.024, 0.28], [0.03, 0.36], [0, 0.38]]]], 10)), null, { p: [-0.79 + i * 0.23, 0.7, z] });
    }
    k.add('lac', cyl(0.026, 0.026, 0.84, 10), C.red, { p: [-0.83, 1.08, 0], r: [PI / 2, 0, 0] });
    k.add('wood', cyl(0.04, 0.04, 1.2, 10), C.dark, { p: [-0.1, R, 0], r: [PI / 2, 0, 0] });
    k.add('wood', tube([[0.5, 0.64, 0], [1.1, 0.72, 0], [1.75, 0.9, 0], [2.15, 0.98, 0]], 0.04, 22, 10), C.wood2);
    k.add('lac', cyl(0.042, 0.042, 1.36, 12), C.red, { p: [2.1, 1.02, 0], r: [PI / 2, 0, 0] });
    for (const z of [-0.66, -0.24, 0.24, 0.66]) k.add('wood', cyl(0.018, 0.018, 0.42, 8), C.wood2, { p: [2.1, 0.85, z] });
    k.add('wood', block(0.22, 0.14, 0.5, 0.03), C.wood2, { p: [0.62, 0.77, 0] });
    g.add(k.make());
    g.wheels = [-0.52, 0.52].map(z => { const w = wheel(R); w.position.set(-0.1, R, z); g.add(w); return w; });
    if (q.load !== 'none') {
      const lk = new Kit(), r = rng(4);
      if (q.load === 'tomato') for (let i = 0; i < 58; i++) { const a = r() * TAU, d = sqrt(r()); lk.add('lac', ball(0.072, 12, 10), r() < 0.8 ? C.red : C.orange, { p: [-0.18 + cos(a) * d * 0.5, 0.76 + (1 - d * d) * 0.3 + r.j(0.02), sin(a) * d * 0.32], s: [1, 0.86, 1] }); }
      else if (q.load === 'sacks') for (const [x, y, z, s] of [[-0.5, 0.72, 0.16, 1], [-0.5, 0.72, -0.17, 0.95], [-0.12, 0.72, 0.17, 1.02], [-0.1, 0.72, -0.16, 1], [-0.3, 0.98, 0, 0.92]]) sackInto(lk, x, y, z, s);
      else for (let i = 0; i < 210; i++) { const a = r() * TAU, d = sqrt(r()), y = 0.74 + (1 - d * d) * 0.5; lk.add('lac', once('hay', () => cyl(0.011, 0.006, 0.36, 5)), r.of([C.straw, C.lemon, '#c99b3f', C.lime]), { p: [-0.2 + cos(a) * d * 0.62, y, sin(a) * d * 0.4], r: [r.j(1.2), r() * 6, r.j(1.3) + 1.2] }); }
      g.load = lk.make(); g.add(g.load);
    }
    return g;
  }
  function sackInto(k, x, y, z, s = 1, c = C.straw) {
    k.add('matte', turn([[c, [[0, 0], [0.13, 0], [0.17, 0.04], [0.178, 0.14], [0.165, 0.25], [0.11, 0.31]], 4], [C.red, [[0.11, 0.31], [0.07, 0.335]]], [c, [[0.07, 0.335], [0.09, 0.37], [0.12, 0.4], [0, 0.385]], 2]], 18), null, { p: [x, y, z], s: [s, s, s * 0.82], r: [0, x * 7, 0], ao: [y, y + 0.12, 0.7] });
  }
  const sack = (c, s = 1) => { const k = new Kit(); sackInto(k, 0, 0, 0, s, c); return k.make(); };
  function crate(fruit = C.red, n = 16, seed = 3) {
    const k = new Kit(), r = rng(seed);
    for (const z of [-0.19, 0.19]) for (const y of [0.07, 0.17]) k.add('wood', block(0.56, 0.075, 0.025, 0.006), C.wood, { p: [0, y, z] });
    for (const x of [-0.27, 0.27]) for (const y of [0.07, 0.17]) k.add('wood', block(0.025, 0.075, 0.38, 0.006), C.wood2, { p: [x, y, 0] });
    k.add('wood', block(0.54, 0.03, 0.36, 0.006), C.dark, { p: [0, 0.03, 0] });
    for (let i = 0; i < n; i++) { const gx = i % 5, gz = floor(i / 5) % 3, lay = floor(i / 15); k.add('lac', ball(0.062, 12, 10), r() < 0.85 ? fruit : C.orange, { p: [-0.21 + gx * 0.105 + r.j(0.01), 0.18 + lay * 0.09, -0.11 + gz * 0.11 + r.j(0.01)], s: [1, 0.88, 1] }); k.add('lac', ball(0.02, 6, 5), C.green, { p: [-0.21 + gx * 0.105, 0.235 + lay * 0.09, -0.11 + gz * 0.11], s: [1, 0.4, 1] }); }
    return k.make();
  }
  function hen(c = C.white) {
    const k = new Kit();
    k.add('lac', ball(0.11, 18, 14), c, { p: [0, 0.16, 0], s: [1.25, 0.95, 0.86], r: [0, 0, 0.2] });
    k.add('lac', ball(0.06, 14, 10), c, { p: [0.125, 0.27, 0] });
    k.add('lac', cyl(0.05, 0.08, 0.12, 12), c, { p: [0.1, 0.215, 0], r: [0, 0, -0.35] });
    k.add('lac', new T.ConeGeometry(0.022, 0.06, 8), C.yellow, { p: [0.195, 0.262, 0], r: [0, 0, -PI / 2] });
    for (let i = 0; i < 3; i++) k.add('lac', ball(0.022, 8, 8), C.red, { p: [0.1 + i * 0.026, 0.33 - abs(i - 1) * 0.008, 0] });
    k.add('lac', ball(0.018, 8, 8), C.red, { p: [0.165, 0.222, 0], s: [0.7, 1.3, 0.6] });
    for (const s of [-1, 1]) { k.add('lac', ball(0.01, 8, 6), C.black, { p: [0.15, 0.285, s * 0.048] }); k.add('lac', ball(0.075, 12, 8), C.orange, { p: [-0.01, 0.165, s * 0.075], s: [1.1, 0.7, 0.35] }); k.add('lac', cyl(0.009, 0.009, 0.09, 6), C.yellow, { p: [0.01, 0.045, s * 0.035] }); }
    for (let i = 0; i < 3; i++) k.add('lac', ball(0.06, 10, 8), [C.red, C.green, C.yellow][i], { p: [-0.15 - i * 0.012, 0.24 + i * 0.035, 0], s: [0.5, 1.2, 0.3], r: [0, 0, 0.7 - i * 0.25] });
    return k.make();
  }

  /* ---------- buildings ---------- */
  function hut(q = {}) {
    const g = new T.Group(), k = new Kit(), W = 2.1, D = 1.5, H = 1.12, o = { wall: '#f3e6cc', band: C.brick, door: C.blue, ...q };
    k.add('matte', block(W + 0.5, 0.1, D + 0.6, 0.03), C.sand, { p: [0, 0.05, 0.08] });
    k.add('matte', block(W, 0.34, D, 0.03), o.band, { p: [0, 0.26, 0], ao: [0.08, 0.3, 0.6] });
    k.add('matte', block(W - 0.02, H - 0.3, D - 0.02, 0.03), o.wall, { p: [0, 0.1 + (H + 0.32) / 2 - 0.02, 0], ao: [H - 0.12, H + 0.1, 1] });
    k.add('matte', cut([[-D / 2, 0], [D / 2, 0], [0, 0.66]], W - 0.02, 0.01), o.wall, { p: [0, H + 0.08, 0], r: [0, PI / 2, 0] });
    /* door, window, painted border */
    k.add('lac', block(0.5, 0.82, 0.06, 0.015), C.red, { p: [0.36, 0.52, D / 2] });
    k.add('lac', block(0.2, 0.74, 0.05, 0.012), o.door, { p: [0.25, 0.5, D / 2 + 0.02] }); k.add('lac', block(0.2, 0.74, 0.05, 0.012), o.door, { p: [0.47, 0.5, D / 2 + 0.02] });
    for (const x of [0.25, 0.47]) for (const y of [0.34, 0.66]) k.add('lac', block(0.12, 0.2, 0.02, 0.006), C.yellow, { p: [x, y, D / 2 + 0.045] });
    k.add('lac', block(0.42, 0.4, 0.06, 0.015), C.yellow, { p: [-0.52, 0.72, D / 2] }); k.add('lac', block(0.32, 0.3, 0.05, 0.01), C.navy, { p: [-0.52, 0.72, D / 2 + 0.014] });
    for (let i = -1; i <= 1; i++) k.add('lac', cyl(0.014, 0.014, 0.3, 8), C.red, { p: [-0.52 + i * 0.09, 0.72, D / 2 + 0.045] });
    for (let i = 0; i < 12; i++) if (i < 6 || i > 8) k.add('lac', new T.ConeGeometry(0.05, 0.1, 3), C.white, { p: [-0.96 + i * 0.172, 0.35, D / 2 + 0.005], s: [1, 1, 0.2] });
    for (const x of [-0.98, 0.98]) k.add('lac', once('pillar', () => turn([[C.yellow, [[0, 0], [0.07, 0], [0.07, 0.05]]], [C.red, [[0.07, 0.05], [0.05, 0.1], [0.045, 0.9], [0.05, 1.0]]], [C.yellow, [[0.05, 1.0], [0.075, 1.06], [0.075, 1.1], [0, 1.1]]]], 14)), null, { p: [x, 0.1, D / 2 + 0.3], ao: [0.1, 0.3, 0.7] });
    /* clay tiles */
    const tile = once('tile', () => { const t = new T.CylinderGeometry(0.066, 0.076, 0.27, 8, 1, true, -PI / 2, PI); t.rotateX(-PI / 2); return t; });
    const r = rng(11), sl = Math.atan2(0.66, D / 2), len = Math.hypot(0.66, D / 2) + 0.36, n = floor((W + 0.42) / 0.125), m = 6;
    for (const s of [-1, 1]) {
      k.add('wood', block(W + 0.4, 0.05, len, 0.01), C.dark, { p: [0, H + 0.74 - sin(sl) * len / 2, s * cos(sl) * len / 2], r: [s * sl, 0, 0] });
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const d = 0.06 + (j + 0.5) * (len - 0.04) / m; k.add('matte', tile, r.of([C.brick, C.brick, C.brick2, '#c4653a', '#a94d2a']), { p: [-W / 2 - 0.18 + i * 0.127 + r.j(0.006), H + 0.775 - sin(sl) * d + 0.02, s * cos(sl) * d], r: [s * sl, 0, r.j(0.03)] }); }
    }
    for (let i = 0; i < 12; i++) k.add('matte', once('ridge', () => { const t = new T.CylinderGeometry(0.1, 0.1, 0.23, 10, 1, true, -PI / 2, PI); t.rotateX(-PI / 2); t.rotateY(PI / 2); return t; }), i % 2 ? C.brick2 : C.brick, { p: [-W / 2 - 0.08 + i * 0.206, H + 0.76, 0] });
    g.add(k.make());
    if (q.lamp) { const lk = new Kit(); lk.add('glow', block(0.3, 0.28, 0.02, 0.005), C.lemon, { p: [-0.52, 0.72, D / 2 + 0.03] }); lk.add('glow', block(0.44, 0.78, 0.01, 0.004), C.lemon, { p: [0.36, 0.5, D / 2 + 0.016] }); g.lamp = lk.make({ cast: false }); g.add(g.lamp); }
    return g;
  }
  function tulsi() {
    const k = new Kit();
    k.add('matte', turn([[C.brick, [[0, 0], [0.27, 0], [0.27, 0.07], [0.2, 0.09]]], [C.white, [[0.2, 0.09], [0.16, 0.14], [0.15, 0.3], [0.18, 0.36]]], [C.brick, [[0.18, 0.36], [0.23, 0.4], [0.23, 0.46], [0.18, 0.46]]], [C.soil, [[0.18, 0.46], [0, 0.46]]]], 8), null, { ao: [0, 0.15, 0.65] });
    const r = rng(3);
    for (let i = 0; i < 22; i++) { const a = r() * TAU, y = r.n(0.5, 0.86); k.add('leaf', once('tl', () => leafGeo(0.13, 0.085, { n: 3, m: 2, curl: 0.6, rib: '#7fb24a' })), null, { p: [cos(a) * 0.06, y, sin(a) * 0.06], r: [0.9, -a + PI / 2, 0], ord: 'YXZ' }); }
    k.add('lac', cyl(0.015, 0.02, 0.4, 6), C.dark, { p: [0, 0.65, 0] });
    return k.make();
  }
  function well() {
    const k = new Kit(), r = rng(8);
    k.add('matte', turn([[C.ash, [[0, 0], [0.62, 0], [0.62, 0.4], [0.5, 0.4], [0.5, 0.12], [0, 0.12]]]], 30), null, { ao: [0, 0.2, 0.7] });
    for (let y = 0; y < 3; y++) for (let i = 0; i < 18; i++) { const a = (i + (y % 2) / 2) / 18 * TAU; k.add('matte', block(0.19, 0.11, 0.06, 0.02), r.of(['#a6a199', '#8f8a84', '#b8b1a5', '#97826f']), { p: [sin(a) * 0.62, 0.08 + y * 0.13, cos(a) * 0.62], r: [0, a, 0] }); }
    k.add('lac', cyl(0.5, 0.5, 0.02, 30), C.blue, { p: [0, 0.2, 0] });
    for (const s of [-1, 1]) k.add('wood', cyl(0.04, 0.05, 1.2, 10), C.wood2, { p: [s * 0.62, 0.6, 0] });
    k.add('wood', cyl(0.035, 0.035, 1.4, 10), C.wood2, { p: [0, 1.17, 0], r: [0, 0, PI / 2] });
    k.add('lac', ringg(0.13, 0.035, 8, 24), C.red, { p: [0, 1.02, 0], r: [0, PI / 2, 0] });
    k.add('wood', cyl(0.008, 0.008, 0.72, 5), C.straw, { p: [0, 0.66, 0.13] });
    return k.make();
  }

  /* ---------- trees and crops ---------- */
  function mango(q = {}) {
    const o = { h: 1.2, seed: 1, fruit: C.yellow, ...q }, k = new Kit(), r = rng(o.seed);
    k.add('wood', turn([[C.dark, [[0, 0], [0.26, 0], [0.2, 0.06], [0.14, 0.2], [0.115, 0.5], [0.12, o.h], [0.09, o.h + 0.3]], 3]], 14), null, { ao: [0, 0.35, 0.6] });
    for (const a of [0.6, 2.6, 4.6]) k.add('wood', cyl(0.045, 0.075, 0.6, 10), C.dark, { p: [sin(a) * 0.2, o.h + 0.12, cos(a) * 0.2], r: [cos(a) * 0.75, 0, -sin(a) * 0.75] });
    const blobs = [[0, o.h + 0.78, 0, 0.66], [0.5, o.h + 0.5, 0.1, 0.5], [-0.5, o.h + 0.48, 0.12, 0.52], [0.06, o.h + 0.44, 0.46, 0.5], [-0.05, o.h + 0.46, -0.46, 0.5], [0.28, o.h + 1.02, -0.06, 0.4]];
    blobs.forEach((b, i) => {
      const c = [C.green, C.leaf, '#3f8a3a', C.leaf, C.green, '#4a9236'][i];
      k.add('lac', ball(1, 26, 18), c, { p: [b[0], b[1], b[2]], s: [b[3], b[3] * 0.82, b[3]], ao: [o.h - 0.1, o.h + 0.75, 0.62] });
      for (let j = 0; j < 34; j++) { const y = r.n(-0.25, 1), a = r() * TAU, q = sqrt(1 - y * y); k.add('lac', once('dotl', () => new T.IcosahedronGeometry(0.03, 0)), r() < 0.5 ? C.lime : '#8fb53a', { p: [b[0] + cos(a) * q * b[3], b[1] + y * b[3] * 0.82, b[2] + sin(a) * q * b[3]], s: [1, 1, 1] }); }
    });
    if (o.fruit) for (let j = 0; j < 14; j++) { const b = blobs[1 + floor(r() * 4)], a = r() * TAU; k.add('lac', ball(0.062, 12, 10), j % 3 ? o.fruit : C.orange, { p: [b[0] + cos(a) * b[3] * 0.86, b[1] - b[3] * 0.42, b[2] + sin(a) * b[3] * 0.86], s: [0.85, 1.2, 0.85] }); }
    return k.make();
  }
  function palm(q = {}) {
    const o = { h: 2.5, seed: 3, ...q }, k = new Kit(), r = rng(o.seed), n = 15, g = new T.Group();
    for (let i = 0; i < n; i++) { const t = i / n, x = sin(t * 1.3) * 0.28; k.add('lac', cyl(0.085 - t * 0.02, 0.105 - t * 0.02, o.h / n * 1.02, 14), i % 2 ? C.wood2 : C.dark, { p: [x, (i + 0.5) * o.h / n, 0], r: [0, 0, -0.1 - t * 0.1], ao: [0, 0.4, 0.65] }); }
    const tx = sin(1.3) * 0.28, lg = once('pl', () => leafGeo(1.15, 0.36, { n: 12, m: 4, curl: 1.25, fold: 0.5, saw: 0.42, c: C.green, rib: '#8fb53a', belly: 0.8 }));
    for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + r.j(0.15); k.add('leaf', lg, null, { p: [tx, o.h - 0.02, 0], r: [0.5 + r.j(0.18), a, 0], ord: 'YXZ', s: r.n(0.9, 1.1) }); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; k.add('lac', ball(0.085, 14, 12), i % 2 ? C.orange : C.leaf, { p: [tx + cos(a) * 0.13, o.h - 0.1, sin(a) * 0.13] }); }
    return k.make();
  }
  function banana(q = {}) {
    const k = new Kit(), r = rng(q.seed || 5);
    k.add('lac', turn([[C.lime, [[0, 0], [0.1, 0], [0.085, 0.3], [0.07, 0.9], [0.05, 1.1]], 2]], 14), null, { ao: [0, 0.3, 0.65] });
    const lg = once('bl', () => leafGeo(1.0, 0.42, { n: 9, m: 4, curl: 1.0, fold: 0.22, c: C.leaf, rib: '#d7dd86', belly: 0.95 }));
    for (let i = 0; i < 7; i++) k.add('leaf', lg, null, { p: [0, 1.02, 0], r: [0.28 + (i % 2) * 0.28, i / 7 * TAU + r.j(0.2), 0], ord: 'YXZ', s: r.n(0.85, 1.1) });
    return k.make();
  }
  /* one geometry per plant, so a whole row is drawn at once */
  const leafy = (k, n, h0, h1, L, W, seed, o = {}) => { const r = rng(seed), lg = leafGeo(L, W, { n: 5, m: 2, curl: 1.0, fold: 0.3, rib: '#a9c95a', ...o }); for (let i = 0; i < n; i++) { const t = i / max(1, n - 1), a = i * 2.4 + r.j(0.3); k.add('leaf', lg, null, { p: [0, lerp(h0, h1, t), 0], r: [0.75 + r.j(0.2) - t * 0.2, a, 0], ord: 'YXZ', s: lerp(1, 0.66, t) * r.n(0.85, 1.12) }); } };
  const crops = {
    tomato: (fruit = 1, seed = 2, o = {}) => once(`tom${fruit}${seed}${o.key || ''}`, () => { const k = new Kit(), r = rng(seed); k.add('leaf', cyl(0.011, 0.013, 0.95, 6), C.wood, { p: [0.02, 0.475, -0.02] }); k.add('leaf', cyl(0.014, 0.022, 0.74, 6), C.green, { p: [0, 0.37, 0] }); leafy(k, 11, 0.1, 0.74, 0.34, 0.2, seed, { saw: 0.3, n: 6, ...o }); if (fruit) for (let i = 0; i < 7; i++) { const a = i * 2.1 + 0.5, y = 0.16 + i * 0.075; k.add('leaf', ball(0.056, 12, 9), r() < 0.78 ? C.red : C.orange, { p: [cos(a) * 0.12, y, sin(a) * 0.12], s: [1, 0.88, 1] }); } return k.geo('leaf'); }),
    sick: (seed = 2) => once(`sick${seed}`, () => { const k = new Kit(); k.add('leaf', cyl(0.011, 0.013, 0.95, 6), C.wood, { p: [0.02, 0.475, -0.02] }); k.add('leaf', cyl(0.014, 0.022, 0.7, 6), '#8a7a34', { p: [0, 0.35, 0] }); leafy(k, 11, 0.12, 0.7, 0.34, 0.19, seed, { saw: 0.3, n: 6, curl: 1.9, c: '#a98a35', rib: '#6b4a1f' }); return k.geo('leaf'); }),
    sprout: () => once('sprout', () => { const k = new Kit(); k.add('leaf', cyl(0.012, 0.016, 0.14, 6), C.lime, { p: [0, 0.07, 0] }); leafy(k, 2, 0.12, 0.13, 0.17, 0.1, 5, { c: C.lime, n: 4 }); return k.geo('leaf'); }),
    jowar: (seed = 2) => once('jow' + seed, () => { const k = new Kit(), r = rng(seed); k.add('leaf', cyl(0.018, 0.03, 1.2, 7), C.leaf, { p: [0, 0.6, 0] }); leafy(k, 7, 0.15, 0.95, 0.62, 0.11, seed, { curl: 1.5, n: 7 }); k.add('leaf', turn([[C.straw, [[0, 1.16], [0.05, 1.2], [0.075, 1.28], [0.06, 1.38], [0, 1.45]], 3]], 10), null); return k.geo('leaf'); }),
    cotton: (seed = 2) => once('cot' + seed, () => { const k = new Kit(), r = rng(seed); k.add('leaf', cyl(0.016, 0.024, 0.66, 6), C.dark, { p: [0, 0.33, 0] }); leafy(k, 9, 0.12, 0.6, 0.24, 0.2, seed, { c: C.green, n: 4 }); for (let i = 0; i < 6; i++) { const a = i * 2.2, y = 0.3 + i * 0.075; k.add('leaf', ball(0.066, 10, 8), C.white, { p: [cos(a) * 0.15, y, sin(a) * 0.15] }); } return k.geo('leaf'); }),
    cane: (seed = 2) => once('cane' + seed, () => { const k = new Kit(), r = rng(seed); for (let s = 0; s < 3; s++) { const x = r.j(0.07), z = r.j(0.07); for (let i = 0; i < 6; i++) k.add('leaf', cyl(0.026, 0.03, 0.2, 8), i % 2 ? C.lime : '#7a8f2f', { p: [x, 0.1 + i * 0.2, z] }); } leafy(k, 9, 0.75, 1.25, 0.72, 0.1, seed, { curl: 1.35, n: 7 }); return k.geo('leaf'); }),
    cabbage: () => once('cabb', () => { const k = new Kit(), lg = leafGeo(0.24, 0.24, { n: 4, m: 4, curl: 1.3, fold: 0.1, c: '#86b24a', rib: '#dce8b0', belly: 1.1 }); k.add('leaf', ball(0.12, 14, 10), '#b7d07a', { p: [0, 0.1, 0] }); for (let i = 0; i < 9; i++) k.add('leaf', lg, null, { p: [cos(i * 2.4) * 0.04, 0.01, sin(i * 2.4) * 0.04], r: [0.5 + (i % 3) * 0.28, -i * 2.4 + PI / 2, 0], ord: 'YXZ' }); return k.geo('leaf'); }),
    tuft: (seed = 1, c = C.grass) => once('tuft' + seed + c, () => { const k = new Kit(), r = rng(seed), lg = leafGeo(0.2, 0.035, { n: 3, m: 2, curl: 0.8, c, rib: c }); for (let i = 0; i < 6; i++) k.add('leaf', lg, null, { p: [r.j(0.04), 0, r.j(0.04)], r: [r.n(0.1, 0.5), r() * TAU, 0], ord: 'YXZ', s: r.n(0.6, 1.1) }); return k.geo('leaf'); }),
  };
  /* many of one plant: spots is a list of [x, y, z, turn, size] */
  function rowOf(geo, spots, mat = 'leaf') {
    mix();
    const m = new T.InstancedMesh(geo, M[mat], spots.length); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    m.spots = spots; m.grow = new Float32Array(spots.length).fill(1);
    const d = new T.Object3D();
    m.set = (fn) => { spots.forEach((s, i) => { const q = fn ? fn(i, s) : 1, g = typeof q === 'number' ? { k: q } : q, kk = max(0.0001, (g.k === undefined ? 1 : g.k) * (s[4] === undefined ? 1 : s[4])); d.position.set(s[0] + (g.x || 0), s[1] + (g.y || 0), s[2] + (g.z || 0)); d.rotation.set(g.rx || 0, s[3] || 0, g.rz || 0); d.scale.set(kk * (g.w || 1), kk * (g.h || 1), kk * (g.w || 1)); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.instanceMatrix.needsUpdate = true; return m; };
    return m.set();
  }

  /* ---------- sky, hung on strings ---------- */
  function threads(list) { const k = new Kit(); for (const [x, y, z, len] of list) k.add('thread', cyl(0.008, 0.008, 1, 5), null, { p: [x, y + len / 2, z], s: [1, len, 1] }); mix(); const m = new T.Mesh(k.geo('thread'), M.thread); m.castShadow = false; return m; }
  function sunToy() {
    const k = new Kit(), g = new T.Group(), n = 20;
    k.add('lac', turn([[C.red, [[0, -0.07], [0.5, -0.07], [0.56, -0.04], [0.57, 0], [0.56, 0.04], [0.52, 0.07]], 2], [C.yellow, [[0.52, 0.07], [0.46, 0.1], [0.2, 0.13], [0, 0.14]], 3]], 44), null, { r: [PI / 2, 0, 0] });
    for (let i = 0; i < n; i++) { const a = i / n * TAU, big = i % 2 === 0; k.add('lac', cut([[-0.07, 0], [0.07, 0], [0, big ? 0.34 : 0.22]], 0.07, 0.014), big ? C.yellow : C.orange, { p: [cos(a) * 0.57, sin(a) * 0.57, 0], r: [0, 0, a - PI / 2] }); }
    for (const s of [-1, 1]) { k.add('lac', ball(0.06, 14, 10), C.white, { p: [s * 0.16, 0.1, 0.125], s: [1.2, 0.75, 0.4] }); k.add('lac', ball(0.034, 12, 8), C.black, { p: [s * 0.16, 0.1, 0.145], s: [1, 1, 0.5] }); k.add('lac', pill(0.02, 0.1, 8), C.black, { p: [s * 0.165, 0.205, 0.125], r: [0, 0, PI / 2 - s * 0.22] }); k.add('lac', pill(0.036, 0.12, 10), C.black, { p: [s * 0.09, -0.12, 0.135], r: [0, 0, PI / 2 - s * 0.12] }); k.add('lac', ball(0.034, 10, 8), C.black, { p: [s * 0.185, -0.1, 0.125] }); k.add('lac', ball(0.026, 10, 8), C.black, { p: [s * 0.225, -0.065, 0.118] }); k.add('lac', ball(0.06, 12, 8), C.orange, { p: [s * 0.27, -0.06, 0.11], s: [1, 1, 0.25] }); }
    k.add('lac', ball(0.05, 12, 10), C.orange, { p: [0, -0.01, 0.15], s: [0.8, 1.3, 0.8] });
    k.add('lac', ball(0.045, 12, 8), C.red, { p: [0, -0.23, 0.12], s: [1.3, 0.45, 0.5] });
    k.add('lac', cut([[0, -0.05], [0.028, 0], [0, 0.08], [-0.028, 0]], 0.02, 0.004), C.red, { p: [0, 0.27, 0.12] });
    g.add(k.make());
    return g;
  }
  function moonToy() {
    const s = new T.Shape(); s.absarc(0, 0, 0.55, PI * 0.28, PI * 1.72, false); s.absarc(0.26, 0, 0.45, PI * 1.6, PI * 0.4, true);
    const k = new Kit(); k.add('lac', cut(s, 0.14, 0.03, 18), C.ivory);
    k.add('lac', ball(0.03, 10, 8), C.black, { p: [-0.32, 0.12, 0.07], s: [1.2, 0.5, 0.5] }); k.add('lac', ball(0.03, 10, 8), C.red, { p: [-0.26, -0.16, 0.07], s: [1.3, 0.5, 0.5] });
    return k.make();
  }
  function starToy(r = 0.12) { const p = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU + PI / 2, q = i % 2 ? r * 0.45 : r; p.push([cos(a) * q, sin(a) * q]); } const k = new Kit(); k.add('lac', cut(p, 0.05, 0.012), C.lemon); return k.make(); }
  function cloudToy(q = {}) {
    const o = { c: C.white, seed: 1, w: 1, ...q }, k = new Kit(), r = rng(o.seed);
    const puffs = [[0, 0, 0, 0.46], [0.46, -0.08, 0.04, 0.34], [-0.46, -0.07, 0.03, 0.36], [0.2, 0.24, -0.02, 0.36], [-0.22, 0.2, 0.02, 0.34], [0.8, -0.17, 0, 0.22], [-0.8, -0.16, 0, 0.23], [0.1, -0.02, 0.26, 0.3], [-0.3, -0.06, 0.24, 0.26]];
    puffs.forEach(p => k.add('lac', ball(1, 26, 18), o.c, { p: [p[0] * o.w, p[1], p[2]], s: p[3], ao: [-0.45, 0.2, o.dark ? 0.55 : 0.8] }));
    if (o.swirl !== 0) puffs.slice(0, 5).forEach((p, i) => k.add('lac', ringg(p[3] * 0.48, 0.016, 6, 24, PI * 1.3), o.line || C.sky, { p: [p[0] * o.w, p[1], p[2] + p[3] * 0.86], r: [0, 0, -0.3 + i * 0.4] }));
    return k.make();
  }
  function bolt() { const k = new Kit(); k.add('lac', cut([[-0.06, 0.62], [0.2, 0.62], [0.08, 0.2], [0.26, 0.2], [-0.16, -0.66], [-0.04, -0.06], [-0.24, -0.06]], 0.12, 0.025), C.yellow); return k.make(); }
  function satellite() {
    const k = new Kit();
    k.add('lac', block(0.34, 0.42, 0.34, 0.04), C.yellow); k.add('lac', block(0.36, 0.08, 0.36, 0.02), C.red, { p: [0, 0.12, 0] });
    for (const s of [-1, 1]) {
      k.add('lac', cyl(0.025, 0.025, 0.24, 10), C.black, { p: [s * 0.28, 0, 0], r: [0, 0, PI / 2] });
      k.add('lac', block(0.86, 0.42, 0.04, 0.015), C.blue, { p: [s * 0.8, 0, 0] });
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) k.add('lac', block(0.18, 0.16, 0.02, 0.006), j + i & 1 ? C.navy : '#2f66c4', { p: [s * 0.8 + (i - 1.5) * 0.2, (j - 0.5) * 0.19, 0.022] });
      k.add('lac', block(0.9, 0.03, 0.06, 0.01), C.yellow, { p: [s * 0.8, 0.215, 0] }); k.add('lac', block(0.9, 0.03, 0.06, 0.01), C.yellow, { p: [s * 0.8, -0.215, 0] });
    }
    k.add('lac', turn([[C.white, [[0, 0], [0.05, 0.01], [0.15, 0.08], [0.2, 0.18], [0.185, 0.18], [0.13, 0.1], [0, 0.04]], 2]], 24), null, { p: [0, -0.24, 0], r: [PI, 0, 0] });
    k.add('lac', ball(0.04, 12, 10), C.red, { p: [0, -0.36, 0] }); k.add('lac', cyl(0.012, 0.012, 0.16, 6), C.black, { p: [0, -0.28, 0] });
    k.add('brass', cyl(0.01, 0.01, 0.2, 6), C.brass, { p: [0.08, 0.3, 0] }); k.add('lac', ball(0.03, 10, 8), C.red, { p: [0.08, 0.41, 0] });
    return k.make();
  }
  function bird(c = C.white) {
    const g = new T.Group(), k = new Kit();
    k.add('lac', ball(0.08, 14, 10), c, { s: [1.9, 0.8, 0.8] }); k.add('lac', ball(0.055, 12, 10), c, { p: [0.15, 0.04, 0] }); k.add('lac', new T.ConeGeometry(0.02, 0.07, 8), C.orange, { p: [0.22, 0.035, 0], r: [0, 0, -PI / 2] });
    k.add('lac', cut([[0, -0.05], [-0.16, -0.09], [-0.16, 0.09], [0, 0.05]], 0.02, 0.005), c, { p: [-0.13, 0, 0], r: [PI / 2, 0, 0] });
    g.add(k.make());
    g.wings = [-1, 1].map(s => { const w = new T.Group(), q = new Kit(); q.add('lac', cut([[0.09, 0], [-0.08, 0], [-0.13, 0.3], [-0.02, 0.28]], 0.02, 0.005), c, { r: [s * PI / 2, 0, 0] }); w.add(q.make()); w.position.set(0, 0.02, s * 0.05); g.add(w); return w; });
    return g;
  }

  /* ---------- words ---------- */
  function letters(word, o = {}) {
    const L = window.LETTERS[word], S = o.size || 1, g = new T.Group(), cs = o.colours || [C.red, C.yellow, C.green, C.blue];
    g.items = [];
    L.g.forEach((q, i) => {
      if (!q.d.length) return;
      const sp = new T.ShapePath();
      for (const d of q.d) d[0] === 'M' ? sp.moveTo(d[1], d[2]) : d[0] === 'L' ? sp.lineTo(d[1], d[2]) : d[0] === 'Q' ? sp.quadraticCurveTo(d[1], d[2], d[3], d[4]) : d[0] === 'C' ? sp.bezierCurveTo(...d.slice(1)) : 0;
      const k = new Kit(), dep = o.depth || 0.16;
      for (const sh of sp.toShapes()) {
        const e = new T.ExtrudeGeometry(sh, { depth: dep, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.014, bevelSegments: 3, curveSegments: 8 }); e.translate(0, 0, -dep / 2);
        k.add('lac', e, null, { s: S, paint: (x, y, z) => abs(z) < dep / 2 + 0.004 ? (o.side || C.wood) : cs[i % cs.length], uv: [0.2, 0.2] });
      }
      const m = k.make(), box = new T.Box3().setFromObject(m), it = new T.Group();
      it.position.x = (q.x - L.w / 2) * S; it.add(m); it.box = box; it.c = q.c;
      g.add(it); g.items.push(it);
    });
    g.width = L.w * S;
    return g;
  }
  /* a painted sign: text drawn on a board */
  function sign(lines, o = {}) {
    const W = o.w || 1, H = o.h || 0.4, px = o.px || 256, cv = board(round(W * px), round(H * px), (c, w, h) => {
      c.fillStyle = o.bg || C.yellow; c.fillRect(0, 0, w, h);
      if (o.border !== 0) { c.strokeStyle = o.border || C.red; c.lineWidth = h * 0.07; c.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12); }
      c.fillStyle = o.ink || C.black; c.textAlign = 'center'; c.textBaseline = 'middle';
      const n = lines.length; lines.forEach((t, i) => { const fs = h * (o.fs || 0.62) / n; c.font = `${o.weight || 800} ${fs}px "Anek Devanagari"`; c.fillText(t, w / 2, h * ((i + 0.5) / n * (n > 1 ? 0.78 : 1) + (n > 1 ? 0.11 : 0.02)), w * 0.88); });
    });
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    const g = new T.Group(), k = new Kit(); k.add('lac', block(W + 0.04, H + 0.04, 0.06, 0.015), o.edge || C.wood2); g.add(k.make());
    const m = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshStandardMaterial({ map: t, roughness: 0.5, envMapIntensity: 0.8 })); m.position.z = 0.0325; m.receiveShadow = true; g.add(m); g.face = m;
    return g;
  }

  /* ---------- light box, so the lacquer has something to shine with ---------- */
  function studio(renderer) {
    const s = new T.Scene(), box = (w, h, d, x, y, z, c, i = 1) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i) })); m.position.set(x, y, z); s.add(m); return m; };
    const room = new T.Mesh(new T.BoxGeometry(20, 12, 20), new T.MeshBasicMaterial({ color: new T.Color('#8f9aa0'), side: T.BackSide })); s.add(room);
    box(20, 0.1, 20, 0, -5.9, 0, '#9b7f5f', 0.8);
    box(6, 4, 0.1, -6, 3.5, 8, '#fff4e0', 9); box(2, 6, 0.1, 7, 1.5, 6, '#dcefff', 3.4); box(8, 0.1, 5, 0, 5.8, 0, '#ffffff', 5); box(0.1, 5, 8, -9.8, 1, -2, '#ffe9c8', 1.8); box(0.1, 3, 5, 9.8, 2, -3, '#cfe8ff', 2);
    const pm = new T.PMREMGenerator(renderer), rt = pm.fromScene(s, 0.03); pm.dispose();
    return rt.texture;
  }

  window.Toys = { T, C, M, col, mix, detail, wrap, pop, rng, clamp, lerp, part, soft, Kit, turn, ball, cyl, pill, ringg, tube, block, cut, leafGeo, once, board, doll, farmer, wife, child, pose, pot, hoe, phone, ox, wheel, cart, sack, sackInto, crate, hen, hut, tulsi, well, mango, palm, banana, crops, rowOf, threads, sunToy, moonToy, starToy, cloudToy, bolt, satellite, bird, letters, sign, studio, place, TAU, PI };
})();
