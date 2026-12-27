"""Australian towns and cities: works out 2021 Census populations and positions, and writes ../towns.js.
    pip install pyarrow shapely && python build-towns.py WORKDIR
Sources: ABS town boundaries (urban centres and localities) and block counts, 2021 Census (CC BY 4.0); Geoscape locality points (CC BY 4.0), both from the
open data of github.com/minus34/gnaf-loader; state borders from Natural Earth 1:10m. Downloads are kept in WORKDIR and reused."""
import collections, concurrent.futures as cf, json, math, os, re, sys, urllib.request
import numpy as np
import pyarrow as pa, pyarrow.fs as fs, pyarrow.parquet as pq
import shapely
from shapely.geometry import MultiPolygon, Point, shape
from shapely.strtree import STRtree

work = sys.argv[1]
STATES = {'WA': ('a-wa', 'Western Australia', 'Perth'), 'NSW': ('a-nsw', 'New South Wales', 'Sydney'), 'ACT': ('a-nsw', 'Australian Capital Territory', 'Canberra'), 'VIC': ('a-vic', 'Victoria', 'Melbourne'),
          'QLD': ('a-qld', 'Queensland', 'Brisbane'), 'SA': ('a-sa', 'South Australia', 'Adelaide'), 'TAS': ('a-tas', 'Tasmania', 'Hobart'), 'NT': ('a-nt', 'Northern Territory', 'Darwin')}
# The set, chosen by hand: the larger places in each state, and small ones that are far from anywhere or well known
TOWNS = {
    'WA': 'Perth, Mandurah, Bunbury, Geraldton, Albany, Kalgoorlie-Boulder, Busselton, Karratha, Port Hedland, Broome, Esperance, Margaret River, Collie, Northam, Kununurra, Newman, Carnarvon, Manjimup, Pinjarra, Narrogin, Katanning, Derby, '
          'Denmark, Tom Price, Exmouth, York, Merredin, Bridgetown, Jurien Bay, Halls Creek, Moora, Paraburdoo, Wagin, Mount Barker, Kalbarri, Augusta, Fitzroy Crossing, Onslow, Wyndham, Meekatharra, Mount Magnet, Leonora, Laverton, '
          'Norseman, Southern Cross, Coolgardie, Denham, Coral Bay, Lancelin, Hyden, Ravensthorpe, Marble Bar, Eucla, Dunsborough, Dongara, Harvey, Donnybrook, Waroona, '
          'Dampier, Wickham, Roebourne, Kambalda, Toodyay, Beverley, Kojonup, Northampton, Pemberton, Walpole, Lake Grace, Bremer Bay, Hopetoun, Cervantes, Cue',
    'NSW': 'Sydney, Newcastle, Central Coast, Wollongong, Maitland, Tweed Heads, Albury, Coffs Harbour, Wagga Wagga, Port Macquarie, Orange, Dubbo, Queanbeyan, Bathurst, Tamworth, Nowra, Katoomba, Lismore, Bowral, Goulburn, Cessnock, Armidale, Griffith, '
           'Forster, Ballina, Taree, Broken Hill, Grafton, Kempsey, Batemans Bay, Mudgee, Byron Bay, Lithgow, Singleton, Muswellbrook, Parkes, Forbes, Inverell, Gunnedah, Cowra, Young, Leeton, Moree, Deniliquin, Cooma, Narrabri, Cobar, Bega, Eden, '
           'Tumut, Glen Innes, Tenterfield, Bourke, Walgett, Lightning Ridge, Hay, Jindabyne, West Wyalong',
    'ACT': 'Canberra',
    'VIC': 'Melbourne, Geelong, Ballarat, Bendigo, Shepparton, Wodonga, Mildura, Warrnambool, Traralgon, Torquay, Wangaratta, Warragul, Horsham, Sale, Echuca, Bairnsdale, Colac, Swan Hill, Castlemaine, Portland, Benalla, Hamilton, Healesville, Wonthaggi, '
           'Maryborough, Ararat, Cowes, Lakes Entrance, Seymour, Stawell, Yarrawonga, Kyneton, Mansfield, Daylesford, Kerang, Port Fairy, Beechworth, Bright, Lorne, Apollo Bay, Mallacoota, Ouyen, Nhill',
    'QLD': 'Brisbane, Gold Coast, Sunshine Coast, Ipswich, Townsville, Cairns, Toowoomba, Mackay, Rockhampton, Hervey Bay, Bundaberg, Gladstone, Maryborough, Gympie, Yeppoon, Mount Isa, Warwick, Emerald, Dalby, Airlie Beach, Kingaroy, Bowen, Moranbah, Mareeba, Ayr, '
           'Charters Towers, Atherton, Innisfail, Roma, Chinchilla, Biloela, Goondiwindi, Stanthorpe, Port Douglas, Blackwater, Ingham, Weipa, Longreach, Charleville, Cloncurry, St George, Clermont, Cooktown, Thursday Island, Winton, Hughenden, '
           'Barcaldine, Cunnamulla, Normanton, Birdsville',
    'SA': 'Adelaide, Gawler, Mount Gambier, Mount Barker, Whyalla, Murray Bridge, Victor Harbor, Port Lincoln, Port Pirie, Port Augusta, Goolwa, Tanunda, Naracoorte, Millicent, Renmark, Kadina, Loxton, Roxby Downs, Clare, Bordertown, Ceduna, Kingscote, '
          'Coober Pedy, Peterborough, Kingston SE, Robe, Streaky Bay, Yorketown, Hawker, Woomera, Marree, Oodnadatta',
    'TAS': 'Hobart, Launceston, Devonport, Burnie, Ulverstone, New Norfolk, Wynyard, George Town, Smithton, Deloraine, Huonville, Scottsdale, Queenstown, St Helens, Campbell Town, Bicheno, Swansea, Oatlands, Strahan, Stanley, Port Arthur, Currie, Whitemark',
    'NT': 'Darwin, Alice Springs, Katherine, Nhulunbuy, Tennant Creek, Wurrumiyanga, Galiwinku, Maningrida, Wadeye, Ngukurr, Yulara, Borroloola, Jabiru, Alyangula, Yuendumu, Hermannsburg, Mataranka, Elliott, Timber Creek',
}
IN = {'Central Coast': 'Gosford', 'Gold Coast': 'Surfers Paradise', 'Sunshine Coast': 'Maroochydore', 'Kalgoorlie-Boulder': 'Kalgoorlie', 'Canberra': 'City', 'Hervey Bay': 'Pialba', 'Kambalda': 'Kambalda West'}  # the suburb where the dot goes
SHORT = {'WA': 'WA', 'SA': 'SA', 'VIC': 'Vic', 'QLD': 'Qld', 'NSW': 'NSW', 'TAS': 'Tas', 'NT': 'NT'}
PARTS = {'Kambalda': ['Kambalda West', 'Kambalda East (L)']}  # counted separately in the Census
COUNCIL = {'Mandurah', 'Ipswich'}  # part of Perth and Brisbane in the Census town boundaries, so counted by council area
ALSO = {'Dongara': ['Port Denison', 'Dongara Port Denison'], 'Kalgoorlie-Boulder': ['Kalgoorlie', 'Kal'], 'Central Coast': ['Gosford'], 'Tweed Heads': ['Tweed'], 'Wagga Wagga': ['Wagga'], 'Alice Springs': ['Alice'], 'Sunshine Coast': ['Maroochydore'], 'Gold Coast': ['Surfers Paradise'], 'Denham': ['Shark Bay'],
        'Wurrumiyanga': ['Nguiu'], 'Nhulunbuy': ['Gove'], 'Hermannsburg': ['Ntaria'], 'Yulara': ['Ayers Rock', 'Uluru'], 'Kingston SE': ['Kingston'], 'Cowes': ['Phillip Island'], 'Kingscote': ['Kangaroo Island'], 'Currie': ['King Island'], 'Whitemark': ['Flinders Island'],
        'Thursday Island': ['Waiben'], 'Wadeye': ['Port Keats'], 'Galiwinku': ['Elcho Island']}


def table(folder, cols, name):
    path = os.path.join(work, name)
    if not os.path.exists(path):
        s3 = fs.S3FileSystem(anonymous=True, region='ap-southeast-2')
        found = [f.path for f in s3.get_file_info(fs.FileSelector('minus34.com/opendata/' + folder)) if f.path.endswith('.parquet') and '/part-' in f.path]
        with cf.ThreadPoolExecutor(8) as ex:
            pq.write_table(pa.concat_tables(list(ex.map(lambda p: pq.read_table(p, filesystem=s3, columns=cols), found))), path)
    return pq.read_table(path)


# Block counts, added up per small area (SA1), then per town: a town is made of whole small areas
blocks = table('geoscape-202611/geoparquet/abs_2021_mb', ['mb21_code', 'sa1_21code', 'mb21_pop', 'geom_bbox', 'state'], 'mb.parquet')
box = blocks['geom_bbox'].combine_chunks(); every = lambda k: box.field(k).to_numpy(zero_copy_only=False)
size = (every('xmax') - every('xmin')) * (every('ymax') - every('ymin')); code = blocks['mb21_code'].to_numpy()
first = np.lexsort((-size, code)); first = first[np.r_[True, np.diff(code[first]) > 0]]  # a block in several pieces has a row for each: take the largest
at = lambda k: every(k)[first]
pop, area = blocks['mb21_pop'].to_numpy()[first], np.array(blocks['sa1_21code'].to_pylist())[first]
points = shapely.points((at('xmin') + at('xmax')) / 2, (at('ymin') + at('ymax')) / 2); lived = pop > 0
print('people counted', pop.sum())


total = collections.Counter()
for a, p in zip(area[lived], pop[lived]):
    total[a] += int(p)


def areas():  # a point inside each small area (the largest piece, if it has several)
    path = os.path.join(work, 'sa1.json')
    if not os.path.exists(path):
        s3 = fs.S3FileSystem(anonymous=True, region='ap-southeast-2'); best = {}

        def one(p):
            t = pq.read_table(p, filesystem=s3, columns=['sa1_code_2021', 'geom']); g = shapely.from_wkb(t['geom'].to_pylist())
            return zip(t['sa1_code_2021'].to_pylist(), shapely.area(g), shapely.point_on_surface(g))
        with cf.ThreadPoolExecutor(7) as ex:
            for part in ex.map(one, [f.path for f in s3.get_file_info(fs.FileSelector('minus34.com/opendata/census-2021/geoparquet/sa1_2021_aust')) if f.path.endswith('.parquet') and '/part-' in f.path]):
                for c, size, at in part:
                    if at is not None and (c not in best or size > best[c][0]):
                        best[c] = (size, at.x, at.y)
        json.dump({c: v[1:] for c, v in best.items()}, open(path, 'w'))
    return json.load(open(path))


def count(shapes, whole):
    out = collections.Counter()
    if whole:
        inside = areas(); codes = [c for c in inside if total[c]]; hit, i = STRtree(shapes).query(shapely.points([inside[c] for c in codes]), predicate='within')
        for h, j in zip(hit, i):
            out[j] += total[codes[h]]
    else:  # councils and suburbs cut across small areas: go by the middle of each block
        where = np.flatnonzero(lived); hit, i = STRtree(shapes).query(points[where], predicate='within')
        for h, j in zip(hit, i):
            out[j] += int(pop[where[h]])
    return out


def joined(rows, key):  # these too have a row for each piece
    by = collections.defaultdict(list)
    for r in rows:
        if r['geom']:
            by[tuple(r[k] for k in key)].append(shapely.make_valid(shapely.from_wkb(r['geom'])))
    return [dict(zip(key, k)) for k in by], [shapely.union_all(g) for g in by.values()]


towns, shapes = joined([r for r in table('census-2021/geoparquet/ucl_2021_aust', ['ucl_code_2021', 'ucl_name_2021', 'sos_name_2021', 'state_name_2021', 'geom'], 'ucl.parquet').to_pylist() if 'Remainder' not in r['ucl_name_2021']], ['ucl_name_2021', 'state_name_2021']); people = count(shapes, True)
councils, cshapes = joined([r for r in table('census-2021/geoparquet/lga_2021_aust', ['lga_name_2021', 'state_name_2021', 'geom'], 'lga.parquet').to_pylist() if r['lga_name_2021'] in COUNCIL], ['lga_name_2021', 'state_name_2021'])
cpeople = count(cshapes, False)
suburbs = [r for r in table('census-2021/geoparquet/sal_2021_aust', ['sal_name_2021', 'state_name_2021', 'geom'], 'sal.parquet').to_pylist() if r['geom']]
spots = collections.defaultdict(list)
for r in table('geoscape-202611/geoparquet/localities', ['locality_name', 'state', 'latitude', 'longitude', 'address_count'], 'loc.parquet').to_pylist():
    if r['longitude']:
        spots[r['locality_name'].title(), r['state']].append((r['address_count'] or 0, Point(r['longitude'], r['latitude'])))
plain = lambda n: re.sub(r' \((?!.*Part).*?\)', '', n)


def km(a, b):
    f, g = math.radians(a.y), math.radians(b.y)
    return 6371 * math.acos(min(1, math.sin(f) * math.sin(g) + math.cos(f) * math.cos(g) * math.cos(math.radians(a.x - b.x))))


def way(a, b):  # compass direction from a to b
    f, g, d = math.radians(a.y), math.radians(b.y), math.radians(b.x - a.x)
    t = math.degrees(math.atan2(math.sin(d) * math.cos(g), math.cos(f) * math.sin(g) - math.sin(f) * math.cos(g) * math.cos(d)))
    return ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][round(t / 45) % 8]


tidy = lambda n: int(round(n, -2) if n >= 1000 else round(n, -1)) if n >= 100 else int(n)
rows, notes, wanted = [], [], [(s, n.strip()) for s, ns in TOWNS.items() for n in ns.split(',')]
twice = {n for n, c in collections.Counter(n for _, n in wanted).items() if c > 1}
for state, name in wanted:
    zone, long, _ = STATES[state]
    here = [p for _, p in sorted(spots[IN.get(name, name).title(), state], key=lambda t: -t[0])]
    found = [i for i, r in enumerate(towns) if r['state_name_2021'] == long and name.lower().replace('-', ' - ') in re.split(r' \(L\)| \(|\)', r['ucl_name_2021'].lower()) + [re.sub(r' \(.*?\)', '', r['ucl_name_2021'].lower())]
             or r['state_name_2021'] == long and name.lower() in [p.strip().lower() for q in re.split(r'[()]', r['ucl_name_2021']) for p in re.split(r' - | Part', q)]]
    if name in PARTS:
        found = [next(i for i, r in enumerate(towns) if r['ucl_name_2021'] == q and r['state_name_2021'] == long) for q in PARTS[name]]
    elif len(found) > 1:
        found.sort(key=lambda i: -people[i])
    src = ''
    if name in COUNCIL:
        n = next(cpeople[i] for i, r in enumerate(councils) if r['lga_name_2021'] == name); spot = here[0]; src = 'council area'
    elif found:
        n = sum(people[i] for i in found) if name in PARTS else people[found[0]]; g = shapes[found[0]]
        part = max(getattr(g, 'geoms', [g]), key=lambda p: p.area)
        spot = here[0] if here and g.distance(here[0]) < .01 else part.centroid if part.contains(part.centroid) else part.representative_point()
        src = towns[found[0]]['ucl_name_2021']
    else:
        s = [r for r in suburbs if r['state_name_2021'] == long and re.sub(r' \(.*', '', r['sal_name_2021']) == name]
        n = count(joined(s, ['sal_name_2021'])[1], False)[0]; spot = here[0]; src = 'SUBURB ' + s[0]['sal_name_2021']; notes.append(f'{name}: {src}')
    rows.append(dict(name=f'{name} ({SHORT[state]})' if name in twice else name, short=name, region=zone, state=long, pop=tidy(n), raw=n, at=spot, src=src, also=ALSO.get(name, []) + ([name] if name in twice else []), capital=name == STATES[state][2]))
capital = {STATES[s][1]: next(r['at'] for r in rows if r['short'] == STATES[s][2]) for s in STATES}
for r in rows:
    r['id'] = 'a-' + re.sub('[^a-z]+', '-', r['name'].lower()).strip('-')
assert len({r['id'] for r in rows}) == len(rows)
for r in rows:
    d = km(capital[r['state']], r['at']); r['km'] = 0 if r['capital'] else int(round(d, -1) if d >= 100 else round(d)); r['dir'] = '' if r['capital'] else way(capital[r['state']], r['at'])
    r['near'] = [o['id'] for o in sorted((o for o in rows if o is not r), key=lambda o: km(o['at'], r['at']))[:4]]
    r['level'] = 1 if r['capital'] or r['pop'] >= 250000 else 2 if r['pop'] >= 20000 else 3
    r['big'] = int(r['capital'] or r['pop'] >= 45000)
color = {}; place = {r['id']: r['at'] for r in rows}
for r in rows:  # nearby dots differ
    close = sorted((i for i in color), key=lambda i: km(place[i], r['at']))[:9]
    color[r['id']] = min(range(6), key=lambda c: (sum(1 / (30 + km(place[i], r['at'])) for i in close if color[i] == c), sum(v == c for v in color.values())))

path = os.path.join(work, 'ne_10m_admin_1_states_provinces.geojson')
if not os.path.exists(path):
    urllib.request.urlretrieve('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_admin_1_states_provinces.geojson', path)
borders = collections.defaultdict(list)
for f in json.load(open(path))['features']:
    if f['properties']['iso_a2'] == 'AU' and f['properties']['name'] in [s[1] for s in STATES.values()] + ['Jervis Bay Territory']:
        borders[f['properties']['name'].replace('Jervis Bay Territory', 'New South Wales')].append(shapely.make_valid(shape(f['geometry'])))
names = list(borders); simple = shapely.coverage_simplify([shapely.union_all(borders[n]) for n in names], .012)
out = {}
for n, g in zip(names, simple):
    ps = [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon' and (p.area > .0015) and p.centroid.y > -44.2]
    ps = [p for p in ps if p.bounds[1] > -44.2 and p.bounds[2] < 155]
    enc = []
    for p in sorted(ps, key=lambda p: -p.area):
        rings = []
        for ring in [shapely.geometry.polygon.orient(p, -1).exterior, *shapely.geometry.polygon.orient(p, -1).interiors]:
            q = [(round(x * 500), round(y * 500)) for x, y in ring.coords]; q = [q[0]] + [b for a, b in zip(q, q[1:]) if a != b]
            if len(q) > 3:
                rings.append([*q[0], *(v for a, b in zip(q, q[1:]) for v in (b[0] - a[0], b[1] - a[1]))])
        if rings:
            enc.append(rings)
    out[n] = enc
zone = {s[1]: s[0] for s in STATES.values()}
tint = {'Western Australia': 1, 'Northern Territory': 2, 'South Australia': 4, 'Queensland': 3, 'New South Wales': 0, 'Victoria': 5, 'Tasmania': 2, 'Australian Capital Territory': 1}
line = lambda r: json.dumps({k: r[k] for k in ('id', 'name', 'region', 'state', 'pop', 'km', 'dir', 'level', 'big', 'near', 'also')} | {'color': color[r['id']], 'at': [round(r['at'].x, 3), round(r['at'].y, 3)]} | ({'capital': 1} if r['capital'] else {}), separators=(',', ':'), ensure_ascii=False)
js = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../towns.js')
open(js, 'w').write('// Generated by tools/build-towns.py. Populations: 2021 Census, Australian Bureau of Statistics (CC BY 4.0), rounded. Places: Geoscape localities (CC BY 4.0). State borders: Natural Earth. `area`: rings as a start, then steps, in units of 0.002 degrees.\nconst TOWNS = [\n'
                    + ',\n'.join(line(r) for r in sorted(rows, key=lambda r: -r['pop'])) + '\n];\nconst AUSTRALIA = [\n' + ',\n'.join(json.dumps({'name': n, 'zone': zone[n], 'tint': tint[n], 'area': out[n]}, separators=(',', ':')) for n in names) + '\n];\n')
print(len(rows), 'places', os.path.getsize(js) >> 10, 'KB', collections.Counter(r['region'] for r in rows), 'big', sum(r['big'] for r in rows)); print(notes)
for s in STATES.values():
    print('==', s[1], '; '.join(f"{r['short']} {r['raw']} {r['km']}{''.join(w[:1] for w in r['dir'].split('-'))}" + ('' if r['src'].split(' (')[0] == r['short'] else f" [{r['src']}]") for r in rows if r['state'] == s[1]))
