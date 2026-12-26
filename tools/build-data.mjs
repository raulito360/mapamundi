// Regenerates ../countries.js, ../world.js and ../flags.webp. Only needed when the source data changes.
//   npm i --no-save world-atlas@2 world-countries@5 topojson-client@3 flag-icons@7 playwright
//   node build-data.mjs            (set MODULES=/path/to/node_modules to use another install)
import {createRequire} from 'module';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {colorize} from './colors.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), out = path.join(here, '..');
const mods = process.env.MODULES || path.join(here, 'node_modules');
const require = createRequire(import.meta.url);
const json = p => JSON.parse(fs.readFileSync(path.join(mods, p), 'utf8'));
const topojson = require(path.join(mods, 'topojson-client'));

const all = json('world-countries/countries.json');
// 193 UN members plus Vatican City, Palestine, Kosovo and Taiwan
const list = all.filter(c => c.unMember || ['VA', 'PS', 'XK', 'TW'].includes(c.cca2));

// Capitals where the source is out of date or one name is not the whole story: [capital, note, also accepted]
const CAP = {
  GQ: ['Ciudad de la Paz', 'Replaced Malabo as capital in January 2026.', ['Malabo', 'Oyala', 'Djibloho']],
  SZ: ['Mbabane', 'Mbabane is the administrative capital; Lobamba is the royal and legislative one.', ['Lobamba']],
  ZA: ['Pretoria', 'Three capitals: Pretoria (executive), Cape Town (legislative), Bloemfontein (judicial).', ['Cape Town', 'Bloemfontein']],
  BO: ['Sucre', 'Sucre is the constitutional capital; the government sits in La Paz.', ['La Paz']],
  LK: ['Sri Jayawardenepura Kotte', 'The official capital, next to Colombo, the largest city.', ['Colombo', 'Kotte']],
  BJ: ['Porto-Novo', 'The official capital; the government sits in Cotonou.', ['Cotonou']],
  CI: ['Yamoussoukro', 'The official capital; Abidjan is the largest city.', ['Abidjan']],
  NR: ['Yaren', 'Nauru has no official capital; its government offices are in Yaren.', []],
  IL: ['Jerusalem', 'Its status as capital is disputed internationally.', []],
  PS: ['Ramallah', 'The administrative seat; East Jerusalem is claimed as capital.', ['Jerusalem', 'East Jerusalem']],
  MN: ['Ulaanbaatar', '', ['Ulan Bator']],
  US: ['Washington, D.C.', '', ['Washington', 'Washington DC']],
  SM: ['San Marino', '', ['City of San Marino']],
  KI: ['South Tarawa', '', ['Tarawa']],
  UA: ['Kyiv', '', ['Kiev']],
  MM: ['Naypyidaw', '', ['Nay Pyi Taw', 'Naypyitaw']],
  KZ: ['Astana', '', ['Nur-Sultan']],
};
const NAME = {CG: 'Congo (Brazzaville)', CD: 'DR Congo', CV: 'Cabo Verde', TR: 'Türkiye', MK: 'North Macedonia'};
const ALSO = {
  US: ['USA', 'US', 'America', 'United States of America'], GB: ['UK', 'Britain', 'Great Britain', 'England'],
  CD: ['DRC', 'Democratic Republic of the Congo', 'Congo Kinshasa', 'Zaire'],
  CG: ['Republic of the Congo', 'Congo Republic', 'Congo Brazzaville', 'Congo'],
  CV: ['Cape Verde'], CI: ["Côte d'Ivoire", 'Cote dIvoire'], SZ: ['Swaziland'], MM: ['Burma'], TR: ['Turkey'],
  CZ: ['Czech Republic'], TL: ['East Timor'], MK: ['Macedonia'], NL: ['Holland', 'The Netherlands'], AE: ['UAE', 'Emirates'],
  VA: ['Vatican', 'Holy See'], CF: ['CAR'], BA: ['Bosnia'], TT: ['Trinidad'], AG: ['Antigua'], KN: ['Saint Kitts'],
  VC: ['Saint Vincent'], ST: ['São Tomé'], PG: ['PNG'], FM: ['Federated States of Micronesia'], KR: ['Korea South'], KP: ['Korea North'],
};
const LANG = {BO: ['Spanish', '36 Indigenous languages']}; // lists the source has incomplete
const MORE = {ZA: ['South African Sign Language'], ZW: ['Nambya']};
const region = c => c.region === 'Americas' ? (c.subregion === 'South America' ? 'samerica' : 'namerica') : c.region.toLowerCase();

const byA3 = Object.fromEntries(all.map(c => [c.cca3, c]));
const inGame = new Set(list.map(c => c.cca2));
const countries = list.map(c => {
  const k = c.cca2, cap = CAP[k] || [c.capital[0], '', []];
  return {id: k, name: NAME[k] || c.name.common, full: c.name.official, cap: cap[0], note: cap[1], capAlso: cap[2], also: ALSO[k] || [],
    region: region(c), sub: c.subregion, area: c.area, lang: LANG[k] || [...Object.values(c.languages), ...(MORE[k] || [])],
    near: c.borders.map(b => byA3[b].cca2).filter(b => inGame.has(b))};
}).sort((a, b) => a.name.localeCompare(b.name, 'en'));

// Six map colours: neighbours always differ, and nearby islands too where possible
const at = Object.fromEntries(countries.map(c => [c.id, c])), spot = Object.fromEntries(list.map(c => [c.cca2, c.latlng]));
for (const c of countries) c.near = c.near.filter(n => at[n].near.includes(c.id)); // land borders only, listed on both sides
const color = colorize(countries.map(c => c.id), i => at[i].near, (a, b) => Math.hypot(spot[a][0] - spot[b][0], (spot[a][1] - spot[b][1]) * Math.cos(spot[a][0] / 57.3)));
for (const c of countries) c.color = color[c.id];

// Borders
const topo = json('world-atlas/countries-50m.json');
const geoms = topo.objects.countries.geometries;
const num = Object.fromEntries(all.map(c => [c.ccn3, c.cca2]));
const polys = g => g.type === 'Polygon' ? [g.arcs] : g.arcs || [];
const parts = {}, other = [];
const INTO = {Kosovo: 'XK', Somaliland: 'SO', 'N. Cyprus': 'CY'};
const TERR = {'S. Geo. and the Is.': 'South Georgia', 'Br. Indian Ocean Ter.': 'British Indian Ocean Territory', 'W. Sahara': 'Western Sahara (disputed)',
  'Wallis and Futuna Is.': 'Wallis and Futuna', 'Fr. Polynesia': 'French Polynesia', 'Fr. S. Antarctic Lands': 'French Southern Lands', 'Faeroe Is.': 'Faroe Islands',
  'Indian Ocean Ter.': 'Christmas and Cocos Islands', 'Heard I. and McDonald Is.': 'Heard and McDonald Islands', 'Siachen Glacier': 'Siachen Glacier (disputed)',
  'N. Mariana Is.': 'Northern Mariana Islands', 'St. Pierre and Miquelon': 'Saint Pierre and Miquelon', 'Macao': 'Macau'};
for (const g of geoms) {
  const n = g.properties.name, id = INTO[n] || (inGame.has(num[g.id]) ? num[g.id] : null);
  if (id) (parts[id] ||= []).push(...polys(g));
  else other.push({name: TERR[n] || n.replace(/\bIs\.$/, 'Islands').replace(/^U\.S\. /, 'US ').replace(/^St-/, 'Saint-'), arcs: polys(g)});
}
// The source draws Crimea as Russian; show it as Ukrainian, as recognised by the UN General Assembly.
const inCrimea = p => {const r = topojson.feature(topo, {type: 'Polygon', arcs: p}).geometry.coordinates[0];
  return r.every(([x, y]) => x > 32 && x < 37 && y > 44 && y < 46.5)};
const crimea = parts.RU.filter(inCrimea);
if (crimea.length < 1) throw Error('Crimea not found');
parts.RU = parts.RU.filter(p => !crimea.includes(p)); parts.UA.push(...crimea);
// Tuvalu is missing at 1:50m, so take it from 1:10m
const t10 = json('world-atlas/countries-10m.json');
const tv = topojson.feature(t10, t10.objects.countries.geometries.find(g => g.properties.name === 'Tuvalu')).geometry;
const {scale: [sx, sy], translate: [tx, ty]} = topo.transform;
for (const poly of tv.type === 'Polygon' ? [tv.coordinates] : tv.coordinates) (parts.TV ||= []).push(poly.map(ring => {
  let px = 0, py = 0;
  topo.arcs.push(ring.map(([x, y]) => {const a = Math.round((x - tx) / sx), b = Math.round((y - ty) / sy), d = [a - px, b - py]; px = a; py = b; return d}));
  return [topo.arcs.length - 1];
}));
const merged = ps => topojson.mergeArcs(topo, [{type: 'MultiPolygon', arcs: ps}]);
const missing = countries.filter(c => !parts[c.id]);
if (missing.length) throw Error('no shape: ' + missing.map(c => c.name));
const world = {type: 'Topology', transform: topo.transform, objects: {
  countries: {type: 'GeometryCollection', geometries: countries.map(c => {
    const own = parts[c.id];
    return {id: c.id, ...(['SO', 'CY', 'UA'].includes(c.id) ? merged(own) : {type: 'MultiPolygon', arcs: own})}})},
  other: {type: 'GeometryCollection', geometries: other.map(o => ({type: 'MultiPolygon', properties: {name: o.name}, arcs: o.arcs}))}},
  arcs: topo.arcs};

fs.writeFileSync(path.join(out, 'countries.js'), '// Generated by tools/build-data.mjs. One country per line; the order matches flags.webp.\nconst COUNTRIES = [\n' + countries.map(c => JSON.stringify(c)).join(',\n') + '\n];\n');
fs.writeFileSync(path.join(out, 'world.js'), '// Generated by tools/build-data.mjs: country borders (Natural Earth 1:50m) as TopoJSON.\nconst WORLD = ' + JSON.stringify(world) + ';\n');

// Flag sheet: 14 columns of 160x120 cells
const {chromium} = require(process.env.PLAYWRIGHT || 'playwright');
const b = await chromium.launch(), p = await b.newPage({viewport: {width: 2240, height: 120 * Math.ceil(countries.length / 14)}});
await p.setContent('<style>body{margin:0;display:grid;grid-template-columns:repeat(14,160px);grid-auto-rows:120px}img{width:160px;height:120px;display:block}</style>' + countries.map(c =>
  `<img src="data:image/svg+xml;base64,${fs.readFileSync(path.join(mods, 'flag-icons/flags/4x3', c.id.toLowerCase() + '.svg')).toString('base64')}">`).join(''), {waitUntil: 'load'});
await p.evaluate(() => Promise.all([...document.images].map(i => i.decode())));
const png = await p.screenshot();
const url = await p.evaluate(async s => {const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').drawImage(i, 0, 0); return c.toDataURL('image/webp', .88)}, png.toString('base64'));
fs.writeFileSync(path.join(out, 'flags.webp'), Buffer.from(url.split(',')[1], 'base64'));
await b.close();
console.log(countries.length, 'countries,', other.length, 'territories, crimea parts', crimea.length);
