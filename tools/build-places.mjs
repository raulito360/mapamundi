// Step 2 of the states and Buenos Aires maps: node build-places.mjs WORKDIR (after build-places.py). Writes ../states.js and ../baires.js.
//   npm i --no-save topojson-server@3 topojson-client@3   (or set MODULES)
import {createRequire} from 'module'; import fs from 'fs'; import path from 'path'; import {fileURLToPath} from 'url';
import {colorize} from './colors.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), mods = process.env.MODULES || path.join(here, 'node_modules'), require = createRequire(import.meta.url);
const {topology} = require(path.join(mods, 'topojson-server')), {feature} = require(path.join(mods, 'topojson-client'));
const raw = JSON.parse(fs.readFileSync(path.join(process.argv[2], 'places-raw.json'), 'utf8'));
const slug = n => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, '-');
const table = t => Object.fromEntries(t.trim().split(/\s*[|\n]\s*/).map(x => x.split(': ')));

// Capitals of states and provinces
const CAP = {us: table(`Alabama: Montgomery|Alaska: Juneau|Arizona: Phoenix|Arkansas: Little Rock|California: Sacramento|Colorado: Denver|Connecticut: Hartford|Delaware: Dover|Florida: Tallahassee|Georgia: Atlanta
Hawaii: Honolulu|Idaho: Boise|Illinois: Springfield|Indiana: Indianapolis|Iowa: Des Moines|Kansas: Topeka|Kentucky: Frankfort|Louisiana: Baton Rouge|Maine: Augusta|Maryland: Annapolis
Massachusetts: Boston|Michigan: Lansing|Minnesota: Saint Paul|Mississippi: Jackson|Missouri: Jefferson City|Montana: Helena|Nebraska: Lincoln|Nevada: Carson City|New Hampshire: Concord|New Jersey: Trenton
New Mexico: Santa Fe|New York: Albany|North Carolina: Raleigh|North Dakota: Bismarck|Ohio: Columbus|Oklahoma: Oklahoma City|Oregon: Salem|Pennsylvania: Harrisburg|Rhode Island: Providence|South Carolina: Columbia
South Dakota: Pierre|Tennessee: Nashville|Texas: Austin|Utah: Salt Lake City|Vermont: Montpelier|Virginia: Richmond|Washington: Olympia|West Virginia: Charleston|Wisconsin: Madison|Wyoming: Cheyenne`),
ca: table(`Alberta: Edmonton|British Columbia: Victoria|Manitoba: Winnipeg|New Brunswick: Fredericton|Newfoundland and Labrador: St. John’s|Northwest Territories: Yellowknife|Nova Scotia: Halifax|Nunavut: Iqaluit
Ontario: Toronto|Prince Edward Island: Charlottetown|Quebec: Quebec City|Saskatchewan: Regina|Yukon: Whitehorse`),
id: table(`Aceh: Banda Aceh|Bali: Denpasar|Bangka Belitung Islands: Pangkalpinang|Banten: Serang|Bengkulu: Bengkulu|Central Java: Semarang|Central Kalimantan: Palangka Raya|Central Papua: Nabire|Central Sulawesi: Palu
East Java: Surabaya|East Kalimantan: Samarinda|East Nusa Tenggara: Kupang|Gorontalo: Gorontalo|Highland Papua: Wamena|Jakarta: Jakarta|Jambi: Jambi|Lampung: Bandar Lampung|Maluku: Ambon|North Kalimantan: Tanjung Selor
North Maluku: Sofifi|North Sulawesi: Manado|North Sumatra: Medan|Papua: Jayapura|Riau: Pekanbaru|Riau Islands: Tanjungpinang|South Kalimantan: Banjarbaru|South Papua: Merauke|South Sulawesi: Makassar
South Sumatra: Palembang|Southeast Sulawesi: Kendari|Southwest Papua: Sorong|West Java: Bandung|West Kalimantan: Pontianak|West Nusa Tenggara: Mataram|West Papua: Manokwari|West Sulawesi: Mamuju|West Sumatra: Padang|Yogyakarta: Yogyakarta`),
cl: table(`Arica y Parinacota: Arica|Tarapacá: Iquique|Antofagasta: Antofagasta|Atacama: Copiapó|Coquimbo: La Serena|Valparaíso: Valparaíso|Santiago Metropolitan Region: Santiago|O’Higgins: Rancagua|Maule: Talca|Ñuble: Chillán
Biobío: Concepción|Araucanía: Temuco|Los Ríos: Valdivia|Los Lagos: Puerto Montt|Aysén: Coyhaique|Magallanes: Punta Arenas`),
uy: table(`Artigas: Artigas|Canelones: Canelones|Cerro Largo: Melo|Colonia: Colonia del Sacramento|Durazno: Durazno|Flores: Trinidad|Florida: Florida|Lavalleja: Minas|Maldonado: Maldonado|Montevideo: Montevideo
Paysandú: Paysandú|Río Negro: Fray Bentos|Rivera: Rivera|Rocha: Rocha|Salto: Salto|San José: San José de Mayo|Soriano: Mercedes|Tacuarembó: Tacuarembó|Treinta y Tres: Treinta y Tres`)};
// One or two main towns
const TOWN = {gb: table(`Bedfordshire: Bedford, Luton|Berkshire: Reading, Slough|Bristol: Bristol|Buckinghamshire: Milton Keynes, Aylesbury|Cambridgeshire: Cambridge, Peterborough|Cheshire: Chester, Warrington
Cornwall: Truro, Falmouth|Cumbria: Carlisle, Barrow-in-Furness|Derbyshire: Derby, Chesterfield|Devon: Exeter, Plymouth|Dorset: Bournemouth, Dorchester|Durham: Durham, Darlington|East Riding of Yorkshire: Hull, Beverley
East Sussex: Brighton, Hastings|Essex: Chelmsford, Southend-on-Sea|Gloucestershire: Gloucester, Cheltenham|Greater London: London|Greater Manchester: Manchester, Bolton|Hampshire: Southampton, Portsmouth
Herefordshire: Hereford, Leominster|Hertfordshire: Watford, St Albans|Isle of Wight: Newport, Ryde|Kent: Maidstone, Canterbury|Lancashire: Preston, Blackpool|Leicestershire: Leicester, Loughborough|Lincolnshire: Lincoln, Grimsby
Merseyside: Liverpool, Birkenhead|Norfolk: Norwich, Great Yarmouth|North Yorkshire: York, Middlesbrough|Northamptonshire: Northampton, Corby|Northumberland: Blyth, Morpeth|Nottinghamshire: Nottingham, Mansfield
Oxfordshire: Oxford, Banbury|Rutland: Oakham, Uppingham|Shropshire: Shrewsbury, Telford|Somerset: Taunton, Bath|South Yorkshire: Sheffield, Doncaster|Staffordshire: Stafford, Stoke-on-Trent|Suffolk: Ipswich, Lowestoft
Surrey: Guildford, Woking|Tyne and Wear: Newcastle upon Tyne, Sunderland|Warwickshire: Warwick, Nuneaton|West Midlands: Birmingham, Coventry|West Sussex: Crawley, Worthing|West Yorkshire: Leeds, Bradford
Wiltshire: Swindon, Salisbury|Worcestershire: Worcester, Redditch
Aberdeen: Aberdeen|Aberdeenshire: Peterhead, Inverurie|Angus: Arbroath, Forfar|Argyll and Bute: Helensburgh, Oban|Clackmannanshire: Alloa|Dumfries and Galloway: Dumfries, Stranraer|Dundee: Dundee|East Ayrshire: Kilmarnock
East Dunbartonshire: Bearsden, Kirkintilloch|East Lothian: Musselburgh, Haddington|East Renfrewshire: Newton Mearns, Barrhead|Edinburgh: Edinburgh|Falkirk: Falkirk, Grangemouth|Fife: Dunfermline, Kirkcaldy|Glasgow: Glasgow
Highland: Inverness, Fort William|Inverclyde: Greenock|Midlothian: Dalkeith, Penicuik|Moray: Elgin, Forres|North Ayrshire: Irvine, Kilwinning|North Lanarkshire: Cumbernauld, Motherwell|Orkney: Kirkwall|Outer Hebrides: Stornoway
Perth and Kinross: Perth|Renfrewshire: Paisley|Scottish Borders: Hawick, Galashiels|Shetland: Lerwick|South Ayrshire: Ayr|South Lanarkshire: East Kilbride, Hamilton|Stirling: Stirling|West Dunbartonshire: Clydebank, Dumbarton
West Lothian: Livingston, Bathgate
Anglesey: Holyhead, Llangefni|Blaenau Gwent: Ebbw Vale|Bridgend: Bridgend, Porthcawl|Caerphilly: Caerphilly, Blackwood|Cardiff: Cardiff|Carmarthenshire: Llanelli, Carmarthen|Ceredigion: Aberystwyth, Cardigan|Conwy: Llandudno, Colwyn Bay
Denbighshire: Rhyl, Denbigh|Flintshire: Connah’s Quay, Mold|Gwynedd: Bangor, Caernarfon|Merthyr Tydfil: Merthyr Tydfil|Monmouthshire: Abergavenny, Chepstow|Neath Port Talbot: Neath, Port Talbot|Newport: Newport
Pembrokeshire: Haverfordwest, Milford Haven|Powys: Newtown, Brecon|Rhondda Cynon Taf: Pontypridd, Aberdare|Swansea: Swansea|Torfaen: Cwmbran, Pontypool|Vale of Glamorgan: Barry, Penarth|Wrexham: Wrexham
Antrim and Newtownabbey: Newtownabbey, Antrim|Ards and North Down: Bangor, Newtownards|Armagh City, Banbridge and Craigavon: Craigavon, Armagh|Belfast: Belfast|Causeway Coast and Glens: Coleraine, Ballymoney
Derry City and Strabane: Derry, Strabane|Fermanagh and Omagh: Enniskillen, Omagh|Lisburn and Castlereagh: Lisburn|Mid and East Antrim: Ballymena, Larne|Mid Ulster: Cookstown, Dungannon|Newry, Mourne and Down: Newry, Downpatrick`),
b: table(`Almirante Brown: Adrogué|Avellaneda: Avellaneda|Berazategui: Berazategui|Esteban Echeverría: Monte Grande|Ezeiza: Ezeiza|Florencio Varela: Florencio Varela|General San Martín: San Martín|Hurlingham: Hurlingham|Ituzaingó: Ituzaingó
José C. Paz: José C. Paz|La Matanza: San Justo|Lanús: Lanús|Lomas de Zamora: Lomas de Zamora|Malvinas Argentinas: Los Polvorines|Merlo: Merlo|Moreno: Moreno|Morón: Morón|Quilmes: Quilmes|San Fernando: San Fernando
San Isidro: San Isidro|San Miguel: San Miguel|Tigre: Tigre|Tres de Febrero: Caseros|Vicente López: Olivos`)};
// Other names accepted when typing
const ALSO = {'s-ca-quebec': ['Québec'], 's-ca-newfoundland-and-labrador': ['Newfoundland'], 's-gb-durham': ['County Durham'], 's-gb-east-riding-of-yorkshire': ['East Riding', 'East Yorkshire'], 's-gb-greater-london': ['London'],
  's-gb-greater-manchester': ['Manchester'], 's-gb-outer-hebrides': ['Na h-Eileanan Siar', 'Western Isles'], 's-gb-anglesey': ['Isle of Anglesey', 'Ynys Mon'], 's-gb-scottish-borders': ['Borders'], 's-gb-highland': ['Highlands'],
  's-gb-derry-city-and-strabane': ['Derry', 'Londonderry', 'Derry and Strabane'], 's-gb-armagh-city-banbridge-and-craigavon': ['Armagh', 'Armagh Banbridge and Craigavon'], 's-gb-newry-mourne-and-down': ['Newry'], 's-gb-antrim-and-newtownabbey': ['Antrim'],
  's-gb-causeway-coast-and-glens': ['Causeway Coast'], 's-gb-fermanagh-and-omagh': ['Fermanagh'], 's-gb-lisburn-and-castlereagh': ['Lisburn'], 's-gb-ards-and-north-down': ['Ards'], 's-gb-rhondda-cynon-taf': ['Rhondda'],
  's-id-bangka-belitung-islands': ['Bangka Belitung', 'Bangka'], 's-id-riau-islands': ['Kepri'], 's-cl-santiago-metropolitan-region': ['Santiago', 'Santiago Metropolitan', 'Metropolitan Region', 'Región Metropolitana', 'Metropolitana', 'Región Metropolitana de Santiago'],
  's-cl-arica-y-parinacota': ['Arica and Parinacota', 'Arica'], 's-cl-araucania': ['La Araucanía'], 's-cl-biobio': ['Bío Bío'], 's-cl-aysen': ['Aisén'], 's-cl-magallanes': ['Magellan', 'Magallanes y Antártica Chilena'], 's-cl-o-higgins': ['Libertador General Bernardo O’Higgins', 'Libertador'], 'b-monserrat': ['Montserrat'], 'b-la-paternal': ['Paternal'], 'b-la-boca': ['Boca'], 'b-nueva-pompeya': ['Pompeya'], 'b-general-san-martin': ['San Martín'], 'b-san-nicolas': ['Microcentro']};
const NATION = {'GB-ENG': 's-gb-eng', 'GB-SCT': 's-gb-sct', 'GB-WLS': 's-gb-wls', 'GB-NIR': 's-gb-nir'};
const round = n => n < 10 ? +n.toFixed(1) : +n.toPrecision(3);
const F = (g, i, p = {}) => ({type: 'Feature', id: i, properties: p, geometry: g}), FC = f => ({type: 'FeatureCollection', features: f});
const used = new Set();
function build(key) {
  const set = raw[key], pre = key === 'b' ? 'b-' : `s-${key}-`, id = n => pre + slug(n), P = set.places.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  if (new Set(P.map(p => id(p.name))).size !== P.length) throw Error('duplicate in ' + key);
  const layers = {places: FC(P.map(p => F(p.geometry, id(p.name)))), other: FC(set.other.map(o => F(o.geometry, undefined, {name: o.name})))};
  if (set.water?.coordinates.length) layers.water = FC([F(set.water)]);
  const t = topology(layers, key === 'us' ? 1e5 : 2e4), mid = {}; delete t.bbox;
  for (const f of feature(t, t.objects.places).features) {const r = f.geometry.coordinates.flat(f.geometry.type === 'Polygon' ? 0 : 1).sort((a, b) => b.length - a.length)[0]; mid[f.id] = [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length]}
  const by = Object.fromEntries(P.map(p => [id(p.name), p])), span = key === 'b' ? 100 : key === 'gb' || key === 'uy' ? 8 : key === 'id' || key === 'cl' ? 3 : 1.5;
  const color = colorize(Object.keys(by), i => by[i].near.map(id), (a, b) => Math.hypot((mid[a][0] - mid[b][0]) * Math.cos(mid[a][1] / 57.3), mid[a][1] - mid[b][1]) * span);
  const list = P.map(p => {
    const i = id(p.name), cap = CAP[key]?.[p.name], town = TOWN[key]?.[p.name];
    if (key !== 'b' ? !cap && !town : p.zone === 'b-around' && !town) throw Error('no capital or town: ' + p.name);
    if (ALSO[i]) used.add(i);
    return {id: i, name: p.name, region: p.zone || NATION[p.nation] || `s-${key}`, ...(cap ? {seat: cap} : {}), ...(town ? {town: town.split(', ')} : {}), ...(p.comuna ? {comuna: p.comuna} : {}), ...(p.local && p.local !== p.name ? {local: p.local} : {}), ...(p.km !== undefined ? {km: p.km, dir: p.dir} : {}),
      also: [...(ALSO[i] || []), ...(p.local && p.local !== p.name ? [p.local] : [])], area: round(p.area), near: p.near.map(id), color: color[i]};
  });
  const lost = t.objects.places.geometries.filter(g => !g.arcs?.length).map(g => g.id);
  console.log(key, list.length, 'places', JSON.stringify(t).length >> 10, 'KB', 'lost', lost); return {list, t};
}
const st = Object.fromEntries(['us', 'ca', 'id', 'cl', 'uy', 'gb'].map(k => [k, build(k)])), ba = build('b');
for (const [k, tables] of [['us', CAP.us], ['ca', CAP.ca], ['id', CAP.id], ['cl', CAP.cl], ['uy', CAP.uy], ['gb', TOWN.gb], ['b', TOWN.b]]) for (const n in tables) if (!raw[k].places.some(p => p.name === n)) throw Error(`not on the map: ${n}`);
for (const i in ALSO) if (!used.has(i)) throw Error('not on the map: ' + i);
const lines = l => '[\n' + l.map(x => JSON.stringify(x)).join(',\n') + '\n]';
fs.writeFileSync(path.join(here, '../states.js'), `// Generated by tools/build-places.py and build-places.mjs. Boundaries of the United States and Canada: Natural Earth 1:10m. United Kingdom, Indonesia, Chile and Uruguay: Overture Maps (ODbL).
const STATES = ${lines(Object.values(st).flatMap(s => s.list))};\nconst STATE_MAPS = ${JSON.stringify(Object.fromEntries(Object.entries(st).map(([k, s]) => ['s-' + k, s.t])))};\n`);
fs.writeFileSync(path.join(here, '../baires.js'), `// Generated by tools/build-places.py and build-places.mjs. Boundaries: Overture Maps (ODbL).\nconst BARRIOS = ${lines(ba.list)};\nconst BAIRES = ${JSON.stringify(ba.t)};\n`);
for (const f of ['states.js', 'baires.js']) console.log(f, fs.statSync(path.join(here, '..', f)).size >> 10, 'KB');
