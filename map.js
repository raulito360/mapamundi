// The map: projects each region, draws it on a canvas, and works out which place was tapped.
const GeoMap = (() => {
  const VIEWS = { // centre of the projection, and points that must fit in view
    africa: {c: [18, 2], fit: [[-26, 15], [-18, 28], [52, 12], [58, -20], [10, 38], [20, -36]]},
    europe: {c: [15, 53], fit: [[-25, 64], [-10, 36], [35, 34], [46, 43], [42, 66], [28, 71.5]]},
    asia: {c: [88, 28], fit: [[26, 40], [35, 29], [44, 11], [146, 44], [141, -9], [95, -8], [70, 55], [120, 54]]},
    namerica: {c: [-95, 40], fit: [[-168, 66], [-54, 48], [-59, 11], [-83, 7], [-120, 73], [-70, 77]]},
    samerica: {c: [-60, -22], fit: [[-82, 6], [-35, -7], [-70, -56], [-72, 13], [-50, -34]]},
    oceania: {c: [165, -15], fit: [[113, -25], [130, -10], [146, -44], [178, -47], [-171, -14], [134, 9], [168, 15]]},
    world: {fit: [[-168, 0], [190, 0], [11, 80], [11, -56]]},
  };
  const HOME = {KI: [173, 1.4]}; // where to put the marker when the largest island is not where people live
  const cv = document.getElementById('map'), ctx = cv.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  // The other maps: Perth, Buenos Aires, and one for each country with states
  const mercator = (lon, lat) => d3.geoMercator().rotate([-lon, 0]).center([0, lat]).scale(50000), equal = (lon, lat, scale) => d3.geoAzimuthalEqualArea().rotate([-lon, -lat]).scale(scale).clipAngle(110);
  const MAPS = { // `flat`: places too small to hit are zoomed into, instead of getting a marker. `aside`: names that don't fit go beside the place. `around`: neighbouring countries to draw
    perth: {data: () => PERTH, p: () => mercator(115.95, -32), flat: true, around: []},
    r: {p: () => mercator(115.95, -32), flat: true, lines: true, around: []}, // the main roads of Perth, over plain suburbs
    b: {data: () => BAIRES, p: () => mercator(-58.45, -34.6), flat: true, around: ['UY'], loose: 'b-san-fernando'}, // mostly river islands, so the map need not start wide enough for all of it,
    a: {p: () => equal(134, -27, 1500), dots: true, own: 'AU'}, // towns and cities, as dots over the states of Australia
    's-us': {data: () => STATE_MAPS['s-us'], p: () => equal(-97, 39, 1500), own: 'US', insets: {'s-us-alaska': {c: [-153, 63.5], s: .36, box: [-575, 190, -262, 385]}, 's-us-hawaii': {c: [-157.3, 20.6], s: .75, box: [-250, 280, -132, 385]}}},
    's-ca': {data: () => STATE_MAPS['s-ca'], p: () => equal(-94, 61, 1500), own: 'CA'},
    's-id': {data: () => STATE_MAPS['s-id'], p: () => equal(118, -2.5, 2500), own: 'ID'},
    's-cl': {data: () => STATE_MAPS['s-cl'], p: () => equal(-71, -37, 1500), own: 'CL', aside: true},
    's-uy': {data: () => STATE_MAPS['s-uy'], p: () => equal(-56, -32.8, 6000), own: 'UY'},
    's-gb': {data: () => STATE_MAPS['s-gb'], p: () => equal(-3.5, 55.5, 6000), own: 'GB', flat: true},
  };
  const mapOf = x => x.startsWith('perth') || x.startsWith('p-') ? 'perth' : /^[abr](-|$)/.test(x) ? x[0] : x.startsWith('s-') ? x.slice(0, 4) : 'world'; // of a region or a place
  const roadLines = r => r.line.map(l => {let x = 0, y = 0; const out = []; for (let i = 0; i < l.length; i += 2) out.push([(x += l[i]) / 1e5, (y += l[i + 1]) / 1e5]); return out});
  const unpack = area => ({type: 'MultiPolygon', coordinates: area.map(p => p.map(l => {let x = 0, y = 0; const out = []; for (let i = 0; i < l.length; i += 2) out.push([(x += l[i]) / 500, (y += l[i + 1]) / 500]); return out}))});
  const abroad = M => [...COUNTRIES.filter(c => M.own ? c.id !== M.own : M.around.includes(c.id)).map(c => ({...shapesOf('world').all[c.id].geo, properties: {name: c.name}, wide: 1})), ...(M.own ? shapesOf('world').lands.map(f => ({...f, wide: 1})) : [])];
  // Geometry of a map, worked out when first needed
  const sets = {};
  function shapesOf(key) {
    if (sets[key]) return sets[key];
    if (key === 'r') {
      const base = shapesOf('perth'), all = {}, name = Object.fromEntries(SUBURBS.map(s => [s.id, s.name]));
      for (const r of ROADS) {const lines = roadLines(r), pts = lines.flat(), m = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]); all[r.id] = {id: r.id, lines, level: r.level, at: m}}
      return sets.r = {all, lands: [...Object.values(base.all).map(s => ({...s.geo, properties: {name: name[s.id]}, main: s.main})), ...base.lands], water: base.water};
    }
    if (key === 'a') {
      const states = AUSTRALIA.map(s => {const geometry = unpack(s.area); return {type: 'Feature', geometry, properties: {name: s.name}, main: {type: 'Polygon', coordinates: geometry.coordinates[0]}, tint: s.tint, zone: s.zone}});
      return sets.a = {all: Object.fromEntries(TOWNS.map(t => [t.id, {id: t.id, at: t.at, level: t.level, pop: t.pop}])), lands: [...states, ...abroad(MAPS.a)]};
    }
    const M = MAPS[key], T = M ? M.data() : WORLD, all = {};
    for (const f of topojson.feature(T, M ? T.objects.places : T.objects.countries).features) {
      const polys = (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(c => ({type: 'Polygon', coordinates: c}));
      const main = polys.reduce((a, b) => d3.geoArea(b) > d3.geoArea(a) ? b : a);
      all[f.id] = {id: f.id, geo: f, polys, main, at: HOME[f.id] || d3.geoCentroid(main)};
    }
    const lands = topojson.feature(T, T.objects.other).features;
    if (M?.own || M?.around.length) lands.unshift(...abroad(M));
    return sets[key] = {all, lands, water: T.objects.water && topojson.feature(T, T.objects.water)};
  }
  const cache = {};
  let S, view = {k: 1, x: 0, y: 0}, home = view, W = 0, H = 0, dpr = 1, col = {}, tags = [], fly = 0, queued = 0, hover = null, cross = false;
  const api = {style: () => ({fill: 'land'}), region: 'world', onTap: null, canHover: () => true, side: 0, ringed: () => true, want: () => null, roadNames: () => false};

  // The roomiest spot inside a shape for its label: scan rows and keep the widest stretch that is also tall enough
  function spot(rings, [[x0, y0], [x1, y1]]) {
    const N = 30, dy = (y1 - y0) / N, rows = [];
    for (let r = 0; r < N; r++) {
      const y = y0 + (r + .5) * dy, xs = [];
      for (const ring of rings) for (let i = 1; i < ring.length; i++) {const a = ring[i - 1], b = ring[i]; if ((a[1] > y) !== (b[1] > y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]))}
      xs.sort((a, b) => a - b); rows.push(xs.flatMap((x, i) => i % 2 || xs[i + 1] === undefined ? [] : [[x, xs[i + 1]]]));
    }
    let best = null; const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, diag = Math.hypot(x1 - x0, y1 - y0);
    rows.forEach((row, r) => {for (const [a, b] of row) {
      const m = (a + b) / 2, has = q => rows[q]?.some(([l, h]) => l <= m && m <= h); let u = 0, d = 0;
      while (has(r - u - 1)) u++; while (has(r + d + 1)) d++;
      const h = (2 * Math.min(u, d) + 1) * dy, y = y0 + (r + .5) * dy, score = Math.min(b - a, h * 3) * (1 - .4 * Math.hypot(m - cx, y - cy) / diag);
      if (!best || score > best.score) best = {score, c: [m, y], lw: b - a, lh: h};
    }});
    return best;
  }
  function project(region) {
    if (cache[region]) return cache[region];
    const key = mapOf(region), M = MAPS[key], v = VIEWS[region], {all, lands, water} = shapesOf(key), flat = !!M?.flat;
    const main = M ? M.p() : region === 'world' ? d3.geoNaturalEarth1().rotate([-11, 0]).scale(400) : equal(...v.c, 1000), insets = Object.entries(M?.insets || {});
    main.translate([0, 0]).precision(flat ? 0 : .3);
    const apart = Object.fromEntries(insets.map(([id, {c, s, box: [x0, y0, x1, y1]}]) => [id, equal(...c, main.scale() * s).translate([(x0 + x1) / 2, (y0 + y1) / 2]).precision(.3)]));
    const P = (g, p = main) => {const q = new Path2D(); d3.geoPath(p, q)(g); return q}, terr = f => {const gp = d3.geoPath(main); const sp = f.main && spot(f.main.coordinates.map(r => r.map(q => main(q))), gp.bounds(f.main)); return {name: f.properties.name, wide: f.wide, tint: f.tint, zone: f.zone, path: P(f), box: gp.bounds(f), ...sp && {c: sp.c, lw: sp.lw, lh: sp.lh}}};
    const road = r => { // `c`, where its name tag points, is the spot on the road nearest its middle
      const lines = r.lines.map(l => l.map(q => main(q))), xy = lines.flat(), xs = xy.map(q => q[0]), ys = xy.map(q => q[1]), box = [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], path = new Path2D();
      for (const l of lines) l.forEach((q, n) => n ? path.lineTo(...q) : path.moveTo(...q));
      const m = [(box[0][0] + box[1][0]) / 2, (box[0][1] + box[1][1]) / 2], off = q => Math.hypot(q[0] - m[0], q[1] - m[1]);
      return {id: r.id, name: r.name, level: r.level, lines, path, box, c: xy.reduce((a, b) => off(b) < off(a) ? b : a), mid: m, w: box[1][0] - box[0][0], h: box[1][1] - box[0][1], lw: 0, lh: 0, parts: []};
    };
    const dot = t => {const c = main(t.at); return {id: t.id, level: t.level, pop: t.pop, c, mid: c, box: [c, c], w: 0, h: 0, lw: 0, lh: 0, parts: []}};
    const items = M?.lines ? Object.values(all).map(road) : M?.dots ? Object.values(all).map(dot) : Object.values(all).map(s => {
      const p = apart[s.id] || main, gp = d3.geoPath(p), c = p(s.at), box = gp.bounds(s.geo), mb = gp.bounds(s.main), sp = !HOME[s.id] && isFinite(mb[0][0]) && spot(s.main.coordinates.map(r => r.map(q => p(q))), mb);
      return {id: s.id, path: P(s.geo, p), box, c: sp ? sp.c : c, lw: sp ? sp.lw : 0, lh: sp ? sp.lh : 0, mid: HOME[s.id] ? c : [(mb[0][0] + mb[1][0]) / 2, (mb[0][1] + mb[1][1]) / 2], w: mb[1][0] - mb[0][0], h: mb[1][1] - mb[0][1],
        parts: s.polys.map(g => gp.bounds(g)).filter(b => isFinite(b[0][0]))};
    }).filter(i => isFinite(i.box[0][0]));
    const land = lands.map(terr).filter(t => isFinite(t.box[0][0])), whole = land.filter(t => t.zone && (t.zone === region || !land.some(o => o.zone === region))); // the state chosen, or all of Australia
    const boxes = insets.map(([, i]) => i.box), pts = M?.dots ? whole.flatMap(t => t.box) : M ? [...items.filter(i => i.id !== M.loose && api.ringed(i.id, region)).flatMap(i => i.box), ...boxes.flatMap(b => [b.slice(0, 2), b.slice(2)])] : v.fit.map(q => main(q));
    const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
    return cache[region] = {region, items, by: Object.fromEntries(items.map(i => [i.id, i])), terr: land,
      grat: M ? null : P(d3.geoGraticule().step([15, 15])()), water: water && P(water), flat, boxes, lines: !!M?.lines, dots: !!M?.dots, aside: !!M?.aside, km: main.scale() / 6371, roads: key === 'perth' && typeof ROADS !== 'undefined' ? ROADS.map(r => road({...r, lines: roadLines(r)})) : [], seam: main.scale() / 6371 * 12, frame: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]};
  }
  const fitBox = ([a, b, c, d], pad) => {const k = Math.min((W - 2 * pad) / (c - a), (H - top - 2 * pad) / (d - b)); return {k, x: W / 2 - k * (a + c) / 2, y: (H + top) / 2 - k * (b + d) / 2}};
  const css = n => {const e = document.createElement('i'); e.style.color = `var(--${n})`; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c};
  let hatch = null;
  function readColors() {
    for (const n of ['sea', 'grat', 'land', 'terr', 'coast', 'p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'bad', 'target', 'ink', 'card', 'good']) col[n] = css(n);
    {const e = document.createElement('i'); e.style.color = 'color-mix(in srgb,var(--terr) 72%,var(--coast))'; document.body.append(e); col.faint = getComputedStyle(e).color; e.remove()}
    for (let i = 0; i < 6; i++) {const e = document.createElement('i'); e.style.color = `color-mix(in srgb,var(--p${i}) 45%,var(--land))`; document.body.append(e); col['t' + i] = getComputedStyle(e).color; e.style.color = `color-mix(in srgb,var(--p${i}) 26%,var(--land))`; col['s' + i] = getComputedStyle(e).color; e.remove()}
    const h = document.createElement('canvas'); h.width = h.height = 12; const g = h.getContext('2d');
    g.fillStyle = col.land; g.fillRect(0, 0, 12, 12); g.strokeStyle = col.bad; g.lineWidth = 4; g.beginPath(); g.moveTo(-3, 9); g.lineTo(9, -3); g.moveTo(3, 15); g.lineTo(15, 3); g.stroke();
    hatch = h; draw();
  }
  const draw = () => {if (!queued) queued = requestAnimationFrame(paint)};
  const small = i => !i.lines && Math.max(i.w, i.h) * view.k < (S.flat ? 5 : S.aside ? 7 : 14); // too small to see or hit: gets a marker
  const ring = () => S.region === 'world' ? Math.min(9, 5 + 2 * Math.log2(Math.max(1, view.k / home.k))) : 9;

  let halo = '', placed = [], top = 0; // top: height of the search bar over the map
  function label(text, x, y, w, h, size) { // returns false if it doesn't fit
    ctx.font = `600 ${size}px Barlow,sans-serif`;
    let lines = [text];
    if (ctx.measureText(text).width > w && text.includes(' ')) {
      const ws = text.split(' '); let best = null;
      for (let i = 1; i < ws.length; i++) {const l = [ws.slice(0, i).join(' '), ws.slice(i).join(' ')], m = Math.max(...l.map(t => ctx.measureText(t).width)); if (!best || m < best.m) best = {l, m}}
      lines = best.l;
    }
    if (Math.max(...lines.map(t => ctx.measureText(t).width)) > w || lines.length * size * .8 > h) return size > 12 ? label(text, x, y, w, h, 12) : false;
    const hw = Math.max(...lines.map(t => ctx.measureText(t).width)) / 2 + 2, hh = lines.length * size * .5;
    if (placed.some(b => Math.abs(b[0] - x) < b[2] + hw && Math.abs(b[1] - y) < b[3] + hh)) return false;
    placed.push([x, y, hw, hh]);
    lines.forEach((t, i) => {const ly = y + (i - (lines.length - 1) / 2) * size * 1.05; if (halo) {ctx.strokeStyle = halo; ctx.lineWidth = 5; ctx.strokeText(t, x, ly)} ctx.fillText(t, x, ly)});
    return true;
  }
  // A road's name, written along the straightest stretch in view that is long enough, near the middle of the map
  function along(i, text, size) {
    ctx.font = `600 ${size}px Barlow,sans-serif`;
    const {k, x, y} = view, gap = 8, w = ctx.measureText(text).width, n = Math.ceil((w + 14) / gap), ok = q => q[0] > 4 && q[0] < W - 4 && q[1] > top + 4 && q[1] < H - 4; let best = null;
    for (const l of i.lines) {
      const dots = []; let left = 0;
      for (let j = 1; j < l.length; j++) {
        const a = [l[j - 1][0] * k + x, l[j - 1][1] * k + y], b = [l[j][0] * k + x, l[j][1] * k + y], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (Math.max(a[0], b[0]) < 0 || Math.min(a[0], b[0]) > W || Math.max(a[1], b[1]) < 0 || Math.min(a[1], b[1]) > H) {dots.push(null); left = 0; continue}
        for (; left < d; left += gap) dots.push([a[0] + (b[0] - a[0]) * left / d, a[1] + (b[1] - a[1]) * left / d]);
        left -= d;
      }
      for (let j = 0; j + n < dots.length; j += 2) {
        const a = dots[j], b = dots[j + n]; if (!a || !b || !ok(a) || !ok(b)) continue;
        const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy); if (len < w + 4) continue;
        let bend = 0; for (let m = j + 1; m < j + n; m++) {const q = dots[m]; bend = q ? Math.max(bend, Math.abs((q[0] - a[0]) * dy - (q[1] - a[1]) * dx) / len) : 99} if (bend > 4) continue;
        const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], score = Math.hypot(c[0] - W / 2, c[1] - (H + top) / 2) + bend * 20; if (best && score >= best.score) continue;
        const spots = [-.45, -.3, -.15, 0, .15, .3, .45].map(f => [c[0] + dx / len * w * f, c[1] + dy / len * w * f, Math.max(size * .6, w * .08), size * .6]);
        if (spots.some(p => placed.some(q => Math.abs(p[0] - q[0]) < p[2] + q[2] && Math.abs(p[1] - q[1]) < p[3] + q[3]))) continue;
        let turn = Math.atan2(dy, dx); if (Math.abs(turn) > Math.PI / 2) turn += Math.PI; best = {score, c, turn, spots};
      }
    }
    if (!best) return;
    placed.push(...best.spots); ctx.save(); ctx.translate(...best.c); ctx.rotate(best.turn); ctx.strokeStyle = halo; ctx.lineWidth = 4; ctx.strokeText(text, 0, .5); ctx.fillText(text, 0, .5); ctx.restore();
  }
  // Towns: a dot sized by population, bigger as the map zooms in
  const radius = i => [6.5, 5, 3.8][i.level - 1] * Math.max(1, Math.min(1.8, (8 * S.km * view.k) ** .25));
  function dots(shown, st, strong, paintOf) {
    const {k, x, y} = view, disc = (i, r, c) => {ctx.beginPath(); ctx.arc(i.c[0] * k + x, i.c[1] * k + y, r, 0, 7); ctx.fillStyle = c; ctx.fill()};
    const fill = s => s.fill === 'hatch' ? col.bad : paintOf(s), top = i => st.get(i).strong ? 2 : strong(i) ? 1 : 0;
    for (const i of [...shown].sort((a, b) => top(a) - top(b))) {const s = st.get(i), r = radius(i) + (s.strong ? 3.5 : strong(i) ? 1.5 : 0); disc(i, r + (s.strong ? 6 : 2.6), '#fff'); disc(i, r + (s.strong ? 2.6 : 1.4), '#12262d'); disc(i, r, fill(s))}
  }
  // Their names: beside the dot, wherever there is room, the largest towns first
  function names(shown, st, seen) {
    const {k, x, y} = view, spots = shown.map(i => [i.c[0] * k + x, i.c[1] * k + y, radius(i) + (st.get(i).strong ? 9 : 1), i.level]); ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.fillStyle = '#12262d';
    shown.forEach((i, n) => {
      const s = st.get(i), text = (s.mark || '') + (s.label || ''), [px, py, r] = spots[n]; if (!text || s.strong && tags.some(t => t.id === i.id)) return;
      const size = i.level === 1 ? 15 : 13; ctx.font = `600 ${size}px Barlow,sans-serif`; const hw = ctx.measureText(text).width / 2 + 1, hh = size * .55, d = r + 3;
      for (const [cx, cy] of [[px + d + hw, py], [px - d - hw, py], [px, py + d + hh], [px, py - d - hh], [px + hw + r * .7, py + d + hh * .6], [px + hw + r * .7, py - d - hh * .6], [px - hw - r * .7, py + d + hh * .6], [px - hw - r * .7, py - d - hh * .6]]) {
        if (cx - hw < 2 && px > 0 || cx + hw > W - 2 && px < W || cy + hh > H - 2 && py < H || cy - hh < top + 2 && py > top) continue;
        if (placed.some(q => Math.abs(q[0] - cx) < q[2] + hw && Math.abs(q[1] - cy) < q[3] + hh)) continue;
        if (spots.some((q, m) => m !== n && (i.level > 1 || q[3] < 2) && Math.abs(q[0] - cx) < q[2] + hw && Math.abs(q[1] - cy) < q[2] + hh)) continue;
        placed.push([cx, cy, hw, hh]); ctx.strokeText(text, cx, cy + .5); ctx.fillText(text, cx, cy + .5); break;
      }
    });
    placed.push(...spots.map(q => [q[0], q[1], q[2], q[2]])); halo = ''; ctx.fillStyle = col.ink; ctx.globalAlpha = .55;
    for (const t of S.terr) if (t.zone && t.c && seen(t.box)) label(t.name, t.c[0] * k + x, t.c[1] * k + y, t.lw * k, t.lh * k * 1.2, 15);
    ctx.globalAlpha = 1;
  }
  // For a long thin country: names in the sea or over the land next door, each with a short line to its place
  function aside(items, st) {
    const {k, x, y} = view, size = 13, hh = size * .6; ctx.font = `600 ${size}px Barlow,sans-serif`;
    for (const i of items.sort((a, b) => a.c[1] - b.c[1])) {
      const s = st.get(i), text = (s.mark || '') + s.label, hw = ctx.measureText(text).width / 2 + 2, py = i.c[1] * k + y, px = i.c[0] * k + x; let done = false;
      for (const dy of [0, -8, 8, -16, 16, -24, 24]) for (const side of [-1, 1]) {
        const edge = (side < 0 ? i.box[0][0] : i.box[1][0]) * k + x, cx = edge + side * (12 + hw), cy = py + dy;
        if (done || cx - hw < 3 || cx + hw > W - 3 || cy - hh < top + 2 || cy + hh > H - 2 || placed.some(q => Math.abs(q[0] - cx) < q[2] + hw && Math.abs(q[1] - cy) < q[3] + hh)) continue;
        placed.push([cx, cy, hw, hh]); done = true;
        ctx.strokeStyle = '#12262d'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(cx - side * hw, cy); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.strokeText(text, cx, cy + .5); ctx.fillStyle = '#12262d'; ctx.fillText(text, cx, cy + .5);
      }
    }
  }
  function paint() {
    queued = 0; if (!S || !W) return;
    const {k, x, y} = view, z = dpr * k;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = col.sea; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(z, 0, 0, z, dpr * x, dpr * y); ctx.lineJoin = 'round';
    if (S.grat) {ctx.strokeStyle = col.grat; ctx.lineWidth = 1 / k; ctx.stroke(S.grat)}
    const seen = b => b[1][0] * k + x > -20 && b[0][0] * k + x < W + 20 && b[1][1] * k + y > -20 && b[0][1] * k + y < H + 20;
    ctx.strokeStyle = col.coast; ctx.lineWidth = 1 / k;
    ctx.fillStyle = col.terr;
    const far = S.terr.filter(t => t.wide && seen(t.box)); // neighbouring countries come from a coarser map: one mass, a little fatter, so no gap shows along the border
    ctx.lineWidth = S.seam + 2 / k; for (const t of far) ctx.stroke(t.path);
    ctx.strokeStyle = col.terr; ctx.lineWidth = S.seam; for (const t of far) {ctx.fill(t.path); ctx.stroke(t.path)}
    ctx.strokeStyle = col.coast; ctx.lineWidth = 1 / k;
    if (S.lines) ctx.strokeStyle = col.faint;
    for (const t of S.terr) if (!t.wide && seen(t.box)) {if (t.zone) ctx.fillStyle = col['s' + t.tint]; ctx.fill(t.path); ctx.stroke(t.path)}
    ctx.strokeStyle = col.coast;
    for (const [a, b, c, d] of S.boxes) {ctx.fillStyle = col.sea; ctx.fillRect(a, b, c - a, d - b); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 / k; ctx.strokeRect(a, b, c - a, d - b); ctx.strokeStyle = col.coast; ctx.lineWidth = 1 / k}
    const pat = ctx.createPattern(hatch, 'repeat'); pat.setTransform(new DOMMatrix().scale(1 / k));
    const paintOf = s => s.fill === 'hatch' ? pat : col[s.fill] || s.fill;
    const vis = S.items.filter(i => seen(i.box)), st = new Map(vis.map(i => [i, api.style(i.id)]));
    if (!S.lines && !S.dots) for (const i of vis) {ctx.fillStyle = paintOf(st.get(i)); ctx.fill(i.path); ctx.stroke(i.path)}
    const strong = i => (i.id === hover && api.canHover()) || st.get(i).strong;
    if (S.water) {ctx.fillStyle = col.sea; ctx.fill(S.water)}
    const metres = 108 / k, grow = Math.max(.75, Math.min(2.6, (150 / metres) ** .35)), wide = (i, by) => by[i.level - 1] * grow, line = (i, c, w) => {ctx.strokeStyle = c; ctx.lineWidth = w / k; ctx.stroke(i.path)};
    ctx.lineCap = 'round';
    const roads = S.roads.filter(i => seen(i.box) && (i.level < 3 || metres < 150)).sort((a, b) => b.level - a.level);
    const thin = Math.max(.45, Math.min(2.2, (100 / metres) ** .6)), white = i => [3.2, 2.4, 1.8][i.level - 1] * thin; // over the suburbs: hairlines from afar
    for (const i of roads) line(i, '#12262d', white(i) + Math.min(1.6, 1.8 * thin));
    for (const i of roads) line(i, '#fff', white(i));
    if (S.lines) {
      const w = i => wide(i, [5, 4, 3]), order = [...vis].sort((a, b) => b.level - a.level), on = order.filter(i => st.get(i).fill !== 'terr');
      for (const i of order) if (st.get(i).fill === 'terr') line(i, col.faint, w(i) * .6);
      for (const i of on) line(i, '#12262d', w(i) + 2);
      for (const i of on) line(i, paintOf(st.get(i)), w(i));
      for (const i of on) if (strong(i)) {const s = st.get(i).strong; line(i, '#12262d', w(i) + (s ? 9 : 4)); if (s) line(i, '#fff', w(i) + 6); line(i, paintOf(st.get(i)), w(i) + (s ? 2 : 0))}
    }
    ctx.lineCap = 'butt'; ctx.lineWidth = 1 / k;
    if (!S.lines && !S.dots) for (const i of vis) if (strong(i)) {
      if (st.get(i).strong) {ctx.strokeStyle = '#fff'; ctx.lineWidth = 6 / k; ctx.stroke(i.path)}
      ctx.strokeStyle = '#12262d'; ctx.lineWidth = 2.4 / k; ctx.stroke(i.path);
      if (S.aside) {ctx.fillStyle = paintOf(st.get(i)); ctx.fill(i.path); if (S.water) {ctx.fillStyle = col.sea; ctx.fill(S.water)}} // so the outline doesn't bury a coast full of islands
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const shown = S.dots ? vis.filter(i => st.get(i).fill !== 'terr' || strong(i)).sort((a, b) => a.pop - b.pop) : [];
    if (S.dots) dots(shown, st, strong, paintOf); else for (const i of vis) {
      const s = st.get(i), px = i.c[0] * k + x, py = i.c[1] * k + y;
      if (small(i) && (s.strong || (!S.flat && api.ringed(i.id)))) {
        ctx.beginPath(); ctx.arc(px, py, s.strong ? ring() + 4 : ring(), 0, 7);
        ctx.fillStyle = s.fill === 'hatch' ? col.bad : col[s.fill]; ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = s.strong ? 7 : 4; ctx.stroke();
        ctx.strokeStyle = '#12262d'; ctx.lineWidth = s.strong ? 3 : strong(i) ? 2.6 : 1.6; ctx.stroke();
      }
    }
    placed = []; const later = [];
    if (S.lines) {
      halo = '#fff'; ctx.fillStyle = '#12262d';
      for (const i of [...vis].sort((a, b) => a.level - b.level || b.w + b.h - a.w - a.h)) {const s = st.get(i); if (s.label || s.mark) along(i, (s.mark || '') + (s.label || ''), 13)}
      halo = ''; ctx.fillStyle = col.ink; ctx.globalAlpha = .62;
      for (const t of S.terr) if (t.c && seen(t.box)) label(t.name, t.c[0] * k + x, t.c[1] * k + y, t.lw * k, t.lh * k * 1.2, 12);
      ctx.globalAlpha = 1;
    } else if (S.dots) names(shown.reverse(), st, seen); else for (const i of [...vis].sort((a, b) => b.lw * b.lh - a.lw * a.lh)) {
      const s = st.get(i), at = [i.c[0] * k + x, i.c[1] * k + y, i.lw * k * 1.08, i.lh * k * 1.4]; if (!(s.label || s.mark) || small(i)) continue;
      halo = s.fill === 'hatch' ? col.land : ''; ctx.fillStyle = s.fill === 'land' || halo ? col.ink : '#12262d';
      if (S.aside && s.label) {if (at[2] < 90 || !label((s.mark || '') + s.label, ...at, 14)) later.push(i); continue}
      if (!(s.label && label((s.mark || '') + s.label, ...at, 14)) && s.mark) label(s.mark.trim(), ...at, 14);
    }
    if (later.length) aside(later, st);
    if (roads.length && metres < 60 && api.roadNames()) {halo = '#fff'; ctx.fillStyle = '#12262d'; for (const i of roads.reverse()) along(i, i.name, 12)}
    for (const t of tags) {
      const c = t.id ? S.by[t.id]?.c : t.p; if (!c) continue;
      ctx.font = '700 15px Barlow,sans-serif';
      const w = ctx.measureText(t.text).width + 20, px = c[0] * k + x, high = c[1] * k + y > 56, py = c[1] * k + y + (S.dots && t.id ? (high ? -1 : 1) * (radius(S.by[t.id]) + 6) : 0);
      if (px < -40 || px > W + 40 || py < -40 || py > H + 60) continue;
      const bx = Math.max(6, Math.min(W - w - 6, px - w / 2)), up = high, by = up ? py - 44 : py + 14;
      ctx.fillStyle = t.bad ? col.bad : col.ink;
      ctx.beginPath(); ctx.roundRect(bx, by, w, 30, 6); ctx.fill();
      ctx.beginPath(); if (up) {ctx.moveTo(px - 7, by + 29); ctx.lineTo(px + 7, by + 29); ctx.lineTo(px, py - 4)} else {ctx.moveTo(px - 7, by + 1); ctx.lineTo(px + 7, by + 1); ctx.lineTo(px, py + 4)} ctx.fill();
      ctx.fillStyle = col.card; ctx.fillText(t.text, bx + w / 2, by + 15.5);
    }
    if (cross) {ctx.strokeStyle = col.target; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(W / 2 - 14, H / 2); ctx.lineTo(W / 2 + 14, H / 2); ctx.moveTo(W / 2, H / 2 - 14); ctx.lineTo(W / 2, H / 2 + 14); ctx.stroke()}
  }

  const clamp = v => {
    const k = Math.max(home.k * .7, Math.min(home.k * 60, v.k)), [a, b, c, d] = S.frame;
    const f = k / v.k, x = W / 2 - (W / 2 - v.x) * f, y = H / 2 - (H / 2 - v.y) * f;
    return {k, x: Math.min(W / 2 - a * k, Math.max(W / 2 - c * k, x)), y: Math.min(H / 2 - b * k, Math.max(H / 2 - d * k, y))};
  };
  const set = v => {view = clamp(v); draw()};
  function go(to, ms = 550) {
    cancelAnimationFrame(fly); to = clamp(to);
    if (calm.matches || !ms) {view = to; draw(); return}
    const from = view, t0 = performance.now(), ca = [(W / 2 - from.x) / from.k, (H / 2 - from.y) / from.k], cb = [(W / 2 - to.x) / to.k, (H / 2 - to.y) / to.k];
    const step = t => {
      const u = Math.min(1, Math.max(0, (t - t0) / ms)), e = u < .5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2, k = from.k * (to.k / from.k) ** e;
      const s = Math.abs(to.k - from.k) < 1e-6 * from.k ? e : (1 / from.k - 1 / k) / (1 / from.k - 1 / to.k);
      const cx = ca[0] + (cb[0] - ca[0]) * s, cy = ca[1] + (cb[1] - ca[1]) * s;
      view = {k, x: W / 2 - cx * k, y: H / 2 - cy * k}; paint();
      if (u < 1) fly = requestAnimationFrame(step); else view = to;
    };
    fly = requestAnimationFrame(step);
  }
  const zoomAt = (f, px = W / 2, py = H / 2, ms = 0) => {const k = Math.max(home.k * .7, Math.min(home.k * 60, view.k * f)), g = k / view.k, v = {k, x: px - (px - view.x) * g, y: py - (py - view.y) * g}; ms ? go(v, ms) : set(v)};

  // What is at a screen point: {id}, {name} for a territory, {crowd: zoom} where it is too tight to tell, or null for open sea.
  // `want` is the country a quiz asks for. Fingers are blunt, so a near miss on a tiny one still counts.
  function pickRoad(px, py, touch, want) {
    const {k, x, y} = view, mx = (px - x) / k, my = (py - y) / k, reach = (touch ? 22 : 12) / k;
    const far = i => {
      if (mx < i.box[0][0] - reach || mx > i.box[1][0] + reach || my < i.box[0][1] - reach || my > i.box[1][1] + reach) return 1e9;
      let d = 1e9; for (const l of i.lines) for (let j = 1; j < l.length; j++) {const [ax, ay] = l[j - 1], dx = l[j][0] - ax, dy = l[j][1] - ay, t = Math.max(0, Math.min(1, ((mx - ax) * dx + (my - ay) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(ax + t * dx - mx, ay + t * dy - my))}
      return d * k;
    };
    const near = S.items.filter(i => api.ringed(i.id)).map(i => ({id: i.id, d: far(i)})).filter(n => n.d < reach * k).sort((a, b) => a.d - b.d);
    if (near.length) {
      const close = near.filter(n => n.d - near[0].d < (touch ? 9 : 4)), wanted = close.find(n => n.id === want), meet = close.every(n => n.d < 4) && k > home.k * 3; // `meet`: a crossing, which zooming in won't pull apart
      if (near[0].id === want || close.length < 2) return {id: near[0].id};
      return !meet && k < home.k * 25 ? {crowd: 2.6} : {id: (wanted || near[0]).id};
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const land = !want && S.terr.find(t => mx >= t.box[0][0] && mx <= t.box[1][0] && my >= t.box[0][1] && my <= t.box[1][1] && ctx.isPointInPath(t.path, mx, my));
    return land ? {name: land.name} : null;
  }
  function pickDot(px, py, touch, want) {
    const {k, x, y} = view, mx = (px - x) / k, my = (py - y) / k;
    const near = S.items.filter(i => api.ringed(i.id)).map(i => ({id: i.id, d: Math.hypot(i.c[0] * k + x - px, i.c[1] * k + y - py)})).filter(n => n.d < (touch ? 24 : 14)).sort((a, b) => a.d - b.d);
    if (near.length) {
      const close = near.slice(1).filter(n => n.d - near[0].d < (touch ? 9 : 4)), [a, ...o] = [near[0], ...close].map(n => S.by[n.id].c);
      if (near[0].id === want || !close.length || k > home.k * 40) return {id: near[0].id};
      return {crowd: Math.max(2, Math.min(10, (touch ? 34 : 22) / (k * Math.min(...o.map(c => Math.hypot(c[0] - a[0], c[1] - a[1]))) || 1)))}; // zoom in far enough to tell them apart
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const land = !want && S.terr.find(t => mx >= t.box[0][0] && mx <= t.box[1][0] && my >= t.box[0][1] && my <= t.box[1][1] && ctx.isPointInPath(t.path, mx, my));
    return land ? {name: land.name} : null;
  }
  function pick(px, py, touch, want) {
    if (S.lines) return pickRoad(px, py, touch, want);
    if (S.dots) return pickDot(px, py, touch, want);
    const {k, x, y} = view, mx = (px - x) / k, my = (py - y) / k, deep = view.k > home.k * 25;
    const inside = i => mx >= i.box[0][0] && mx <= i.box[1][0] && my >= i.box[0][1] && my <= i.box[1][1];
    const gap = b => Math.hypot(Math.max(b[0][0] - mx, 0, mx - b[1][0]), Math.max(b[0][1] - my, 0, my - b[1][1])) * k;
    const size = b => Math.max(b[1][0] - b[0][0], b[1][1] - b[0][1]) * k;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const over = S.items.find(i => inside(i) && ctx.isPointInPath(i.path, mx, my));
    if (S.flat && over) {const s = Math.min(over.w, over.h) * k; if (s < (touch ? 22 : 9) && !deep) return {crowd: Math.max(2, Math.min(8, 48 / s))}}
    if (over && (over.id === want || S.flat)) return {id: over.id};
    const away = i => Math.hypot(i.c[0] * k + x - px, i.c[1] * k + y - py), mine = over && !small(over) ? away(over) : 1e9; // the nearer centre wins
    const reach = over && !small(over) ? (touch ? (want ? 20 : 14) : want ? 12 : 9) : touch ? 24 : 14;
    const near = S.items.filter(i => !S.flat && small(i) && api.ringed(i.id)).map(i => ({i, d: away(i)})).filter(m => m.d < reach && (m.d < mine || m.i.id === want)).sort((a, b) => a.d - b.d);
    const tight = i => Math.max(i.w, i.h) * k < 34, w = want && S.by[want]; // `w`: small, but perhaps big enough to have no marker
    const beside = touch && !deep && w && tight(w) && w.parts.some(b => gap(b) < 8);
    if (near.length) {
      if (near[0].i.id !== want && beside) return {crowd: 2.4};
      if (near[0].i.id !== want && near[1] && near[1].d - near[0].d < (touch ? 8 : 4) && !deep) return {crowd: 3.2};
      return {id: near[0].i.id};
    }
    if (w && Math.max(w.w, w.h) * k < 40 && w.parts.some(b => gap(b) < (touch ? 8 : 4)) && !(over && Math.max(over.w, over.h) < 1.5 * Math.max(w.w, w.h))) return {id: want};
    if (over && beside) return {crowd: 2.4};
    if (over && touch && !deep && tight(over) && S.items.some(i => i !== over && tight(i) && api.ringed(i.id) && i.parts.some(b => gap(b) < 3))) return {crowd: 2.4};
    if (over) return {id: over.id};
    const terr = !S.boxes.some(([a, b, c, d]) => mx > a && mx < c && my > b && my < d) && S.terr.find(t => inside(t) && ctx.isPointInPath(t.path, mx, my));
    let best = null, bd = touch ? 16 : 9;
    if (!S.flat) for (const i of S.items) for (const b of i.parts) {if (size(b) > 40) continue; const d = gap(b); if (d < bd) {bd = d; best = i}}
    return terr ? {name: terr.name} : best ? {id: best.id} : null;
  }
  function tap(px, py, touch) {
    const h = pick(px, py, touch, api.want());
    if (h?.crowd) {goal = null; zoomAt(h.crowd, px, py, 350); api.onCrowd?.(); return}
    api.onTap?.(h, [(px - view.x) / view.k, (py - view.y) / view.k]);
  }

  // Pointer, wheel and keys
  const pts = new Map(); let start = null, moved = false;
  const xy = e => {const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]};
  cv.addEventListener('pointerdown', e => {cancelAnimationFrame(fly); cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, xy(e)); if (pts.size === 1) {start = xy(e); moved = false} else moved = true});
  cv.addEventListener('pointermove', e => {
    const p = xy(e), o = pts.get(e.pointerId);
    if (!o) {if (e.pointerType === 'mouse') {const h = api.canHover() ? pick(...p) : null, id = h?.id || null; cv.classList.toggle('hit', !!id); if (id !== hover) {hover = id; draw()}} return}
    if (pts.size === 1) {
      if (!moved && Math.hypot(p[0] - start[0], p[1] - start[1]) < (e.pointerType === 'mouse' ? 4 : 9)) return;
      moved = true; cv.classList.add('drag'); set({k: view.k, x: view.x + p[0] - o[0], y: view.y + p[1] - o[1]}); pts.set(e.pointerId, p);
    } else {
      const q = [...pts].find(([i]) => i !== e.pointerId)[1], f = Math.hypot(p[0] - q[0], p[1] - q[1]) / Math.max(1, Math.hypot(o[0] - q[0], o[1] - q[1]));
      const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], n = [(o[0] + q[0]) / 2, (o[1] + q[1]) / 2];
      pts.set(e.pointerId, p); set({k: view.k, x: view.x + m[0] - n[0], y: view.y + m[1] - n[1]}); zoomAt(f, ...m);
    }
  });
  const up = e => {if (!pts.delete(e.pointerId)) return; cv.classList.remove('drag'); if (!pts.size && !moved && e.type === 'pointerup') tap(...xy(e), e.pointerType !== 'mouse')};
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => {if (hover) {hover = null; draw()}});
  cv.addEventListener('wheel', e => {e.preventDefault(); cancelAnimationFrame(fly); zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 20 : 1) * (e.ctrlKey ? .01 : .0018)), ...xy(e))}, {passive: false});
  cv.addEventListener('keydown', e => {
    const mv = {ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60]}[e.key];
    if (mv) set({k: view.k, x: view.x + mv[0], y: view.y + mv[1]});
    else if (e.key === '+' || e.key === '=') zoomAt(1.5); else if (e.key === '-') zoomAt(1 / 1.5);
    else if (e.key === 'Enter' && cross) {e.stopPropagation(); tap(W / 2, H / 2)} else return;
    cross = true; e.preventDefault(); draw();
  });
  cv.addEventListener('focus', () => {if (cv.matches(':focus-visible') && !pts.size) {cross = true; draw()}});
  for (const n of ['blur', 'pointerdown']) cv.addEventListener(n, () => {cross = false; draw()});

  const resize = new ResizeObserver(() => {
    const r = cv.getBoundingClientRect(); if (!r.width || !r.height) return;
    const was = W && {k: view.k / home.k, c: [(W / 2 - view.x) / view.k, (H / 2 - view.y) / view.k]};
    W = r.width; H = r.height; dpr = Math.min(3, devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    if (!S) return;
    cancelAnimationFrame(fly); home = fitBox(S.frame, 14);
    if (goal) goal(0); else if (was && Math.abs(was.k - 1) > .02) {const k = home.k * was.k; view = clamp({k, x: W / 2 - was.c[0] * k, y: H / 2 - was.c[1] * k})} else view = home;
    paint();
  });
  let goal = null; // goes back to what was last zoomed to, so a resize keeps it in view
  function focusOn(id, room = 5, ms = 650) {
    const i = S.by[id]; if (!i) return; goal = t => focusOn(id, room, t);
    const others = S.items.filter(o => o !== i).map(o => Math.hypot(o.c[0] - i.mid[0], o.c[1] - i.mid[1])).sort((a, b) => a - b);
    const r = S.dots ? Math.max(room * 80 * S.km, others[2] * 1.15) : Math.max(Math.max(i.w, i.h) * room / (S.lines ? 4 : 2), others[2] * 1.15), k = Math.max(home.k, Math.min(home.k * 14, Math.min(W, H) / (2 * r)));
    if (k < home.k * 1.05 && !api.side) return go(home, ms);
    go({k, x: (W - api.side) / 2 - i.mid[0] * k, y: H / 2 - i.mid[1] * k}, ms);
  }
  function fitTo(ids, ms = 650) { // several places at once
    const own = S.dots ? 60 * S.km : 0, b = ids.map(id => S.by[id]).filter(Boolean).map(i => [i.mid[0] - i.w / 2 - own, i.mid[1] - i.h / 2 - own, i.mid[0] + i.w / 2 + own, i.mid[1] + i.h / 2 + own]);
    if (!b.length) return; goal = t => fitTo(ids, t);
    const f = [0, 1, 2, 3].map(n => Math[n < 2 ? 'min' : 'max'](...b.map(q => q[n]))), to = fitBox(f, Math.min(W, H) * .12), k = Math.min(to.k, home.k * 14);
    go(k < home.k * 1.1 ? home : {k, x: W / 2 - k * (f[0] + f[2]) / 2, y: (H + top) / 2 - k * (f[1] + f[3]) / 2}, ms);
  }
  new MutationObserver(readColors).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', readColors);
  document.fonts?.ready.then(draw); document.fonts?.load('600 14px Barlow').then(draw, () => {});
  cv.addEventListener('pointerdown', () => goal = null); cv.addEventListener('wheel', () => goal = null, {passive: true});

  return Object.assign(api, {
    init() {readColors(); resize.observe(cv)},
    show(region) {api.region = region; S = project(region); goal = null; tags = []; hover = null; if (W) {home = fitBox(S.frame, 14); view = home; paint()}},
    room(t) {if (t === top) return; top = t; if (S && W) {goal = null; home = fitBox(S.frame, 14); view = home; draw()}},
    fit: (ms) => {goal = null; go(home, ms)}, focus: focusOn, fitTo, draw,
    tags: t => {tags = t; draw()},
    screen: id => {const i = S.by[id]; return i && [i.c[0] * view.k + view.x, i.c[1] * view.k + view.y]},
    visible: id => {const p = api.screen(id); return p && p[0] > 10 && p[0] < W - 10 && p[1] > 10 && p[1] < H - 10},
    dist: (a, b) => {const {all} = shapesOf(mapOf(a)); return d3.geoDistance(all[a].at, all[b].at)}, pick, wide: () => view.k < home.k * 2,
  });
})();
