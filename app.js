// Lessons, quizzes, spaced repetition and saving.
{
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const C = Object.fromEntries(COUNTRIES.map((c, i) => [c.id, Object.assign(c, {i})])); // every place by id
const REGIONS = [['world', 'The whole world'], ['africa', 'Africa'], ['asia', 'Asia'], ['europe', 'Europe'], ['namerica', 'North & Central America'], ['samerica', 'South America'], ['oceania', 'Oceania']];
const AREAS = [['perth', 'All of Perth'], ['perth-city', 'City, South Perth & Vic Park'], ['perth-west', 'Western suburbs'], ['perth-stirling', 'Stirling, Bayswater & Bassendean'], ['perth-joondalup', 'Joondalup'], ['perth-wanneroo', 'Wanneroo'], ['perth-swan', 'Swan'], ['perth-hills', 'Kalamunda & Mundaring'], ['perth-canning', 'Belmont, Canning & Gosnells'], ['perth-armadale', 'Armadale & Serpentine'], ['perth-fremantle', 'Fremantle & Melville'], ['perth-cockburn', 'Cockburn'], ['perth-rockingham', 'Rockingham & Kwinana']];
// Kinds of place besides countries. Their ids start with the kind: "p-subiaco", "s-us-texas", "b-palermo", "r-leach-highway", "a-bendigo". `at` is where the chosen part is kept.
// Just after an update a phone can hold the new app.js and the old index.html, which does not load the newer files.
const SETS = {
  s: {list: typeof STATES === 'undefined' ? [] : STATES, at: 'state', legend: 'Country', find: 'Find a state or province',
    zones: [['s-us', 'United States'], ['s-ca', 'Canada'], ['s-id', 'Indonesia'], ['s-cl', 'Chile'], ['s-uy', 'Uruguay'], ['s-gb', 'United Kingdom'], ['s-gb-eng', 'England'], ['s-gb-sct', 'Scotland'], ['s-gb-wls', 'Wales'], ['s-gb-nir', 'Northern Ireland']],
    about: 'The sets are the 50 states of the USA (Washington DC is not a state), Canada’s 10 provinces and 3 territories, Indonesia’s 38 provinces, Chile’s 16 regions and Uruguay’s 19 departments. Easter Island and the Juan Fernández Islands are part of Valparaíso but too far out to draw. The United Kingdom has the 47 ceremonial counties of England (the City of London is counted in Greater London), the 32 council areas of Scotland, 22 in Wales, and the 11 districts of Northern Ireland. Borders are from Natural Earth for the USA and Canada, and from Overture Maps and OpenStreetMap contributors (ODbL) for the rest.'},
  p: {list: SUBURBS, at: 'area', legend: 'Part of Perth', find: 'Find a suburb', zones: AREAS, all: 1,
    about: 'The set is the 350 suburbs and localities of the 30 councils in metropolitan Perth. A few places with almost no addresses, such as national parks, are left out. Most of the suburb facts come from Wikipedia. Boundaries are from Geoscape Administrative Boundaries, November 2026 (CC BY 4.0). Water and main roads are from Overture Maps and OpenStreetMap contributors (ODbL).'},
  r: {list: typeof ROADS === 'undefined' ? [] : ROADS, at: 'road', legend: 'Which roads', find: 'Find a road', zones: [['r', 'All main roads'], ['r-big', 'Freeways & highways'], ['r-city', 'City & inner suburbs'], ['r-north', 'North of the river'], ['r-south', 'South of the river'], ['r-east', 'East & the hills']], all: 1,
    about: 'The set is 110 main roads of metropolitan Perth: the freeways and highways, and the busiest of the other roads. Roads still being built, such as the Tonkin Highway extension, are left out. Lengths are only for the part inside metropolitan Perth. Roads and route numbers are from Overture Maps and OpenStreetMap contributors, December 2026 (ODbL).'},
  a: {list: typeof TOWNS === 'undefined' ? [] : TOWNS, at: 'town', legend: 'Which towns', find: 'Find a town or city', zones: [['a', 'All of Australia'], ['a-big', 'Capitals & big cities'], ['a-nsw', 'New South Wales & ACT'], ['a-vic', 'Victoria'], ['a-qld', 'Queensland'], ['a-wa', 'Western Australia'], ['a-sa', 'South Australia'], ['a-tas', 'Tasmania'], ['a-nt', 'Northern Territory']], all: 1,
    about: `The set is ${typeof TOWNS === 'undefined' ? '' : TOWNS.length} cities and towns: the larger ones in each state and territory, and small ones that are well known or a long way from anywhere else. Populations are for the built-up area, from the 2021 Census (Australian Bureau of Statistics, CC BY 4.0), rounded. Perth’s includes Mandurah and Brisbane’s includes Ipswich. Distances are in a straight line. Positions are from Geoscape (CC BY 4.0) and state borders from Natural Earth.`},
  b: {list: typeof BARRIOS === 'undefined' ? [] : BARRIOS, at: 'barrio', legend: 'Part of Buenos Aires', find: 'Find a neighbourhood', zones: [['b', 'All of Buenos Aires'], ['b-city', 'The city'], ['b-around', 'Around the city']], all: 1,
    about: 'The set is the 48 neighbourhoods (barrios) of the city of Buenos Aires and the 24 districts (partidos) of Greater Buenos Aires. Boundaries are from Overture Maps and OpenStreetMap contributors (ODbL).'},
};
const kind = id => id[1] === '-' ? id[0] : ''; // '' for countries
for (const c of SETS.s.list) c.sub = c.seat || c.town.join(' and ');
for (const c of SETS.p.list) {c.sub = c.council.join(' and '); c.also = []}
for (const c of SETS.b.list) c.sub = c.comuna ? `Comuna ${c.comuna}` : 'Greater Buenos Aires';
for (const c of SETS.r.list) c.sub = `${c.route || 'Main road'}, ${c.km} km`;
for (const c of SETS.a.list) c.sub = c.state;
for (const k in SETS) for (const c of SETS[k].list) C[c.id] = Object.assign(c, {note: '', full: c.name});
for (const c of SETS.r.list) for (const p of c.via) (C[p].roads ||= []).push(c.id);
const kindOf = r => r.startsWith('perth') ? 'p' : r.length === 1 ? r : kind(r); // of a zone
const isIn = (id, r) => kind(id) ? kind(id) === kindOf(r) && (r === 'perth' || r === 'a-big' && !!C[id].big || r === C[id].region || C[id].region.startsWith(r + '-')) : r === 'world' || C[id].region === r;
for (const k in SETS) SETS[k].zones = SETS[k].zones.filter(([z]) => !SETS[k].list.length || SETS[k].list.some(c => isIn(c.id, z))); // an old copy of the data may lack the newest parts
const RNAME = Object.fromEntries([...REGIONS, ...Object.values(SETS).flatMap(s => s.zones)]);
const NOUN = {'s-us': ['state', 'states'], 's-ca': ['province or territory', 'provinces and territories'], 's-id': ['province', 'provinces'], 's-cl': ['region', 'regions'], 's-uy': ['department', 'departments'], 's-gb': ['place', 'places'], 's-gb-eng': ['county', 'counties'], 's-gb-sct': ['council area', 'council areas'], 's-gb-wls': ['council area', 'council areas'], 's-gb-nir': ['district', 'districts'],
  'a-big': ['city', 'cities'], b: ['place', 'places'], 'b-city': ['neighbourhood', 'neighbourhoods'], 'b-around': ['district', 'districts']};
const IS = {'s-us': 'State of the USA', 's-ca': 'Province of Canada', 's-id': 'Province of Indonesia', 's-cl': 'Region of Chile', 's-uy': 'Department of Uruguay', 's-gb-eng': 'County of England', 's-gb-sct': 'Council area of Scotland', 's-gb-wls': 'Council area of Wales', 's-gb-nir': 'District of Northern Ireland', 'b-city': 'Neighbourhood of the city of Buenos Aires', 'b-around': 'District of Greater Buenos Aires'};
const STATES_OF = {US: ['s-us', '50 states'], CA: ['s-ca', '13 provinces and territories'], ID: ['s-id', '38 provinces'], CL: ['s-cl', '16 regions'], UY: ['s-uy', '19 departments'], GB: ['s-gb', 'counties and areas'], AU: ['a', 'towns and cities'], 'a-perth': ['perth', `${SUBURBS.length} suburbs`]}; // the button on a place's card, to what is inside it
const SUBJ = {c: 'Countries', k: 'Capitals', f: 'Flags', s: 'States', p: 'Perth suburbs', r: 'Perth roads', a: 'Australian towns', b: 'Buenos Aires'}, ANS = {map: 'Tap the map', choice: 'Multiple choice', type: 'Type it'}, FANS = {name: 'Name the flag', choice: 'Pick the flag', map: 'Find on map', type: 'Type it'}, LEN = {10: '10', 20: '20', all: 'All', t60: '60 s'};
const ICON = {
  c: '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M2 5l9-3 10 3 9-3v17l-9 3-10-3-9 3z" fill="#1f75c8" stroke="#12262d" stroke-width="1.5"/><path d="M6 8l6-2 5 3-2 5-4 1-1 4-4-6z" fill="#fff"/><path d="M20 9l6-2 1 7-5 3-3-4z" fill="#f58fa8"/></svg>',
  k: '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M16 1.5l3.1 6.9 7.4.8-5.500 5 1.500 7.300L16 17.800 9.500 21.500 11 14.200 5.500 9.200l7.400-.8z" fill="#d5202c" stroke="#12262d" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  f: '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M7 3q5-2 10 0t10 0v12q-5 2-10 0t-10 0z" fill="#fff" stroke="#12262d" stroke-width="1.5"/><path d="M7 7q5-2 10 0t10 0v4q-5 2-10 0t-10 0z" fill="#d5202c"/><path d="M7 2v21" stroke="currentColor" stroke-width="2.500" stroke-linecap="round"/></svg>',
  s: '<svg viewBox="0 0 32 24" aria-hidden="true"><g stroke="#12262d" stroke-width="1.5" stroke-linejoin="round"><path d="M2.5 4.5L12 3l1 8-10 1.5z" fill="#ffd83d"/><path d="M12 3l9 1.5 8.5-2-1 9L13 11z" fill="#fb86ab"/><path d="M3 12.5L13 11l1.5 9.5-6-1L4 17z" fill="#3fc9b0"/><path d="M13 11l15.500.5-2 6.5-4.5 3.5-7.5-1z" fill="#9ad14b"/></g></svg>',
  r: '<svg viewBox="0 0 32 24" aria-hidden="true"><rect x="2" y="2" width="28" height="20" rx="4" fill="#9ad14b" stroke="#12262d" stroke-width="1.5"/><path d="M8 21.3L13.5 2.7h5L24 21.3z" fill="#4a5862"/><path d="M16 4v2.5M16 9.5v3.5M16 16v4.5" stroke="#ffd83d" stroke-width="1.8"/></svg>',
  a: '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M15.6 1.3L15.7 2.0L14.3 2.5L14.0 4.0L11.9 3.2L9.0 6.9L4.9 8.5L5.0 11.5L4.2 11.0L5.9 15.1L5.5 16.8L7.2 17.4L14.9 14.9L16.6 15.6L17.7 17.3L18.7 15.7L18.2 17.5L18.9 16.7L20.2 19.2L23.8 20.1L25.8 19.0L27.3 15.6L27.8 10.4L27.6 10.9L23.7 6.5L21.5 1.0L20.1 5.7L17.4 3.8L18.0 1.8zM24.6 22.7L23.5 23.0L22.8 21.1L24.8 21.2z" fill="#f59a3c" stroke="#12262d" stroke-width="1.5" stroke-linejoin="round"/><circle cx="22.8" cy="14.4" r="2.6" fill="#fff" stroke="#12262d" stroke-width="1.4"/></svg>',
  b: '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M3 21.5h26" stroke="#1f75c8" stroke-width="2.5" stroke-linecap="round"/><path d="M14 5l2-4 2 4 1.3 14h-6.6z" fill="#fff" stroke="#12262d" stroke-width="1.5" stroke-linejoin="round"/><path d="M11 19h10v2.5H11z" fill="#6cb4ee" stroke="#12262d" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  p: '<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M1 19.500h30" stroke="#1f75c8" stroke-width="3" stroke-linecap="round"/><path d="M9.500 5.500c-.6-1.400-2.800-1.300-3 .3-.2 1.300 1.500 1.700 2.200 3 .9 1.800-1.700 3.700-1.500 6.200.2 2.700 2.500 4 6 4h8c4 0 6.300-2.800 7.300-8.500-2.500 1.300-4 1.200-6 .7-4-1-8-.6-10.300 1.800 1.200-2.700-.9-4.700-2.700-7.500z" fill="#12262d" stroke="#fff" stroke-width=".8"/><path d="M6.700 4.500L2.800 6.600l3.900.7z" fill="#d5202c"/></svg>'};
const TINY = 1200; // km²
const TWIN = {ID: 'MC', MC: 'ID', RO: 'TD', TD: 'RO'}; // flags of the same design
const WAIT = [0, 1, 3, 7, 16, 35]; // days until a country in each box comes back
const LS = 'mapamundi.progress', LP = 'mapamundi.prefs';

// ---- saved state. cards: "FR_c": [box, due day, last answered (seconds)]
const blank = () => ({cards: {}, best: {}, day: 0, run: 0, reset: 0});
let S = blank(), P = {region: 'africa', area: 'perth-city', state: 's-us', barrio: 'b-city', road: 'r-big', town: 'a-big', subj: 'c', ans: 'map', ansF: 'name', wall: true, len: '10', tiny: true, names: true}, R = null, open = null, sync = 'local';
const load = (k, into) => {try {const x = JSON.parse(localStorage.getItem(k) || 'null'); if (x && typeof x === 'object') Object.assign(into, x)} catch {}};
load(LS, S); load(LP, P);
if (SETS[P.subj] && !SETS[P.subj].list.length) P.subj = 'c';
for (const {zones, at} of Object.values(SETS)) if (!zones.some(([z]) => z === P[at])) P[at] = zones[0][0];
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
const zone = () => P[SETS[P.subj]?.at || 'region']; // the chosen continent, country or part of a city
const placesOf = r => SETS[kindOf(r)]?.list || COUNTRIES;
const inRegion = (r = zone()) => placesOf(r).filter(c => isIn(c.id, r) && (P.tiny || c.area >= TINY || kind(c.id))).map(c => c.id);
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
  const z = zone(), own = SETS[P.subj], all = inRegion(), k = known(z, P.subj), d = due().length, f = fresh().length;
  const seg = (name, o) => `<div class="seg">${Object.entries(o).map(([v, t]) => `<button type="button" data-set="${name}" data-v="${v}" aria-pressed="${P[name] === v}">${t}</button>`).join('')}</div>`;
  const best = S.best[bestKey()], what = {c: ['country', 'countries'], k: ['capital', 'capitals'], f: ['flag', 'flags']}[P.subj] || noun(z);
  const top = $('#panel').scrollTop;
  $('#panel').innerHTML = `
  <div class="modes" role="group" aria-label="What to learn">${Object.entries(SUBJ).filter(([v]) => !SETS[v] || SETS[v].list.length).map(([v, t]) => `<button type="button" data-set="subj" data-v="${v}" aria-pressed="${P.subj === v}">${ICON[v]}${t}</button>`).join('')}</div>
  <div><h1>${{k: 'Capitals of ', f: 'Flags of '}[P.subj] || ''}${esc(P.subj === 'c' || own ? RNAME[z] : RNAME[z].replace(/^The /, 'the '))}</h1><p>${k ? `You know ${k} of ${all.length} ${what[1]}.` : `${count(all.length, ...what)} to learn.`}</p></div>
  <div class="pair"><button type="button" data-do="learn" ${f ? '' : 'disabled'}>${f ? `Learn ${Math.min(5, f)} new` : 'All learned'}<small>${f ? `${f} not seen yet` : 'Nothing new here'}</small></button>
  <button type="button" data-do="review" ${d ? '' : 'disabled'}>Review ${d || ''}<small>${d ? 'due today' : 'Nothing due'}</small></button></div>
  <fieldset><legend>${own?.legend || 'Continent'}</legend><div id="regions" class="${own && !own.all ? 'even' : ''}">${(own?.zones || REGIONS).map(([r, n]) => {const t = inRegion(r).length, m = known(r, P.subj);
    return `<button type="button" data-set="region" data-v="${r}" aria-pressed="${z === r}"><span>${esc(n)}<small>${m}/${t}</small></span><span class="bar"><i style="width:${m / t * 100}%"></i></span></button>`}).join('')}</div></fieldset>
  <fieldset><legend>Answer by</legend>${P.subj === 'f' ? seg('ansF', FANS) : seg('ans', ANS)}</fieldset>
  <fieldset><legend>Quiz length</legend>${seg('len', LEN)}
  ${own ? '' : `<label class="check"><input type="checkbox" id="tiny" ${P.tiny ? 'checked' : ''}>Include tiny countries (under 1,200 km²)</label>`}</fieldset>
  <div><button type="button" class="go" data-do="quiz">Start quiz</button>${best ? `<p style="margin-top:8px">Your best: ${P.len === 't60' ? `${best[0]} in 60 seconds` : `${best[0]}% first try in ${time(best[1])}`}</p>` : ''}</div>
  <details><summary>About and progress</summary>
  <p>✓ marks what you know: you got it right on several days. Correct answers come back after 1, 3, 7, 16 and 35 days, and misses come back the same day. In a quiz, places turn white once you get them right.</p>
  <p>${own?.about
    || 'The set is the 193 UN members plus Vatican City, Palestine, Kosovo and Taiwan. Borders are from Natural Earth, capitals, areas, languages and neighbours from the mledoze/countries dataset (ODbL), flags from flag-icons.'}</p>
  <p>${sync === 'account' ? 'Progress is saved to your account.' : 'Progress is saved in this browser.'}</p>
  <button type="button" data-do="erase">Erase my progress</button></details>
  <button type="button" id="install" data-do="install" hidden>Install as an app</button>`;
  $('#search').placeholder = own?.find || 'Find a country'; $('#search').ariaLabel = $('#search').placeholder; offerApp();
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
  const c = C[id], k = kind(id), of = !R && STATES_OF[id], lv = s => `${SUBJ[s]} ${[1, 2, 3, 4, 5].map(n => `<i class="${box(id, s) >= n ? 'f' : ''}"></i>`).join('')}`;
  el.innerHTML = `<div class="top">${k ? '' : flag(id, 76)}<div><h2>${esc(c.name)}</h2>${c.line ? `<p>${esc(c.route || 'Main road')}</p>` : c.pop ? `<p>${esc(c.capital ? capitalOf(c) : c.state)}</p>` : IS[c.region] ? `<p>${TERRITORY.test(id) ? 'Territory of Canada' : IS[c.region]}</p>` : c.full !== c.name ? `<p>${esc(c.full)}</p>` : ''}</div><button type="button" class="x" data-do="close" aria-label="Close">×</button></div>${k ? placeFacts(c) : facts(c)}${didYouKnow(id)}${of && inRegion(of[0]).length ? `<button type="button" data-do="states" data-zone="${of[0]}">Learn its ${of[1]}</button>` : ''}
  <div class="lv">${(k ? [k] : ['c', 'k', 'f']).map(s => `<span aria-label="${SUBJ[s]}: level ${box(id, s)} of 5">${lv(s)}</span>`).join('')}</div>`;
  el.scrollTop = 0;
}
const TERRITORY = /^s-ca-(yukon|nunavut|northwest-territories)$/;
const factsOf = id => (kind(id) === '' ? FACTS : typeof SUBURB_FACTS === 'undefined' ? {} : SUBURB_FACTS)[id] || [];
const didYouKnow = id => {const a = factsOf(id); return a.length ? `<div class="know"><b>Did you know?</b>${a.length > 1 ? `<ul>${a.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : `<p>${esc(a[0])}</p>`}</div>` : ''};
const oneFact = id => {const a = factsOf(id), f = a[Math.floor(Math.random() * a.length)]; return `<div class="know">${kind(id) ? `<p>${esc(whereIs(C[id]))}</p>` : ''}${f ? `<b>Did you know?</b><p>${esc(f)}</p>` : ''}</div>`};
const capitalOf = c => c.id === 'a-canberra' ? 'Capital of Australia' : `Capital of ${c.state.replace(/^North/, 'the North')}`;
const people = n => n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.0', '')} million` : n.toLocaleString('en');
const seatOf = c => SETS.a.list.find(t => t.capital && t.state === c.state).name; // the capital of a town's state
const fromSeat = c => `${c.km.toLocaleString('en')} km ${c.dir} of ${seatOf(c)}`;
const fromCity = c => c.km < 1 ? 'In the city centre' : `${c.km} km ${c.dir} of the city centre`;
const fromTo = c => {const [a, b] = c.ends.map(i => i ? C[i].name : 'the edge of Perth'); return a === b ? `in ${a}` : `from ${a} to ${b}`};
const meets = (c, n) => {const a = c.near.map(i => C[i].name); return a.length > n + 1 ? `${a.slice(0, n).join(', ')} and ${a.length - n} more main roads` : list(a)};
const mainly = c => c.seat ? `The capital of ${c.name} is ${c.seat}.` : !c.town || c.town.join() === c.name ? '' : `${c.town.length > 1 ? 'The main towns are' : 'The main town is'} ${list(c.town)}.`;
const borders = c => c.near.length ? `${list(c.near.slice(0, 5).map(n => C[n].name))}` : '';
const whereIs = c => c.pop ? `${c.name} is ${c.capital ? capitalOf(c).replace(/^C/, 'the c') : `in ${c.state.replace(/^North/, 'the North')}, ${fromSeat(c)}`}. About ${people(c.pop)} people live there.` : c.line ? `${c.name}${c.route ? ` (${c.route})` : ''} runs ${c.km} km ${fromTo(c)}.${c.near.length ? ` It meets ${meets(c, 4)}.` : ''}` : c.km === undefined ? `${mainly(c)} ${borders(c) ? `${mainly(c) ? 'It' : c.name} borders ${borders(c)}.` : 'It has no land borders with the others.'}`.trim()
  : `${c.name}${c.post ? ` (${c.post})` : ''} is ${fromCity(c).replace(/^In/, 'in')}${borders(c) ? `, next to ${borders(c)}` : ''}.`;
const rows = a => `<dl class="facts">${a.filter(x => x[1]).map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('')}</dl>`;
const placeFacts = c => c.pop ? rows([['Population', `${people(c.pop)} (2021)`], ['Where', !c.capital && fromSeat(c)], ['Nearest places', links(c.near)]]) : c.line ? rows([['Runs', `${c.km} km, ${esc(fromTo(c))}`], ['Meets', c.near.length && links(c.near)], ['Suburbs', links(c.via)]]) : rows([['Postcode', c.post === undefined ? '' : c.post || 'None'], ['Council', c.council && esc(c.council.join(', '))], ['Capital', c.seat && esc(c.seat)], [c.town?.length > 1 ? 'Main towns' : 'Main town', c.town && esc(c.town.join(', '))],
  ['Comuna', c.comuna], ['Local name', c.local && esc(c.local)], ['Where', c.km !== undefined && fromCity(c)], ['Area', `${c.area.toLocaleString('en')} km²`], ['Addresses', c.homes?.toLocaleString('en')], ['Neighbours', c.near.length ? neighbours(c) : kind(c.id) === 's' ? 'No land borders with the others' : 'It’s an island'], ['Main roads', c.roads && links(c.roads)]]);
const links = ids => R && kind(ids[0]) !== kindOf(R.region) ? esc(ids.map(n => C[n].name).join(', ')) : `<span class="near">${ids.map(n => `<button type="button" data-goto="${n}">${esc(C[n].name)}</button>`).join('')}</span>`; // on the results page, only places on the same map
const neighbours = c => links(c.near);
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
const noun = (z = R.region) => NOUN[z] || ({p: ['suburb', 'suburbs'], r: ['road', 'roads'], a: ['place', 'places']}[kindOf(z)] || ['country', 'countries']);
function ask() {
  const q = cur(), c = C[q.id], s = R.subj; clearTimeout(advance);
  askedAt = performance.now(); R.tries = 0; R.hint = 0; R.only = null; R.no = []; R.state = q.intro ? 'intro' : 'ask'; GeoMap.tags([]); say(''); card(null);
  document.body.dataset.ans = q.intro ? 'choice' : q.ans;
  const pickOne = q.ans === 'choice' || q.ans === 'name', flags = s === 'f' && q.ans === 'choice';
  if (!q.intro && pickOne && !q.opts) {
    const pool = near(q.id, SETS[s] ? inRegion(R.region) : COUNTRIES.filter(x => (R.region === 'world' || x.region === c.region) && x.id !== TWIN[q.id] && (P.tiny || x.area >= TINY)).map(x => x.id));
    q.opts = mix([q.id, ...mix(pool.slice(0, 8)).slice(0, 3)]);
  }
  const big = t => `<p class="big">${esc(t)}</p>`;
  let html; const beside = (t, none) => `<p>${c.near.length ? `${t} ${esc(list(c.near.map(n => C[n].name)))}.` : none}</p>`;
  if (q.intro && s === 's') html = `<div class="ask">${big(c.name)}<p>${c.seat ? `Capital: <b>${esc(c.seat)}</b>` : `Main town${c.town.length > 1 ? 's' : ''}: <b>${esc(list(c.town))}</b>`}</p></div>${beside('Borders', 'It has no land borders with the others.')}`;
  else if (q.intro && s === 'b') html = `<div class="ask">${big(c.name)}<p>${esc(fromCity(c))}</p></div>${c.town && c.town[0] !== c.name ? `<p>Main town: <b>${esc(c.town[0])}</b></p>` : ''}${beside('Next to')}`;
  else if (q.intro && s === 'a') html = `<div class="ask">${big(c.name)}<p>${esc(c.capital ? capitalOf(c) : `${c.state}, ${fromSeat(c)}`)}</p></div><p>Population: <b>${people(c.pop)}</b></p>${beside('Nearest places:')}`;
  else if (q.intro && s === 'r') html = `<div class="ask">${big(c.name)}<p>${c.route ? `<b>${esc(c.route)}</b>, ` : ''}${c.km} km ${esc(fromTo(c))}</p></div>${c.near.length ? `<p>Meets ${esc(meets(c, 4))}.</p>` : ''}`;
  else if (q.intro && s === 'p') html = `<div class="ask">${big(c.name)}<p>${esc(fromCity(c))}</p></div><p>${c.post ? `Postcode <b>${c.post}</b>. ` : ''}Council: ${esc(list(c.council))}.</p>${beside('Next to', 'It’s an island.')}${didYouKnow(q.id)}`;
  else if (q.intro) html = `<div class="ask wf">${flag(q.id, 104)}<div>${big(c.name)}<p>Capital: <b>${esc(c.cap)}</b></p></div></div><p>${c.near.length ? `Borders ${esc(list(c.near.map(n => C[n].name)))}.` : 'It has no land borders.'} ${esc(c.note)}</p>${didYouKnow(q.id)}`;
  else if (q.ans === 'map') html = s === 'c' || SETS[s] ? `<div class="ask"><p>Tap this ${noun()[0]}</p>${big(c.name)}</div>` : s === 'k' ? `<div class="ask"><p>Tap the country with this capital</p>${big(c.cap)}</div>` : `<div class="ask wf"><p>Tap the country with this flag</p>${flag(q.id, 150)}</div>`;
  else if (s === 'c' || SETS[s]) html = `<div class="ask"><p class="big">${q.ans === 'type' ? `Name this ${noun()[0]}` : `Which ${noun()[0]} is this?`}</p></div>`;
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
  if (R.only && !R.only.includes(h.id)) {GeoMap.tags([{id: h.id, text: C[h.id].name}]); fb(`That’s ${C[h.id].name}. Try one of the ${R.only.length} in colour.`); return}
  if (h.id === q.id) {fb(`Right. ${fact(q.id)}`, 'yes'); settle(true); return}
  if (R.subj === 'f' && TWIN[q.id] === h.id) {GeoMap.tags([{id: h.id, text: C[h.id].name}]); fb(`${C[h.id].name} has the same design, but it isn’t the one we want. Try again.`); return}
  R.tries++; R.no.push(h.id); GeoMap.tags([{id: h.id, text: C[h.id].name, bad: 1}]);
  const was = `That’s ${C[h.id].name}${R.subj === 'k' ? ` (${C[h.id].cap})` : ''}.`;
  if (R.tries >= 3) {const t = R.tries; reveal(); R.tries = t; fb(`${was} ${fact(q.id)}`, 'no'); return}
  fb(`${was} ${R.tries === 2 ? 'One more try.' : 'Try again.'}`, 'no');
};
GeoMap.want = () => R && !R.over && R.state === 'ask' ? cur().id : null;
GeoMap.onCrowd = () => say('Zoomed in. Tap again.', 1800);
GeoMap.canHover = () => !R || R.over || (R.state === 'ask' && cur().ans === 'map');
const among = id => !R?.only || R.state !== 'ask' || R.only.includes(id); // after a hint, only a few places are left to choose from
GeoMap.ringed = (id, r) => isIn(id, r || (R ? R.region : zone())) && (r || among(id)) && (P.tiny || !(C[id].area < TINY) || !!kind(id));
GeoMap.roadNames = () => !R && P.names;
GeoMap.style = id => {
  const c = C[id], full = 'p' + c.color, on = isIn(id, R ? R.region : zone());
  if (!R) return on ? {fill: full, strong: open === id, label: P.names ? c.name : '', mark: box(id, P.subj) >= 3 ? '✓ ' : ''} : {fill: 'terr', strong: open === id};
  if (!on || !among(id)) return {fill: 'terr'};
  const f = R.only && R.state === 'ask' ? '' : R.fill[id], q = R.over ? null : cur(), done = R.state === 'done', mine = q?.id === id;
  const lit = q && (done || q.intro || q.ans === 'choice' || (q.ans === 'type' && R.subj !== 'f')); // the map is pointing at one place
  if (mine && lit) return {fill: done && R.hit ? 'good' : 'target', strong: true};
  const fill = f === 'ok' ? 'land' : f === 'bad' ? 'hatch' : lit && !done ? 't' + c.color : full; // right first time: white, missed: striped
  return {fill, strong: open === id, label: f && f !== 'mid' && !mine && (R.over || q.ans === 'map' || 'kf'.includes(R.subj)) ? c.name : ''};
};

// typed answers
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/['’.]/g, '').replace(/[^a-z]+/g, ' ').replace(/\bst\b/g, 'saint').replace(/\bmt\b/g, 'mount').replace(/\b(the|and|of)\b/g, ' ').replace(/\s+/g, ' ').trim();
const forms = (id, cap) => (cap ? [C[id].cap, ...C[id].capAlso] : [C[id].name, C[id].full, ...C[id].also]).map(norm);
const lev = (a, b) => {let r = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) {let p = r[0]; r[0] = i; for (let j = 1; j <= b.length; j++) {const t = r[j]; r[j] = Math.min(t + 1, r[j - 1] + 1, p + (a[i - 1] !== b[j - 1])); p = t}} return r[b.length]};
function judge(text, id, cap) { // 'yes', 'close' for a small misspelling, or 'no'
  const t = norm(text), d = x => Math.min(...forms(x, cap).map(f => lev(t, f))), m = d(id);
  if (!t) return 'no'; if (!m) return 'yes';
  if (m > (t.length >= 9 ? 2 : t.length >= 5 ? 1 : 0)) return 'no';
  return (SETS[kind(id)]?.list || COUNTRIES).some(c => c.id !== id && c.id.slice(0, 4) === (kind(id) === 's' ? id : c.id).slice(0, 4) && d(c.id) <= m) ? 'no' : 'close';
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
  const m = R.miss, head = R.kind === 'learn' ? `${count(R.ids.length, ...noun())} learned` : R.limit ? 'Right in 60 seconds' : 'Right first try';
  $('#panel').innerHTML = `<div>${R.kind === 'learn' ? `<h1>${v.length === R.ids.length ? head : 'Lesson ended early'}</h1><p style="margin-top:8px">${v.length === R.ids.length ? 'They come back for review tomorrow, then at longer gaps.' : `The ${noun()[1]} you finished are saved.`}</p>` : `<p class="big score">${R.limit ? R.right : `${ok}/${v.length}`}</p><h2>${head}</h2><p>${R.limit ? '' : `${pct}% in ${time(R.secs)}.`}${rec}</p>`}</div>
  <div class="row">${m.length ? `<button type="button" class="go" data-do="missed">Practise the ${m.length === 1 ? 'one' : m.length} you missed</button>` : ''}${R.kind === 'learn' ? (fresh().length ? `<button type="button" class="${m.length ? '' : 'go'}" data-do="learn">Learn ${Math.min(5, fresh().length)} more</button>` : '') : R.kind === 'quiz' && R.best ? `<button type="button" class="${m.length ? '' : 'go'}" data-do="quiz">Play again</button>` : ''}<button type="button" data-do="home">Back to ${esc(RNAME[zone()].replace(/^(The|All) /, x => x.toLowerCase()).replace(/^United/, 'the United'))}</button></div>
  ${m.length ? `<div><h2>Missed</h2><ul class="missed">${m.map(id => `<li><button type="button" data-goto="${id}">${SETS[R.subj] ? '' : flag(id, 48)}<span>${esc(C[id].name)}<small>${esc(C[id].cap || C[id].sub)}</small></span></button></li>`).join('')}</ul></div>` : ''}`;
  $('#panel').scrollTop = 0; $('#panel').focus({preventScroll: true}); GeoMap.fit(600);
}

// ---- controls
const pickNew = () => { // the largest unseen place, the suburb with the most addresses or the most important road, and its nearest unseen neighbours
  const f = fresh(), by = id => C[id].pop ?? C[id].homes ?? C[id].area ?? 1000 * (4 - C[id].level) + C[id].km; if (!f.length) return []; if (zone() === 'a-big') return f.sort((a, b) => by(b) - by(a)).slice(0, 5); const lead = f.reduce((a, b) => by(b) > by(a) ? b : a), n = near(lead, f);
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
  states: b => {const z = b.dataset.zone; P.subj = kindOf(z); P[SETS[P.subj].at] = z; put(LP, P); shut(); home(); $('#panel').scrollTop = 0},
  hint: () => {if (R.state !== 'ask' || early()) return; R.hint = R.moved = 1; R.only = few(cur().id); GeoMap.tags([]); GeoMap.fitTo(R.only); hintOff(); fb(`It’s one of these ${R.only.length} ${noun()[1]}.`)},
  erase: b => {if (b.dataset.sure) {S = {...blank(), reset: now()}; save(); streak(); home()} else {b.dataset.sure = 1; b.textContent = 'Tap again to erase everything'}},
};
// For a hint: the answer, another place near it, and neighbours of both, so the answer is not always in the middle. Places not answered yet come first, and wrong guesses last.
const few = id => {
  const all = inRegion(R.region), n = Math.max(3, Math.min(6, Math.round(all.length / 4))), last = x => R.no.includes(x) ? 2 : R.fill[x] && R.fill[x] !== 'mid' ? 1 : 0, sort = a => a.sort((x, y) => last(x) - last(y));
  const middle = mix([id, ...sort(near(id, all)).slice(0, n - 1)])[0], a = [...new Set([id, middle])];
  for (let i = 0; a.length < Math.min(n, all.length); i++) a.push(sort(near(i % 2 ? middle : id, all.filter(x => !a.includes(x))))[0]);
  return a;
};
const hintOff = () => {const b = $('[data-do=hint]'); if (b) b.disabled = true};
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.do) DO[d.do](b);
  else if (d.set) {const place = d.set === 'region', key = place && SETS[P.subj]?.at || d.set, same = place && P[key] === d.v; P[key] = d.v; put(LP, P); if (place || d.set === 'subj') open = null; home(); if (same) GeoMap.fit(500); document.querySelector(`[data-set="${d.set}"][data-v="${d.v}"]`)?.focus({preventScroll: true})}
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
  const k = kind(id); if (!R && k !== (SETS[P.subj] ? P.subj : '')) {P.subj = k || 'c'; put(LP, P); home()} // from a suburb to a road, or back
  if (!R && !isIn(id, zone())) {P[SETS[kind(id)]?.at || 'region'] = C[id].region || 'perth'; put(LP, P); home()}
  GeoMap.tags(R ? [{id, text: C[id].name}] : []); card(id); GeoMap.focus(id, 5); zoomed = true;
  if (!$('#wall').hidden) $('#w' + id)?.scrollIntoView({block: 'nearest'});
}
function shut() {card(null); if (zoomed) GeoMap.fit(500); zoomed = false}
const hits = () => {const t = norm($('#search').value), raw = $('#search').value.trim(), r = t || raw ? placesOf(zone()).filter(c => c.post !== undefined && /^\d/.test(raw) ? c.post?.startsWith(raw) : t && (forms(c.id).some(f => f.startsWith(t) || f.includes(' ' + t)) || (c.cap && norm(c.cap).startsWith(t)))).sort((a, b) => norm(b.name).startsWith(t) - norm(a.name).startsWith(t)).slice(0, 5) : [];
  $('#hits').hidden = !raw; $('#hits').innerHTML = r.map(c => `<li><button type="button" data-hit="${c.id}">${kind(c.id) ? '' : flag(c.id, 32)}${esc(c.name)}</button></li>`).join('') || '<li style="padding:10px 14px">No match</li>'; return r};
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
