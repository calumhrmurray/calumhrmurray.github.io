// A raw CCD frame and its reduction, drawn into the six canvases of the reduc slide
// (s0 raw … s5 stacked). Each stage is the previous one with one defect removed, so the
// crossfades driven by the slide's fragments read as the steps of a pipeline.
(() => {
  const N = 360;
  let seed = 20261201;
  const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());

  // the sky: a few galaxies (exponential discs at random angles), stars, a faint spiral
  const truth = new Float32Array(N * N);
  const add = (cx, cy, amp, re, q, ang) => {
    const c = Math.cos(ang), s = Math.sin(ang), R = Math.ceil(re * 7);
    for (let y = Math.max(0, Math.floor(cy - R)); y < Math.min(N, cy + R); y++)
      for (let x = Math.max(0, Math.floor(cx - R)); x < Math.min(N, cx + R); x++) {
        const dx = x - cx, dy = y - cy, u = dx * c + dy * s, v = (-dx * s + dy * c) / q;
        truth[y * N + x] += amp * Math.exp(-Math.sqrt(u * u + v * v) / re);
      }
  };
  const found = [];                                         // the sources, for the circles of the « retour » slide
  add(180, 175, 260, 13, 0.42, 0.6); found.push({ x: 180, y: 175, r: 34, gal: true });   // the galaxy we came for
  for (let a = 0; a < 2 * Math.PI * 2.2; a += 0.05) {      // two faint arms
    for (const sgn of [1, -1]) {
      const r = 10 + a * 9, t = a + (sgn > 0 ? 0 : Math.PI);
      const x = 180 + r * Math.cos(t + 0.6), y = 175 + 0.42 * r * Math.sin(t + 0.6) * 1.0 + r * 0.1 * Math.sin(t);
      add(x, y, 9 * Math.exp(-a / 6), 2.2, 1, 0);
    }
  }
  for (let i = 0; i < 26; i++) { const x = rnd() * N, y = rnd() * N, a = 20 + 140 * rnd() ** 3, re = 1.5 + 4 * rnd();   // same draws, same order
    add(x, y, a, re, 0.35 + 0.6 * rnd(), rnd() * 3.2); if (a > 28) found.push({ x, y, r: 6 + 2.2 * re, gal: true }); }
  for (let i = 0; i < 18; i++) { const x = rnd() * N, y = rnd() * N; add(x, y, 300 + 2500 * rnd() ** 4, 0.9, 1, 0); found.push({ x, y, r: 6, gal: false }); }
  // the real sky, when stories/legacy_frame.js is loaded: Legacy Surveys r band around NGC 895, and its Tractor sources
  if (window.LEGACY && LEGACY.n === N) {
    const b = Uint8Array.from(atob(LEGACY.data), (c) => c.charCodeAt(0));
    const real = new Float32Array(b.buffer);
    for (let i = 0; i < N * N; i++) truth[i] = 900 * real[i];   // nanomaggies to the counts of the made-up instrument
    found.length = 0; found.push(...LEGACY.found);
  }

  // the instrument and the night
  const sky = new Float32Array(N * N), flat = new Float32Array(N * N), bias = new Float32Array(N * N);
  const cols = Array.from({ length: N }, () => gauss() * 6);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, rx = (x - N / 2) / N, ry = (y - N / 2) / N;
    sky[i] = 60 + 40 * rx + 25 * ry + 30 * Math.exp(-((x - 300) ** 2 + (y - 60) ** 2) / 9000);   // moonlight from one corner
    flat[i] = (1 - 0.55 * (rx * rx + ry * ry)) * (1 + 0.05 * Math.sin(x / 7) * Math.sin(y / 9))     // vignetting and fringes
      * (1 - 0.25 * Math.exp(-((x - 270) ** 2 + (y - 250) ** 2) / 120));                           // a dust ring
    bias[i] = 400 + 30 * ry + cols[x] + (x < 6 ? 120 : 0);                                         // offset, gradient, columns
  }

  const nExp = 4;
  const exposure = () => {
    const e = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) e[i] = truth[i] + sky[i] + gauss() * Math.sqrt(truth[i] + sky[i] + 40);
    return e;
  };
  const one = exposure();
  const cosmics = new Float32Array(N * N);
  for (let k = 0; k < 40; k++) {                     // tracks and hits
    let x = rnd() * N, y = rnd() * N; const a = rnd() * Math.PI, L = 2 + (rnd() < 0.3 ? 30 * rnd() : 3);
    for (let t = 0; t < L; t += 0.5) { const xi = Math.round(x + t * Math.cos(a)), yi = Math.round(y + t * Math.sin(a));
      if (xi >= 0 && xi < N && yi >= 0 && yi < N) cosmics[yi * N + xi] += 900 + 2000 * rnd(); }
  }
  for (let k = 0; k < 60; k++) cosmics[Math.floor(rnd() * N * N)] += 3000;   // hot pixels

  const s = [];
  s[3] = one.map((v) => v);                                                   // flat-fielded, cosmic-free: sky + truth + noise
  s[2] = s[3].map((v, i) => v + cosmics[i]);                                  // with cosmics
  s[1] = s[2].map((v, i) => v * flat[i]);                                     // with the flat
  s[0] = s[1].map((v, i) => v + bias[i]);                                     // raw
  s[4] = s[3].map((v, i) => v - sky[i]);                                      // sky subtracted
  const stack = new Float32Array(N * N);
  for (let k = 0; k < nExp; k++) { const e = k ? exposure() : one; for (let i = 0; i < N * N; i++) stack[i] += (e[i] - sky[i]) / nExp; }
  s[5] = stack;

  const paint = (cv, img) => {
    const sorted = Array.from(img).sort((a, b) => a - b);
    const lo = sorted[Math.floor(0.02 * sorted.length)], hi = sorted[Math.floor(0.997 * sorted.length)];
    const ctx = cv.getContext('2d'), d = ctx.createImageData(N, N), k = 8 / (hi - lo);
    for (let i = 0; i < N * N; i++) {
      const v = Math.max(0, Math.min(1, Math.asinh(Math.max(0, img[i] - lo) * k) / Math.asinh(8)));
      d.data[4 * i] = 12 + 236 * v; d.data[4 * i + 1] = 14 + 230 * v; d.data[4 * i + 2] = 22 + 220 * v; d.data[4 * i + 3] = 255;
    }
    ctx.putImageData(d, 0, 0);
  };
  // the zoom out: this pose becomes the centre tile of a mosaic of poses, each the stacked image
  // turned or flipped so the tiles don't repeat at a glance
  const mosaic = (sec) => {
    const mv = sec.querySelector('canvas.mos'), src = sec.querySelector('canvas.s5') || sec.querySelector('canvas.s4'), alt = sec.querySelector('canvas.s4');
    if (!mv || mv.dataset.done || !src) return;
    const T = 9, P = 120; mv.width = mv.height = T * P;
    const g = mv.getContext('2d'); g.fillStyle = '#0c0e16'; g.fillRect(0, 0, T * P, T * P);
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
      const centre = i === 4 && j === 4, im = centre || rnd() < 0.7 ? src : alt;
      g.save(); g.translate(i * P + P / 2, j * P + P / 2);
      if (!centre) { g.rotate(Math.floor(rnd() * 4) * Math.PI / 2); if (rnd() < 0.5) g.scale(-1, 1); g.globalAlpha = 0.75 + 0.25 * rnd(); }
      g.drawImage(im, -P / 2 + 1, -P / 2 + 1, P - 2, P - 2); g.restore();
    }
    mv.dataset.done = 1;
  };
  const draw = () => document.querySelectorAll('section.reduc').forEach((sec) => {
    s.forEach((img, k) => { const cv = sec.querySelector('canvas.s' + k); if (cv && !cv.dataset.done) { cv.width = cv.height = N; paint(cv, img); cv.dataset.done = 1; } });
    mosaic(sec);
    const cc = sec.querySelector('canvas.circ');                // galaxies circled in green, stars in sepia
    if (cc && !cc.dataset.done) {
      cc.width = cc.height = 3 * N; const g = cc.getContext('2d'); g.scale(3, 3);
      for (const f of found) { g.strokeStyle = f.gal ? 'rgba(110,214,150,.95)' : 'rgba(232,163,60,.9)'; g.lineWidth = f.gal ? 1.4 : 1;
        g.beginPath(); g.arc(f.x, f.y, f.r, 0, 2 * Math.PI); g.stroke(); }
      cc.dataset.done = 1;
    }
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', draw); else draw();
})();
