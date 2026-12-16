/* Warli drawing kit.
   The old wall paintings are made of three things: triangles, circles and short strokes.
   So is everything here. Each figure is a list of marks, so it can be painted bit by bit. */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const { sin, cos, max, min, abs, hypot, ceil, round, PI } = Math;

  function rng(seed) {
    let s = seed >>> 0 || 1;
    const f = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.n = (a, b) => a + (b - a) * f();
    f.j = a => (f() - 0.5) * 2 * a;
    return f;
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

  /* Paint: a flat colour with thin, dry and missing spots, like rice paste on mud. */
  const tiles = {};
  function paint(color) {
    if (tiles[color]) return tiles[color];
    const N = 192, c = document.createElement('canvas');
    c.width = c.height = N;
    const x = c.getContext('2d'), r = rng(91);
    x.fillStyle = color;
    x.fillRect(0, 0, N, N);
    const img = x.getImageData(0, 0, N, N), d = img.data;
    const grid = n => { const g = Array.from({ length: n * n }, () => r()); return (u, v) => {
      const a = u * n, b = v * n, i = a | 0, j = b | 0, fa = a - i, fb = b - j, q = (p, w) => g[(w % n) * n + (p % n)];
      const s = fa * fa * (3 - 2 * fa), t = fb * fb * (3 - 2 * fb);
      return lerp(lerp(q(i, j), q(i + 1, j), s), lerp(q(i, j + 1), q(i + 1, j + 1), s), t); }; };
    const g1 = grid(12), g2 = grid(40);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = i / N, v = j / N;
      let a = 1 - 0.2 * max(0, g1(u, v) - 0.45) * 2 - 0.28 * max(0, g2(u, v) - 0.62) * 2;
      if (r() > 0.985) a -= 0.4;
      d[(j * N + i) * 4 + 3] = 255 * clamp(a, 0.3, 1);
    }
    x.putImageData(img, 0, 0);
    return (tiles[color] = x.createPattern(c, 'repeat'));
  }

  class Ink {
    constructor(seed = 1) { this.r = rng(seed); this.m = []; this.at = {}; }
    add(p, c, w) { this.m.push({ p, c, w }); return this; }
    poly(pts, c, j = 0.55) {
      const p = new Path2D(), r = this.r;
      pts.forEach((a, i) => {
        const b = pts[(i + 1) % pts.length], n = max(1, round(hypot(b[0] - a[0], b[1] - a[1]) / 9));
        for (let k = 0; k < n; k++) {
          const t = k / n, x = lerp(a[0], b[0], t) + r.j(j), y = lerp(a[1], b[1], t) + r.j(j);
          i || k ? p.lineTo(x, y) : p.moveTo(x, y);
        }
      });
      p.closePath();
      return this.add(p, c);
    }
    tri(ax, ay, bx, by, cx, cy, c) { return this.poly([[ax, ay], [bx, by], [cx, cy]], c); }
    _circle(x, y, rad, j) {
      const p = new Path2D(), n = max(9, round(rad * 1.5)), pts = [];
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU, q = rad * (1 + this.r.j(j)); pts.push([x + cos(a) * q, y + sin(a) * q]); }
      const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      let m = mid(pts[n - 1], pts[0]);
      p.moveTo(m[0], m[1]);
      for (let i = 0; i < n; i++) { m = mid(pts[i], pts[(i + 1) % n]); p.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]); }
      p.closePath();
      return p;
    }
    dot(x, y, rad, c) { return this.add(this._circle(x, y, rad, min(0.09, 0.4 / rad)), c); }
    ring(x, y, rad, w = 2, c) { return this.add(this._circle(x, y, rad, min(0.05, 0.6 / rad)), c, w); }
    line(pts, w = 3, c) {
      const P = [], r = this.r;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], n = max(1, ceil(hypot(b[0] - a[0], b[1] - a[1]) / 8));
        for (let k = 0; k < n; k++) P.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]);
      }
      P.push(pts[pts.length - 1]);
      const L = [], R = [], e = P.length - 1;
      P.forEach((q, i) => {
        const a = P[max(0, i - 1)], b = P[min(e, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, hw = (w / 2) * r.n(0.84, 1.14) * (i === 0 || i === e ? 0.75 : 1);
        L.push([q[0] + nx * hw, q[1] + ny * hw]); R.push([q[0] - nx * hw, q[1] - ny * hw]);
      });
      const p = new Path2D();
      L.concat(R.reverse()).forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])));
      p.closePath();
      return this.add(p, c);
    }
    curve(x1, y1, cx, cy, x2, y2, w, c) {
      const pts = [], n = max(4, round((abs(x2 - x1) + abs(y2 - y1) + abs(cx - x1)) / 14));
      for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; pts.push([u * u * x1 + 2 * u * t * cx + t * t * x2, u * u * y1 + 2 * u * t * cy + t * t * y2]); }
      return this.line(pts, w, c);
    }
    hairs(list, w = 2, c, chunk = 10) {
      for (let i = 0; i < list.length; i += chunk) {
        const p = new Path2D();
        list.slice(i, i + chunk).forEach(h => { p.moveTo(h[0], h[1]); p.lineTo(h[2], h[3]); });
        this.add(p, c, w);
      }
      return this;
    }
    cut(pts) { const p = new Path2D(); pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); this.m.push({ p, cut: 1 }); return this; }
    path(d, w = 2, c) { return this.add(new Path2D(d), c, w); }
    draw(ctx, pal, t = 1) {
      const n = t >= 1 ? this.m.length : ceil(this.m.length * clamp(t));
      let lf, ls;
      for (let i = 0; i < n; i++) {
        const k = this.m[i];
        if (k.cut) {
          ctx.globalCompositeOperation = 'destination-out';
          const a = ctx.globalAlpha; ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fill(k.p); lf = null;
          ctx.globalAlpha = a; ctx.globalCompositeOperation = 'source-over';
          continue;
        }
        const col = k.c ? pal[k.c] || k.c : pal.main;
        if (k.w) {
          if (ls !== col) ctx.strokeStyle = ls = col;
          ctx.lineWidth = k.w;
          ctx.stroke(k.p);
        } else {
          if (lf !== col) ctx.fillStyle = lf = col;
          ctx.fill(k.p);
        }
      }
    }
  }

  const seg = (x, y, a, l) => [x + sin(a) * l, y + cos(a) * l];

  /* ---- people ---- feet at 0,0, about 100 tall. Angles start at "straight down". */
  function person(o = {}) {
    const k = new Ink(o.seed || 7), lean = o.lean || 0, hip = o.woman ? 11.5 : 9.5, sh = o.woman ? 13 : 14.5;
    const T = o.child ? 11 : 16.5, C = o.child ? 12 : 17.5, HT = o.child ? 14 : 18, UT = o.child ? 17 : 23;
    const raw = (o.legs || [[-0.14, -0.04], [0.14, 0.04]]).map((L, i) => {
      const hx = (i ? 1 : -1) * hip * 0.55, kn = seg(hx, 0, L[0], T), ft = seg(kn[0], kn[1], L[1], C);
      return [[hx, 0], kn, ft];
    });
    const drop = o.hip !== undefined ? o.hip : max(raw[0][2][1], raw[1][2][1]);
    const hx = o.x || 0, hy = -drop;
    const face = o.face || 1;
    raw.forEach((l, i) => {
      const p = l.map(q => [q[0] + hx, q[1] + hy]);
      k.line(p, 3);
      const f = p[2], la = (o.legs || [[0, 0], [0, 0]])[i][1];
      k.line([f, [f[0] + face * 6 * cos(la * 0.6), f[1] - 0.6]], 2.6);
    });
    const w = [hx + sin(lean * 0.6) * HT, hy - cos(lean * 0.6) * HT];
    const s = [w[0] + sin(lean) * UT, w[1] - cos(lean) * UT];
    const bx = cos(lean * 0.6), by = sin(lean * 0.6), ux = cos(lean), uy = sin(lean);
    const body = o.body;
    k.poly([[hx - hip * bx, hy - hip * by], [hx + hip * bx, hy + hip * by], [w[0] + 1.6, w[1] - 1.5], [w[0] - 1.6, w[1] - 1.5]], body);
    k.poly([[s[0] - sh * ux, s[1] - sh * uy], [s[0] + sh * ux, s[1] + sh * uy], [w[0] + 1.6, w[1] + 1.5], [w[0] - 1.6, w[1] + 1.5]], body);
    const ht = lean + (o.tilt || 0), hd = [s[0] + sin(ht) * 11.5, s[1] - cos(ht) * 11.5], hr = o.child ? 5.4 : 6.2;
    k.line([s, hd], 3.2);
    k.dot(hd[0], hd[1], hr);
    if (o.woman) {
      k.dot(hd[0] - face * 6.6, hd[1] + 1.2, 3);
      k.hairs([[hd[0] - face * 9, hd[1] - 1, hd[0] - face * 11.5, hd[1] - 2.5]], 1.4);
    } else if (o.turban) {
      k.curve(hd[0] - 8, hd[1] - 2, hd[0], hd[1] - 13, hd[0] + 8, hd[1] - 2.5, 5, o.turban);
      k.hairs([[hd[0] - face * 7, hd[1] - 3, hd[0] - face * 13, hd[1] + 3]], 2, o.turban);
    } else if (!o.child) k.hairs([[hd[0] - face * 4, hd[1] - 5, hd[0] - face * 8, hd[1] - 8]], 1.8);
    k.at.hands = (o.arms || [[-0.35, -0.1], [0.35, 0.1]]).map((A, i) => {
      const q = [s[0] + (i ? 1 : -1) * sh * 0.92 * ux, s[1] + (i ? 1 : -1) * sh * 0.92 * uy + 1];
      const l = o.child ? 11 : 15.5, e = seg(q[0], q[1], A[0], l), h = seg(e[0], e[1], A[1], l);
      k.line([q, e, h], 2.7);
      return h;
    });
    k.at.head = hd; k.at.hip = [hx, hy]; k.at.sh = s;
    return k;
  }

  const stride = ph => { const a = sin(ph); return [[a * 0.46, a * 0.46 - max(0, cos(ph)) * 0.55], [-a * 0.46, -a * 0.46 - max(0, -cos(ph)) * 0.55]]; };
  const pose = {
    stand: o => person(o),
    walk: (o, ph = 0) => person({ legs: stride(ph), arms: [[-sin(ph) * 0.5, -sin(ph) * 0.5 + 0.35], [sin(ph) * 0.5, sin(ph) * 0.5 + 0.35]], lean: 0.06, ...o }),
    pot(o, ph = 0) {
      const k = person({ woman: 1, legs: stride(ph), arms: [[-2.5, -3.3], [0.3, 0.1 + sin(ph) * 0.2]], ...o }), h = k.at.head;
      k.line([[h[0] - 5, h[1] - 7.5], [h[0] + 5, h[1] - 7.5]], 3);
      k.dot(h[0], h[1] - 17, 9.5); k.poly([[h[0] - 4, h[1] - 25], [h[0] + 4, h[1] - 25], [h[0] + 6, h[1] - 30], [h[0] - 6, h[1] - 30]]);
      k.dot(h[0], h[1] - 37, 6.6); k.poly([[h[0] - 3, h[1] - 42], [h[0] + 3, h[1] - 42], [h[0] + 4.5, h[1] - 46], [h[0] - 4.5, h[1] - 46]]);
      return k;
    },
    plough(o, ph = 0) {
      const k = person({ turban: o && o.turban, legs: stride(ph), lean: 0.24, arms: [[0.9, 1.35], [0.75, 1.3]], ...o }), h = k.at.hands[1];
      k.line([[h[0] + 2, h[1] - 5], [h[0] + 10, h[1] + 22], [h[0] + 22, -3]], 3.6);
      k.poly([[h[0] + 12, -6], [h[0] + 36, 5], [h[0] + 14, 4]]);
      k.line([[h[0] + 14, -12], [h[0] + 112, -50]], 3);
      return k;
    },
    hoe(o, ph = 0) {
      const u = (sin(ph) + 1) / 2;
      const k = person({ lean: lerp(0.05, 0.6, u), legs: [[-0.34, -0.05], [0.36, 0.1]], arms: [[lerp(2.0, 0.75, u), lerp(2.75, 0.95, u)], [lerp(1.75, 0.62, u), lerp(2.6, 1.0, u)]], ...o });
      const h = k.at.hands[0], a = lerp(3.75, 0.85, u), e = seg(h[0], h[1], a, 40);
      k.line([seg(h[0], h[1], a, -10), e], 2.8);
      const q = a - 1.7;
      k.poly([seg(e[0], e[1], a, -3), seg(e[0], e[1], q, 15), seg(e[0], e[1], q + 0.55, 14), seg(e[0], e[1], a, 3)]);
      return k;
    },
    squat(o) {
      return person({ woman: 1, lean: 0.34, legs: [[1.75, -0.5], [1.5, -0.35]], arms: [[0.85, 1.3], [1.0, 1.65]], hip: 17, ...o });
    },
    phone(o) {
      const k = person({ arms: [[-0.3, -0.05], [0.75, 2.75]], legs: [[-0.12, -0.04], [0.16, 0.02]], ...o }), h = k.at.hands[1];
      k.poly([[h[0] - 2.6, h[1] - 8], [h[0] + 2.6, h[1] - 9], [h[0] + 3.4, h[1] + 4], [h[0] - 1.8, h[1] + 5]], 'mark', 0.2);
      return k;
    },
    shout: o => person({ arms: [[-2.2, -2.7], [2.2, 2.7]], legs: [[-0.3, -0.1], [0.3, 0.1]], ...o }),
    point: o => person({ arms: [[-0.4, -0.2], [1.75, 1.6]], ...o }),
    run: (o, ph = 0) => person({ legs: [[sin(ph) * 0.8, sin(ph) * 0.8 - 0.6], [-sin(ph) * 0.8, -sin(ph) * 0.8 - 0.6]], arms: [[1.8, 2.4], [1.4, 2.2]], lean: 0.22, ...o }),
    dance(o, ph = 0) {
      const b = sin(ph), up = abs(b);
      return person({ lean: 0.1 + b * 0.05, legs: [[0.35 + b * 0.32, -0.3 + b * 0.2], [-0.15 - b * 0.4, -0.45 - b * 0.25]], arms: [[-1.2, -1.75], [1.2, 1.75]], hip: 30 + up * 2, ...o });
    },
    sit: o => person({ legs: [[1.45, 0.12], [1.3, 0.2]], hip: 0, ...o }),
    pound(o, ph = 0) {
      const u = (sin(ph) + 1) / 2, f = (o && o.face) || 1;
      const k = person({ woman: 1, lean: 0.14, arms: [[lerp(0.85, 1.75, u), lerp(1.25, 2.1, u)], [lerp(0.75, 1.6, u), lerp(1.2, 2.2, u)]], ...o }), h = k.at.hands[1];
      const x = 36; k.line([[x - 1, min(h[1] - 14, -70)], [x, lerp(-14, -40, u)]], 3.6);
      return k;
    },
    mortar() { const k = new Ink(88); return k.poly([[-13, -22], [13, -22], [5, -9], [11, 0], [-11, 0], [-5, -9]]); },
  };

  /* ---- animals ---- */
  function ox(o = {}) {
    const k = new Ink(o.seed || 3), ph = o.ph || 0, m = o.still ? 0 : 1, bob = m * abs(sin(ph)) * 1.4, Y = y => y - bob;
    const leg = (x, p, back) => {
      const a = m * sin(p) * 0.4, b = a + (back ? 0.12 : -0.05) - m * max(0, cos(p)) * 0.42, kn = seg(x, Y(-34), a + (back ? -0.1 : 0.04), 17), ft = seg(kn[0], kn[1], b, 17.5);
      k.line([[x, Y(-36)], kn, [ft[0], min(0, ft[1])]], 4);
      k.line([[ft[0] - 1, min(0, ft[1])], [ft[0] + 5, min(0, ft[1])]], 3.4);
    };
    leg(-38, ph + 0.6, 1); leg(26, ph + PI + 0.5, 0);
    k.poly([[-48, Y(-62)], [-30, Y(-61)], [4, Y(-54)], [4, Y(-40)], [-28, Y(-31)], [-45, Y(-30)]]);
    k.poly([[38, Y(-68)], [41, Y(-48)], [34, Y(-27)], [20, Y(-29)], [-2, Y(-41)], [-2, Y(-54)], [18, Y(-62)]]);
    k.poly([[14, Y(-62)], [25, Y(-79)], [36, Y(-72)], [38, Y(-60)]]);
    k.poly([[30, Y(-70)], [56, Y(-84)], [62, Y(-70)], [42, Y(-42)], [34, Y(-44)]]);
    k.poly([[52, Y(-86)], [66, Y(-84)], [85, Y(-62)], [82, Y(-56)], [75, Y(-57)], [58, Y(-68)]]);
    k.curve(56, Y(-84), 46, Y(-112), 70, Y(-120), 4);
    k.curve(63, Y(-84), 66, Y(-108), 88, Y(-112), 4);
    if (o.horn) { k.dot(70, Y(-120), 3, o.horn); k.dot(88, Y(-112), 3, o.horn); }
    k.hairs([[55, Y(-80), 45, Y(-84)], [54, Y(-78), 46, Y(-80)]], 2.4);
    const sw = o.tail || 0;
    k.curve(-47, Y(-60), -60 - sw, Y(-56), -58 - sw * 1.6, Y(-28), 2.4);
    k.hairs([[-58 - sw * 1.6, Y(-30), -62 - sw * 1.8, Y(-19)], [-58 - sw * 1.6, Y(-30), -57 - sw * 2, Y(-18)], [-58 - sw * 1.6, Y(-30), -53 - sw, Y(-20)]], 1.8);
    leg(-30, ph + PI, 1); leg(34, ph, 0);
    if (o.bell) { k.curve(36, Y(-66), 48, Y(-50), 44, Y(-46), 2.2, o.bell); k.dot(44, Y(-43), 3.4, o.bell); }
    k.at.neck = [40, Y(-72)]; k.at.mouth = [82, Y(-60)];
    return k;
  }

  function dog(o = {}) {
    const k = new Ink(o.seed || 5), ph = o.ph || 0;
    [[-13, ph], [-9, ph + PI], [9, ph + PI + 0.4], [13, ph + 0.4]].forEach(([x, p]) => { const f = seg(x, -14, sin(p) * 0.5, 14); k.line([[x, -15], f], 2.2); });
    k.poly([[-17, -23], [-15, -13], [0, -17], [0, -21]]); k.poly([[15, -25], [14, -12], [-1, -17], [-1, -21]]);
    k.poly([[11, -24], [20, -34], [32, -27], [31, -24], [20, -23], [15, -18]]);
    k.tri(18, -33, 16, -41, 23, -35);
    k.curve(-16, -22, -26, -26, -25, -38 - sin(ph * 2) * 3, 2);
    return k;
  }

  function hen(o = {}) {
    const k = new Ink(o.seed || 4), p = o.peck || 0;
    k.poly([[-12, -20], [9, -17], [3, -7], [-5, -6]]); k.hairs([[-11, -18, -20, -28], [-11, -17, -23, -23], [-10, -18, -16, -31]], 2);
    k.line([[7, -15], [12 + p * 4, -22 + p * 16]], 3.4); k.dot(13 + p * 4, -24 + p * 16, 3.4);
    k.tri(15 + p * 4, -25 + p * 16, 20 + p * 3, -23 + p * 17, 15 + p * 4, -21 + p * 16);
    k.hairs([[12 + p * 4, -27 + p * 16, 12 + p * 4, -31 + p * 16], [14 + p * 4, -27 + p * 16, 15 + p * 4, -30 + p * 16]], 1.8, o.comb);
    k.hairs([[-2, -7, -3, 0], [2, -7, 3, 0], [-3, 0, 1, 0], [3, 0, 7, 0]], 1.6);
    return k;
  }

  function bird(o = {}) {
    const k = new Ink(o.seed || 6), f = o.flap || 0;
    k.poly([[-9, 1], [0, -3], [10, -1], [0, 3]]);
    k.curve(0, -1, -6, -10 - f * 5, -13, -9 - f * 11, 2.4); k.curve(2, -1, 0, -12 - f * 5, 8, -13 - f * 10, 2.4);
    k.hairs([[-8, 1, -14, 3], [-8, 1, -15, 0]], 1.6);
    return k;
  }

  /* ---- cart ---- */
  function wheel(R = 36, o = {}) {
    const k = new Ink(o.seed || 12), n = o.n || 12;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; k.line([[cos(a) * R * 0.2, sin(a) * R * 0.2], [cos(a) * R * 0.84, sin(a) * R * 0.84]], R * 0.07); }
    k.ring(0, 0, R * 0.95, R * 0.12); k.ring(0, 0, R * 0.78, R * 0.045);
    k.ring(0, 0, R * 0.2, R * 0.075, o.hub); k.dot(0, 0, R * 0.09, o.hub);
    return k;
  }

  function cartBody(o = {}) {
    const k = new Ink(o.seed || 14);
    k.line([[-84, -42], [70, -44]], 5.4);
    k.line([[-92, -76], [58, -74]], 3.4);
    const st = [];
    for (let x = -86; x <= 56; x += 14) k.line([[x + 4, -44], [x, -78]], 2.8);
    for (let x = -80; x < 52; x += 14) st.push([x + 2, -49, x + 9, -70], [x + 9, -70, x + 13, -49]);
    k.hairs(st, 1.5);
    const hay = [], r = k.r;
    for (let i = 0; i < 90; i++) { const a = r.n(PI, TAU), q = r.n(0.35, 1), x = -34 + cos(a) * 46 * q, y = -78 + sin(a) * 30 * q; hay.push([x, y, x + r.j(7), y + r.n(4, 9)]); }
    k.hairs(hay, 1.9);
    k.curve(-80, -78, -36, -126, 12, -78, 2.2);
    k.line([[62, -44], [120, -52], [214, -71]], 3.8);
    return k;
  }
  function driver(o = {}) {
    const sw = o.sway || 0;
    const k = person({ seed: 21, hip: 0, legs: [[1.36, 0.24], [1.2, 0.34]], lean: 0.06 + sw * 0.05, arms: [[1.1, 1.75], [1.7 + sw * 0.1, 2.0 + sw * 0.2]], turban: o.turban || 'mark', body: o.body });
    const h = k.at.hands[1];
    k.line([[h[0] - 5, h[1] + 4], [h[0] + 46, h[1] - 26]], 2);
    return k;
  }

  /* ---- plants and trees ---- */
  function leafy(k, x1, y1, cx, cy, x2, y2, len, step, w, col) {
    const L = hypot(x2 - x1, y2 - y1), n = max(3, round(L / step)), hs = [];
    for (let i = 1 + (k.skip ? round(n * k.skip) : 0); i <= n; i++) {
      const t = i / n, u = 1 - t, x = u * u * x1 + 2 * u * t * cx + t * t * x2, y = u * u * y1 + 2 * u * t * cy + t * t * y2;
      const dx = 2 * u * (cx - x1) + 2 * t * (x2 - cx), dy = 2 * u * (cy - y1) + 2 * t * (y2 - cy), a = Math.atan2(dy, dx), l = len * (1 - t * 0.35) * k.r.n(0.8, 1.15);
      for (const s of [-1, 1]) { const b = a + s * 0.78; hs.push([x, y, x + cos(b) * l, y + sin(b) * l]); }
    }
    k.hairs(hs, w, col, 8);
  }
  function tree(o = {}) {
    const k = new Ink(o.seed || 31), h = o.h || 280, sp = o.spread || 0.42, n = o.n || 13, r = k.r, bend = r.j(10);
    k.line([[-7, 0], [-4, -h * 0.3], [bend * 0.6 - 2, -h * 0.7], [bend, -h * 0.96]], 5); k.line([[7, 0], [5, -h * 0.26], [bend * 0.6 + 3, -h * 0.6], [bend + 1, -h * 0.9]], 4);
    k.hairs([[-7, 0, -16, 5], [7, 0, 16, 5], [0, 0, -3, 6]], 3);
    for (let i = 0; i < n; i++) {
      const t = 0.24 + 0.7 * (i / (n - 1)), s = i % 2 ? 1 : -1, y = -h * t, x = bend * t, L = h * sp * (1.06 - t * 0.72) * r.n(0.86, 1.1), a = lerp(1.15, 0.42, t) + r.j(0.1);
      const ex = x + s * sin(a) * L, ey = y - cos(a) * L, mx = x + s * sin(a + 0.3) * L * 0.55, my = y - cos(a + 0.3) * L * 0.42;
      k.curve(x, y, mx, my, ex, ey, 2.4);
      leafy(k, x, y, mx, my, ex, ey, o.leaf || 11, o.step || 8, 1.9, o.col);
    }
    leafy(k, bend, -h * 0.82, bend, -h * 0.9, bend * 1.1, -h * 1.02, 11, 8, 1.9, o.col);
    return k;
  }
  function roundTree(o = {}) {
    const k = new Ink(o.seed || 33); k.skip = 0.34;
    const h = o.h || 240, R = o.R || 92, r = k.r, cy = -h + R * 0.7;
    for (const s of [-1, 0, 1]) k.line([[s * 9, 0], [s * 5, -h * 0.3], [s * 3, cy + R * 0.25]], 4.6 - abs(s));
    k.hairs([[-9, 0, -20, 4], [9, 0, 20, 4]], 3);
    const nb = o.n || 15;
    for (let i = 0; i < nb; i++) {
      const a = PI * (0.94 + 1.12 * (i / (nb - 1))), q = R * r.n(0.86, 1.06), ex = cos(a) * q * 1.2, ey = cy + sin(a) * q * 0.9, mx = cos(a) * q * 0.5, my = cy + sin(a) * q * 0.22;
      k.curve(0, cy + R * 0.28, mx, my, ex, ey, 2.2);
      leafy(k, 0, cy + R * 0.28, mx, my, ex, ey, 10.5, 8.5, 1.9, o.col);
    }
    return k;
  }
  function palm(o = {}) {
    const k = new Ink(o.seed || 35); k.skip = 0.22;
    const h = o.h || 320, r = k.r, b = o.bend || 22, hs = [];
    k.curve(-5, 0, -6, -h * 0.5, b - 2, -h, 4.4); k.curve(6, 0, 4, -h * 0.5, b + 4, -h, 4);
    for (let t = 0.04; t < 0.96; t += 0.045) { const x = b * t * t; hs.push([x - 6 + t * 3, -h * t, x + 6 - t * 2, -h * t - 4]); }
    k.hairs(hs, 1.8);
    for (let i = 0; i < 11; i++) {
      const a = -PI * 0.98 + PI * 1.0 * (i / 10) + r.j(0.06), L = 78 * r.n(0.88, 1.1), ex = b + cos(a) * L, ey = -h + sin(a) * L * 0.75 + abs(cos(a)) * 40, mx = b + cos(a) * L * 0.6, my = -h + sin(a) * L * 0.9 - 8;
      k.curve(b, -h, mx, my, ex, ey, 2.4); leafy(k, b, -h, mx, my, ex, ey, 17, 7, 1.7, o.col);
    }
    k.dot(b - 6, -h + 8, 5); k.dot(b + 7, -h + 10, 5); k.dot(b, -h + 14, 5);
    return k;
  }
  const plant = {
    tomato(o = {}) {
      const k = new Ink(o.seed || 41), h = o.h || 92, r = k.r, droop = o.droop || 0;
      k.line([[0, 0], [1, -h * 1.12]], 2.2);
      for (let i = 0; i < 7; i++) {
        const t = 0.2 + i * 0.115, s = i % 2 ? 1 : -1, y = -h * t, L = r.n(22, 30) * (1.15 - t * 0.45), ex = s * L, ey = y - L * 0.35 + droop * L * 1.25;
        k.curve(0, y, s * L * 0.5, y - L * 0.4 + droop * L * 0.4, ex, ey, 1.9); leafy(k, 0, y, s * L * 0.5, y - L * 0.4 + droop * L * 0.4, ex, ey, 8, 6, 1.8, o.col);
        if (i > 0 && i < 6) { const fx = s * L * 0.5, fy = y + 8 + droop * 9; k.hairs([[s * L * 0.42, y - 4, fx, fy - 4]], 1.2); k.dot(fx, fy, 4.6, o.fruit || 'fruit'); }
      }
      return k;
    },
    jowar(o = {}) {
      const k = new Ink(o.seed || 43), h = o.h || 150, r = k.r, b = r.j(8);
      k.curve(0, 0, b * 0.2, -h * 0.5, b, -h, 2.8);
      for (let i = 0; i < 6; i++) { const t = 0.12 + i * 0.13, s = i % 2 ? 1 : -1, L = r.n(30, 44) * (1.05 - t * 0.4), x = b * t * t, y = -h * t; k.curve(x, y, x + s * L * 0.5, y - L * 0.75, x + s * L, y - L * 0.12, 2.6, o.col); }
      const n = 26; for (let i = 0; i < n; i++) { const a = r() * TAU, q = Math.sqrt(r()); k.dot(b + cos(a) * 8 * q, -h - 17 + sin(a) * 18 * q, 2.1, o.grain); }
      return k;
    },
    onion(o = {}) {
      const k = new Ink(o.seed || 45), r = k.r;
      k.dot(0, -8, 9, o.bulb); k.hairs([[-4, 0, -7, 5], [0, 1, 0, 6], [4, 0, 7, 5]], 1.5);
      for (let i = 0; i < 6; i++) { const a = -0.55 + i * 0.22 + r.j(0.05), L = r.n(36, 52), bx = sin(a) * L, by = -15 - cos(a) * L; k.curve(sin(a) * 3, -15, sin(a) * L * 0.4, -15 - L * 0.65, bx, by, 2.2, o.col); }
      return k;
    },
    paddy(o = {}) {
      const k = new Ink(o.seed || 47), r = k.r, hs = [];
      for (let i = 0; i < 9; i++) { const a = -0.7 + i * 0.175 + r.j(0.05), L = r.n(26, 42); hs.push([0, 0, sin(a) * L, -cos(a) * L]); }
      k.hairs(hs, 1.9, o.col, 3);
      return k;
    },
    cotton(o = {}) {
      const k = new Ink(o.seed || 49), h = o.h || 84, r = k.r;
      k.line([[0, 0], [r.j(3), -h]], 2.4);
      for (let i = 0; i < 7; i++) { const t = 0.25 + i * 0.11, s = i % 2 ? 1 : -1, L = r.n(16, 26), x = s * L, y = -h * t - L * 0.5; k.curve(0, -h * t, x * 0.6, -h * t - 2, x, y, 1.8); [[0, 0], [-4, 2], [4, 2], [0, -4]].forEach(q => k.dot(x + q[0], y + q[1], 3.5)); }
      return k;
    },
    cane(o = {}) {
      const k = new Ink(o.seed || 51), h = o.h || 190, r = k.r;
      for (let y = 0; y > -h * 0.75; y -= 17) { k.line([[-2, y], [-2, y - 14]], 2.6); k.line([[3, y], [3, y - 14]], 2.4); k.hairs([[-4, y - 15, 5, y - 15]], 2); }
      for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, y = -h * (0.62 + i * 0.04), L = r.n(48, 66); k.curve(0, y, s * L * 0.4, y - L * 0.9, s * L * 0.95, y - L * 0.25, 2.4, o.col); }
      return k;
    },
    grass(o = {}) {
      const k = new Ink(o.seed || 53), r = k.r, hs = [];
      for (let i = 0; i < 5; i++) { const a = r.j(0.6), L = r.n(7, 15); hs.push([i * 3 - 6, 0, i * 3 - 6 + sin(a) * L, -cos(a) * L]); }
      return k.hairs(hs, 1.7, o.col, 5);
    },
  };

  /* ---- village ---- */
  function hut(o = {}) {
    const k = new Ink(o.seed || 61), w = o.w || 170, h = o.h || 92, rh = o.rh || 92, hs = [], r = k.r;
    k.cut([[-w / 2, 0], [-w / 2, -h], [-w * 0.64, -h + 6], [0, -h - rh], [w * 0.64, -h + 6], [w / 2, -h], [w / 2, 0]]);
    for (let x = -w / 2; x <= w / 2; x += 8) hs.push([x + r.j(1), 0, x + r.j(1), -h]);
    k.hairs(hs.filter(q => abs(q[0] - w * 0.12) > 20), 2, undefined, 4);
    k.line([[-w / 2, 0], [-w / 2, -h]], 4); k.line([[w / 2, 0], [w / 2, -h]], 4);
    k.line([[w * 0.12 - 20, 0], [w * 0.12 - 20, -h * 0.74]], 3.4); k.line([[w * 0.12 + 20, 0], [w * 0.12 + 20, -h * 0.74]], 3.4); k.line([[w * 0.12 - 23, -h * 0.75], [w * 0.12 + 23, -h * 0.75]], 4);
    k.line([[-w / 2, -h * 0.4], [w * 0.12 - 22, -h * 0.4]], 2.4);
    const L = -w * 0.64, R = w * 0.64, top = -h - rh;
    k.line([[L, -h + 6], [0, top], [R, -h + 6]], 4.6); k.line([[L, -h + 6], [R, -h + 6]], 4);
    const rs = [];
    for (let i = 1; i < 9; i++) { const t = i / 9, y = lerp(top, -h + 6, t), hw = (w * 0.64) * t; for (let x = -hw + 4; x < hw - 2; x += 10) rs.push([x, y - 8, x + (i % 2 ? 6 : -6), y]); }
    k.hairs(rs, 1.9, undefined, 9);
    k.line([[-8, top - 10], [3, top + 4]], 3); k.line([[8, top - 10], [-3, top + 4]], 3);
    return k;
  }
  function granary(o = {}) {
    const k = new Ink(o.seed || 63), hs = [];
    k.cut([[-24, -10], [-28, -60], [-38, -60], [0, -100], [38, -60], [28, -60], [24, -10]]);
    k.line([[-24, -10], [-28, -62]], 3); k.line([[24, -10], [28, -62]], 3); k.line([[-26, -10], [26, -10]], 3);
    for (let y = -16; y > -62; y -= 8) for (let x = -24; x < 22; x += 9) hs.push([x, y, x + 5, y - 5], [x + 5, y - 5, x + 9, y]);
    k.hairs(hs, 1.5);
    k.line([[-38, -60], [0, -100], [38, -60]], 3.6); k.line([[-38, -60], [38, -60]], 3);
    k.hairs([[-20, -62, -4, -92], [-8, -62, 0, -92], [8, -62, 3, -92], [22, -62, 6, -92]], 1.8);
    k.hairs([[-18, -10, -20, 0], [18, -10, 20, 0], [0, -10, 0, 0]], 3);
    return k;
  }
  function hills(o = {}) {
    const k = new Ink(o.seed || 65), n = o.n || 4, w = o.w || 420, h = o.h || 150, r = k.r;
    for (let i = 0; i < n; i++) {
      const cx = (i - (n - 1) / 2) * (w / n) * 0.92 + r.j(10), hh = h * r.n(0.66, 1), hw = (w / n) * r.n(0.62, 0.78);
      k.cut([[cx - hw, 0], [cx, -hh], [cx + hw, 0]]);
      k.line([[cx - hw, 0], [cx, -hh], [cx + hw, 0]], 3.2);
      const hs = [];
      for (let q = 0.2; q < 0.95; q += 0.17) { const y = -hh * (1 - q), a = hw * q; let x = -a + 5, up = 0; while (x < a - 9) { hs.push([cx + x, y - (up ? 7 : 0), cx + x + 9, y - (up ? 0 : 7)]); x += 9; up = !up; } }
      k.hairs(hs, 1.5, undefined, 10);
    }
    return k;
  }
  function sun(R = 60, o = {}) {
    const k = new Ink(o.seed || 67), n = o.n || 36;
    k.ring(0, 0, R * 0.62, R * 0.05, o.c); k.ring(0, 0, R * 0.52, R * 0.03, o.c);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; k.dot(cos(a) * R * 0.43, sin(a) * R * 0.43, R * 0.025, o.c); }
    k.dot(0, 0, R * 0.34, o.c);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, q = i % 2 ? R * 1.02 : R * 0.88, b = 0.05;
      i % 2 ? k.poly([[cos(a - b) * R * 0.7, sin(a - b) * R * 0.7], [cos(a) * q, sin(a) * q], [cos(a + b) * R * 0.7, sin(a + b) * R * 0.7]], o.c, 0.3) : k.line([[cos(a) * R * 0.7, sin(a) * R * 0.7], [cos(a) * q, sin(a) * q]], R * 0.032, o.c);
    }
    return k;
  }
  function moon(R = 40) {
    const k = new Ink(69), p = new Path2D();
    p.arc(0, 0, R, 0.8957, TAU - 0.8957, false); p.arc(R * 0.45, 0, R * 0.8, TAU - 1.35, 1.35, true); p.closePath();
    return k.add(p);
  }
  function cloud(o = {}) {
    const k = new Ink(o.seed || 71), n = o.n || 4, R = o.R || 34;
    for (let row = 2; row >= 0; row--) {
      const m = n - row;
      for (let i = 0; i < m; i++) {
        const x = (i - (m - 1) / 2) * R * 1.5, y = -row * R * 0.62, arc = [];
        for (let q = 0; q <= 14; q++) arc.push([x + cos(PI + (PI * q) / 14) * R, y + sin(PI + (PI * q) / 14) * R]);
        k.cut(arc);
        for (let q = 0; q < 3; q++) { const rr = R * (1 - q * 0.3), p = new Path2D(); p.arc(x, y, rr, PI, TAU); k.add(p, o.c, q ? 1.8 : 2.8); }
      }
    }
    k.line([[-n * R * 0.78, 2], [n * R * 0.78, 2]], 2.6, o.c);
    return k;
  }
  function bolt(o = {}) {
    const k = new Ink(73);
    return k.poly([[0, 0], [22, 0], [8, 46], [26, 46], [-14, 120], [-2, 62], [-18, 62]], o.c, 0.4);
  }
  function satellite(o = {}) {
    const k = new Ink(o.seed || 75), hs = [];
    k.poly([[-15, -18], [15, -18], [15, 18], [-15, 18]]);
    for (const s of [-1, 1]) {
      k.line([[s * 15, 0], [s * 28, 0]], 4);
      const a = s * 28, b = s * 82;
      k.line([[a, -15], [b, -15], [b, 15], [a, 15], [a, -15]], 2.6);
      for (let i = 1; i < 6; i++) hs.push([lerp(a, b, i / 6), -14, lerp(a, b, i / 6), 14]);
      hs.push([a, -5, b, -5], [a, 5, b, 5]);
    }
    k.hairs(hs, 1.6);
    k.tri(-9, 18, 9, 18, 0, 34); k.ring(0, 37, 5, 2, 'mark');
    return k;
  }
  function stall(o = {}) {
    const k = new Ink(o.seed || 77), w = o.w || 150, hs = [];
    k.line([[-w / 2, 0], [-w / 2, -96]], 3.4); k.line([[w / 2, 0], [w / 2, -96]], 3.4);
    k.cut([[-w * 0.62, -92], [0, -150], [w * 0.62, -92]]);
    k.line([[-w * 0.62, -92], [0, -150], [w * 0.62, -92], [-w * 0.62, -92]], 3.6);
    for (let i = -6; i <= 6; i++) hs.push([i * w * 0.095, -94, i * w * 0.012, -145]);
    k.hairs(hs, 2, undefined, 4);
    for (let i = 0; i < 7; i++) { const x = -w * 0.6 + (i * w * 1.2) / 7; k.tri(x, -90, x + w * 0.17, -90, x + w * 0.085, -78, o.c); }
    return k;
  }
  function sack(o = {}) {
    const k = new Ink(o.seed || 79), hs = [];
    k.poly([[-17, 0], [17, 0], [20, -18], [13, -34], [-13, -34], [-20, -18]], o.c);
    k.poly([[-8, -34], [8, -34], [13, -43], [-13, -43]], o.c);
    return k;
  }
  function scaleBeam(o = {}) {
    const k = new Ink(o.seed || 81), t = o.tilt || 0, ax = 46;
    k.line([[0, 0], [0, -112]], 4); k.line([[-16, 0], [16, 0]], 5); k.dot(0, -114, 5, 'mark');
    const l = [-cos(t) * ax, -108 + sin(t) * ax], r = [cos(t) * ax, -108 - sin(t) * ax];
    k.line([l, [0, -110], r], 3.6);
    for (const q of [l, r]) { k.hairs([[q[0], q[1], q[0] - 18, q[1] + 46], [q[0], q[1], q[0] + 18, q[1] + 46], [q[0], q[1], q[0], q[1] + 46]], 1.6); k.poly([[q[0] - 22, q[1] + 46], [q[0] + 22, q[1] + 46], [q[0] + 12, q[1] + 56], [q[0] - 12, q[1] + 56]]); }
    k.at.l = l; k.at.r = r;
    return k;
  }
  function cot(o = {}) {
    const k = new Ink(83), hs = [];
    k.line([[-58, -24], [58, -24]], 4); k.hairs([[-52, -24, -52, 0], [52, -24, 52, 0], [-44, -24, -44, 0], [44, -24, 44, 0]], 3.4);
    for (let x = -54; x < 54; x += 8) hs.push([x, -23, x + 6, -16]);
    k.hairs(hs, 1.6);
    k.dot(-44, -36, 6.4); k.poly([[-36, -31], [-34, -44], [-8, -35]]); k.poly([[-10, -35], [12, -31], [12, -42]]); k.line([[12, -37], [34, -38], [52, -34]], 3.4); k.line([[-32, -38], [-18, -47], [-6, -42]], 2.6);
    return k;
  }
  function leaf(o = {}) {
    const k = new Ink(o.seed || 90), L = o.L || 100, hw = L * 0.36, N = 13, left = [], right = [], wd = t => Math.pow(sin(PI * Math.pow(t, 0.8)), 0.85) * hw;
    for (let i = 0; i <= N; i++) { const t = i / N, w = wd(t); left.push([-w, -L * t]); if (i < N) left.push([-w * 0.86 - 1, -L * (t + 0.035)]); right.push([w, -L * t]); if (i < N) right.push([w * 0.86 + 1, -L * (t + 0.035)]); }
    k.line([[0, L * 0.2], [0, -L * 0.97]], 3, o.c);
    k.line(left, 2.6, o.c); k.line(right, 2.6, o.c);
    for (let i = 1; i < 8; i++) for (const s of [-1, 1]) { const t = i / 9.2, w = wd(min(1, t + 0.1)); k.curve(0, -L * t, s * w * 0.5, -L * t - 4, s * w * 0.86, -L * (t + 0.1), 1.7, o.c); }
    (o.spots || []).forEach(q => { k.ring(q[0] * L, -q[1] * L, q[2] * L, 2, 'fruit'); k.ring(q[0] * L, -q[1] * L, q[2] * L * 0.6, 1.6, 'fruit'); k.dot(q[0] * L, -q[1] * L, q[2] * L * 0.25, 'fruit'); });
    return k;
  }
  function phoneSet(o = {}) {
    const k = new Ink(85), w = o.w || 44, h = o.h || 84, p = new Path2D(), q = 9;
    p.roundRect(-w / 2, -h, w, h, q); k.add(p, o.c, 4);
    k.hairs([[-7, -h + 9, 7, -h + 9]], 2.4, o.c); k.ring(0, -9, 4, 2, o.c);
    return k;
  }

  window.Warli = { rng, lerp, clamp, paint, Ink, person, pose, ox, dog, hen, bird, wheel, cartBody, driver, tree, roundTree, palm, plant, hut, granary, hills, sun, moon, cloud, bolt, satellite, stall, sack, scaleBeam, cot, phoneSet, leaf, leafy, seg };
})();
