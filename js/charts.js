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

  /* ── Point of contact (overhead view, pitcher at the top) ────────────────
     balls: rows with cx (depth ft in front of the plate's back point) and cz
     (side ft, + = 1B side). Plate drawn to scale: back point at 0", sides at
     8.5", front edge at 17". Color = exit velo (green 95+, yellow 75-95,
     red <75), shape = hit type — same encoding as the TrackMan report. */
  L.POC_COL = ev => !isNum(ev) ? '#8D9093' : ev >= 95 ? '#2FB36B' : ev >= 75 ? '#E8B422' : '#E0524A';
  // opts.key(b) -> id: each marker becomes tappable (data-bbe, sets state pocSel);
  // opts.sel: one highlighted ball, drawn larger with a ring
  L.contactChart = function (balls, opts = {}) {
    const W = 300, H = 330, X0 = -26, X1 = 26, Y0 = -3, Y1 = 52;
    const px = x => (x - X0) / (X1 - X0) * W, py = y => H - (y - Y0) / (Y1 - Y0) * H;
    let s = `<rect x="0" y="0" width="${W}" height="${H}" rx="10" fill="#111a2b"/>`;
    for (let g = -20; g <= 20; g += 10) s += `<line x1="${px(g)}" y1="0" x2="${px(g)}" y2="${H}" stroke="#22304a" stroke-width="1"/><text x="${px(g)}" y="${H - 4}" text-anchor="middle" class="poc-ax">${g}</text>`;
    for (let g = 0; g <= 50; g += 10) s += `<line x1="0" y1="${py(g)}" x2="${W}" y2="${py(g)}" stroke="#22304a" stroke-width="1"/><text x="4" y="${py(g) - 3}" class="poc-ax">${g}"</text>`;
    const plate = [[0, 0], [8.5, 8.5], [8.5, 17], [-8.5, 17], [-8.5, 8.5]].map(([x, y]) => `${px(x).toFixed(1)},${py(y).toFixed(1)}`).join(' ');
    s += `<polygon points="${plate}" fill="rgba(230,233,239,.06)" stroke="#e6e9ef" stroke-width="1.6"/>`;
    s += `<text x="${px(-24)}" y="${py(1.5)}" class="poc-side">3B side</text><text x="${px(24)}" y="${py(1.5)}" text-anchor="end" class="poc-side">1B side</text>`;
    s += `<text x="${W / 2}" y="${py(50.5)}" text-anchor="middle" class="poc-side">↑ pitcher</text>`;
    const r = opts.sel ? 9 : 5.2, sw = opts.sel ? 3 : 2;
    for (const b of balls) {
      if (!isNum(b.cx) || !isNum(b.cz)) continue;
      const x = px(Math.max(X0 + 1, Math.min(X1 - 1, b.cz * 12))), y = py(Math.max(Y0 + 1, Math.min(Y1 - 1, b.cx * 12))), c = L.POC_COL(b.ev);
      const t = b.hittype, id = opts.key ? opts.key(b) : '';
      let m;
      if (t === 'Popup') m = `<path d="M${x - r},${y - r}L${x + r},${y + r}M${x - r},${y + r}L${x + r},${y - r}" stroke="${c}" stroke-width="${sw + .2}"/>`;
      else if (t === 'FlyBall') m = `<path d="M${x},${y - r * 1.15}L${x + r},${y + r * .85}L${x - r},${y + r * .85}Z" fill="none" stroke="${c}" stroke-width="${sw}"/>`;
      else if (t === 'LineDrive') m = `<rect x="${x - r * .9}" y="${y - r * .9}" width="${r * 1.8}" height="${r * 1.8}" fill="${c}" fill-opacity=".9"/>`;
      else if (t === 'GroundBall') m = `<path d="M${x},${y + r * 1.15}L${x + r},${y - r * .85}L${x - r},${y - r * .85}Z" fill="none" stroke="${c}" stroke-width="${sw}"/>`;
      else m = `<circle cx="${x}" cy="${y}" r="${r * .8}" fill="${c}" fill-opacity=".85"/>`;
      if (opts.sel) m = `<circle cx="${x}" cy="${y}" r="${r * 1.9}" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-dasharray="3 3"/>` + m;
      // invisible 11-unit tap target around each marker (markers alone are too small for a thumb);
      // data-ev / data-ht let the legend show only matching balls (opts.focus = 'ev:hard', 'ht:LineDrive', ...)
      const ev = L.pocEvKey(b.ev), ht = L.pocHtKey(t), dim = opts.focus && !L.pocMatch(opts.focus, ev, ht) ? ' style="opacity:.08"' : '';
      const out = opts.dimOuts && !L.HITS.has(b.result) ? ' poc-out' : '';   // outs faded unless the Outs filter is on
      s += id ? `<g class="poc-hit${out}" data-bbe="${esc(id)}" data-ev="${ev}" data-ht="${ht}"${dim}><circle cx="${x}" cy="${y}" r="11" fill="transparent"/>${m}</g>` : m;
    }
    return `<svg viewBox="0 0 ${W} ${H}" class="poc-svg">${s}</svg>`;
  };
  L.pocEvKey = ev => !isNum(ev) ? 'na' : ev >= 95 ? 'hard' : ev >= 75 ? 'med' : 'soft';
  L.pocHtKey = t => ['LineDrive', 'FlyBall', 'GroundBall', 'Popup'].includes(t) ? t : 'other';
  L.pocMatch = (f, ev, ht) => { const [k, v] = (f || '').split(':'); return !k || (k === 'ev' ? ev === v : ht === v); };
  // hover (computer) or tap (phone, sticks) a legend item -> only those balls (app.js handles the events)
  L.contactLegend = (focus = '') => {
    const it = (f, swatch, label) => `<span class="poc-li${focus === f ? ' on' : ''}" data-pocleg="${f}">${swatch}${label}</span>`;
    return `<div class="legend poc-leg">${it('ev:hard', '<i style="background:#2FB36B"></i>', 'Hard 95+')}${it('ev:med', '<i style="background:#E8B422"></i>', 'Medium 75–95')}${it('ev:soft', '<i style="background:#E0524A"></i>', 'Soft &lt;75')}</div>
    <div class="legend poc-leg">${it('ht:LineDrive', '<b class="poc-k">■</b>', 'Line drive')}${it('ht:FlyBall', '<b class="poc-k">△</b>', 'Fly ball')}${it('ht:GroundBall', '<b class="poc-k">▽</b>', 'Ground ball')}${it('ht:Popup', '<b class="poc-k">✕</b>', 'Popup')}</div>`;
  };
  // dim non-matching markers in place (legend hover; no re-render)
  L.pocFocus = (svg, f) => svg && svg.querySelectorAll('.poc-hit').forEach(g => { g.style.opacity = !f || L.pocMatch(f, g.dataset.ev, g.dataset.ht) ? '' : '.08'; });

  /* ── Tunneling (CATCHER'S VIEW — the hitter's side; the one place the app
     is not drawn from the pitcher's view, by the coach's call 2026-12-18) ──
     Per pitch: tx/ty/tz = trajectory release (dist ft from the plate's back
     point / height / side), th/ts = position at the decision point (X 25.2 ft,
     ~23.8 ft in front of the plate), y/x = PlateLoc at the plate's front edge
     (X 1.417). side is in PlateLocSide terms (+ = 3B), so the catcher's view
     draws -side (3B on the left, 1B on the right). Each path is the quadratic
     in X through those three points. */
  L.TUN_DP = 25.2; L.TUN_PL = 1.417;
  const lag3 = (x0, x1, x2, y0, y1, y2) => x => y0 * (x - x1) * (x - x2) / ((x0 - x1) * (x0 - x2)) + y1 * (x - x0) * (x - x2) / ((x1 - x0) * (x1 - x2)) + y2 * (x - x0) * (x - x1) / ((x2 - x0) * (x2 - x1));
  L.tunPath = p => ({ h: lag3(p.X0, L.TUN_DP, L.TUN_PL, p.y0, p.yd, p.yp), s: lag3(p.X0, L.TUN_DP, L.TUN_PL, p.s0, p.sd, p.sp),
    // X(t) through (0, X0), (tt, decision point), (ft, plate)
    X: lag3(0, p.tt, p.ft, p.X0, L.TUN_DP, L.TUN_PL) });
  /* Re-aiming a pitch: its path = straight line release->plate + a movement bend m(X)
     that is zero at both ends. The bend comes from gravity + spin, so it doesn't change
     when the pitcher aims somewhere else; only the straight-line part does. */
  const tunFrac = (p, X) => (p.X0 - X) / (p.X0 - L.TUN_PL);   // 0 at release, 1 at the plate
  const tunBend = p => { const P = L.tunPath(p), f = tunFrac(p, L.TUN_DP);
    return { s: P.s(L.TUN_DP) - (p.s0 + (p.sp - p.s0) * f), h: P.h(L.TUN_DP) - (p.y0 + (p.yp - p.y0) * f), f }; };
  // same pitch, same release + movement, aimed so it crosses the plate at (side, height)
  L.tunRetarget = (p, side, ht) => { const b = tunBend(p);
    return { ...p, sp: side, yp: ht, sd: p.s0 + (side - p.s0) * b.f + b.s, yd: p.y0 + (ht - p.y0) * b.f + b.h }; };
  // where pitch p crosses the plate if it passes through (side, ht) at the decision point
  L.tunLand = (p, side, ht) => { const b = tunBend(p);
    return { s: p.s0 + (side - p.s0 - b.s) / b.f, h: p.y0 + (ht - p.y0 - b.h) / b.f }; };
  // setup pitch A aimed at (side, ht): where B must land to match it at the decision point
  L.tunPairAt = (A, B, side, ht, spot) => { const a = L.tunRetarget(A, side, ht), land = L.tunLand(B, a.sd, a.yd);
    const d = spot ? Math.hypot(land.s - spot[0], land.h - spot[1]) : NaN;
    return { sd: side, h: ht, land, d, hit: d < 0.35, sep: 12 * Math.hypot(land.s - side, land.h - ht) }; };
  L.tunOk = r => isNum(r.th) && isNum(r.ts) && isNum(r.tx) && isNum(r.ty) && isNum(r.tz) && isNum(r.x) && isNum(r.y) && isNum(r.tt) && isNum(r.ft);
  L.tunnelTypes = rows => {
    const out = [];
    for (const [t, rs0] of L.groupBy(rows.filter(r => r.ptype && r.ptype !== 'Other' && r.ptype !== 'Undefined' && L.tunOk(r)), r => r.ptype)) {
      if (rs0.length < 5) continue;
      const m = f => L.mean(rs0, f);
      out.push({ t, n: rs0.length, X0: m(r => r.tx), y0: m(r => r.ty), s0: m(r => r.tz), yd: m(r => r.th), sd: m(r => r.ts), yp: m(r => r.y), sp: m(r => r.x), tt: m(r => r.tt), ft: m(r => r.ft) });
    }
    return out.sort((a, b) => b.n - a.n);
  };
  const tunSteps = p => { const pts = []; for (let k = 0; k <= 24; k++) { const X = p.X0 + (L.TUN_PL - p.X0) * k / 24; pts.push(X); } return pts; };
  // catcher's view: paths from release to plate, ring at the decision point, dot at the plate.
  // focus = Set of pitch types to emphasize (others faded). Includes the balls the Play button animates.
  // opts.marks = [{s, h, c, label}] target crosshairs (Optimal view)
  L.tunnelCatcher = function (types, focus, opts = {}) {
    const W = 300, H = 330, S0 = 3.6, Y1 = 7.6, Y0 = -0.1;
    const px = s => W / 2 - s / S0 * (W / 2), py = h => H - (h - Y0) / (Y1 - Y0) * H;
    let s = `<rect x="0" y="0" width="${W}" height="${H}" rx="10" fill="#111a2b"/>`;
    for (let g = 1; g <= 7; g++) s += `<line x1="0" y1="${py(g)}" x2="${W}" y2="${py(g)}" stroke="#1c2840"/><text x="4" y="${py(g) - 3}" class="poc-ax">${g} ft</text>`;
    // zone + plate (catcher's view: the plate's point faces us, at the bottom)
    s += `<rect x="${px(0.708)}" y="${py(3.5)}" width="${px(-0.708) - px(0.708)}" height="${py(1.5) - py(3.5)}" fill="none" stroke="#e6e9ef" stroke-width="1.4"/>`;
    s += `<polygon points="${[[0.708, 0.42], [-0.708, 0.42], [-0.708, 0.27], [0, 0.1], [0.708, 0.27]].map(([a, b]) => px(a).toFixed(1) + ',' + py(b).toFixed(1)).join(' ')}" fill="#000" stroke="#e6e9ef" stroke-width="1.2"/>`;
    s += `<text x="8" y="${H - 8}" class="poc-side">3B side</text><text x="${W - 8}" y="${H - 8}" text-anchor="end" class="poc-side">1B side</text>`;
    const balls = [];
    for (const p of [...types].reverse()) {
      const P = L.tunPath(p), c = L.pc(p.t), op = !focus || focus.has(p.t) ? 1 : .15, xs = tunSteps(p);
      for (let k = 0; k < xs.length - 1; k++) {
        const a = xs[k], b = xs[k + 1], w = 1 + 3.2 * k / xs.length;   // thicker as it gets closer to the hitter
        s += `<line x1="${px(P.s(a)).toFixed(1)}" y1="${py(P.h(a)).toFixed(1)}" x2="${px(P.s(b)).toFixed(1)}" y2="${py(P.h(b)).toFixed(1)}" stroke="${c}" stroke-width="${w.toFixed(2)}" stroke-linecap="round" opacity="${op}"/>`;
      }
      s += `<circle cx="${px(p.s0).toFixed(1)}" cy="${py(p.y0).toFixed(1)}" r="3" fill="${c}" opacity="${op}"/>`;
      s += `<circle cx="${px(p.sd).toFixed(1)}" cy="${py(p.yd).toFixed(1)}" r="6.5" fill="none" stroke="${c}" stroke-width="2.2" opacity="${op}"/>`;
      s += `<circle cx="${px(p.sp).toFixed(1)}" cy="${py(p.yp).toFixed(1)}" r="5.5" fill="${c}" stroke="#0b1220" opacity="${op}"/>`;
      balls.push({ t: p.t, c, op, X0: p.X0, y0: p.y0, s0: p.s0, yd: p.yd, sd: p.sd, yp: p.yp, sp: p.sp, tt: p.tt, ft: p.ft });
    }
    for (const mk of opts.marks || []) {
      const x = px(mk.s), y = py(mk.h);
      s += `<g opacity=".95"><circle cx="${x}" cy="${y}" r="11" fill="none" stroke="${mk.c}" stroke-width="1.6" stroke-dasharray="3 2"/><line x1="${x - 15}" y1="${y}" x2="${x + 15}" y2="${y}" stroke="${mk.c}" stroke-width="1.2"/><line x1="${x}" y1="${y - 15}" x2="${x}" y2="${y + 15}" stroke="${mk.c}" stroke-width="1.2"/>${mk.label ? `<text x="${x + 14}" y="${y - 12}" class="poc-side" style="fill:${mk.c}">${esc(mk.label)}</text>` : ''}</g>`;
    }
    const meta = esc(JSON.stringify({ W, H, S0, Y0, Y1, balls }));
    const drag = opts.drag ? ` data-drag="${esc(JSON.stringify(opts.drag))}"` : '';
    return `<svg viewBox="0 0 ${W} ${H}" class="poc-svg tun-svg${opts.drag ? ' tun-drag' : ''}" data-tun="${meta}"${drag}>${s}<g class="tun-balls"></g><text class="tun-msg" x="${W / 2}" y="22" text-anchor="middle"></text></svg>`;
  };
  /* Drag the setup target on the Optimal-target chart. svg data-drag =
     {A, B, spot, g, k, labA, labB}. Redraws in place while dragging (no re-render);
     the readout under the chart updates live; on release the aim is saved
     (state tunAim) and the page re-renders so the card + numbers follow. */
  L.tunDragAt = function (svg, ev) {
    const m = JSON.parse(svg.getAttribute('data-tun')), d = JSON.parse(svg.getAttribute('data-drag'));
    const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
    const q = pt.matrixTransform(svg.getScreenCTM().inverse());
    const side = Math.max(-2.2, Math.min(2.2, -(q.x - m.W / 2) / (m.W / 2) * m.S0)), ht = Math.max(0.4, Math.min(5.2, m.Y0 + (m.H - q.y) / m.H * (m.Y1 - m.Y0)));
    const r = L.tunPairAt(d.A, d.B, side, ht, d.spot);
    const marks = [{ s: side, h: ht, c: L.pc(d.A.t), label: d.labA }, { s: d.spot[0], h: d.spot[1], c: '#ffffff', label: 'chase spot' }];
    const html = L.tunnelCatcher([L.tunRetarget(d.A, side, ht), L.tunRetarget(d.B, r.land.s, r.land.h)], null, { marks, drag: d });
    const tmp = document.createElement('div'); tmp.innerHTML = html; const n = tmp.firstElementChild;
    svg.innerHTML = n.innerHTML; svg.setAttribute('data-tun', n.getAttribute('data-tun'));
    const live = svg.parentElement.querySelector('.tun-live');
    if (live) live.innerHTML = L.tunLiveText(d, r);
    return { k: d.k, sd: +side.toFixed(3), h: +ht.toFixed(3) };
  };
  L.tunLiveText = (d, r) => {
    const inZ = Math.abs(r.sd) <= 0.83 && r.h >= 1.5 && r.h <= 3.5, t = r.sd * d.g;
    return `<b>${d.labA}</b> ${Math.round(r.h * 12)}" high, ${Math.abs(Math.round(r.sd * 12))}" ${t >= 0 ? 'glove' : 'arm'} side${inZ ? '' : ' <span class="muted">(ball)</span>'} → <b>${d.labB}</b> lands ${Math.round(r.land.h * 12)}" high, ${Math.abs(Math.round(r.land.s * 12))}" ${r.land.s * d.g >= 0 ? 'glove' : 'arm'} side · <b>${r.sep.toFixed(0)}"</b> apart · ${r.hit ? '✓ in the chase spot' : Math.round(r.d * 12) + '" from the chase spot'}`;
  };

  // overhead, catcher at the bottom (pitcher at the top, 1B on the right); side-to-side is stretched
  L.tunnelTop = function (types, focus) {
    const W = 300, H = 300, S0 = 3.2, Xmax = 56;
    const px = s => W / 2 - s / S0 * (W / 2), py = X => H - 14 - X / Xmax * (H - 28);
    let s = `<rect x="0" y="0" width="${W}" height="${H}" rx="10" fill="#111a2b"/>`;
    for (let g = 10; g <= 50; g += 10) s += `<line x1="0" y1="${py(g)}" x2="${W}" y2="${py(g)}" stroke="#1c2840"/><text x="4" y="${py(g) - 3}" class="poc-ax">${g} ft</text>`;
    s += `<line x1="0" y1="${py(L.TUN_DP)}" x2="${W}" y2="${py(L.TUN_DP)}" stroke="#e6e9ef" stroke-dasharray="5 4" stroke-width="1.2"/><text x="${W - 6}" y="${py(L.TUN_DP) - 4}" text-anchor="end" class="poc-side">decision point</text>`;
    s += `<polygon points="${[[0.708, 1.417], [-0.708, 1.417], [-0.708, 0.708], [0, 0], [0.708, 0.708]].map(([a, b]) => px(a).toFixed(1) + ',' + py(b).toFixed(1)).join(' ')}" fill="#000" stroke="#e6e9ef" stroke-width="1.2"/>`;
    s += `<text x="8" y="${H - 4}" class="poc-side">3B side</text><text x="${W - 8}" y="${H - 4}" text-anchor="end" class="poc-side">1B side</text><text x="${W / 2}" y="12" text-anchor="middle" class="poc-side">↑ pitcher</text>`;
    for (const p of [...types].reverse()) {
      const P = L.tunPath(p), c = L.pc(p.t), op = !focus || focus.has(p.t) ? 1 : .15, xs = tunSteps(p);
      s += `<polyline points="${xs.map(X => px(P.s(X)).toFixed(1) + ',' + py(X).toFixed(1)).join(' ')}" fill="none" stroke="${c}" stroke-width="2.4" opacity="${op}"/>`;
      s += `<circle cx="${px(p.sd).toFixed(1)}" cy="${py(L.TUN_DP).toFixed(1)}" r="4.5" fill="none" stroke="${c}" stroke-width="2" opacity="${op}"/>`;
    }
    return `<svg viewBox="0 0 ${W} ${H}" class="poc-svg">${s}</svg>`;
  };
  // separation of one pair along the flight: gap (in) vs distance from the plate (release on the left)
  L.tunnelSep = function (pts, label) {   // pts: [{X, gap}] sorted by X desc
    if (!pts.length) return '';
    const W = 300, H = 170, L0 = 30, R0 = 8, T0 = 12, B0 = 24, Xmax = Math.max(...pts.map(p => p.X)), Gmax = Math.max(6, ...pts.map(p => p.gap)) * 1.1;
    const px = X => L0 + (Xmax - X) / (Xmax - L.TUN_PL) * (W - L0 - R0), py = g => T0 + (1 - g / Gmax) * (H - T0 - B0);
    let s = `<rect x="0" y="0" width="${W}" height="${H}" rx="10" fill="#111a2b"/>`;
    for (let g = 0; g <= Gmax; g += Gmax > 30 ? 10 : 5) s += `<line x1="${L0}" y1="${py(g)}" x2="${W - R0}" y2="${py(g)}" stroke="#1c2840"/><text x="${L0 - 4}" y="${py(g) + 3}" text-anchor="end" class="poc-ax">${g}"</text>`;
    s += `<line x1="${px(L.TUN_DP)}" y1="${T0}" x2="${px(L.TUN_DP)}" y2="${H - B0}" stroke="#e6e9ef" stroke-dasharray="5 4"/><text x="${px(L.TUN_DP) + 4}" y="${T0 + 10}" class="poc-side">decision point</text>`;
    s += `<polyline points="${pts.map(p => px(p.X).toFixed(1) + ',' + py(p.gap).toFixed(1)).join(' ')}" fill="none" stroke="#7fb2ff" stroke-width="2.6"/>`;
    s += `<text x="${L0}" y="${H - 8}" class="poc-ax">release</text><text x="${W - R0}" y="${H - 8}" text-anchor="end" class="poc-ax">plate</text><text x="${(L0 + W - R0) / 2}" y="${H - 8}" text-anchor="middle" class="poc-ax">${esc(label)} gap (in)</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="poc-svg">${s}</svg>`;
  };
  // Play button: fly every pitch type in at its real (or slowed) speed, from the catcher's view
  L.tunnelPlay = function (svg, slow) {
    if (!svg || svg._playing) return;
    const m = JSON.parse(svg.getAttribute('data-tun')), g = svg.querySelector('.tun-balls'), msg = svg.querySelector('.tun-msg');
    const px = s => m.W / 2 - s / m.S0 * (m.W / 2), py = h => m.H - (h - m.Y0) / (m.Y1 - m.Y0) * m.H;
    const B = m.balls.map(b => ({ ...b, P: L.tunPath(b) })), T = Math.max(...B.map(b => b.ft)), dur = T * slow * 1000;
    g.innerHTML = B.map(b => `<circle r="2" fill="${b.c}" stroke="#fff" stroke-width=".8" opacity="${b.op}"/>`).join('');
    const cs = [...g.children]; let t0 = null; svg._playing = true;
    const step = now => {
      if (t0 === null) t0 = now;
      const t = Math.min(T, (now - t0) / 1000 / slow);
      let past = 0;
      B.forEach((b, i) => {
        const tt = Math.min(t, b.ft), X = b.P.X(tt), k = 1 - (X - L.TUN_PL) / (b.X0 - L.TUN_PL);   // 0 at release, 1 at the plate
        cs[i].setAttribute('cx', px(b.P.s(X)).toFixed(1)); cs[i].setAttribute('cy', py(b.P.h(X)).toFixed(1));
        cs[i].setAttribute('r', (2 + 7 * k * k).toFixed(1));   // grows as it gets closer to the hitter
        if (X <= L.TUN_DP) past++;
      });
      msg.textContent = past === 0 ? '' : past < B.length ? 'decision point…' : t < T ? 'committed' : '';
      if (t < T) requestAnimationFrame(step); else { svg._playing = false; setTimeout(() => { if (!svg._playing) msg.textContent = ''; }, 900); }
    };
    requestAnimationFrame(step);
  };

  /* ── Catcher throw location at second base (CATCHER'S VIEW: looking out at
     the bag, 1B side on the right). y = height ft, z = side ft (+ = 1B side).
     Green box = tag zone (within 2 ft of the bag, 0-3 ft high). Dot color = pop
     time (fast green -> slow red). */
  L.popColor = p => L.mix('#2FB36B', '#E0524A', Math.max(0, Math.min(1, (p - 1.95) / 0.5)));
  L.ctChart = function (throws) {
    const W = 300, H = 230, Z = 7, Y0 = -2, Y1 = 10;
    const px = z => W / 2 + z / Z * (W / 2 - 10), py = y => H - 22 - (y - Y0) / (Y1 - Y0) * (H - 34);
    let s = `<rect x="0" y="0" width="${W}" height="${H}" rx="10" fill="#111a2b"/>`;
    for (let g = 0; g <= 8; g += 2) s += `<line x1="0" y1="${py(g)}" x2="${W}" y2="${py(g)}" stroke="#1c2840"/><text x="4" y="${py(g) - 3}" class="poc-ax">${g} ft</text>`;
    s += `<rect x="${px(-2)}" y="${py(3)}" width="${px(2) - px(-2)}" height="${py(0) - py(3)}" fill="#2FB36B" fill-opacity=".12" stroke="#2FB36B" stroke-opacity=".7" stroke-dasharray="4 3"/>`;
    s += `<line x1="0" y1="${py(0)}" x2="${W}" y2="${py(0)}" stroke="#6b5a40" stroke-width="2"/><rect x="${px(-0.625)}" y="${py(0) - 3}" width="${px(0.625) - px(-0.625)}" height="6" fill="#e6e9ef"/>`;
    s += `<text x="8" y="${H - 6}" class="poc-side">3B side</text><text x="${W - 8}" y="${H - 6}" text-anchor="end" class="poc-side">1B side</text><text x="${W / 2}" y="${H - 6}" text-anchor="middle" class="poc-ax">2B bag</text>`;
    for (const t of throws) {
      if (!isNum(t.y) || !isNum(t.z)) continue;
      const x = px(Math.max(-Z + 0.3, Math.min(Z - 0.3, t.z))), y = py(Math.max(Y0 + 0.3, Math.min(Y1 - 0.3, t.y)));
      const ring = t.sb ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7.5" fill="none" stroke="${t.sbres === 'Out' ? '#2FB36B' : '#E0524A'}" stroke-width="1.6"/>` : '';
      s += `<g class="of-ball" data-ctuid="${esc(t.uid || '')}"><title>${esc(t.tip || '')}</title><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="transparent"/>${ring}<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="${isNum(t.pop) ? L.popColor(t.pop) : '#8D9093'}" stroke="#0b1220" stroke-width=".8"/>${t.sel ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10" fill="none" stroke="#fff" stroke-width="1.6"/>` : ''}</g>`;
    }
    return `<svg viewBox="0 0 ${W} ${H}" class="poc-svg">${s}</svg>`;
  };
  L.ctLegend = () => `<div class="legend"><span><i style="background:#2FB36B"></i>Pop ≤1.95</span><span><i style="background:${L.mix('#2FB36B', '#E0524A', .5)}"></i>2.20</span><span><i style="background:#E0524A"></i>2.45+</span><span><b class="poc-k">▭</b>Tag zone</span><span><b class="poc-k" style="color:#2FB36B">◯</b>CS</span><span><b class="poc-k" style="color:#E0524A">◯</b>Safe</span></div>`;
  /* Catcher throw replay (overhead, same infield as the defense replays). t = 0 at the catch.
     Real: exchange, flight time to the bag, throw speed, arrival spot. Modeled: the runner
     (only on tagged steals): 27 ft/s from a 12 ft lead, arriving just after the ball on "Out"
     and just before it on "Safe". */
  L.ctReplaySvg = function (t) {
    let s = L.ifField();
    const tgt = t.base === '3B' ? [63.64, -63.64] : [127.28, 0];
    s += `<line x1="${ifPx(0)}" y1="${ifPy(0)}" x2="${ifPx(tgt[1])}" y2="${ifPy(tgt[0])}" stroke="#ffffff" stroke-opacity=".25" stroke-dasharray="4 4"/>`;
    s += `<g><circle class="ct-runner" cx="-20" cy="-20" r="5" fill="#f2c94c" stroke="#0b1220"/><circle class="ct-cover" cx="${ifPx(tgt[1])}" cy="${ifPy(tgt[0]) - 8}" r="5.5" fill="#7fb2ff" stroke="#0b1220"/>
      <circle class="ct-c" cx="${ifPx(0)}" cy="${ifPy(-3)}" r="6" fill="#7fb2ff" stroke="#0b1220"/><text class="of-flab" x="${ifPx(0)}" y="${ifPy(-3) + 15}" text-anchor="middle">C</text>
      <circle class="ct-ball" cx="${ifPx(0)}" cy="${ifPy(0)}" r="3" fill="#fff" stroke="#c33" stroke-width=".6"/></g>
      <text class="tun-msg of-msg" x="${IFW / 2}" y="20" text-anchor="middle"></text><text class="of-clock" x="${IFW - 10}" y="20" text-anchor="end"></text>`;
    const meta = esc(JSON.stringify({ base: t.base, pop: t.pop, exch: t.exch, ttb: t.ttb, z: t.base === '2B' ? t.z : 0, y: t.y, sb: t.sb, sbres: t.sbres }));
    return `<svg viewBox="0 0 ${IFW} ${IFH}" class="poc-svg of-svg ct-replay" data-replay="${meta}">${s}</svg>`;
  };
  L.ctPlay = function (svg, slow) {
    if (!svg || svg._playing) return;
    const m = JSON.parse(svg.getAttribute('data-replay')), exch = isNum(m.exch) ? m.exch : 0.8, fly = isNum(m.ttb) ? m.ttb : Math.max(0.5, (m.pop || 2) - exch);
    const tgt = m.base === '3B' ? [63.64, -63.64] : [127.28, 0], end = [tgt[0], tgt[1] + (isNum(m.z) ? m.z : 0)], arrive = exch + fly;
    const prev = m.base === '3B' ? [127.28, 0] : [63.64, 63.64], ux = (tgt[0] - prev[0]), uz = (tgt[1] - prev[1]), L0 = Math.hypot(ux, uz);
    const runT = m.sb ? (m.sbres === 'Out' ? arrive + 0.15 : arrive - 0.15) : null, T = Math.max(arrive, runT || 0) + 0.35;
    const ball = svg.querySelector('.ct-ball'), rn = svg.querySelector('.ct-runner'), msg = svg.querySelector('.of-msg'), clk = svg.querySelector('.of-clock');
    const mv = (el, x, z) => { el.setAttribute('cx', ifPx(z).toFixed(1)); el.setAttribute('cy', ifPy(x).toFixed(1)); };
    let t0 = null; svg._playing = true; msg.textContent = '';
    const step = now => {
      if (t0 === null) t0 = now;
      const t = Math.min(T, (now - t0) / 1000 / slow);
      if (t < exch) mv(ball, 0, 0); else { const w = Math.min(1, (t - exch) / fly); mv(ball, end[0] * w, end[1] * w); }
      if (runT) { const left = Math.max(0, runT - t), dpos = Math.min(L0 - 12, 27 * left); mv(rn, tgt[0] - ux / L0 * dpos, tgt[1] - uz / L0 * dpos); }
      clk.textContent = t.toFixed(2) + ' s';
      if (t < T) requestAnimationFrame(step);
      else { svg._playing = false; msg.textContent = m.sb ? `${m.sb} ${m.sbres.toUpperCase()}` : `POP ${isNum(m.pop) ? m.pop.toFixed(2) : ''}`; msg.style.fill = !m.sb ? '#ffffff' : m.sbres === 'Out' ? '#2FB36B' : '#E0524A'; }
    };
    requestAnimationFrame(step);
  };

  /* ── Outfield range map (overhead, home plate at the bottom, LF on the left)
     TrackMan positioning frame: x = ft toward CF from home, z = ft toward the
     RF side. balls: {lx, lz, sx, sz, p, caught, ...}; starts: [{pos, x, z, label}].
     Color = catch probability (green easy -> red hard); ● caught, ✕ not caught. */
  L.ofColor = p => L.mix('#E0524A', '#2FB36B', Math.max(0, Math.min(1, p)));
  const OFW = 320, OFH = 300, OFS = (OFH - 16) / 410;
  const ofPx = z => OFW / 2 + z * OFS, ofPy = x => OFH - 8 - x * OFS;
  L.ofField = function () {
    const W = OFW, H = OFH, px = ofPx, py = ofPy;
    const fence = th => { const a = Math.abs(th); return a <= 22.5 ? 400 - (400 - 375) * a / 22.5 : 375 - (375 - 330) * (a - 22.5) / 22.5; };
    let s = `<rect x="0" y="0" width="${W}" height="${H}" rx="10" fill="#111a2b"/>`;
    const arc = []; for (let t = -45; t <= 45; t += 3) { const r = fence(t), a = t * Math.PI / 180; arc.push(`${px(r * Math.sin(a)).toFixed(1)},${py(r * Math.cos(a)).toFixed(1)}`); }
    s += `<polygon points="${px(0)},${py(0)} ${arc.join(' ')}" fill="#16301f" stroke="#2f5a3c" stroke-width="1.5"/>`;
    const d = 90 / Math.SQRT2; s += `<polygon points="${px(0)},${py(0)} ${px(d)},${py(d)} ${px(0)},${py(2 * d)} ${px(-d)},${py(d)}" fill="#3a2c1d" stroke="#6b5a40"/>`;
    for (const r of [150, 250, 350]) { const pts = []; for (let t = -45; t <= 45; t += 5) { const a = t * Math.PI / 180; if (r < fence(t)) pts.push(`${px(r * Math.sin(a)).toFixed(1)},${py(r * Math.cos(a)).toFixed(1)}`); }
      s += `<polyline points="${pts.join(' ')}" fill="none" stroke="#24452f" stroke-dasharray="3 4"/><text x="${px(0) + 3}" y="${py(r) - 3}" class="poc-ax">${r}</text>`; }
    return s;
  };
  L.ofMap = function (balls, starts, opts = {}) {
    const W = OFW, H = OFH, px = ofPx, py = ofPy;
    let s = L.ofField();
    // dimmed balls (not in the highlight) are drawn first, faint; highlighted ones on top
    const order = [...balls].sort((a, b) => (b.dim ? 1 : 0) - (a.dim ? 1 : 0));
    if (opts.routes) for (const b of order) s += `<line x1="${px(b.sz)}" y1="${py(b.sx)}" x2="${px(b.lz)}" y2="${py(b.lx)}" stroke="#ffffff" stroke-opacity="${b.dim ? .03 : .14}"/>`;
    for (const b of order) {
      const x = px(b.lz), y = py(b.lx), c = L.ofColor(b.p), t = `<title>${esc(b.tip || '')}</title>`, op = b.dim ? ' opacity=".1"' : '';
      const hit = b.uid ? ` class="of-ball" data-ofuid="${esc(b.uid)}"` : '', sel = b.uid && b.uid === opts.sel;
      s += `<g${hit}${op}>${t}<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="transparent"/>` + (b.caught ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.2" fill="${c}" stroke="#0b1220" stroke-width=".8"/>`
        : `<path d="M${x - 4},${y - 4}L${x + 4},${y + 4}M${x - 4},${y + 4}L${x + 4},${y - 4}" stroke="${c}" stroke-width="2.4"/>`)
        + (sel ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8.5" fill="none" stroke="#fff" stroke-width="1.6"/>` : '') + `</g>`;
    }
    for (const st of starts || []) s += `<circle cx="${px(st.z).toFixed(1)}" cy="${py(st.x).toFixed(1)}" r="9" fill="none" stroke="${st.c || '#ffffff'}" stroke-width="2"/><text x="${px(st.z).toFixed(1)}" y="${(py(st.x) + 3.5).toFixed(1)}" text-anchor="middle" class="of-lbl" style="fill:${st.c || '#ffffff'}">${esc(st.label)}</text>`;
    s += `<text x="8" y="${H - 8}" class="poc-side">LF</text><text x="${W - 8}" y="${H - 8}" text-anchor="end" class="poc-side">RF</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="poc-svg of-svg">${s}</svg>`;
  };
  // difficulty items are tappable: highlight Easy (75%+) / 50-50 (25-75%) / Hard (<25%); tap again to clear
  /* Replay of one chance (overhead). Real: ball's landing spot, hang time, launch angle, the
     fielder's starting spot. Modeled: the ball's height/slowdown over the flight and the
     fielder's run (0.5 s reaction, then a straight line). Caught = he arrives as it lands;
     not caught = top speed 27 ft/s, ending short if he couldn't get there (errors: he arrives). */
  L.OF_REACT = 0.5; L.OF_TOP = 27;   // our video-tracked OF top speeds (best 1-s stretch) run ~21-32 ft/s, median ~26
  L.cvAt = (cv, t) => { const T = cv.t, n = T.length; if (t <= T[0]) return [cv.x[0], cv.z[0]]; if (t >= T[n - 1]) return [cv.x[n - 1], cv.z[n - 1]];
    let i = 1; while (T[i] < t) i++; const w = (t - T[i - 1]) / (T[i] - T[i - 1]); return [cv.x[i - 1] + (cv.x[i] - cv.x[i - 1]) * w, cv.z[i - 1] + (cv.z[i] - cv.z[i - 1]) * w]; };
  const cvRoute = (cv, px, py) => cv ? `<polyline points="${cv.t.map((_, i) => px(cv.z[i]).toFixed(1) + ',' + py(cv.x[i]).toFixed(1)).join(' ')}" fill="none" stroke="#ff9f1c" stroke-width="2" stroke-opacity=".6" stroke-linejoin="round"/>` : '';
  L.ofReplaySvg = function (r0) {
    // a video-tracked catch lands the ball where the video shows him catching it (TrackMan's landing is
    // often an extrapolation on high flies); everything else uses TrackMan's landing
    const cv0 = L.cvpath && L.cvpath[r0.uid], vc = cv0 && Array.isArray(cv0.catch) ? cv0.catch : null;
    const r = vc ? Object.assign({}, r0, { lx: vc[0], lz: vc[1] }) : r0;
    let s = L.ofField();
    s += `<line x1="${ofPx(0)}" y1="${ofPy(0)}" x2="${ofPx(r.lz)}" y2="${ofPy(r.lx)}" stroke="#ffffff" stroke-opacity=".25" stroke-dasharray="4 4"/>`;
    s += `<line x1="${ofPx(r.sz)}" y1="${ofPy(r.sx)}" x2="${ofPx(r.lz)}" y2="${ofPy(r.lx)}" stroke="#7fb2ff" stroke-opacity=".35" stroke-dasharray="2 3"/>`;
    s += `<circle cx="${ofPx(r.lz)}" cy="${ofPy(r.lx)}" r="6" fill="none" stroke="${L.ofColor(r.p)}" stroke-width="1.6"/>`;
    s += `<circle cx="${ofPx(r.sz)}" cy="${ofPy(r.sx)}" r="8" fill="none" stroke="#7fb2ff" stroke-width="1.5" stroke-dasharray="2 2"/>`;
    const cv = L.cvpath && L.cvpath[r.uid]; s += cvRoute(cv, ofPx, ofPy);
    s += `<g class="of-anim"><circle class="of-fielder" cx="${ofPx(r.sz)}" cy="${ofPy(r.sx)}" r="6" fill="#7fb2ff" stroke="#0b1220"/><text class="of-flab" x="${ofPx(r.sz)}" y="${ofPy(r.sx) - 9}" text-anchor="middle">${esc(r.pos)}</text>
      <ellipse class="of-shadow" cx="${ofPx(0)}" cy="${ofPy(0)}" rx="3" ry="1.8" fill="#000" opacity=".45"/><circle class="of-ballr" cx="${ofPx(0)}" cy="${ofPy(0)}" r="2.5" fill="#fff" stroke="#c33" stroke-width=".6"/></g>
      ZOOMTEXT`;
    // video-tracked: zoom the view to his route + the catch (the whole field makes a 100-ft route tiny)
    let vb = [0, 0, OFW, OFH], k = 1;
    if (cv) {
      const xs = cv.z.map(ofPx).concat([ofPx(r.lz), ofPx(r.sz)]), ys = cv.x.map(ofPy).concat([ofPy(r.lx), ofPy(r.sx)]);
      let x0 = Math.min(...xs) - 34, x1 = Math.max(...xs) + 34, y0 = Math.min(...ys) - 40, y1 = Math.max(...ys) + 30;
      let w = Math.max(x1 - x0, 150), h = Math.max(y1 - y0, 140); if (w / h > OFW / OFH) h = w * OFH / OFW; else w = h * OFW / OFH;
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; x0 = Math.min(Math.max(cx - w / 2, 0), OFW - w); y0 = Math.min(Math.max(cy - h / 2, 0), OFH - h);
      if (w < OFW * 0.92) { vb = [x0, y0, w, h]; k = w / OFW; }
    }
    s = s.replace('ZOOMTEXT', `<g transform="translate(${vb[0].toFixed(1)},${vb[1].toFixed(1)}) scale(${k.toFixed(3)})"><text class="tun-msg of-msg" x="${OFW / 2}" y="20" text-anchor="middle"></text><text class="of-clock" x="${OFW - 10}" y="20" text-anchor="end"></text>${k < 1 ? `<text class="poc-ax" x="10" y="${OFH - 10}">zoomed to the play</text>` : ''}</g>`);
    if (k < 1) s = s.replace(/class="of-fielder" cx="([^"]+)" cy="([^"]+)" r="6"/, `class="of-fielder" cx="$1" cy="$2" r="${(6 * Math.max(k, 0.5)).toFixed(2)}"`).replace(/(<text class="of-flab"[^>]*)>/, `$1 style="font-size:${(10 * Math.max(k, 0.55)).toFixed(1)}px">`);
    const meta = esc(JSON.stringify({ lx: r.lx, lz: r.lz, sx: r.sx, sz: r.sz, hang: r.hang, la: r.la, caught: r.caught, run: r.run, result: r.result, k, cv: cv ? { t: cv.t, x: cv.x, z: cv.z } : null }));
    return `<svg viewBox="${vb.map(v => v.toFixed(1)).join(' ')}" class="poc-svg of-svg of-replay" data-replay="${meta}">${s}</svg>`;
  };
  L.ofPlay = function (svg, slow) {
    if (!svg || svg._playing) return;
    const m = JSON.parse(svg.getAttribute('data-replay')), T = m.hang, g = 32.2, h0 = 3;
    const vz = (g * T / 2) - h0 / T, peak = h0 + vz * vz / (2 * g);              // height arc that lands at the hang time
    const k = 0.35, frac = t => (1 - Math.exp(-k * t)) / (1 - Math.exp(-k * T));   // ball slows down over its flight
    const dist = m.run, need = dist / Math.max(0.2, T - L.OF_REACT);
    const speed = m.caught || m.result === 'Error' ? need : Math.min(need, L.OF_TOP);
    const ball = svg.querySelector('.of-ballr'), sh = svg.querySelector('.of-shadow'), f = svg.querySelector('.of-fielder'), fl = svg.querySelector('.of-flab');
    const msg = svg.querySelector('.of-msg'), clk = svg.querySelector('.of-clock');
    let t0 = null; svg._playing = true; msg.textContent = '';
    const step = now => {
      if (t0 === null) t0 = now;
      const t = Math.min(T, (now - t0) / 1000 / slow), u = frac(t);
      const bx = m.lx * u, bz = m.lz * u, h = Math.max(0, h0 + vz * t - g * t * t / 2);
      ball.setAttribute('cx', ofPx(bz).toFixed(1)); ball.setAttribute('cy', (ofPy(bx) - h * OFS * 0.55 * Math.max(m.k || 1, 0.5)).toFixed(1));   // drawn above its shadow by its height
      ball.setAttribute('r', ((2.5 + 4 * h / Math.max(peak, 1)) * Math.max(m.k || 1, 0.5)).toFixed(2));
      sh.setAttribute('cx', ofPx(bz).toFixed(1)); sh.setAttribute('cy', ofPy(bx).toFixed(1));
      let fx, fz;
      if (m.cv) [fx, fz] = L.cvAt(m.cv, t);                                         // his real route, tracked from video
      else { const run = Math.min(dist, Math.max(0, t - L.OF_REACT) * speed), w = dist ? run / dist : 1; fx = m.sx + (m.lx - m.sx) * w; fz = m.sz + (m.lz - m.sz) * w; }
      f.setAttribute('cx', ofPx(fz).toFixed(1)); f.setAttribute('cy', ofPy(fx).toFixed(1)); fl.setAttribute('x', ofPx(fz).toFixed(1)); fl.setAttribute('y', (ofPy(fx) - 9).toFixed(1));
      clk.textContent = t.toFixed(1) + ' s';
      if (t < T) requestAnimationFrame(step);
      else { svg._playing = false; msg.textContent = m.caught ? 'CAUGHT' : m.result === 'Error' ? 'ERROR' : (m.result || 'HIT').toUpperCase(); msg.style.fill = m.caught ? '#2FB36B' : '#E0524A'; }
    };
    requestAnimationFrame(step);
  };

  L.ofLegend = (cur = 'all', key = 'ofDiff', yes = 'Caught', no = 'Not caught') => {
    const it = (v, col, l) => `<button class="poc-li of-leg${cur === v ? ' on' : ''}" data-key="${key}" data-val="${cur === v ? 'all' : v}"><i style="background:${col}"></i>${l}</button>`;
    return `<div class="legend">${it('easy', '#2FB36B', 'Easy')}${it('even', L.mix('#E0524A', '#2FB36B', .5), '50/50')}${it('hard', '#E0524A', 'Hard')}<span><b class="poc-k">●</b>${yes}</span><span><b class="poc-k">✕</b>${no}</span><span><b class="poc-k">◯</b>Avg starting spot</span></div>`;
  };
  /* ── Infield range map (overhead, home plate at the bottom, 3B on the left)
     balls: {dir, depth, sx, sz, p, conv, err, uid, dim, tip}; drawn where the ball
     reached the responsible infielder's depth (faint line from home plate). */
  const IFW = 320, IFH = 300, IFS = Math.min((IFH - 16) / 168, (IFW / 2 - 8) / 112);
  const ifPx = z => IFW / 2 + z * IFS, ifPy = x => IFH - 10 - x * IFS;
  L.ifField = function () {
    const W = IFW, H = IFH, sc = IFS, px = ifPx, py = ifPy;
    let s = `<rect x="0" y="0" width="${W}" height="${H}" rx="10" fill="#111a2b"/>`;
    const arc = (r, a0, a1) => { const p = []; for (let t = a0; t <= a1; t += 3) { const a = t * Math.PI / 180; p.push(`${px(r * Math.sin(a)).toFixed(1)},${py(r * Math.cos(a)).toFixed(1)}`); } return p; };
    s += `<rect x="0" y="0" width="${W}" height="${H}" rx="10" fill="#16301f"/>`;
    s += `<polygon points="${px(0)},${py(0)} ${arc(150, -45, 45).join(' ')}" fill="#3a2c1d" stroke="#6b5a40"/>`;
    const b = 63.64; s += `<polygon points="${px(0)},${py(0)} ${px(b)},${py(b)} ${px(0)},${py(2 * b)} ${px(-b)},${py(b)}" fill="#1b3a25" stroke="#e6e9ef" stroke-opacity=".35"/>`;
    s += `<circle cx="${px(0)}" cy="${py(60.5)}" r="${(9 * sc).toFixed(1)}" fill="#3a2c1d"/>`;
    for (const [bx, bz] of [[b, b], [2 * b, 0], [b, -b]]) s += `<rect x="${px(bz) - 3}" y="${py(bx) - 3}" width="6" height="6" fill="#e6e9ef" transform="rotate(45 ${px(bz)} ${py(bx)})"/>`;
    s += `<text x="8" y="${H - 8}" class="poc-side">3B</text><text x="${W - 8}" y="${H - 8}" text-anchor="end" class="poc-side">1B</text>`;
    return s;
  };
  L.ifMap = function (balls, starts, opts = {}) {
    const W = IFW, H = IFH, px = ifPx, py = ifPy;
    let s = L.ifField();
    const order = [...balls].sort((a, c) => (c.dim ? 1 : 0) - (a.dim ? 1 : 0));
    for (const bl of order) {
      const a = bl.dir * Math.PI / 180, d = Math.max(25, Math.min(160, bl.depth)), ex = d * Math.cos(a), ez = d * Math.sin(a), x = px(ez), y = py(ex);
      const c = L.ofColor(bl.p), op = bl.dim ? ' opacity=".1"' : '', t = `<title>${esc(bl.tip || '')}</title>`, sel = bl.uid && bl.uid === opts.sel;
      s += `<g class="of-ball" data-ifuid="${esc(bl.uid || '')}"${op}>${t}<line x1="${px(0)}" y1="${py(0)}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${c}" stroke-opacity=".18"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8" fill="transparent"/>`
        + (bl.conv ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.8" fill="${c}" stroke="#0b1220" stroke-width=".8"/>`
          : `<path d="M${x - 3.6},${y - 3.6}L${x + 3.6},${y + 3.6}M${x - 3.6},${y + 3.6}L${x + 3.6},${y - 3.6}" stroke="${c}" stroke-width="${bl.err ? 3.2 : 2.2}"/>`)
        + (bl.err ? `<text x="${x + 5}" y="${y - 4}" class="of-lbl" style="fill:${c}">E</text>` : '') + (sel ? `<circle cx="${x}" cy="${y}" r="8" fill="none" stroke="#fff" stroke-width="1.6"/>` : '') + `</g>`;
    }
    for (const st of starts || []) s += `<circle cx="${px(st.z).toFixed(1)}" cy="${py(st.x).toFixed(1)}" r="9" fill="none" stroke="#ffffff" stroke-width="2"/><text x="${px(st.z).toFixed(1)}" y="${(py(st.x) + 3.5).toFixed(1)}" text-anchor="middle" class="of-lbl" style="fill:#ffffff">${esc(st.label)}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="poc-svg of-svg">${s}</svg>`;
  };
  /* Infield replay (overhead). Real: his starting spot, the ball's direction + exit velo,
     the result. Modeled: the ball slowing as it bounces/rolls, his route (0.3 s reaction,
     straight to where he'd field it), the throw (~80 mph after a 0.6 s exchange) and the
     batter's run (righty ~4.35 s, lefty ~4.2 s home to first). */
  L.IF_REACT = 0.3; L.IF_TOP = 24; L.IF_REACH = 26;
  // speed he needed to cut the ball off (ft/s): lateral ground / time available
  L.ifNeed = r => r.lat / Math.max(0.15, r.tb + 0.25 - L.IF_REACT);
  // TrackMan stops tracking ground balls ~15-40 ft out, so whether a single was gloved isn't
  // recorded. A single he could physically get to (needed <= ~26 ft/s) is shown as a likely
  // infield hit: fielded, thrown, runner safe. Faster than that = it got through.
  // ...and his throw also has to lose to the runner (if it would have beaten him, the ball got through)
  // Coach's Notes tag wins: "IH" = infield hit, "Thru" = got through (r.tag 'IH' / 'THRU')
  L.ifInfieldHit = r => { if (r.conv || !['Single', 'Error'].includes(r.result) && r.tag !== 'IH') return false;
    if (r.tag === 'IH') return !r.conv; if (r.tag === 'THRU' || r.result !== 'Single' || L.ifNeed(r) > L.IF_REACH) return false;
    const T = L.ifTiming(r); return T.tArr >= T.run - 0.15; };
  const IFK = 0.35;                                                               // how fast a ground ball slows (per s)
  const ifBallS = (v0, t) => v0 / IFK * (1 - Math.exp(-IFK * t));               // feet along the line after t s
  const ifBallT = (v0, d) => { const q = 1 - IFK * d / v0; return q <= 0.02 ? 99 : -Math.log(q) / IFK; };
  // shared play timing (s from contact): fielded, throw released, throw arrives, batter at first
  L.ifTiming = r => { const v0 = (r.ev || 70) * 1.467 * 0.85, tFld = Math.min(ifBallT(v0, Math.max(5, r.depth)), 4);
    const tRel = tFld + (r.pos === '1B' ? 0.9 : 0.6), tArr = tRel + (r.throw || 100) / 117; return { tFld, tRel, tArr, run: r.bside === 'Left' ? 4.2 : 4.35 }; };
  L.ifReplaySvg = function (r) {
    let s = L.ifField();
    const a = r.dir * Math.PI / 180, ux = Math.cos(a), uz = Math.sin(a), ix = r.depth * ux, iz = r.depth * uz;
    s += `<line x1="${ifPx(0)}" y1="${ifPy(0)}" x2="${ifPx(170 * uz)}" y2="${ifPy(170 * ux)}" stroke="#ffffff" stroke-opacity=".22" stroke-dasharray="4 4"/>`;
    s += `<line x1="${ifPx(r.sz)}" y1="${ifPy(r.sx)}" x2="${ifPx(iz)}" y2="${ifPy(ix)}" stroke="#7fb2ff" stroke-opacity=".35" stroke-dasharray="2 3"/>`;
    s += `<circle cx="${ifPx(r.sz)}" cy="${ifPy(r.sx)}" r="8" fill="none" stroke="#7fb2ff" stroke-width="1.5" stroke-dasharray="2 2"/>`;
    const cv = L.cvpath && L.cvpath[r.uid]; s += cvRoute(cv, ifPx, ifPy);
    s += `<line class="if-throwline" x1="0" y1="0" x2="0" y2="0" stroke="#ffffff" stroke-opacity="0" stroke-dasharray="3 3"/>`;
    s += `<g><circle class="if-runner" cx="${ifPx(0)}" cy="${ifPy(0)}" r="4.5" fill="#f2c94c" stroke="#0b1220"/><circle class="if-fielder" cx="${ifPx(r.sz)}" cy="${ifPy(r.sx)}" r="6" fill="#7fb2ff" stroke="#0b1220"/>
      <text class="of-flab if-flab" x="${ifPx(r.sz)}" y="${ifPy(r.sx) - 9}" text-anchor="middle">${esc(r.pos)}</text><circle class="if-ball" cx="${ifPx(0)}" cy="${ifPy(0)}" r="3" fill="#fff" stroke="#c33" stroke-width=".6"/></g>
      <text class="tun-msg of-msg" x="${IFW / 2}" y="20" text-anchor="middle"></text><text class="of-clock" x="${IFW - 10}" y="20" text-anchor="end"></text>`;
    const meta = esc(JSON.stringify({ dir: r.dir, depth: r.depth, sx: r.sx, sz: r.sz, ev: r.ev, conv: r.conv, result: r.result, pos: r.pos, lefty: r.bside === 'Left', ihit: L.ifInfieldHit(r), tagged: r.tag || '', cv: cv ? { t: cv.t, x: cv.x, z: cv.z } : null, rn: cv && cv.runner && Array.isArray(cv.runner.t) ? cv.runner : null }));
    return `<svg viewBox="0 0 ${IFW} ${IFH}" class="poc-svg of-svg if-replay" data-replay="${meta}">${s}</svg>`;
  };
  L.ifPlay = function (svg, slow) {
    if (!svg || svg._playing) return;
    const m = JSON.parse(svg.getAttribute('data-replay')), cv = m.cv, cvN = cv ? cv.t.length - 1 : 0;
    // tracked from video: he fields it where and when the video shows him getting there
    const a = cv ? Math.atan2(cv.z[cvN], cv.x[cvN]) : m.dir * Math.PI / 180, ux = Math.cos(a), uz = Math.sin(a);
    const v0 = (m.ev || 70) * 1.467 * 0.85, d = cv ? Math.hypot(cv.x[cvN], cv.z[cvN]) : Math.max(5, m.depth), tFld = cv ? cv.t[cvN] : Math.min(ifBallT(v0, d), 4);
    const ballS = t => cv ? d * ifBallS(v0, t) / ifBallS(v0, tFld) : ifBallS(v0, t);
    const ix = d * ux, iz = d * uz, run = Math.hypot(ix - m.sx, iz - m.sz);
    const made = m.conv || m.result === 'Error' || m.ihit;                       // he got his glove on it
    const speed = made ? run / Math.max(0.15, tFld - L.IF_REACT) : L.IF_TOP;
    const fc = m.result === 'FieldersChoice', tgt = fc ? [127.3, 0] : [63.64, 63.64];  // FC: throw to second
    const thrD = Math.hypot(tgt[0] - ix, tgt[1] - iz), tRel = tFld + (m.pos === '1B' && !fc ? 0.9 : 0.6), tFly = thrD / 117, tArr = tRel + tFly;
    // runner timing follows the result: out = throw wins; infield hit = runner wins
    const base1B = m.lefty ? 4.2 : 4.35;
    const tRun1B = m.rn && m.rn.h1b ? m.rn.h1b : m.conv && !fc ? Math.max(base1B, tArr + 0.12) : m.ihit ? Math.min(base1B, tArr - 0.12) : base1B;   // tracked run wins
    const T = made ? Math.max(tArr, tRun1B) + 0.35 : Math.min(ifBallT(v0, 170), 4.5);
    const ball = svg.querySelector('.if-ball'), f = svg.querySelector('.if-fielder'), fl = svg.querySelector('.if-flab'), rn = svg.querySelector('.if-runner'), tl = svg.querySelector('.if-throwline');
    const msg = svg.querySelector('.of-msg'), clk = svg.querySelector('.of-clock'), mv = (el, x, z, lift = 0) => { el.setAttribute('cx', ifPx(z).toFixed(1)); el.setAttribute('cy', (ifPy(x) - lift).toFixed(1)); };
    const label = m.ihit ? (m.tagged === 'IH' ? 'SAFE · INFIELD HIT' : 'SAFE · LIKELY INFIELD HIT') : { Out: 'OUT', FieldersChoice: "FIELDER'S CHOICE", Sacrifice: 'OUT (SAC)', Error: 'ERROR', Single: 'SINGLE', Double: 'DOUBLE', Triple: 'TRIPLE' }[m.result] || (m.result || '').toUpperCase();
    tl.setAttribute('stroke-opacity', '0');
    let t0 = null; svg._playing = true; msg.textContent = '';
    const step = now => {
      if (t0 === null) t0 = now;
      const t = Math.min(T, (now - t0) / 1000 / slow);
      // ball: rolls along its line; once fielded it stays in his glove, then is thrown on a low arc
      if (!made || t < tFld) { const sd = ballS(t); mv(ball, sd * ux, sd * uz); ball.setAttribute('r', '3'); }
      else if (t < tRel) { mv(ball, ix, iz); }
      else {
        const w = Math.min(1, (t - tRel) / tFly), arc = Math.sin(Math.PI * w) * Math.min(14, thrD * 0.06);   // drawn lifted mid-flight so it reads as a throw
        mv(ball, ix + (tgt[0] - ix) * w, iz + (tgt[1] - iz) * w, arc); ball.setAttribute('r', (3 + 1.6 * Math.sin(Math.PI * w)).toFixed(2));
        tl.setAttribute('x1', ifPx(iz)); tl.setAttribute('y1', ifPy(ix)); tl.setAttribute('x2', ifPx(tgt[1])); tl.setAttribute('y2', ifPy(tgt[0])); tl.setAttribute('stroke-opacity', '.45');
      }
      // fielder
      let fx, fz;
      if (cv) [fx, fz] = L.cvAt(cv, t);
      else { const r = Math.min(run, Math.max(0, t - L.IF_REACT) * speed), w = run ? r / run : 1; fx = m.sx + (ix - m.sx) * w; fz = m.sz + (iz - m.sz) * w; }
      mv(f, fx, fz); fl.setAttribute('x', ifPx(fz).toFixed(1)); fl.setAttribute('y', (ifPy(fx) - 9).toFixed(1));
      // batter running to first
      if (m.rn) { const [rx, rz] = L.cvAt(m.rn, t); mv(rn, rx, rz); }               // batter-runner tracked from video
      else { const rw = Math.min(1, Math.max(0, t - 0.25) / (tRun1B - 0.25)); mv(rn, 63.64 * rw, 63.64 * rw); }
      clk.textContent = t.toFixed(1) + ' s';
      if (t < T) requestAnimationFrame(step);
      else { svg._playing = false; msg.textContent = label; msg.style.fill = m.conv ? '#2FB36B' : '#E0524A'; }
    };
    requestAnimationFrame(step);
  };

  /* ── Spray chart ─────────────────────────────────────────────────────── */
  // Field drawn from approximate standard dimensions (330 / 375 / 400).
  // AWRE clip for an LMU pitch row (or a PitchUID): {url, n, of, pl} or null
  L.clipFor = r => (r && L.vclipByRow && (L.vclipByRow.get(r.i) || (r.uid && L.vclipByUid.get(r.uid)))) || null;
  L.clipBtn = (c, short) => c ? `<a class="clip-btn" href="${esc(c.url)}" target="_blank" rel="noopener" title="Opens '${esc(c.pl)}' in AWRE: go to clip #${c.n} of ${c.of}">▶ ${short ? '' : 'Clip '}#${c.n}${short ? '' : ` of ${c.of}`}</a>` : '';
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
        const e = pt(150, b.bearing), o0 = pt(0, 0), cl = L.clipFor(b);
        const ln = `<line x1="${o0[0]}" y1="${o0[1]}" x2="${e[0].toFixed(1)}" y2="${e[1].toFixed(1)}" stroke="#ffffff" stroke-width="3.6" stroke-opacity="0.55"/><line x1="${o0[0]}" y1="${o0[1]}" x2="${e[0].toFixed(1)}" y2="${e[1].toFixed(1)}" stroke="${col}" stroke-width="2"/>`;
        // grounder with an AWRE clip: purple ring at the line's end, and the whole line is tappable
        s += cl ? `<a href="${esc(cl.url)}" target="_blank" rel="noopener"><title>AWRE: clip #${cl.n} of ${cl.of} in '${esc(cl.pl)}'</title><line x1="${o0[0]}" y1="${o0[1]}" x2="${e[0].toFixed(1)}" y2="${e[1].toFixed(1)}" stroke="transparent" stroke-width="14"/>${ln}<circle cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="6" fill="${col}" stroke="#a48bff" stroke-width="2.2"/></a>` : ln;
      } else if (isNum(b.dist)) {
        const q = pt(b.dist, b.bearing);
        const lab = opts.label ? `<text x="${q[0].toFixed(1)}" y="${(q[1] - 9).toFixed(1)}" text-anchor="middle" class="sp-lab">${esc(opts.label(b))}</text>` : '';
        const cl = L.clipFor(b), dot = `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="5" fill="${col}" stroke="#ffffff" stroke-width="1.2"/>`;
        // a ball with an AWRE clip: purple ring, tap opens the playlist (clip #N in the tooltip)
        s += cl ? `<a href="${esc(cl.url)}" target="_blank" rel="noopener"><title>AWRE: clip #${cl.n} of ${cl.of} in '${esc(cl.pl)}'</title><circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="9" fill="none" stroke="#a48bff" stroke-width="2"/>${dot}</a>${lab}` : dot + lab;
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
