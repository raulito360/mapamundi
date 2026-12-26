// Lessons, quizzes, spaced repetition and saving.
{
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const C = Object.fromEntries(COUNTRIES.map((c, i) => [c.id, Object.assign(c, {i})])); // countries, and suburbs with ids like "p-subiaco"
for (const s of SUBURBS) C[s.id] = Object.assign(s, {sub: s.council.join(' and '), note: '', also: [], full: s.name});
const REGIONS = [['world', 'The whole world'], ['africa', 'Africa'], ['asia', 'Asia'], ['europe', 'Europe'], ['namerica', 'North & Central America'], ['samerica', 'South America'], ['oceania', 'Oceania']];
const AREAS = [['perth', 'All of Perth'], ['perth-city', 'City, South Perth & Vic Park'], ['perth-west', 'Western suburbs'], ['perth-stirling', 'Stirling, Bayswater & Bassendean'], ['perth-joondalup', 'Joondalup'], ['perth-wanneroo', 'Wanneroo'], ['perth-swan', 'Swan'], ['perth-hills', 'Kalamunda & Mundaring'], ['perth-canning', 'Belmont, Canning & Gosnells'], ['perth-armadale', 'Armadale & Serpentine'], ['perth-fremantle', 'Fremantle & Melville'], ['perth-cockburn', 'Cockburn'], ['perth-rockingham', 'Rockingham & Kwinana']];
const RNAME = Object.fromEntries([...REGIONS, ...AREAS]);
const SUBJ = {c: 'Countries', k: 'Capitals', f: 'Flags', p: 'Perth'}, ANS = {map: 'Tap the map', choice: 'Multiple choice', type: 'Type it'}, FANS = {name: 'Name the flag', choice: 'Pick the flag', map: 'Find on map', type: 'Type it'}, LEN = {10: '10', 20: '20', all: 'All', t60: '60 s'};
const ICON = {
  c: '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M2 5l9-3 10 3 9-3v17l-9 3-10-3-9 3z" fill="#1f75c8" stroke="#12262d" stroke-width="1.5"/><path d="M6 8l6-2 5 3-2 5-4 1-1 4-4-6z" fill="#fff"/><path d="M20 9l6-2 1 7-5 3-3-4z" fill="#f58fa8"/></svg>',
  k: '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M16 1.5l3.1 6.9 7.4.8-5.500 5 1.500 7.300L16 17.800 9.500 21.500 11 14.200 5.500 9.200l7.400-.8z" fill="#d5202c" stroke="#12262d" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  f: '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M7 3q5-2 10 0t10 0v12q-5 2-10 0t-10 0z" fill="#fff" stroke="#12262d" stroke-width="1.5"/><path d="M7 7q5-2 10 0t10 0v4q-5 2-10 0t-10 0z" fill="#d5202c"/><path d="M7 2v21" stroke="currentColor" stroke-width="2.500" stroke-linecap="round"/></svg>',
  p: '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M1 19.500h30" stroke="#1f75c8" stroke-width="3" stroke-linecap="round"/><path d="M9.500 5.500c-.6-1.400-2.800-1.300-3 .3-.2 1.300 1.500 1.700 2.200 3 .9 1.800-1.700 3.700-1.500 6.200.2 2.700 2.500 4 6 4h8c4 0 6.300-2.800 7.300-8.500-2.500 1.300-4 1.200-6 .7-4-1-8-.6-10.300 1.800 1.200-2.700-.9-4.700-2.700-7.500z" fill="#12262d" stroke="#fff" stroke-width=".8"/><path d="M6.700 4.500L2.800 6.600l3.900.7z" fill="#d5202c"/></svg>'};
const TINY = 1200; // km²
const TWIN = {ID: 'MC', MC: 'ID', RO: 'TD', TD: 'RO'}; // flags of the same design
const WAIT = [0, 1, 3, 7, 16, 35]; // days until a country in each box comes back
const LS = 'mapamundi.progress', LP = 'mapamundi.prefs';

// ---- saved state. cards: "FR_c": [box, due day, last answered (seconds)]
const blank = () => ({cards: {}, best: {}, day: 0, run: 0, reset: 0});
let S = blank(), P = {region: 'africa', area: 'perth-city', subj: 'c', ans: 'map', ansF: 'name', wall: true, len: '10', tiny: true, names: true}, R = null, open = null, sync = 'local';
const load = (k, into) => {try {const x = JSON.parse(localStorage.getItem(k) || 'null'); if (x && typeof x === 'object') Object.assign(into, x)} catch {}};
load(LS, S); load(LP, P);
const put = (k, v) => {try {localStorage.setItem(k, JSON.stringify(v))} catch {}};
const today = () => {const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5)};
const now = () => Math.floor(Date.now() / 1000);
let doc = null, ready = false, timer = 0;
function save() {put(LS, S); if (ready) {clearTimeout(timer); timer = setTimeout(push, 2500)}}
async function push() {clearTimeout(timer); timer = 0; try {await doc.set({data: JSON.stringify(S)}); sync = 'account'} catch {sync = 'local'}}
addEventListener('visibilitychange', () => {if (document.hidden && timer) push()});
function merge(o) { // keeps the newest answer for every card; returns true if this device had something newer
  let mine = false;
  if ((o.reset || 0) > S.reset) {S.reset = o.reset; S.best = {}; S.day = S.run = 0} else if (S.reset > (o.reset || 0)) {mine = true; o = {...blank(), cards: o.cards}}
  for (const k in o.cards) if (Array.isArray(o.cards[k]) && (!S.cards[k] || o.cards[k][2] > S.cards[k][2])) S.cards[k] = o.cards[k];
  for (const k in S.cards) {if (S.cards[k][2] <= S.reset) delete S.cards[k]; else if (!o.cards?.[k] || S.cards[k][2] > o.cards[k][2]) mine = true}
  for (const k in o.best) if (!S.best[k] || better(o.best[k], S.best[k])) S.best[k] = o.best[k];
  for (const k in S.best) if (!o.best?.[k] || better(S.best[k], o.best[k])) mine = true;
  if ((o.day || 0) > S.day || (o.day === S.day && o.run > S.run)) {S.day = o.day; S.run = o.run} else if (S.day > (o.day || 0)) mine = true;
  return mine;
}
const better = (a, b) => a[0] > b[0] || (a[0] === b[0] && a[1] < b[1]);
async function connect() {
  if (!window.claude?.use) return;
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); if (!db || !user) return;
    const uid = await user.id(); if (!uid) return;
    doc = db.doc(`data/users/${uid}/mapamundi`);
    doc.onSnapshot(s => {
      if (s.metadata?.fromCache) return;
      let o = {}; try {o = s.exists ? JSON.parse(s.data().data) : {}} catch {}
      const mine = merge(o); ready = true; sync = 'account'; put(LS, S);
      if (mine) save();
      if (!R) home(); streak();
    }, () => {ready = false; sync = 'local'});
  } catch {}
}

// ---- learning
const key = (id, s) => id + '_' + s, box = (id, s) => S.cards[key(id, s)]?.[0] || 0;
const zone = () => P.subj === 'p' ? P.area : P.region; // the chosen continent or part of Perth
const isIn = (id, r) => r === 'world' || r === 'perth' || C[id].region === r;
const placesOf = r => r.startsWith('perth') ? SUBURBS : COUNTRIES;
const inRegion = (r = zone()) => placesOf(r).filter(c => isIn(c.id, r) && (P.tiny || c.area >= TINY || c.post !== undefined)).map(c => c.id);
const known = (r, s) => inRegion(r).filter(id => box(id, s) >= 3).length;
const due = () => inRegion().filter(id => {const c = S.cards[key(id, P.subj)]; return c && c[1] <= today()});
const fresh = () => inRegion().filter(id => !box(id, P.subj));
function grade(id, s, ok, how, ans) {
  const t = today(), c = S.cards[key(id, s)] || [0, 0, 0]; let [b, d] = c;
  if (how === 'learn') {b = Math.max(b, 1); d = t + (ok ? 1 : 0)}
  else if (!ok) {b = Math.max(1, b - 2); d = t}
  else if (!b) {b = ans === 'choice' || ans === 'name' ? 2 : 3; d = t + WAIT[b]}
  else if (d <= t) {b = Math.min(5, b + 1); d = t + WAIT[b]}
  S.cards[key(id, s)] = [b, d, now()];
  if (S.day !== t) {S.run = S.day === t - 1 ? S.run + 1 : 1; S.day = t}
  save(); streak();
}
const streak = () => {const t = today(), n = S.day >= t - 1 ? S.run : 0; $('#streak').textContent = n ? `${n}-day streak` : ''};
const mix = a => {a = [...a]; for (let i = a.length - 1; i > 0; i--) {const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]} return a};
const ansNow = () => P.subj === 'f' ? P.ansF : P.ans;
const count = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const flag = (id, w) => `<span class="flag" style="--w:${w}px;background-position:${C[id].i % 14 / 13 * 100}% ${Math.floor(C[id].i / 14) / 14 * 100}%"></span>`;
const near = (id, pool) => pool.filter(x => x !== id).sort((a, b) => GeoMap.dist(id, a) - GeoMap.dist(id, b));

// ---- home
function home() {
  R = null; clearInterval(clock); clearTimeout(advance); document.body.dataset.screen = 'home'; delete document.body.dataset.ans;
  $('#tools').hidden = false; $('#names').setAttribute('aria-pressed', P.names); say('');
  const z = zone(), perth = P.subj === 'p', all = inRegion(), k = known(z, P.subj), d = due().length, f = fresh().length;
  const seg = (name, o) => `<div class="seg">${Object.entries(o).map(([v, t]) => `<button type="button" data-set="${name}" data-v="${v}" aria-pressed="${P[name] === v}">${t}</button>`).join('')}</div>`;
  const best = S.best[bestKey()], what = {c: ['country', 'countries'], k: ['capital', 'capitals'], f: ['flag', 'flags'], p: ['suburb', 'suburbs']}[P.subj];
  const top = $('#panel').scrollTop;
  $('#panel').innerHTML = `
  <div class="modes" role="group" aria-label="What to learn">${Object.entries(SUBJ).map(([v, t]) => `<button type="button" data-set="subj" data-v="${v}" aria-pressed="${P.subj === v}">${ICON[v]}${t}</button>`).join('')}</div>
  <div><h1>${{c: '', k: 'Capitals of ', f: 'Flags of ', p: ''}[P.subj]}${esc(P.subj === 'c' || perth ? RNAME[z] : RNAME[z].replace(/^The /, 'the '))}</h1><p>${k ? `You know ${k} of ${all.length} ${what[1]}.` : `${count(all.length, ...what)} to learn.`}</p></div>
  <div class="pair"><button type="button" data-do="learn" ${f ? '' : 'disabled'}>${f ? `Learn ${Math.min(5, f)} new` : 'All learned'}<small>${f ? `${f} not seen yet` : 'Nothing new here'}</small></button>
  <button type="button" data-do="review" ${d ? '' : 'disabled'}>Review ${d || ''}<small>${d ? 'due today' : 'Nothing due'}</small></button></div>
  <fieldset><legend>${perth ? 'Part of Perth' : 'Continent'}</legend><div id="regions">${(perth ? AREAS : REGIONS).map(([r, n]) => {const t = inRegion(r).length, m = known(r, P.subj);
    return `<button type="button" data-set="region" data-v="${r}" aria-pressed="${z === r}"><span>${esc(n)}<small>${m}/${t}</small></span><span class="bar"><i style="width:${m / t * 100}%"></i></span></button>`}).join('')}</div></fieldset>
  <fieldset><legend>Answer by</legend>${P.subj === 'f' ? seg('ansF', FANS) : seg('ans', ANS)}</fieldset>
  <fieldset><legend>Quiz length</legend>${seg('len', LEN)}
  ${perth ? '' : `<label class="check"><input type="checkbox" id="tiny" ${P.tiny ? 'checked' : ''}>Include tiny countries (under 1,200 km²)</label>`}</fieldset>
  <div><button type="button" class="go" data-do="quiz">Start quiz</button>${best ? `<p style="margin-top:8px">Your best: ${P.len === 't60' ? `${best[0]} in 60 seconds` : `${best[0]}% first try in ${time(best[1])}`}</p>` : ''}</div>
  <details><summary>About and progress</summary>
  <p>✓ marks what you know: you got it right on several days. Correct answers come back after 1, 3, 7, 16 and 35 days, and misses come back the same day. In a quiz, places turn white once you get them right.</p>
  <p>${perth ? 'The set is the 350 suburbs and localities of the 30 councils in metropolitan Perth. A few places with almost no addresses, such as national parks, are left out. Most of the suburb facts come from Wikipedia. Boundaries are from Geoscape Administrative Boundaries, November 2026 (CC BY 4.0). Water is from Overture Maps and OpenStreetMap contributors (ODbL).'
    : 'The set is the 193 UN members plus Vatican City, Palestine, Kosovo and Taiwan. Borders are from Natural Earth, capitals, areas, languages and neighbours from the mledoze/countries dataset (ODbL), flags from flag-icons.'}</p>
  <p>${sync === 'account' ? 'Progress is saved to your account.' : 'Progress is saved in this browser.'}</p>
  <button type="button" data-do="erase">Erase my progress</button></details>
  <button type="button" id="install" data-do="install" hidden>Install as an app</button>`;
  $('#search').placeholder = perth ? 'Find a suburb' : 'Find a country'; $('#search').ariaLabel = $('#search').placeholder; offerApp();
  $('#panel').scrollTop = top;
  GeoMap.room(innerWidth > 760 ? 64 : 58);
  if (GeoMap.region !== z || !home.shown) {GeoMap.show(z); home.shown = true}
  GeoMap.tags([]); wall(); card(open);
}
const bestKey = () => [zone(), P.subj, ansNow(), P.len, P.tiny ? 1 : 0].join('_');
const time = s => s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// Flags on a wall: grouped by continent, or by part of the continent when one is chosen
function wall() {
  const on = P.subj === 'f' && P.wall, el = $('#wall'), v = $('#view'), ids = inRegion(), top = wall.at === P.region ? el.scrollTop : 0;
  wall.at = P.region; el.hidden = !on; v.hidden = P.subj !== 'f'; v.textContent = P.wall ? 'Map' : 'Flags'; if (!on) return;
  const groups = P.region === 'world' ? REGIONS.slice(1).map(([r, n]) => [n, ids.filter(i => C[i].region === r), r]) : [...new Set(ids.map(i => C[i].sub))].sort().map(n => [n, ids.filter(i => C[i].sub === n)]);
  el.innerHTML = groups.map(([n, a, r]) => `<section><h2>${esc(n)} <small>${a.filter(i => box(i, 'f') >= 3).length}/${a.length} known</small>${r ? `<button type="button" data-set="region" data-v="${r}">Open</button>` : ''}</h2><div class="${P.names ? '' : 'bare'}">${a.map(i =>
    `<button type="button" data-goto="${i}" id="w${i}" ${P.names ? '' : 'aria-label="Flag, tap to see the country"'}>${flag(i, 84)}${P.names ? `<span>${esc(C[i].name)}</span>` : ''}${box(i, 'f') >= 3 ? '<b aria-label="known">✓</b>' : ''}</button>`).join('')}</div></section>`).join('');
  el.scrollTop = top;
}
function card(id) {
  open = id; const el = $('#card'); el.hidden = !id; GeoMap.side = id && innerWidth > 760 ? 372 : 0; GeoMap.draw(); if (!id) return;
  const c = C[id], perth = c.post !== undefined, lv = s => `${SUBJ[s]} ${[1, 2, 3, 4, 5].map(n => `<i class="${box(id, s) >= n ? 'f' : ''}"></i>`).join('')}`;
  el.innerHTML = `<div class="top">${perth ? '' : flag(id, 76)}<div><h2>${esc(c.name)}</h2>${c.full !== c.name ? `<p>${esc(c.full)}</p>` : ''}</div><button type="button" class="x" data-do="close" aria-label="Close">×</button></div>${perth ? suburbFacts(c) : facts(c)}${didYouKnow(id)}
  <div class="lv">${(perth ? ['p'] : ['c', 'k', 'f']).map(s => `<span aria-label="${SUBJ[s]}: level ${box(id, s)} of 5">${lv(s)}</span>`).join('')}</div>`;
  el.scrollTop = 0;
}
// Just after an update a phone can hold the new app.js and the old index.html, which does not load suburb-facts.js.
const factsOf = id => (C[id].post === undefined ? FACTS : typeof SUBURB_FACTS === 'undefined' ? {} : SUBURB_FACTS)[id] || [];
const didYouKnow = id => {const a = factsOf(id); return a.length ? `<div class="know"><b>Did you know?</b>${a.length > 1 ? `<ul>${a.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : `<p>${esc(a[0])}</p>`}</div>` : ''};
const oneFact = id => {const a = factsOf(id), f = a[Math.floor(Math.random() * a.length)]; return `<div class="know">${C[id].post !== undefined ? `<p>${esc(whereIs(C[id]))}</p>` : ''}${f ? `<b>Did you know?</b><p>${esc(f)}</p>` : ''}</div>`};
const fromCity = c => c.km < 1 ? 'In the city centre' : `${c.km} km ${c.dir} of the city centre`;
const whereIs = c => `${c.name}${c.post ? ` (${c.post})` : ''} is ${fromCity(c).replace(/^In/, 'in')}${c.near.length ? `, next to ${list(c.near.slice(0, 5).map(n => C[n].name))}` : ''}.`;
const suburbFacts = c => `<dl class="facts"><div><dt>Postcode</dt><dd>${c.post || 'None'}</dd></div><div><dt>Council</dt><dd>${esc(c.council.join(', '))}</dd></div><div><dt>Where</dt><dd>${fromCity(c)}</dd></div>
  <div><dt>Area</dt><dd>${c.area} km²</dd></div><div><dt>Addresses</dt><dd>${c.homes.toLocaleString('en')}</dd></div><div><dt>Neighbours</dt><dd>${c.near.length ? neighbours(c) : 'It’s an island'}</dd></div></dl>`;
const neighbours = c => `<span class="near">${c.near.map(n => `<button type="button" data-goto="${n}">${esc(C[n].name)}</button>`).join('')}</span>`;
function facts(c) {
  const l = c.lang.length > 4 ? `${c.lang.length} official languages` : c.lang.join(', ');
  const nb = c.near.length ? neighbours(c) : 'No land borders';
  return `<dl class="facts"><div><dt>Capital</dt><dd>${esc(c.cap)}${c.note ? `<p style="font-weight:500">${esc(c.note)}</p>` : ''}</dd></div><div><dt>Where</dt><dd>${esc(c.sub)}</dd></div>
  <div><dt>Area</dt><dd>${c.area < 1 ? 'under 1' : Math.round(c.area).toLocaleString('en')} km²</dd></div><div><dt>Languages</dt><dd>${esc(l)}</dd></div><div><dt>Neighbours</dt><dd>${nb}</dd></div></dl>`;
}
function say(t, ms) {const n = $('#note'); clearTimeout(say.t); n.textContent = t; n.hidden = !t; if (t && ms) say.t = setTimeout(() => n.hidden = true, ms)}

// ---- rounds. R is plain data, so it survives a page update.
let clock = 0, advance = 0, askedAt = 0;
const early = () => performance.now() - askedAt < 400; // a tap meant for the question before
const cur = () => R.q[R.i];
function begin(kind, ids, set = {}) {
  const subj = set.subj || P.subj, ans = set.ans || ansNow();
  if (!ids.length) return;
  let q;
  if (kind === 'learn') {
    q = []; const quiz = {id: 0, ans: 'choice'};
    for (let i = 0; i < ids.length; i += 2) {const two = ids.slice(i, i + 2); q.push(...two.map(id => ({id, intro: 1})), ...mix(two).map(id => ({...quiz, id})))}
    q.push(...mix(ids).map(id => ({id, ans: subj === 'f' ? 'name' : 'map', final: 1})));
  } else q = ids.map(id => ({id, ans}));
  R = {kind, region: set.region || zone(), subj, q, i: 0, tries: 0, hint: 0, state: 'ask', fill: {}, miss: [], right: 0, asked: 0, secs: 0, limit: kind === 'quiz' && P.len === 't60' && !set.again ? 60 : 0, best: kind === 'quiz' && !set.again ? bestKey() : '', ids};
  card(null); GeoMap.room(0); GeoMap.show(R.region); play();
}
function play() {
  document.body.dataset.screen = 'play'; $('#tools').hidden = $('#wall').hidden = true; clearInterval(clock);
  clock = setInterval(() => {if (document.hidden || $('#quit').open) return; R.secs++; if (R.limit) {const e = $('#left'); if (e) e.textContent = Math.max(0, R.limit - R.secs); const b = $('.meter i'); if (b) b.style.width = Math.max(0, 1 - R.secs / R.limit) * 100 + '%'; if (R.secs >= R.limit) finish()}}, 1000);
  ask();
}
const noun = s => s === 'p' ? ['suburb', 'suburbs'] : ['country', 'countries'];
function ask() {
  const q = cur(), c = C[q.id], s = R.subj; clearTimeout(advance);
  askedAt = performance.now(); R.tries = 0; R.hint = 0; R.state = q.intro ? 'intro' : 'ask'; GeoMap.tags([]); say(''); card(null);
  document.body.dataset.ans = q.intro ? 'choice' : q.ans;
  const pickOne = q.ans === 'choice' || q.ans === 'name', flags = s === 'f' && q.ans === 'choice';
  if (!q.intro && pickOne && !q.opts) {
    const pool = near(q.id, s === 'p' ? inRegion(R.region) : COUNTRIES.filter(x => (R.region === 'world' || x.region === c.region) && x.id !== TWIN[q.id] && (P.tiny || x.area >= TINY)).map(x => x.id));
    q.opts = mix([q.id, ...mix(pool.slice(0, 8)).slice(0, 3)]);
  }
  const big = t => `<p class="big">${esc(t)}</p>`;
  let html;
  if (q.intro && s === 'p') html = `<div class="ask">${big(c.name)}<p>${esc(fromCity(c))}</p></div><p>${c.post ? `Postcode <b>${c.post}</b>. ` : ''}Council: ${esc(list(c.council))}.</p><p>${c.near.length ? `Next to ${esc(list(c.near.map(n => C[n].name)))}.` : 'It’s an island.'}</p>${didYouKnow(q.id)}`;
  else if (q.intro) html = `<div class="ask wf">${flag(q.id, 104)}<div>${big(c.name)}<p>Capital: <b>${esc(c.cap)}</b></p></div></div><p>${c.near.length ? `Borders ${esc(list(c.near.map(n => C[n].name)))}.` : 'It has no land borders.'} ${esc(c.note)}</p>${didYouKnow(q.id)}`;
  else if (q.ans === 'map') html = s === 'c' || s === 'p' ? `<div class="ask"><p>Tap this ${noun(s)[0]}</p>${big(c.name)}</div>` : s === 'k' ? `<div class="ask"><p>Tap the country with this capital</p>${big(c.cap)}</div>` : `<div class="ask wf"><p>Tap the country with this flag</p>${flag(q.id, 150)}</div>`;
  else if (s === 'c' || s === 'p') html = `<div class="ask"><p class="big">${q.ans === 'type' ? `Name this ${noun(s)[0]}` : `Which ${noun(s)[0]} is this?`}</p></div>`;
  else if (s === 'k') html = `<div class="ask"><p>What is the capital of</p>${big(c.name)}</div>`;
  else html = q.ans !== 'choice' ? `<div class="ask wf"><p>Which country has this flag?</p>${flag(q.id, 150)}</div>` : `<div class="ask"><p>Which is the flag of</p>${big(c.name)}</div>`;
  if (!q.intro && pickOne) html += `<div class="opts ${flags ? 'flags' : ''}">${q.opts.map((id, i) => `<button type="button" data-opt="${id}" ${flags ? `aria-label="Flag ${i + 1}"` : ''}>${flags ? flag(id, 96) : esc(s === 'k' ? C[id].cap : C[id].name)}</button>`).join('')}</div>`;
  if (!q.intro && q.ans === 'type') html += `<form id="typed" autocomplete="off"><input type="text" id="word" aria-label="Your answer" autocapitalize="words" spellcheck="false" autocorrect="off"><button type="submit">Check</button></form>`;
  const n = R.q.length, title = {learn: 'Lesson', review: 'Review', quiz: 'Quiz'}[R.kind];
  $('#panel').innerHTML = `<div class="meter"><span>${R.limit ? `<span id="left">${Math.max(0, R.limit - R.secs)}</span> s` : `${title} ${R.i + 1}/${n}`}</span><span class="bar"><i style="width:${R.limit ? Math.max(0, 1 - R.secs / R.limit) * 100 : R.i / n * 100}%"></i></span>${R.limit ? `<span>${R.right} right</span>` : ''}<button type="button" class="quit" data-do="quit" aria-label="End ${title.toLowerCase()}">End</button></div>
  ${html}<p class="fb" id="fb" role="status" ${q.intro ? 'hidden' : ''}></p>
  <div class="row" id="acts">${q.intro ? '<button type="button" class="go" data-do="next">Got it</button>' : `${q.ans === 'map' ? '<button type="button" data-do="hint">Hint</button>' : ''}<button type="button" data-do="show">Show me</button><button type="button" class="nxt" data-do="next" disabled>Next</button>`}</div>
  <div id="learned" hidden></div>`;
  $('#panel').scrollTop = 0;
  const shown = q.intro || q.ans === 'choice' || (q.ans === 'type' && s !== 'f');
  if (shown) GeoMap.focus(q.id); else if (!GeoMap.visible(q.id) || !GeoMap.wide() || (R.i && (R.q[R.i - 1].ans !== q.ans || R.q[R.i - 1].intro || R.moved))) GeoMap.fit(500);
  R.moved = 0;
  if (q.ans === 'type' && !q.intro) $('#word').focus({preventScroll: true});
  GeoMap.draw();
}
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
const fb = (t, cls = '') => {const e = $('#fb'); if (e) {e.textContent = t; e.className = 'fb ' + cls}};
const fact = id => R.subj === 'k' ? `${C[id].cap} is the capital of ${C[id].name}.` : R.subj === 'f' ? `That flag is ${C[id].name}’s.` : `${C[id].name}.`;

function settle(ok) { // the question is over: record it and move on
  const q = cur(), first = ok && !R.tries && !R.hint; R.state = 'done'; R.hit = ok; R.asked++;
  if (R.kind !== 'learn' || q.final) if (!q.again) grade(q.id, R.subj, first, R.kind, q.ans);
  if (ok) R.right++;
  if (!q.again && (R.kind !== 'learn' || q.final)) R.fill[q.id] = first ? 'ok' : 'bad';
  if (!first && !R.miss.includes(q.id)) R.miss.push(q.id);
  if (!first && R.kind === 'learn' && (q.again || 0) < 2) R.q.splice(Math.min(R.q.length, R.i + 3), 0, {id: q.id, ans: q.ans, again: (q.again || 0) + 1});
  GeoMap.tags([{id: q.id, text: C[q.id].name}]); if (!GeoMap.visible(q.id)) {GeoMap.focus(q.id, 9); R.moved = 1}
  const auto = ok && (first || q.ans === 'map');
  const slow = C[q.id].note && R.subj === 'k';
  if (slow) fb(`${ok ? 'Right. ' : ''}${fact(q.id)} ${C[q.id].note}`, ok ? 'yes' : 'no');
  for (const b of document.querySelectorAll('#acts button')) {b.disabled = b.dataset.do !== 'next'; b.classList.toggle('go', !b.disabled)} // same buttons, same places
  if (!auto) {$('#learned').innerHTML = oneFact(q.id); $('#learned').hidden = false}
  if (!auto) $('.nxt').focus({preventScroll: true});
  if (auto) advance = setTimeout(next, R.limit ? 450 : slow ? 3200 : first ? 950 : 1600);
  GeoMap.draw();
}
function next() {
  clearTimeout(advance); if (!R || R.over) return;
  if (cur().intro) for (const s of [R.subj]) R.fill[cur().id] = 'mid';
  if (R.i + 1 >= R.q.length) {
    if (R.limit) R.q.push(...mix(R.ids).map(id => ({id, ans: cur().ans}))); else return finish();
  }
  R.i++; ask();
}
function reveal() {
  const q = cur(); if (R.state !== 'ask' || early()) return;
  R.tries = 9; fb(q.ans === 'map' ? `Here it is. ${fact(q.id)}` : `The answer: ${answer(q)}.`, 'no');
  if (q.ans === 'choice' || q.ans === 'name') marks(); if (q.ans === 'map' && !GeoMap.visible(q.id)) {GeoMap.focus(q.id, 9); R.moved = 1}
  settle(false);
}
const answer = q => R.subj === 'k' && q.ans !== 'map' ? C[q.id].cap : C[q.id].name;
const marks = pick => {$('.opts')?.classList.add('seen'); for (const b of document.querySelectorAll('[data-opt]')) {b.disabled = true; if (b.dataset.opt === cur().id) b.classList.add('ok'); else if (b.dataset.opt === pick) b.classList.add('bad');
  if (R.subj === 'f') {const id = b.dataset.opt; if (cur().ans === 'name') b.insertAdjacentHTML('afterbegin', flag(id, 36)); else {b.insertAdjacentHTML('beforeend', `<span>${esc(C[id].name)}</span>`); b.removeAttribute('aria-label')}}}};

GeoMap.onTap = (h, p) => {
  if (!R || R.over) {if (h?.id) card(h.id); else {shut(); GeoMap.tags(h?.name ? [{p, text: h.name}] : [])} return}
  const q = cur(); if (R.state !== 'ask' || q.ans !== 'map' || !h || early()) return;
  if (h.name) {GeoMap.tags([{p, text: h.name}]); fb(`${h.name} is not in the quiz. Try again.`); return}
  if (h.id === q.id) {fb(`Right. ${fact(q.id)}`, 'yes'); settle(true); return}
  if (R.subj === 'f' && TWIN[q.id] === h.id) {GeoMap.tags([{id: h.id, text: C[h.id].name}]); fb(`${C[h.id].name} has the same design, but it isn’t the one we want. Try again.`); return}
  R.tries++; GeoMap.tags([{id: h.id, text: C[h.id].name, bad: 1}]);
  const was = `That’s ${C[h.id].name}${R.subj === 'k' ? ` (${C[h.id].cap})` : ''}.`;
  if (R.tries >= 3) {const t = R.tries; reveal(); R.tries = t; fb(`${was} ${fact(q.id)}`, 'no'); return}
  fb(`${was} ${R.tries === 2 ? 'One more try.' : 'Try again.'}`, 'no');
};
GeoMap.want = () => R && !R.over && R.state === 'ask' ? cur().id : null;
GeoMap.onCrowd = () => say('Zoomed in. Tap again.', 1800);
GeoMap.canHover = () => !R || R.over || (R.state === 'ask' && cur().ans === 'map');
GeoMap.ringed = (id, r = R ? R.region : zone()) => isIn(id, r) && (P.tiny || !(C[id].area < TINY) || C[id].post !== undefined);
GeoMap.style = id => {
  const c = C[id], full = 'p' + c.color, on = isIn(id, R ? R.region : zone());
  if (!R) return on ? {fill: full, strong: open === id, label: P.names ? c.name : '', mark: box(id, P.subj) >= 3 ? '✓ ' : ''} : {fill: 'terr', strong: open === id};
  if (!on) return {fill: 'terr'};
  const f = R.fill[id], q = R.over ? null : cur(), done = R.state === 'done', mine = q?.id === id;
  const lit = q && (done || q.intro || q.ans === 'choice' || (q.ans === 'type' && R.subj !== 'f')); // the map is pointing at one place
  if (mine && lit) return {fill: done && R.hit ? 'good' : 'target', strong: true};
  const fill = f === 'ok' ? 'land' : f === 'bad' ? 'hatch' : lit && !done ? 't' + c.color : full; // right first time: white, missed: striped
  return {fill, strong: open === id, label: f && f !== 'mid' && !mine && (R.over || q.ans === 'map' || !'cp'.includes(R.subj)) ? c.name : ''};
};

// typed answers
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’.]/g, '').replace(/[^a-z]+/g, ' ').replace(/\bst\b/g, 'saint').replace(/\bmt\b/g, 'mount').replace(/\b(the|and|of)\b/g, ' ').replace(/\s+/g, ' ').trim();
const forms = (id, cap) => (cap ? [C[id].cap, ...C[id].capAlso] : [C[id].name, C[id].full, ...C[id].also]).map(norm);
const lev = (a, b) => {let r = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) {let p = r[0]; r[0] = i; for (let j = 1; j <= b.length; j++) {const t = r[j]; r[j] = Math.min(t + 1, r[j - 1] + 1, p + (a[i - 1] !== b[j - 1])); p = t}} return r[b.length]};
function judge(text, id, cap) { // 'yes', 'close' for a small misspelling, or 'no'
  const t = norm(text), d = x => Math.min(...forms(x, cap).map(f => lev(t, f))), m = d(id);
  if (!t) return 'no'; if (!m) return 'yes';
  if (m > (t.length >= 9 ? 2 : t.length >= 5 ? 1 : 0)) return 'no';
  return (C[id].post !== undefined ? SUBURBS : COUNTRIES).some(c => c.id !== id && d(c.id) <= m) ? 'no' : 'close';
}

function finish() {
  clearInterval(clock); clearTimeout(advance); if (!R) return;
  if (!R.asked) return home();
  R.over = true; R.state = 'over'; document.body.dataset.screen = 'done'; GeoMap.tags([]); say(''); $('#tools').hidden = true;
  const v = Object.values(R.fill).filter(x => x !== 'mid'), ok = v.filter(x => x === 'ok').length, pct = Math.round(ok / Math.max(1, v.length) * 100);
  const full = R.limit ? R.secs >= R.limit : v.length === R.ids.length; let rec = '';
  if (R.best && full && !R.saved) {
    const b = R.limit ? [R.right, 60] : [pct, R.secs], old = S.best[R.best]; if (b[0] && (!old || better(b, old))) {S.best[R.best] = b; if (old) rec = ' A new best.'} R.saved = 1; save();
  }
  const m = R.miss, head = R.kind === 'learn' ? `${count(R.ids.length, ...noun(R.subj))} learned` : R.limit ? 'Right in 60 seconds' : 'Right first try';
  $('#panel').innerHTML = `<div>${R.kind === 'learn' ? `<h1>${v.length === R.ids.length ? head : 'Lesson ended early'}</h1><p style="margin-top:8px">${v.length === R.ids.length ? 'They come back for review tomorrow, then at longer gaps.' : `${R.subj === 'p' ? 'Suburbs' : 'Countries'} you finished are saved.`}</p>` : `<p class="big score">${R.limit ? R.right : `${ok}/${v.length}`}</p><h2>${head}</h2><p>${R.limit ? '' : `${pct}% in ${time(R.secs)}.`}${rec}</p>`}</div>
  <div class="row">${m.length ? `<button type="button" class="go" data-do="missed">Practise the ${m.length === 1 ? 'one' : m.length} you missed</button>` : ''}${R.kind === 'learn' ? (fresh().length ? `<button type="button" class="${m.length ? '' : 'go'}" data-do="learn">Learn ${Math.min(5, fresh().length)} more</button>` : '') : R.kind === 'quiz' && R.best ? `<button type="button" class="${m.length ? '' : 'go'}" data-do="quiz">Play again</button>` : ''}<button type="button" data-do="home">Back to ${esc(RNAME[zone()].replace(/^(The|All) /, x => x.toLowerCase()))}</button></div>
  ${m.length ? `<div><h2>Missed</h2><ul class="missed">${m.map(id => `<li><button type="button" data-goto="${id}">${R.subj === 'p' ? '' : flag(id, 48)}<span>${esc(C[id].name)}<small>${esc(C[id].cap || C[id].sub)}</small></span></button></li>`).join('')}</ul></div>` : ''}`;
  $('#panel').scrollTop = 0; $('#panel').focus({preventScroll: true}); GeoMap.fit(600);
}

// ---- controls
const pickNew = () => { // the largest unseen country, or the suburb with the most addresses, and its nearest unseen neighbours
  const f = fresh(), by = id => C[id].homes ?? C[id].area; if (!f.length) return []; const lead = f.reduce((a, b) => by(b) > by(a) ? b : a), n = near(lead, f);
  return [lead, ...n.filter(x => C[lead].near.includes(x)), ...n.filter(x => !C[lead].near.includes(x))].slice(0, 5);
};
const DO = {
  learn: () => begin('learn', pickNew()), review: () => begin('review', mix(due()).slice(0, 20)),
  quiz: () => begin('quiz', mix(inRegion()).slice(0, +P.len || 999)),
  missed: () => begin(R.kind === 'learn' ? 'review' : R.kind, mix(R.miss), {again: 1, subj: R.subj, region: R.region, ans: R.kind === 'learn' ? (R.subj === 'f' ? 'name' : 'map') : cur().ans}),
  next: () => {if (!early()) next()}, show: reveal, home, close: () => shut(),
  quit: () => {if (!R.asked) return home(); clearTimeout(advance); $('#quit h2').textContent = `End this ${R.kind === 'learn' ? 'lesson' : R.kind}?`; $('#quit p').textContent = `You’ve answered ${R.asked} so far. ${R.kind === 'learn' ? 'What you’ve finished is saved.' : 'Those answers are saved.'}`; $('#quit').returnValue = ''; $('#quit').showModal()},
  stay: () => $('#quit').close(), end: () => $('#quit').close('end'),
  install: async () => {if (offer) {offer.prompt(); offer = null; offerApp()} else {const d = await desktop; try {await (d.install.open && await d.install.state() === 'installed' ? d.install.open() : d.install.request())} catch {} offerApp()}},
  hint: () => {if (R.state !== 'ask' || early()) return; R.hint = 1; R.moved = 1; GeoMap.focus(cur().id, 5); hintOff(); fb('It’s somewhere in this view.')},
  erase: b => {if (b.dataset.sure) {S = {...blank(), reset: now()}; save(); streak(); home()} else {b.dataset.sure = 1; b.textContent = 'Tap again to erase everything'}},
};
const hintOff = () => {const b = $('[data-do=hint]'); if (b) b.disabled = true};
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.do) DO[d.do](b);
  else if (d.set) {const place = d.set === 'region', key = place && P.subj === 'p' ? 'area' : d.set, same = place && P[key] === d.v; P[key] = d.v; put(LP, P); if (place || d.set === 'subj') open = null; home(); if (same) GeoMap.fit(500); document.querySelector(`[data-set="${d.set}"][data-v="${d.v}"]`)?.focus({preventScroll: true})}
  else if (d.goto) show(d.goto);
  else if (d.opt && R?.state === 'ask') {
    const ok = d.opt === cur().id; if (!ok) R.tries++; marks(d.opt);
    const you = R.subj === 'k' ? `${C[d.opt].cap} is the capital of ${C[d.opt].name}.` : R.subj === 'f' ? (cur().ans === 'name' ? `${C[d.opt].name}’s flag is different.` : `That’s the flag of ${C[d.opt].name}.`) : `${C[d.opt].name} is somewhere else.`;
    fb(ok ? `Right. ${R.subj === 'k' ? fact(cur().id) : ''}` : `${you} The answer is ${R.subj === 'f' && cur().ans === 'choice' ? 'marked in green' : answer(cur())}.`, ok ? 'yes' : 'no'); settle(ok);
  }
});
document.addEventListener('submit', e => {
  e.preventDefault(); if (R?.state !== 'ask') return; const q = cur(), t = $('#word').value, cap = R.subj === 'k', r = judge(t, q.id, cap);
  if (!norm(t)) return; $('#word').disabled = true; $('#typed button').disabled = true;
  if (r === 'no') {R.tries++; fb(`Not quite. It’s ${answer(q)}.`, 'no'); settle(false)}
  else {const other = cap && !norm(C[q.id].cap).includes(norm(t)) && r === 'yes'; fb(r === 'close' ? `Right. The spelling is ${answer(q)}.` : other ? `Accepted. ${C[q.id].cap} is the official answer.` : 'Right.', 'yes'); settle(true)}
});
document.addEventListener('change', e => {if (e.target.id === 'tiny') {P.tiny = e.target.checked; put(LP, P); home(); $('#tiny').focus({preventScroll: true})}});
document.addEventListener('keydown', e => {
  if ($('#quit').open || e.target.matches('input') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (R && !R.over && /^[1-4]$/.test(e.key)) document.querySelectorAll('[data-opt]')[e.key - 1]?.click();
  else if (e.key === 'Enter' && !e.target.closest('button') && R && ['done', 'intro'].includes(R.state)) next();
  else if (e.key === 'Escape') {if (!R || R.over) shut()}
});
$('#quit').addEventListener('close', e => {if (e.target.returnValue === 'end') finish(); else if (R?.state === 'done' && R.hit) next()});
$('#names').onclick = () => {P.names = !P.names; put(LP, P); $('#names').setAttribute('aria-pressed', P.names); wall(); GeoMap.draw()};
$('#view').onclick = () => {P.wall = !P.wall; put(LP, P); card(null); wall()};
let zoomed = false; // the map moved to show a place, so closing its card goes back to the whole map
function show(id) { // open a place, switching to its region if it isn't on this map
  if (!R && !isIn(id, zone())) {P[P.subj === 'p' ? 'area' : 'region'] = C[id].region || 'perth'; put(LP, P); home()}
  GeoMap.tags(R ? [{id, text: C[id].name}] : []); card(id); GeoMap.focus(id, 5); zoomed = true;
  if (!$('#wall').hidden) $('#w' + id)?.scrollIntoView({block: 'nearest'});
}
function shut() {card(null); if (zoomed) GeoMap.fit(500); zoomed = false}
const hits = () => {const t = norm($('#search').value), raw = $('#search').value.trim(), r = t || raw ? placesOf(zone()).filter(c => c.post !== undefined && /^\d/.test(raw) ? c.post?.startsWith(raw) : t && (forms(c.id).some(f => f.startsWith(t) || f.includes(' ' + t)) || (c.cap && norm(c.cap).startsWith(t)))).sort((a, b) => norm(b.name).startsWith(t) - norm(a.name).startsWith(t)).slice(0, 5) : [];
  $('#hits').hidden = !raw; $('#hits').innerHTML = r.map(c => `<li><button type="button" data-hit="${c.id}">${c.post === undefined ? flag(c.id, 32) : ''}${esc(c.name)}</button></li>`).join('') || '<li style="padding:10px 14px">No match</li>'; return r};
$('#search').addEventListener('input', hits);
const took = id => {$('#search').value = ''; $('#hits').hidden = true; $('#search').blur(); show(id)};
$('#search').addEventListener('keydown', e => {if (e.key === 'Enter') {const r = hits(); if (r[0]) took(r[0].id)} else if (e.key === 'Escape') {$('#search').value = ''; hits()}});
$('#hits').addEventListener('click', e => {const b = e.target.closest('[data-hit]'); if (b) took(b.dataset.hit)});

// ---- installing: offered by the Claude desktop app, or by the browser when the game has its own web address
let offer = null; const desktop = window.claude?.use ? claude.use('desktop').catch(() => null) : Promise.resolve(null);
async function offerApp() {
  let t = offer ? 'Install as an app' : '';
  if (!t) try {const s = await (await desktop)?.install?.state(); t = s === 'available' ? 'Install as an app' : s === 'installed' && !(await desktop).fs && (await desktop).install.open ? 'Open the app' : ''} catch {}
  const b = $('#install'); if (b) {b.hidden = !t; b.textContent = t}
}
addEventListener('beforeinstallprompt', e => {e.preventDefault(); offer = e; offerApp()});
desktop.then(d => {
  if (!d?.app) return; const i = new Image(); // the icon of the installed app
  i.onload = () => {try {const c = document.createElement('canvas'); c.width = c.height = 256; c.getContext('2d').drawImage(i, 0, 0, 256, 256); d.app.dock.setIcon(c.toDataURL('image/png')).catch(() => {})} catch {}}; i.src = 'icons/icon-512.png';
});
if (!window.claude && isSecureContext && location.protocol !== 'file:') navigator.serviceWorker?.register('sw.js').catch(() => {});

function start(d) {
  GeoMap.init(); streak();
  if (d?.R?.q && C[d.R.q[d.R.i]?.id]) {R = d.R; GeoMap.show(R.region); if (R.over) {R.saved = 1; finish()} else if (R.state === 'done') {play(); next()} else play()} else home();
  window.claude?.hot?.snapshot?.(() => ({R})); connect();
}
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data);
window.MM = {get R() {return R}, get S() {return S}, judge, pickNew};
}
