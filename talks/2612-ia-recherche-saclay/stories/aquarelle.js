// The balance (slide « Un équilibre ») and the three washes of the last slide, painted in
// watercolour by the watercolour skill's rules: thin glazes with ragged edges that add up
// to the wash, a darker rim where it dried, everything multiplied, a sepia pen that wavers
// and lifts off. The balance's moving parts (beam, pans, what lies in them) are separate
// canvases painted on white and multiplied onto the page, so CSS can tip the beam and
// raise the pans; the paper's tooth is one static canvas over the whole slide, screened,
// so it never moves with what is painted. Seeded: the same picture every time.
(() => {
  const S = 1.5;
  const PIG = {
    ochre: [0.86, 0.62, 0.16], sienna: [0.70, 0.38, 0.20], umber: [0.28, 0.16, 0.09],
    ultramarine: [0.25, 0.31, 0.66], indigo: [0.20, 0.24, 0.38], cerulean: [0.22, 0.55, 0.75],
    violet: [0.52, 0.47, 0.66], rose: [0.78, 0.25, 0.45], orange: [0.90, 0.47, 0.15],
    payne: [0.30, 0.33, 0.40], sap: [0.36, 0.52, 0.20], viridian: [0.10, 0.50, 0.43],
  };
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  function rng(seed) {
    return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function noise1(seed, scale) {
    const r = rng(seed), v = Array.from({ length: 1024 }, r);
    return (x) => { const u = x / scale, i = Math.floor(u), f = u - i, s = f * f * (3 - 2 * f);
      const a = v[i & 1023], b = v[(i + 1) & 1023]; return a + (b - a) * s; };
  }
  const fbm = (seed, scale, oct = 3) => { const ns = Array.from({ length: oct }, (_, k) => noise1(seed + 31 * k, scale / 2 ** k));
    return (x) => { let s = 0, a = 1, n = 0; for (const f of ns) { s += a * (2 * f(x) - 1); n += a; a *= 0.5; } return s / n; }; };
  const rgba = (p, a) => `rgba(${Math.round(p[0] * 255)},${Math.round(p[1] * 255)},${Math.round(p[2] * 255)},${a})`;

  // A closed outline, densified, so its edge can be roughened along its own length.
  function dense(pts, step = 3, closed = true) {
    const out = [];
    for (let k = 0; k < (closed ? pts.length : pts.length - 1); k++) {
      const [x0, y0] = pts[k], [x1, y1] = pts[(k + 1) % pts.length], L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(L / step));
      for (let j = 0; j < n; j++) out.push([x0 + (x1 - x0) * j / n, y0 + (y1 - y0) * j / n]);
    }
    if (!closed) out.push(pts[pts.length - 1]);
    return out;
  }
  const ellipse = (cx, cy, rx, ry, n = 90, a0 = 0, a1 = 2 * Math.PI) =>
    Array.from({ length: n }, (_, k) => { const t = a0 + (a1 - a0) * k / n; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]; });

  function brush(ctx) {
    ctx.globalCompositeOperation = 'multiply';
    // n glazes, each with its own ragged edge; per-glaze alpha so that n of them make `a`
    const wash = (pts, pig, a, { n = 4, rough = 3, seed = 1, grad = null } = {}) => {
      const d = dense(pts), ga = 1 - (1 - a) ** (1 / n);
      let cx = 0, cy = 0; d.forEach(([x, y]) => { cx += x; cy += y; }); cx /= d.length; cy /= d.length;
      for (let g = 0; g < n; g++) {
        const f = fbm(seed * 97 + g * 13, 60 + 25 * g), f2 = fbm(seed * 97 + g * 13 + 5, 9), sh = 1 - 0.012 * g;
        ctx.save(); ctx.filter = `blur(${(0.5 + 0.35 * g) * S}px)`;
        ctx.beginPath();
        d.forEach(([x, y], k) => {
          const e = (f(k * 3) * (1 + 0.5 * g) + 0.25 * f2(k * 3)) * rough;
          const vx = x - cx, vy = y - cy, L = Math.hypot(vx, vy) || 1;
          const X = cx + vx * sh + vx / L * e, Y = cy + vy * sh + vy / L * e;
          k ? ctx.lineTo(X * S, Y * S) : ctx.moveTo(X * S, Y * S);
        });
        ctx.closePath();
        if (grad) { const [x0, y0, x1, y1] = grad, G = ctx.createLinearGradient(x0 * S, y0 * S, x1 * S, y1 * S);
          G.addColorStop(0, rgba(pig, ga)); G.addColorStop(1, rgba(pig, ga * 0.25)); ctx.fillStyle = G; }
        else ctx.fillStyle = rgba(pig, ga);
        ctx.fill(); ctx.restore();
      }
      if (grad) return;   // a graded wash ran out; no dried edge where it gave out
      // the rim: the edge again, just inside, where the pigment dried darker
      ctx.save(); ctx.filter = `blur(${1.1 * S}px)`; ctx.strokeStyle = rgba(pig, Math.min(0.4, a * 0.55)); ctx.lineWidth = 1.8 * S;
      ctx.beginPath(); d.forEach(([x, y], k) => { const X = cx + (x - cx) * 0.985, Y = cy + (y - cy) * 0.985; k ? ctx.lineTo(X * S, Y * S) : ctx.moveTo(X * S, Y * S); });
      ctx.closePath(); ctx.stroke(); ctx.restore();
    };
    // the pen: sepia, swelling with pressure, wandering, lifting off now and then
    const ink = (pts, { w = 1.6, a = 0.82, seed = 5, closed = false, lifts = 0.55 } = {}) => {
      const d = dense(pts, 2, closed);
      const press = fbm(seed, 40), off = fbm(seed + 1, 25), gap = fbm(seed + 2, 60);
      ctx.lineCap = 'round'; ctx.strokeStyle = `rgba(39,34,30,${a})`;
      const N = closed ? d.length : d.length - 1;
      for (let k = 0; k < N; k++) {
        if (gap(k * 2) > lifts) continue;
        const [x0, y0] = d[k], [x1, y1] = d[(k + 1) % d.length];
        ctx.lineWidth = w * (0.5 + 0.7 * (0.5 + 0.5 * press(k * 2))) * S;
        ctx.beginPath(); ctx.moveTo((x0 + off(k * 2) * 0.9) * S, (y0 + off(k * 2 + 50) * 0.9) * S);
        ctx.lineTo((x1 + off(k * 2 + 2) * 0.9) * S, (y1 + off(k * 2 + 52) * 0.9) * S); ctx.stroke();
      }
    };
    return { wash, ink };
  }
  const line = (...pts) => pts;   // an open stroke for the pen

  function layer(cv) {
    cv.width = 1280 * S; cv.height = 720 * S;
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    return brush(ctx);
  }

  // ——— the balance, pivot at (640, 250) ———
  const paintStand = (cv) => {
    const { wash, ink } = layer(cv);
    // a violet shadow on the table, then the wooden base
    wash(ellipse(640, 612, 190, 16), PIG.violet, 0.28, { seed: 3, rough: 4 });
    const base = [[500, 596], [780, 596], [758, 566], [522, 566]];
    wash(base, PIG.umber, 0.42, { seed: 4, grad: [0, 566, 0, 600] }); wash(base, PIG.sienna, 0.3, { seed: 5 });
    ink(base, { closed: true, seed: 6, w: 1.5 });
    // the brass pillar, darker on its shaded side
    const pillar = [[628, 566], [652, 566], [647, 262], [633, 262]];
    wash(pillar, PIG.ochre, 0.55, { seed: 7, rough: 1.2 }); wash([[642, 566], [652, 566], [647, 262], [641, 262]], PIG.sienna, 0.4, { seed: 8, rough: 1 });
    ink(line([633, 262], [628, 566]), { seed: 9, w: 1.4 }); ink(line([647, 262], [652, 566]), { seed: 10, w: 1.4 });
    // a knob where the pillar meets the base, and the scale above the pivot
    wash(ellipse(640, 560, 26, 9), PIG.ochre, 0.5, { seed: 11 }); ink(ellipse(640, 560, 26, 9), { closed: true, seed: 12, w: 1.2 });
    ink(ellipse(640, 250, 62, 62, 40, -Math.PI * 0.75, -Math.PI * 0.25), { seed: 13, w: 1.2, a: 0.6, lifts: 0.8 });
    for (let k = -4; k <= 4; k++) { const t = -Math.PI / 2 + k * 0.12; ink(line([640 + 62 * Math.cos(t), 250 + 62 * Math.sin(t)], [640 + 70 * Math.cos(t), 250 + 70 * Math.sin(t)]), { seed: 20 + k, w: 1, a: 0.55, lifts: 1 }); }
    wash(ellipse(640, 250, 13, 13), PIG.ochre, 0.6, { seed: 14 }); ink(ellipse(640, 250, 13, 13), { closed: true, seed: 15, w: 1.3 });
  };
  const paintBeam = (cv) => {
    const { wash, ink } = layer(cv);
    const beam = [[372, 246], [640, 240], [908, 246], [908, 254], [640, 259], [372, 254]];
    wash(beam, PIG.ochre, 0.55, { seed: 30, rough: 1 }); wash([[372, 251], [640, 251], [908, 251], [908, 254], [640, 259], [372, 254]], PIG.sienna, 0.35, { seed: 31, rough: 0.8 });
    ink(beam, { closed: true, seed: 32, w: 1.4 });
    // the pointer, up from the pivot to the scale
    ink(line([640, 240], [640, 192]), { seed: 33, w: 2, lifts: 1 });
    for (const x of [372, 908]) { wash(ellipse(x, 250, 8, 8), PIG.sienna, 0.5, { seed: x }); ink(ellipse(x, 250, 8, 8), { closed: true, seed: x + 1, w: 1.2 }); }
  };
  const paintPan = (cv, cx, seed) => {
    const { wash, ink } = layer(cv);
    // chains: dotted pen from the beam's end to the rim
    for (const dx of [-80, 0, 80]) {
      const x1 = cx + dx, y1 = dx === 0 ? 408 : 412;
      for (let t = 0; t < 1; t += 0.035) { const x = cx + (x1 - cx) * t, y = 258 + (y1 - 258) * t;
        ink(ellipse(x, y, 1.6, 2.4, 10), { closed: true, seed: seed + t * 100, w: 0.9, a: 0.7, lifts: 1 }); }
    }
    const bowl = [...ellipse(cx, 412, 104, 12, 60, Math.PI, 2 * Math.PI), ...ellipse(cx, 412, 104, 40, 60, 0, Math.PI)];
    wash(bowl, PIG.ochre, 0.5, { seed: seed + 1, rough: 1.5 }); wash(ellipse(cx, 430, 90, 18), PIG.sienna, 0.32, { seed: seed + 2, rough: 2 });
    wash(ellipse(cx, 412, 104, 12), PIG.umber, 0.16, { seed: seed + 3, rough: 1 });
    ink(bowl, { closed: true, seed: seed + 4, w: 1.5 }); ink(ellipse(cx, 412, 104, 12), { closed: true, seed: seed + 5, w: 1, a: 0.55, lifts: 0.7 });
  };
  // what we keep: a galaxy under a magnifying glass, and a page of an analysis
  const paintKeep = (cv) => {
    const { wash, ink } = layer(cv);
    const page = [[270, 404], [330, 404], [336, 330], [276, 330]];
    wash(page, PIG.ochre, 0.12, { seed: 40, rough: 1 }); ink(page, { closed: true, seed: 41, w: 1.2 });
    for (let k = 0; k < 6; k++) ink(line([285, 344 + 9 * k], [322 - (k % 3) * 6, 344 + 9 * k]), { seed: 42 + k, w: 0.9, a: 0.55, lifts: 0.9 });
    wash(ellipse(395, 360, 34, 13), PIG.indigo, 0.35, { seed: 50, rough: 2 }); wash(ellipse(395, 360, 16, 6), PIG.violet, 0.45, { seed: 51, rough: 1.2 });
    wash(ellipse(395, 360, 5, 2.5), PIG.indigo, 0.8, { seed: 52, rough: 0.4 });
    ink(ellipse(395, 360, 44, 44), { closed: true, seed: 53, w: 2.4 });
    ink(line([426, 391], [452, 408]), { seed: 54, w: 5, lifts: 1 });
  };
  // what we hand over: a cardboard box (installing) and a gear (the routine)
  const paintGive = (cv) => {
    const { wash, ink } = layer(cv);
    const front = [[815, 404], [875, 404], [875, 352], [815, 352]], top = [[815, 352], [875, 352], [893, 338], [833, 338]], side = [[875, 404], [893, 390], [893, 338], [875, 352]];
    wash(front, PIG.ochre, 0.4, { seed: 60, rough: 1 }); wash(top, PIG.ochre, 0.22, { seed: 61, rough: 1 }); wash(side, PIG.sienna, 0.45, { seed: 62, rough: 1 });
    [front, top, side].forEach((p, k) => ink(p, { closed: true, seed: 63 + k, w: 1.2 }));
    const g = []; for (let k = 0; k < 48; k++) { const t = k / 48 * 2 * Math.PI, r = (Math.floor(k / 3) % 2) ? 34 : 26; g.push([960 + r * Math.cos(t), 370 + r * Math.sin(t)]); }
    wash(g, PIG.payne, 0.42, { seed: 70, rough: 1 });
    ink(g, { closed: true, seed: 72, w: 1.3 }); ink(ellipse(960, 370, 9, 9), { closed: true, seed: 73, w: 1.2 });
  };

  // ——— the last slide: deep, rich, wide ———
  const paintDeep = (cv) => {
    const { wash } = layer(cv);
    // deeper: a tall wash of ultramarine and indigo, graded from the top down into the page
    wash([[172, 196], [240, 186], [312, 198], [304, 330], [288, 450], [262, 556], [214, 560], [190, 450], [176, 330]], PIG.ultramarine, 0.5, { seed: 80, rough: 7, n: 5, grad: [0, 186, 0, 560] });
    wash([[196, 300], [246, 292], [290, 304], [282, 420], [262, 540], [222, 544], [204, 420]], PIG.indigo, 0.45, { seed: 81, rough: 6, n: 5, grad: [0, 292, 0, 560] });
  };
  const paintRich = (cv) => {
    const { wash } = layer(cv);
    // richer: glazes of five colours laid over one another
    const r = rng(90);
    [PIG.rose, PIG.ochre, PIG.viridian, PIG.violet, PIG.orange].forEach((p, k) => {
      const cx = 640 + (r() - 0.5) * 90, cy = 380 + (r() - 0.5) * 80;
      wash(ellipse(cx, cy, 80 + r() * 30, 70 + r() * 30, 70), p, 0.34, { seed: 91 + k, rough: 7 });
    });
  };
  const paintWide = (cv) => {
    const { wash } = layer(cv);
    // wider: a long, low wash of cerulean that gives out at both ends
    wash(ellipse(1065, 382, 200, 30, 120), PIG.cerulean, 0.42, { seed: 100, rough: 6, n: 5 });
    wash(ellipse(1030, 392, 150, 18, 100), PIG.ultramarine, 0.18, { seed: 101, rough: 5, n: 4 });
    wash(ellipse(1100, 372, 130, 14, 100), PIG.cerulean, 0.22, { seed: 102, rough: 4, n: 4 });
  };

  // the paper's tooth, static, over the whole slide, screened
  const paintTooth = (cv) => {
    cv.width = 1280 * S; cv.height = 720 * S; const ctx = cv.getContext('2d'), r = rng(7);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let k = 0; k < 26000; k++) { const x = r() * cv.width, y = r() * cv.height, s = 0.6 + r() * 1.6; ctx.fillRect(x, y, s, s * (0.6 + r())); }
  };

  const jobs = { stand: paintStand, beam: paintBeam, 'pan-l': (c) => paintPan(c, 370, 200), 'pan-r': (c) => paintPan(c, 910, 300),
    keep: paintKeep, give: paintGive, deep: paintDeep, rich: paintRich, wide: paintWide, tooth: paintTooth };
  // The balance moves as one body. A single angle, on a light spring, rotates the beam
  // about the pivot; each pan (with its chains, contents and label) is placed every frame at
  // its tip's position for that angle and stays level, so nothing can drift off the beam.
  const ARM = 270, TILT = -6;   // half-beam in slide px; tilt in degrees when only "keep" is in
  function balance(sec) {
    const beam = sec.querySelector('canvas.beam'), hang = [
      [sec.querySelector('div.plateau.l'), sec.querySelector('p.side.l'), -1],
      [sec.querySelector('div.plateau.r'), sec.querySelector('p.side.r'), 1]];
    let th = null, v = 0, last = 0, raf = 0;
    const target = () => (sec.querySelector('.gauche.visible') && !sec.querySelector('.droite.visible') ? TILT : 0);
    const place = () => {
      const t = th * Math.PI / 180, c = Math.cos(t), sn = Math.sin(t);
      beam.style.transform = `rotate(${th}deg)`;
      for (const [pan, label, side] of hang) {
        // tip at pivot + side*ARM*(cos, sin); its rest position is pivot + side*ARM*(1, 0)
        const dx = side * ARM * (c - 1), dy = side * ARM * sn, tr = `translate(${dx}px, ${dy}px)`;
        pan.style.transform = tr; if (label) label.style.transform = tr;
      }
    };
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
      const a = 38 * (target() - th) - 7.5 * v;   // a spring that overshoots once, gently
      v += a * dt; th += v * dt; place();
      if (Math.abs(target() - th) > 0.01 || Math.abs(v) > 0.01) raf = requestAnimationFrame(step);
      else { th = target(); v = 0; place(); raf = 0; }
    };
    return {
      snap() { th = target(); v = 0; place(); },
      kick() { if (th === null) return this.snap(); if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } },
    };
  }
  const balances = new Map();
  const wire = () => {
    document.querySelectorAll('section.balance').forEach((sec) => { if (!balances.has(sec)) { const b = balance(sec); balances.set(sec, b); b.snap(); } });
    if (window.Reveal && !wire.on) {
      wire.on = true;
      const kick = () => balances.forEach((b) => b.kick());
      ['fragmentshown', 'fragmenthidden', 'slidechanged', 'ready'].forEach((e) => Reveal.on(e, kick));
    }
  };

  const go = () => { wire(); document.querySelectorAll('canvas[data-aquarelle]').forEach((c) => {
    if (c.dataset.painted) return; const f = jobs[c.dataset.aquarelle]; if (f) { f(c); c.dataset.painted = 1; } }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(go, 0)); else setTimeout(go, 0);
})();
