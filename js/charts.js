/* charts.js — inline-SVG charts. Geometry mirrors the R post-game reports
   (generate_postgame_report.R svg_*), so phone and PDF look alike. All charts
   use viewBox + width:100% so they scale to the phone's width. */
'use strict';
(function () {
  const isNum = L.isNum, esc = L.esc, Z = L.ZONE;

  /* ── Shove ring gauge ────────────────────────────────────────────────── */
  L.gauge = function (score, size = 132) {
    const col = L.scoreColor(score), r = size / 2 - 11, c = size / 2, circ = 2 * Math.PI * r;
    const frac = isNum(score) ? Math.max(0, Math.min(1, score / 100)) : 0;
    return `<svg class="gauge" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="Shove Score ${L.f0(score)}">
      <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${L.printLight ? '#dde3ec' : '#1E2D4A'}" stroke-width="11"/>
      <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${col}" stroke-width="11" stroke-linecap="round"
        stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${(circ * (1 - frac)).toFixed(2)}" transform="rotate(-90 ${c} ${c})"/>
      <text x="${c}" y="${c}" text-anchor="middle" dominant-baseline="central" font-size="${Math.round(size * 0.3)}" font-weight="800" fill="${col}">${L.f0(score)}</text></svg>`;
  };

  /* ── Strike-zone frame (pitcher's view) ──────────────────────────────── */
  function zoneFrame(px, py, opts = {}) {
    const zx1 = px(Z.l), zx2 = px(Z.r), zy1 = py(Z.t), zy2 = py(Z.b);
    const gv1 = px(Z.l / 3), gv2 = px(Z.r / 3);
    const gh1 = py(Z.b + (Z.t - Z.b) / 3), gh2 = py(Z.b + 2 * (Z.t - Z.b) / 3);
    const grid = opts.grid === false ? '' : [
      [gv1, zy1, gv1, zy2], [gv2, zy1, gv2, zy2], [zx1, gh1, zx2, gh1], [zx1, gh2, zx2, gh2]
    ].map(a => `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${a[2].toFixed(1)}" y2="${a[3].toFixed(1)}" stroke="${opts.gridCol || '#5a6d92'}" stroke-width="0.8" stroke-dasharray="3 3"/>`).join('');
    const hx = [0, .85, .85, 0, -.85, -.85], hy = [.15, .15, .3, .5, .3, .15];
    const hxe = [.85, .85, 0, -.85, -.85, 0], hye = [.15, .3, .5, .3, .15, .15];
    const plate = hx.map((_, i) => `<line x1="${px(hx[i]).toFixed(1)}" y1="${py(hy[i]).toFixed(1)}" x2="${px(hxe[i]).toFixed(1)}" y2="${py(hye[i]).toFixed(1)}" stroke="${opts.plateCol || '#c3ccd8'}" stroke-width="1.3"/>`).join('');
    return grid + `<rect x="${zx1.toFixed(1)}" y="${zy1.toFixed(1)}" width="${(zx2 - zx1).toFixed(1)}" height="${(zy2 - zy1).toFixed(1)}" fill="none" stroke="${opts.zoneCol || '#e6e9ef'}" stroke-width="1.8"/>` + plate;
  }
  L.zoneFrame = zoneFrame;

  /* Pitch locations — one panel per pitch type, ordered by usage */
  L.locationFacets = function (df, W = 150, H = 188) {
    const d = df.filter(r => r.ptype && r.ptype !== 'Other' && isNum(r.x) && isNum(r.y));
    if (!d.length) return '<div class="empty">No located pitches.</div>';
    const g = [...L.groupBy(d, r => r.ptype)].sort((a, b) => b[1].length - a[1].length);
    const px = s => (s + 2) / 4 * W, py = h => H * (1 - h / 5);
    const ballR = Z.ball * ((W / 4 + H / 5) / 2);
    const frame = zoneFrame(px, py);
    return '<div class="facets">' + g.map(([p, rs]) => `
      <div class="facet"><div class="strip">${esc(p)}</div>
        <svg viewBox="0 0 ${W} ${H}" class="loc-svg">${frame}${rs.map(r =>
          `<circle cx="${px(r.x).toFixed(1)}" cy="${py(r.y).toFixed(1)}" r="${ballR.toFixed(2)}" fill="${L.pc(p)}" fill-opacity="0.55" stroke="#0b1220" stroke-width="0.5"/>`).join('')}</svg>
        <div class="facet-n">${rs.length} P</div></div>`).join('') + '</div>';
  };

  /* ── Movement (HB/IVB, 60% ellipses) + Release ───────────────────────── */
  // 60% normal ellipse, matching ggplot stat_ellipse(type="norm"):
  // rad = sqrt(2*qf(level,2,n-1)); qf for df1=2 has a closed form.
  function ellipse(xs, ys, level = 0.6, seg = 56) {
    const n = xs.length; if (n < 4) return null;
    const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
    let sxx = 0, syy = 0, sxy = 0;
    for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    sxx /= n - 1; syy /= n - 1; sxy /= n - 1;
    if (sxx * syy - sxy * sxy <= 1e-8) return null;
    // Cholesky (upper) of [[sxx,sxy],[sxy,syy]]: R = [[a,b],[0,c]]
    const a = Math.sqrt(sxx), b = sxy / a, c = Math.sqrt(syy - b * b);
    const d2 = n - 1, qf = (d2 / 2) * (Math.pow(1 - level, -2 / d2) - 1);
    const rad = Math.sqrt(2 * qf), pts = [];
    for (let k = 0; k <= seg; k++) {
      const t = 2 * Math.PI * k / seg, u = Math.cos(t), v = Math.sin(t);
      pts.push([mx + rad * (u * a), my + rad * (u * b + v * c)]);
    }
    return pts;
  }
  L.movement = function (df, S = 260) {
    const d = df.filter(r => r.ptype && r.ptype !== 'Other' && isNum(r.hb) && isNum(r.ivb));
    if (!d.length) return '';
    const lim = 25, px = x => (x + lim) / (2 * lim) * S, py = y => S - (y + lim) / (2 * lim) * S;
    let s = '';
    for (let gg = -20; gg <= 20; gg += 5) s += `<line x1="${px(gg)}" y1="0" x2="${px(gg)}" y2="${S}" stroke="#2c4d74" stroke-width="0.4"/><line x1="0" y1="${py(gg)}" x2="${S}" y2="${py(gg)}" stroke="#2c4d74" stroke-width="0.4"/>`;
    for (const [p, rs] of L.groupBy(d, r => r.ptype)) {
      const e = ellipse(rs.map(r => r.hb), rs.map(r => r.ivb));
      if (e) s += `<polygon points="${e.map(q => px(q[0]).toFixed(1) + ',' + py(q[1]).toFixed(1)).join(' ')}" fill="${L.pc(p)}" fill-opacity="0.13" stroke="${L.pc(p)}" stroke-opacity="0.55"/>`;
    }
    s += `<line x1="${px(0)}" y1="0" x2="${px(0)}" y2="${S}" stroke="#93a7c6"/><line x1="0" y1="${py(0)}" x2="${S}" y2="${py(0)}" stroke="#93a7c6"/>`;
    s += d.map(r => `<circle cx="${px(r.hb).toFixed(1)}" cy="${py(r.ivb).toFixed(1)}" r="3.4" fill="${L.pc(r.ptype)}" fill-opacity="0.9" stroke="#0b1220" stroke-width="0.5"/>`).join('');
    s += `<text x="${S - 4}" y="${py(0) - 4}" text-anchor="end" class="ax">HB</text><text x="${px(0) + 4}" y="12" class="ax">IVB</text>`;
    return `<svg viewBox="0 0 ${S} ${S}" class="sq-svg">${s}</svg>`;
  };
  L.release = function (df, S = 260) {
    const d = df.filter(r => r.ptype && r.ptype !== 'Other' && isNum(r.rels) && isNum(r.relh));
    if (!d.length) return '';
    const ax = L.mean(d, r => r.rels), ay = L.mean(d, r => r.relh), half = 0.5;
    const px = x => (x - (ax - half)) / (2 * half) * S, py = y => S - (y - (ay - half)) / (2 * half) * S;
    let s = `<circle cx="${px(ax)}" cy="${py(ay)}" r="${(0.333 / (2 * half) * S).toFixed(1)}" fill="none" stroke="#cdd6e5" stroke-dasharray="4 3"/>`;
    for (const [p, rs] of L.groupBy(d, r => r.ptype))
      s += `<circle cx="${px(L.mean(rs, r => r.rels)).toFixed(1)}" cy="${py(L.mean(rs, r => r.relh)).toFixed(1)}" r="9" fill="${L.pc(p)}" stroke="#0b1220"/>`;
    s += `<text x="6" y="${S - 6}" class="ax">${ay.toFixed(2)} ft ht · ${ax.toFixed(2)} ft side</text>`;
    return `<svg viewBox="0 0 ${S} ${S}" class="sq-svg">${s}</svg>`;
  };
  L.pitchLegend = (types, pcf) => '<div class="legend">' + types.map(t => `<span><i style="background:${(pcf || L.pc)(t)}"></i>${esc(t)}</span>`).join('') + '</div>';
  L.outcomeLegend = () => `<div class="legend"><span><i style="background:${L.HIT_COL}"></i>Hit</span><span><i style="background:${L.OUT_COL}"></i>Out</span><span>Line = ground ball</span></div>`;

  /* ── Pie chart: slices = [{l, n, c}] (label, count, color). Share labels
     drawn inside any slice of 12%+; a thin dark gap separates slices. ── */
  L.pie = function (slices, o = {}) {
    const tot = slices.reduce((a, s) => a + s.n, 0), R = 46, C = 50;
    if (!tot) return `<svg class="pie" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="${L.printLight ? '#e4e8ee' : '#1b2638'}"/></svg>`;
    const pt = (a, r) => [C + r * Math.sin(a), C - r * Math.cos(a)];
    let a0 = 0, paths = '', labs = '';
    for (const s of slices) {
      if (!s.n) continue;
      const f = s.n / tot, a1 = a0 + f * 2 * Math.PI;
      if (f >= 0.9999) paths += `<circle cx="${C}" cy="${C}" r="${R}" fill="${s.c}"/>`;
      else {
        const [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R);
        paths += `<path d="M${C},${C}L${x0.toFixed(2)},${y0.toFixed(2)}A${R},${R} 0 ${f > 0.5 ? 1 : 0} 1 ${x1.toFixed(2)},${y1.toFixed(2)}Z" fill="${s.c}" stroke="${L.printLight ? '#ffffff' : '#0b1220'}" stroke-width="1"/>`;
      }
      if (f >= 0.12) {
        const [lx, ly] = f >= 0.9999 ? [C, C] : pt((a0 + a1) / 2, R * 0.6);
        labs += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-size="${o.small ? 13 : 10.5}" font-weight="800" fill="#fff" stroke="rgba(0,0,0,.55)" stroke-width="2.4" paint-order="stroke">` +
          `<tspan x="${lx.toFixed(1)}" dy="-1">${esc(s.l)}</tspan>${o.small ? '' : `<tspan x="${lx.toFixed(1)}" dy="11" font-size="9.5">${Math.round(100 * f)}%</tspan>`}</text>`;
      }
      a0 = a1;
    }
    // printed PDF: hand html2canvas a ready-made image (it crops inline pie SVGs in the print layout)
    if (L.printLight) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="200" height="200" font-family="Arial,Helvetica,sans-serif">${paths}${labs}</svg>`;
      return `<img class="pie" alt="" src="data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}">`;
    }
    return `<svg class="pie" viewBox="0 0 100 100" role="img">${paths}${labs}</svg>`;
  };

  L.RING_INPLAY = '#FFFFFF'; L.RING_WHIFF = '#FFE14D';
  L.ringLegend = () => `<div class="legend rings"><span><i style="box-shadow:0 0 0 2px ${L.RING_INPLAY}"></i>Ball in play</span><span><i style="box-shadow:0 0 0 2px ${L.RING_WHIFF}"></i>Swing &amp; miss</span></div>`;
  /* ── Hitter PA zone: numbered pitches, true-scale ball (Hitter Reports.R colors) ── */
  L.paZone = function (pitches, W = 170, H = 212) {
    const px = s => (s + 2) / 4 * W, py = h => H * (1 - (h + 0.25) / 5.5);
    const ballR = Z.ball * ((W / 4 + H / 5.5) / 2);
    let s = zoneFrame(px, py, { gridCol: '#3d5172' });
    for (const r of pitches) {
      if (!isNum(r.x) || !isNum(r.y)) continue;
      // outline ring: white = ball in play, yellow = swing & miss. Drawn just
      // outside a dark edge so it still shows on yellow / white pitch colors.
      const cx = px(r.x), cy = py(r.y), rr = Math.max(ballR, 7.5);
      const ring = r.pcall === 'InPlay' ? L.RING_INPLAY : r.pcall === 'StrikeSwinging' ? L.RING_WHIFF : null;
      s += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${rr.toFixed(1)}" fill="${L.pcH(r.ptype)}" fill-opacity="0.92" stroke="#0b1220" stroke-width="${ring ? 1.2 : 0.8}"/>` +
        (ring ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(rr + 1.7).toFixed(1)}" fill="none" stroke="${ring}" stroke-width="1.9"/>` : '') + `
            <text x="${cx.toFixed(1)}" y="${(cy + 0.5).toFixed(1)}" text-anchor="middle" dominant-baseline="central" class="pnum">${r.pp}</text>`;
    }
    return `<svg viewBox="0 0 ${W} ${H}" class="pa-svg">${s}</svg>`;
  };

  /* ── Spray chart ─────────────────────────────────────────────────────── */
  // Field drawn from approximate standard dimensions (330 / 375 / 400).
  L.spray = function (balls, opts = {}) {
    const S = opts.size || 300, R = 420;
    const px = x => S / 2 + x / R * (S / 2) * 0.98, py = y => S - 8 - y / R * (S - 16);
    const pt = (dist, deg) => { const t = deg * Math.PI / 180; return [px(dist * Math.sin(t)), py(dist * Math.cos(t))]; };
    const wall = [[330, -45], [360, -33], [375, -22], [395, -10], [400, 0], [395, 10], [375, 22], [360, 33], [330, 45]];
    let s = `<path d="M${pt(0, 0).join(',')} L${pt(330, -45).join(',')} ${wall.map(w => 'L' + pt(w[0], w[1]).join(',')).join(' ')} Z" fill="#163a2a" stroke="#2f6b4e" stroke-width="1.2"/>`;
    const inf = []; for (let a = -45; a <= 45; a += 5) inf.push(pt(155, a));
    s += `<path d="M${pt(0, 0).join(',')} ${inf.map(q => 'L' + q.join(',')).join(' ')} Z" fill="#5a4630" fill-opacity="0.55" stroke="none"/>`;
    s += `<path d="M${pt(90, -45).join(',')} L${pt(127.3, 0).join(',')} L${pt(90, 45).join(',')} L${pt(0, 0).join(',')} Z" fill="#1f5a3d" stroke="#d9d9d9" stroke-width="0.8"/>`;
    s += `<line x1="${pt(0, 0)[0]}" y1="${pt(0, 0)[1]}" x2="${pt(330, -45)[0]}" y2="${pt(330, -45)[1]}" stroke="#e6e9ef" stroke-width="1"/><line x1="${pt(0, 0)[0]}" y1="${pt(0, 0)[1]}" x2="${pt(330, 45)[0]}" y2="${pt(330, 45)[1]}" stroke="#e6e9ef" stroke-width="1"/>`;
    for (const b of balls) {
      if (!isNum(b.bearing)) continue;
      // Hit = blue, Out = red (the reports' outcome_type_colors); a thin white
      // edge keeps pure blue readable on the dark field without changing the fill.
      const hit = L.HITS.has(b.result), col = hit ? L.HIT_COL : L.OUT_COL;
      if (b.hittype === 'GroundBall') {
        const e = pt(150, b.bearing);
        s += `<line x1="${pt(0, 0)[0]}" y1="${pt(0, 0)[1]}" x2="${e[0].toFixed(1)}" y2="${e[1].toFixed(1)}" stroke="#ffffff" stroke-width="3.6" stroke-opacity="0.55"/><line x1="${pt(0, 0)[0]}" y1="${pt(0, 0)[1]}" x2="${e[0].toFixed(1)}" y2="${e[1].toFixed(1)}" stroke="${col}" stroke-width="2"/>`;
      } else if (isNum(b.dist)) {
        const q = pt(b.dist, b.bearing);
        const lab = opts.label ? `<text x="${q[0].toFixed(1)}" y="${(q[1] - 9).toFixed(1)}" text-anchor="middle" class="sp-lab">${esc(opts.label(b))}</text>` : '';
        s += `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="5" fill="${col}" stroke="#ffffff" stroke-width="1.2"/>${lab}`;
      }
    }
    return `<svg viewBox="0 0 ${S} ${S}" class="spray-svg">${s}</svg>`;
  };

  /* ── Kernel-smoothed zone map (phone stand-in for the app's GAM map) ─── */
  // Nadaraya–Watson Gaussian smoother over a grid; cells with too little
  // effective sample are greyed, like the app's coverage mask.
  L.zoneHeat = function (pts, opts) {
    // extent runs down to just below the plate (y 0.05) so the heat flows all
    // the way to the plate instead of stopping above it; same px-per-foot as before
    const W = 220, H = 327, x0 = -1.6, x1 = 1.6, y0 = 0.05, y1 = 4.2, nx = 32, ny = 43, bw = opts.bw || 0.32;
    const px = x => (x - x0) / (x1 - x0) * W, py = y => H - (y - y0) / (y1 - y0) * H;
    const cw = W / nx, ch = H / ny; let s = '';
    if (pts.length < (opts.minN || 15)) return { svg: '', enough: false };
    if (opts.blend !== 'classic') {
      const img = smoothBlend(pts, opts, { x0, x1, y0, y1, bw });
      if (img) {
        s = `<image href="${img}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none"/>`;
        s += zoneFrame(px, py, { zoneCol: '#0b1220', gridCol: '#0b1220', plateCol: '#0b1220' });
        return { svg: heatSvg(s, py, W, H), enough: true };
      }
    }
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const gx = x0 + (i + 0.5) * (x1 - x0) / nx, gy = y0 + (j + 0.5) * (y1 - y0) / ny;
      let wsum = 0, vsum = 0;
      for (const p of pts) { const dx = p.x - gx, dy = p.y - gy; const w = Math.exp(-(dx * dx + dy * dy) / (2 * bw * bw)); wsum += w; vsum += w * p.v; }
      const v = wsum > 0 ? vsum / wsum : NaN;
      const col = wsum < (opts.minW || 2.5) || !isNum(v) ? (L.printLight ? '#e4e8ee' : '#26324a') : heatCol(heatT(v, opts));
      s += `<rect x="${(i * cw).toFixed(1)}" y="${(H - (j + 1) * ch).toFixed(1)}" width="${(cw + 0.4).toFixed(1)}" height="${(ch + 0.4).toFixed(1)}" fill="${col}"/>`;
    }
    s += zoneFrame(px, py, { zoneCol: '#0b1220', gridCol: '#0b1220', plateCol: '#0b1220' });
    return { svg: heatSvg(s, py, W, H), enough: true };
  };
  // map background: dark navy on screen, light grey when drawing for a printed (white) PDF
  const mapBg = () => L.printLight ? [0xe4, 0xe8, 0xee] : [0x26, 0x32, 0x4a];

  /* Usage map: where the pitches are thrown most. A Gaussian kernel density
     of pitch locations, scaled to the pitcher's own busiest spot (= 100%):
     rarely-used areas fade into the background, then white, then red where
     he throws it most. Same extent, plate and zone as the other zone maps. */
  L.zoneDensity = function (pts, opts = {}) {
    // bandwidth shrinks as the sample grows (Silverman-style n^-1/6): ~0.24 ft
    // at 450 pitches, ~0.30 at 100, ~0.37 at 30 — fewer pitches, smoother map
    const W = 220, H = 327, x0 = -1.6, x1 = 1.6, y0 = 0.05, y1 = 4.2,
      bw = opts.bw || Math.max(0.2, Math.min(0.4, 0.65 * Math.pow(Math.max(pts.length, 1), -1 / 6)));
    if (pts.length < (opts.minN || 15)) return { svg: '', enough: false };
    const px = x => (x - x0) / (x1 - x0) * W, py = y => H - (y - y0) / (y1 - y0) * H;
    let cv; try { cv = document.createElement('canvas'); } catch (e) { return { svg: '', enough: false }; }
    // opts.res < 1 = coarser draw grid (small maps on the game plan); smoothed on scale-up
    const rs = opts.res || 1, nx = Math.round(88 * rs), ny = Math.round(131 * rs), inv = 1 / (2 * bw * bw), cut = 9 * bw * bw;
    cv.width = nx; cv.height = ny;
    const ctx = cv.getContext && cv.getContext('2d'); if (!ctx) return { svg: '', enough: false };
    const dens = new Float64Array(nx * ny); let mx = 0;
    for (let j = 0; j < ny; j++) {
      const gy = y1 - (j + 0.5) * (y1 - y0) / ny;
      for (let i = 0; i < nx; i++) {
        const gx = x0 + (i + 0.5) * (x1 - x0) / nx; let s = 0;
        for (const p of pts) { const dx = p.x - gx, dy = p.y - gy, d = dx * dx + dy * dy; if (d < cut) s += Math.exp(-d * inv); }
        dens[j * nx + i] = s; if (s > mx) mx = s;
      }
    }
    const im = ctx.createImageData(nx, ny), D = im.data, bg = mapBg();
    for (let k = 0; k < nx * ny; k++) {
      const t = mx > 0 ? dens[k] / mx : 0;                  // 0..1 of his busiest spot
      // squared so only his truly busiest spots go deep red; light use = white
      const rgb = hexRgb(heatCol(0.5 + 0.5 * t * t));          // white -> red
      const a = Math.min(1, t / 0.3);                          // fade in over the bottom 30%
      const o = k * 4;
      D[o] = bg[0] + (rgb[0] - bg[0]) * a; D[o + 1] = bg[1] + (rgb[1] - bg[1]) * a; D[o + 2] = bg[2] + (rgb[2] - bg[2]) * a; D[o + 3] = 255;
    }
    ctx.putImageData(im, 0, 0);
    let img; try { img = cv.toDataURL('image/png'); } catch (e) { return { svg: '', enough: false }; }
    const s = `<image href="${img}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="none"/>` +
      zoneFrame(px, py, { zoneCol: '#0b1220', gridCol: '#0b1220', plateCol: '#0b1220' });
    return { svg: heatSvg(s, py, W, H), enough: true };
  };
  L.usageLegend = () => '<div class="heat-leg d2 use"><i></i><div class="hl3"><span>Rarely<small>thrown</small></span><span>&nbsp;</span><span>Most<small>thrown</small></span></div></div>';

  /* Map + home plate: the heat now covers down to the plate, and zoneFrame
     draws the same plate segments as the pitcher location plots (black). */
  const heatSvg = (s, py, W, H) => `<svg viewBox="0 0 ${W} ${H}" class="heat-svg">${s}</svg>`;

  /* "Smooth blend" zone map:
     1. Adaptive bandwidth: each grid point widens its kernel to reach its
        ~10 nearest pitches, so thin areas borrow from further away instead
        of spiking on one or two pitches; dense areas stay sharp.
     2. Shrinkage: every estimate is pulled toward neutral (the white middle
        of the scale) by K "phantom" pitches, so one or two balls can't paint
        a hot or cold spot on their own.
     3. Confidence fade: color fades into the background as the effective
        sample drops (no hard grey cut-off).
     4. Rendered on a fine 88x104 grid and bilinear-scaled -> no blocks. */
  function smoothBlend(pts, opts, g) {
    let cv; try { cv = document.createElement('canvas'); } catch (e) { return null; }
    const rs = opts.res || 1, nx = Math.round(88 * rs), ny = Math.round(131 * rs), K = opts.shrink || 4, KNN = 10;
    const bwMin = g.bw * 0.7, bwMax = g.bw * 2.2, conf = opts.minW || 2.5;
    cv.width = nx; cv.height = ny;
    const ctx = cv.getContext && cv.getContext('2d'); if (!ctx) return null;
    const im = ctx.createImageData(nx, ny), D = im.data;
    // prior = the scale's neutral midpoint (white): a spot only turns red or
    // blue once enough pitches there prove it hot or cold
    const prior = isNum(opts.prior) ? opts.prior : isNum(opts.mid) ? opts.mid : (opts.lo + opts.hi) / 2;
    const bg = mapBg(), n = pts.length, d2 = new Float64Array(n), near = new Float64Array(KNN);
    for (let j = 0; j < ny; j++) {
      const gy = g.y1 - (j + 0.5) * (g.y1 - g.y0) / ny;          // canvas row 0 = top
      for (let i = 0; i < nx; i++) {
        const gx = g.x0 + (i + 0.5) * (g.x1 - g.x0) / nx;
        near.fill(Infinity);
        for (let k = 0; k < n; k++) {
          const dx = pts[k].x - gx, dy = pts[k].y - gy, d = dx * dx + dy * dy; d2[k] = d;
          if (d < near[KNN - 1]) { let m = KNN - 1; while (m > 0 && near[m - 1] > d) { near[m] = near[m - 1]; m--; } near[m] = d; }
        }
        const kth = Math.sqrt(near[Math.min(KNN, n) - 1]);
        const bw = Math.max(bwMin, Math.min(bwMax, kth * 0.6)), inv = 1 / (2 * bw * bw), cut = 9 * bw * bw;
        const inv0 = 1 / (2 * g.bw * g.bw), cut0 = 9 * g.bw * g.bw;
        // ws/vs = adaptive-kernel estimate; w0 = local density at the base
        // bandwidth, which drives the fade (true "how much data is right here")
        let ws = 0, vs = 0, w0 = 0;
        for (let k = 0; k < n; k++) {
          const d = d2[k]; if (d > cut && d > cut0) continue;
          if (d <= cut) { const w = Math.exp(-d * inv); ws += w; vs += w * pts[k].v; }
          if (d <= cut0) w0 += Math.exp(-d * inv0);
        }
        // K phantom pitches at his average; scaled with the kernel area so the
        // pull is the same whether the kernel is narrow or wide
        const Kb = K * (bw * bw) / (g.bw * g.bw);
        const v = (vs + Kb * prior) / (ws + Kb);
        const q = w0 / conf, c = 1 - Math.exp(-q * q);               // 0 = no data, 1 = solid (soft edge, no halo)
        const t = heatT(v, opts);
        const rgb = hexRgb(heatCol(t)), o = (j * nx + i) * 4;
        D[o] = bg[0] + (rgb[0] - bg[0]) * c; D[o + 1] = bg[1] + (rgb[1] - bg[1]) * c; D[o + 2] = bg[2] + (rgb[2] - bg[2]) * c; D[o + 3] = 255;
      }
    }
    ctx.putImageData(im, 0, 0);
    try { return cv.toDataURL('image/png'); } catch (e) { return null; }
  }
  const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  function heatCol(t) { // blue -> white -> red
    t = Math.max(0, Math.min(1, t));
    return t < 0.5 ? L.mix('#2C66C9', '#F2F2F2', t / 0.5) : L.mix('#F2F2F2', '#D7301F', (t - 0.5) / 0.5);
  }
  /* value -> 0..1 color position. With a mid (D2 average) the scale is
     two-sided: lo..mid = blue..white, mid..hi = white..red, so white is
     always exactly the D2 average even when it isn't halfway between. */
  function heatT(v, o) {
    if (!isNum(o.mid)) return Math.max(0, Math.min(1, (v - o.lo) / (o.hi - o.lo)));
    const t = v <= o.mid ? 0.5 * (v - o.lo) / (o.mid - o.lo) : 0.5 + 0.5 * (v - o.mid) / (o.hi - o.mid);
    return Math.max(0, Math.min(1, t));
  }
  L.heatLegend = (lo, hi, fmt, mid) => isNum(mid)
    ? `<div class="heat-leg d2"><i></i><div class="hl3"><span>${fmt(lo)}<small>D2 10th</small></span><span>${fmt(mid)}<small>D2 avg</small></span><span>${fmt(hi)}<small>D2 90th</small></span></div></div>`
    : `<div class="heat-leg"><span>${fmt(lo)}</span><i></i><span>${fmt(hi)}</span></div>`;

  /* ── Histogram (EV / LA distributions) ───────────────────────────────── */
  L.hist = function (vals, lo, hi, step, opts = {}) {
    const W = 320, H = 120, nb = Math.round((hi - lo) / step), bins = new Array(nb).fill(0);
    vals.forEach(v => { if (!isNum(v)) return; const k = Math.floor((Math.min(Math.max(v, lo), hi - 1e-9) - lo) / step); bins[k]++; });
    const mx = Math.max(1, ...bins), bw = W / nb;
    let s = bins.map((c, k) => {
      const h = c / mx * (H - 18), x = k * bw, mid = lo + (k + 0.5) * step;
      const col = opts.color ? opts.color(mid) : '#7EC8E3';
      return `<rect x="${(x + 1).toFixed(1)}" y="${(H - 14 - h).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${col}"/>`;
    }).join('');
    for (let t = lo; t <= hi; t += (opts.tick || step * 2)) s += `<text x="${((t - lo) / (hi - lo) * W).toFixed(1)}" y="${H - 2}" text-anchor="middle" class="ax">${t}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="hist-svg">${s}</svg>`;
  };

  /* ── Percentile row (bubble on a track) ──────────────────────────────── */
  L.pctRow = function (label, val, pool, higher, fmt) {
    const r = L.percentile(val, pool, higher);
    if (!r) return `<div class="prow"><div class="pl">${label}</div><div class="pt none">${isNum(val) ? 'small pool' : 'no data'}</div><div class="pv">${isNum(val) ? fmt(val) : '&mdash;'}</div></div>`;
    const p = Math.round(r.pct);
    return `<div class="prow"><div class="pl">${label}</div>
      <div class="pt"><i class="avg" style="left:${r.mnPct.toFixed(1)}%"></i><b style="left:${r.pct.toFixed(1)}%;background:${L.pctColor(r.pct)}">${p}</b></div>
      <div class="pv">${fmt(val)}</div></div>`;
  };

  /* ── Trend line: one dot per game + rolling line ─────────────────────────
     pts: chronological [{ v, roll, label, href, tip }]
     o:   { fmt, goal, goalLabel, lo, hi (clamp bounds), color(v) for dots } */
  L.trend = function (pts, o = {}) {
    const W = 340, H = 172, l = 40, r = 12, t = 14, b = 26, n = pts.length;
    const vals = pts.flatMap(p => [p.v, p.roll]).filter(isNum);
    if (!vals.length) return '<div class="empty">No data for this metric yet.</div>';
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (isNum(o.goal)) { lo = Math.min(lo, o.goal); hi = Math.max(hi, o.goal); }
    if (isNum(o.lo)) lo = Math.max(lo, o.lo);
    if (isNum(o.hi)) hi = Math.min(hi, o.hi);
    if (hi - lo < 1e-9) { const s = Math.abs(hi) * 0.1 || 1; hi += s; lo -= s; }
    const ticks = [lo, (lo + hi) / 2, hi];
    const pad = (hi - lo) * 0.1; const lo2 = lo - pad, hi2 = hi + pad;
    const fmt = o.fmt || (v => v.toFixed(1));
    const X = i => n === 1 ? (l + W - r) / 2 : l + i * (W - l - r) / (n - 1);
    const Y = v => t + (1 - (Math.max(lo2, Math.min(hi2, v)) - lo2) / (hi2 - lo2)) * (H - t - b);
    let s = ticks.map(v => `<line x1="${l}" x2="${W - r}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="#1E2D4A" stroke-width="1"/>
      <text x="${l - 5}" y="${(Y(v) + 3.5).toFixed(1)}" text-anchor="end" class="ax">${fmt(v)}</text>`).join('');
    if (isNum(o.goal)) {
      const gy = Y(o.goal).toFixed(1);
      s += `<line x1="${l}" x2="${W - r}" y1="${gy}" y2="${gy}" stroke="#5FE09A" stroke-width="1.3" stroke-dasharray="5 4" opacity=".8"/>
        <text x="${W - r}" y="${(+gy - 4).toFixed(1)}" text-anchor="end" class="ax" fill="#5FE09A" style="fill:#5FE09A">${esc(o.goalLabel || 'Goal')}</text>`;
    }
    // rolling line (breaks where the rolling value is missing)
    let d = '', pen = false;
    pts.forEach((p, i) => { if (isNum(p.roll)) { d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.roll).toFixed(1); pen = true; } else pen = false; });
    if (d) s += o.line === 'game'
      ? `<path d="${d}" fill="none" stroke="#5a6d92" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>`
      : `<path d="${d}" fill="none" stroke="#7EC8E3" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"/>`;
    // live readout layer: dashed guide + highlight ring, moved by app.js
    s += `<line class="tguide" x1="0" x2="0" y1="${t - 4}" y2="${H - b + 2}" stroke="#7EC8E3" stroke-width="1.2" stroke-dasharray="3 3" visibility="hidden"/>`;
    // dots
    const rad = n > 30 ? 3 : 4.2;
    pts.forEach((p, i) => {
      if (!isNum(p.v)) return;
      const cx = X(i).toFixed(1), cy = Y(p.v).toFixed(1), col = o.color ? o.color(p.v) : '#cbd3de';
      s += `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="${col}" stroke="#0b1220" stroke-width="1.3"/>`;
    });
    s += `<circle class="thl" cx="0" cy="0" r="${rad + 3.5}" fill="none" stroke="#ffffff" stroke-width="2" visibility="hidden"/>`;
    // invisible full-height hit area so hover / touch works anywhere on the chart
    s += `<rect class="thit" x="0" y="0" width="${W}" height="${H}" fill="transparent"/>`;
    const meta = pts.map((p, i) => ({ x: +X(i).toFixed(1), y: isNum(p.v) ? +Y(p.v).toFixed(1) : null, h: p.href || '', t: p.tip || '' }));
    // x labels: ~5 spread evenly, always first + last
    const step = Math.max(1, Math.ceil(n / 5));
    pts.forEach((p, i) => {
      if (i % step && i !== n - 1) return;
      if (i !== n - 1 && X(n - 1) - X(i) < 56) return;   // avoid crowding the last label
      const anchor = n === 1 ? 'middle' : i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle';
      s += `<text x="${X(i).toFixed(1)}" y="${H - 6}" text-anchor="${anchor}" class="ax">${esc(p.label)}</text>`;
    });
    return `<div class="trendwrap" data-w="${W}" data-pts="${esc(JSON.stringify(meta))}">` +
      `<svg viewBox="0 0 ${W} ${H}" class="trend-svg" role="img" aria-label="Trend chart">${s}</svg><div class="ttip" hidden></div></div>`;
  };

  /* Live readout on trend charts. Mouse: hover shows the nearest game, click
     opens its report. Touch: touch and slide along the chart; the readout
     has an "Open report" link. One set of document-level listeners serves
     every chart the router draws. */
  (function () {
    let lastType = 'mouse';
    const ptsOf = w => w._pts || (w._pts = JSON.parse(w.dataset.pts || '[]'));
    const nearest = (w, clientX) => {
      const pts = ptsOf(w), r = w.querySelector('svg').getBoundingClientRect(), vx = (clientX - r.left) / r.width * +w.dataset.w;
      let k = -1, best = Infinity; pts.forEach((p, i) => { const d = Math.abs(p.x - vx); if (d < best) { best = d; k = i; } });
      return k;
    };
    const hide = w => {
      const tip = w.querySelector('.ttip'); if (tip) tip.hidden = true;
      w.querySelectorAll('.tguide, .thl').forEach(e => e.setAttribute('visibility', 'hidden'));
      w._k = -1;
    };
    const show = (w, k) => {
      if (k < 0 || w._k === k) return;
      w._k = k;
      const p = ptsOf(w)[k], svg = w.querySelector('svg'), W = +w.dataset.w;
      const g = w.querySelector('.tguide'), hl = w.querySelector('.thl'), tip = w.querySelector('.ttip');
      g.setAttribute('x1', p.x); g.setAttribute('x2', p.x); g.setAttribute('visibility', 'visible');
      if (p.y !== null) { hl.setAttribute('cx', p.x); hl.setAttribute('cy', p.y); hl.setAttribute('visibility', 'visible'); }
      else hl.setAttribute('visibility', 'hidden');
      tip.innerHTML = p.t; tip.hidden = false;
      // keep the readout on the opposite side of the guide, inside the card
      const sw = svg.getBoundingClientRect().width, px = p.x / W * sw, tw = tip.offsetWidth;
      let left = px > sw / 2 ? px - tw - 12 : px + 12;
      left = Math.max(0, Math.min(sw - tw, left));
      tip.style.left = left + 'px';
    };
    document.addEventListener('pointerdown', e => {
      lastType = e.pointerType || 'mouse';
      const w = e.target.closest('.trendwrap');
      document.querySelectorAll('.trendwrap').forEach(x => { if (x !== w) hide(x); });
      if (w && !e.target.closest('.ttip')) show(w, nearest(w, e.clientX));
    });
    document.addEventListener('pointermove', e => {
      const w = e.target.closest && e.target.closest('.trendwrap');
      if (!w || e.target.closest('.ttip')) return;
      if (e.pointerType === 'mouse' || e.buttons || e.pressure > 0) show(w, nearest(w, e.clientX));
    });
    document.addEventListener('pointerout', e => {
      if (e.pointerType !== 'mouse') return;
      const w = e.target.closest && e.target.closest('.trendwrap');
      if (w && !w.contains(e.relatedTarget)) hide(w);
    });
    // mouse click on the chart opens that game's report (touch uses the link)
    document.addEventListener('click', e => {
      const w = e.target.closest('.trendwrap');
      if (!w || e.target.closest('.ttip') || lastType !== 'mouse') return;
      const p = ptsOf(w)[nearest(w, e.clientX)];
      if (p && p.h && L.nav) { e.stopPropagation(); L.nav(p.h); }
    }, true);
  })();
})();
