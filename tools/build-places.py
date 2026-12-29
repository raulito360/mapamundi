"""Step 1 of the states and Buenos Aires maps: downloads boundaries and writes places-raw.json for build-places.mjs.
United States and Canada: Natural Earth 1:10m (public domain). United Kingdom, Indonesia, Chile, Uruguay and Buenos Aires: Overture Maps (ODbL).
    pip install pyarrow shapely && python build-places.py WORKDIR && node build-places.mjs WORKDIR
Downloads are kept in WORKDIR and reused."""
import collections, concurrent.futures as cf, json, math, os, sys, urllib.request
import numpy as np
import pyarrow as pa, pyarrow.fs as fs, pyarrow.parquet as pq
import shapely
from shapely.geometry import MultiPolygon, Point, box, mapping, shape
from shapely.ops import unary_union
from shapely.strtree import STRtree

work = sys.argv[1]
OVERTURE = 'overturemaps-us-west-2/release/2026-12-16.0/theme=divisions/type=division_area/'
NATURAL = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/'
BA = (-59.6, -35.6, -57.4, -34.0)
OBELISK = Point(-58.3816, -34.6037)


def natural(name):
    path = os.path.join(work, name + '.geojson')
    if not os.path.exists(path):
        urllib.request.urlretrieve(NATURAL + name + '.geojson', path)
    return json.load(open(path))['features']


def divisions(name, want):
    path = os.path.join(work, name + '.parquet')
    if not os.path.exists(path):
        s3 = fs.S3FileSystem(anonymous=True, region='us-west-2')

        def keep(c, s, b):
            return c in want and s in want[c] and (c != 'AR' or (b['xmin'] < BA[2] and b['xmax'] > BA[0] and b['ymin'] < BA[3] and b['ymax'] > BA[1]))

        def read(p):
            f, out = pq.ParquetFile(p, filesystem=s3), []
            col = [f.metadata.schema.column(i).path for i in range(f.metadata.num_columns)].index('country')
            for g in range(f.metadata.num_row_groups):
                st = f.metadata.row_group(g).column(col).statistics
                if st and st.has_min_max and not any(st.min <= c <= st.max for c in want):
                    continue
                t = f.read_row_group(g, columns=['country', 'subtype', 'bbox'])
                m = [keep(*r) for r in zip(*(t[k].to_pylist() for k in ('country', 'subtype', 'bbox')))]
                if any(m):
                    out.append(f.read_row_group(g).filter(pa.array(m)))
            return out
        paths = [f.path for f in s3.get_file_info(fs.FileSelector(OVERTURE)) if f.path.endswith('.parquet')]
        with cf.ThreadPoolExecutor(8) as ex:
            pq.write_table(pa.concat_tables([t for o in ex.map(read, paths) for t in o]), path)
    rows = [r for r in pq.read_table(path).to_pylist() if r['is_land']]
    for r in rows:
        r['name'], r['en'] = r['names']['primary'], dict(r['names']['common'] or []).get('en')
        r['geom'] = shapely.make_valid(shapely.from_wkb(r['geometry']))
    return rows


def km2(g):  # exact on a sphere: longitude and the sine of latitude make an equal-area map
    return shapely.transform(g, lambda p: np.column_stack([np.radians(p[:, 0]), np.sin(np.radians(p[:, 1]))])).area * 6371.007 ** 2


def polys(g, least=0.0):
    ps = [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon']
    big = [p for p in ps if km2(p) >= least]
    return MultiPolygon([shapely.geometry.polygon.orient(p, -1) for p in (big or sorted(ps, key=lambda p: -p.area)[:1])])  # clockwise, as d3 wants


def touching(shapes, gap, least):  # pairs that share more than `least` degrees of border, or face each other across less than twice `gap`
    names, wide = list(shapes), [shapely.buffer(g, gap, quad_segs=2) for g in shapes.values()]
    tree, near = STRtree(wide), collections.defaultdict(set)
    for i, n in enumerate(names):
        for j in tree.query(wide[i]):
            if i < j and wide[i].intersection(wide[j]).area > least * gap * 1.5:
                near[n].add(names[j]); near[names[j]].add(n)
    return near


def thin(shapes, step, least):  # drops detail along borders without opening gaps between neighbours, then the smallest islands
    k, out = list(shapes), shapely.coverage_simplify(list(shapes.values()), step)
    return {n: polys(shapely.make_valid(g), least) for n, g in zip(k, out)}


def pack(shapes, step, least, gap, share, thick=None):
    near = touching({n: g.simplify(gap / 4) for n, g in (thick or shapes).items()}, gap, share)
    slim = thin(shapes, step, least)
    return [{'name': n, 'area': km2(g), 'near': sorted(near[n]), 'geometry': mapping(slim[n])} for n, g in shapes.items()]


out = {}
# United States and Canada
states, dry = natural('ne_10m_admin_1_states_provinces'), natural('ne_10m_admin_1_states_provinces_lakes')
lakes = natural('ne_10m_lakes')
for key, a3, step, least in (('us', 'USA', .012, 60), ('ca', 'CAN', .03, 400)):
    named = lambda fs: {'DC' if f['properties']['iso_3166_2'] == 'US-DC' else f['properties']['name_en']: shapely.make_valid(shape(f['geometry'])) for f in fs if f['properties']['adm0_a3'] == a3}
    whole, land = named(states), named(dry)  # neighbours are worked out without the lakes, so only land borders count
    dc = whole.pop('DC', None); land.pop('DC', None)
    out[key] = {'places': pack(whole, step, least, .004, .05, land), 'other': [{'name': 'Washington DC (not a state)', 'geometry': mapping(polys(dc))}] if dc else []}

rows = divisions('divisions', {'GB': {'county'}, 'ID': {'region'}, 'AR': {'region', 'county', 'locality', 'macrohood'}})
# United Kingdom: England by ceremonial county, the rest by council area or district
COUNTY = {
    'Bedfordshire': 'Bedford|Central Bedfordshire|Luton', 'Berkshire': 'Bracknell Forest|Reading|Slough|West Berkshire|Windsor and Maidenhead|Wokingham',
    'Bristol': 'Bristol, City of', 'Buckinghamshire': 'Buckinghamshire|Milton Keynes', 'Cambridgeshire': 'Cambridgeshire|Peterborough',
    'Cheshire': 'Cheshire East|Cheshire West and Chester|Halton|Warrington', 'Cornwall': 'Cornwall|Isles of Scilly', 'Cumbria': 'Cumbria', 'Derbyshire': 'Derby|Derbyshire',
    'Devon': 'Devon|Plymouth|Torbay', 'Dorset': 'Bournemouth, Christchurch and Poole|Dorset', 'Durham': 'County Durham|Darlington|Hartlepool|Stockton-on-Tees',
    'East Riding of Yorkshire': 'East Riding of Yorkshire|Kingston upon Hull, City of', 'East Sussex': 'Brighton and Hove|East Sussex', 'Essex': 'Essex|Southend-on-Sea|Thurrock',
    'Gloucestershire': 'Gloucestershire|South Gloucestershire', 'Greater Manchester': 'Bolton|Bury|Manchester|Oldham|Rochdale|Salford|Stockport|Tameside|Trafford|Wigan',
    'Hampshire': 'Hampshire|Portsmouth|Southampton', 'Herefordshire': 'Herefordshire, County of', 'Hertfordshire': 'Hertfordshire', 'Isle of Wight': 'Isle of Wight', 'Kent': 'Kent|Medway',
    'Lancashire': 'Blackburn with Darwen|Blackpool|Lancashire', 'Leicestershire': 'Leicester|Leicestershire', 'Lincolnshire': 'Lincolnshire|North East Lincolnshire|North Lincolnshire',
    'Merseyside': 'Knowsley|Liverpool|Sefton|St. Helens|Wirral', 'Norfolk': 'Norfolk', 'North Yorkshire': 'Middlesbrough|North Yorkshire|Redcar and Cleveland|York', 'Northamptonshire': 'Northamptonshire',
    'Northumberland': 'Northumberland', 'Nottinghamshire': 'Nottingham|Nottinghamshire', 'Oxfordshire': 'Oxfordshire', 'Rutland': 'Rutland', 'Shropshire': 'Shropshire|Telford and Wrekin',
    'Somerset': 'Bath and North East Somerset|North Somerset|Somerset', 'South Yorkshire': 'Barnsley|Doncaster|Rotherham|Sheffield', 'Staffordshire': 'Staffordshire|Stoke-on-Trent', 'Suffolk': 'Suffolk',
    'Surrey': 'Surrey', 'Tyne and Wear': 'Gateshead|Newcastle upon Tyne|North Tyneside|South Tyneside|Sunderland', 'Warwickshire': 'Warwickshire',
    'West Midlands': 'Birmingham|Coventry|Dudley|Sandwell|Solihull|Walsall|Wolverhampton', 'West Sussex': 'West Sussex', 'West Yorkshire': 'Bradford|Calderdale|Kirklees|Leeds|Wakefield',
    'Wiltshire': 'Swindon|Wiltshire', 'Worcestershire': 'Worcestershire',
}
IN = {p: c for c, ps in COUNTY.items() for p in ps.split('|')}
SHORT = {'Aberdeen City': 'Aberdeen', 'City of Edinburgh': 'Edinburgh', 'Dundee City': 'Dundee', 'Glasgow City': 'Glasgow', 'Na h-Eileanan Siar': 'Outer Hebrides', 'Isle of Anglesey': 'Anglesey',
         'Orkney Islands': 'Orkney', 'Shetland Islands': 'Shetland'}
parts, nation, seen = collections.defaultdict(list), {}, set()
for r in rows:
    if r['country'] != 'GB' or r['subtype'] != 'county':
        continue
    eng = r['region'] == 'GB-ENG'; seen.add(r['name'])
    n = IN.get(r['name'], 'Greater London') if eng else SHORT.get(r['name'], r['name'])  # what is left over is the 32 boroughs and the City
    parts[n].append(r['geom']); nation[n] = r['region']
assert not set(IN) - seen, set(IN) - seen
assert len(parts['Greater London']) == 33, len(parts['Greater London'])
gb = {n: unary_union(g) for n, g in parts.items()}
out['gb'] = {'places': pack(gb, .004, 2, .0008, .004), 'other': []}
for p in out['gb']['places']:
    p['nation'] = nation[p['name']]
# Indonesia
ISLAND = {'Special Region of Yogyakarta': 'Yogyakarta', 'Special Capital Region of Jakarta': 'Jakarta', 'Bangka-Belitung Islands': 'Bangka Belitung Islands'}
idn = {ISLAND.get(r['en'], r['en']): r['geom'] for r in rows if r['country'] == 'ID'}
local = {ISLAND.get(r['en'], r['en']): r['name'] for r in rows if r['country'] == 'ID'}
out['id'] = {'places': pack(idn, .02, 60, .002, .02), 'other': []}
for p in out['id']['places']:
    p['local'] = local[p['name']]
# Chile by region and Uruguay by department
CHILE = dict(zip('AP TA AN AT CO VS RM LI ML NB BI AR LR LL AI MA'.split(), 'Arica y Parinacota|Tarapacá|Antofagasta|Atacama|Coquimbo|Valparaíso|Santiago Metropolitan Region|O’Higgins|Maule|Ñuble|Biobío|Araucanía|Los Ríos|Los Lagos|Aysén|Magallanes'.split('|')))
south = divisions('chile-uruguay', {'CL': {'region'}, 'UY': {'region'}})
for key, step, least, gap, share in (('cl', .02, 150, .002, .02), ('uy', .004, 1, .002, .02)):
    whole = {CHILE[r['region'][3:]] if key == 'cl' else r['name']: r['geom'] for r in south if r['country'] == key.upper()}
    assert len(whole) == {'cl': 16, 'uy': 19}[key]
    drawn = dict(whole)
    for n in ('Aysén', 'Magallanes') if key == 'cl' else ():  # close the narrowest channels between the islands of the south
        full = whole[n].simplify(.005).buffer(.05, quad_segs=2).buffer(-.05, quad_segs=2)
        drawn[n] = shapely.make_valid(unary_union([whole[n], full.difference(unary_union([g for m, g in drawn.items() if m != n]))]))
    out[key] = {'places': pack(whole, step, least, gap, share), 'other': []}
    if key == 'cl':
        slim = thin(drawn, step, least)
        for p in out[key]['places']:
            p['geometry'] = mapping(slim[p['name']])
    if key == 'cl':  # Easter Island and Juan Fernández are too far out to draw, but count in the area
        for p in out[key]['places']:
            p['geometry'] = mapping(polys(shape(p['geometry']).intersection(box(-77, -60, -60, -10)), least))
# Lakes
for key, least in (('us', 1500), ('ca', 1500), ('gb', 100), ('id', 300), ('cl', 300), ('uy', 200)):
    around = unary_union([shape(p['geometry']) for p in out[key]['places']]).envelope
    ls = [shapely.make_valid(shape(f['geometry'])) for f in lakes]
    ls = [polys(g.simplify(.002 if key in ('gb', 'uy') else .01)) for g in ls if 'Polygon' in g.geom_type and g.intersects(around) and km2(g) > least]
    out[key]['water'] = mapping(polys(unary_union(ls)))

# Buenos Aires: the 48 neighbourhoods of the city and the 24 districts of Greater Buenos Aires
GREATER = '''Almirante Brown|Avellaneda|Berazategui|Esteban Echeverría|Ezeiza|Florencio Varela|General San Martín|Hurlingham|Ituzaingó|José C. Paz|La Matanza|Lanús|Lomas de Zamora|Malvinas Argentinas|Merlo|
Moreno|Morón|Quilmes|San Fernando|San Isidro|San Miguel|Tigre|Tres de Febrero|Vicente López'''.replace('\n', '').split('|')
hoods = {r['name']: r['geom'] for r in rows if r['region'] == 'AR-C' and r['subtype'] == 'macrohood'}
communes = {int(r['name'].split()[1]): r['geom'] for r in rows if r['region'] == 'AR-C' and r['name'].startswith('Comuna ')}
strip = lambda n: n.replace('Partido del ', '').replace('Partido de ', '')
partidos = {strip(r['name']): r['geom'] for r in rows if r['region'] == 'AR-B' and r['subtype'] == 'county'}
assert len(hoods) == 48 and len(communes) == 15 and not set(GREATER) - set(partidos)
city = unary_union(list(hoods.values()))
ring = {n: partidos[n].difference(city) for n in GREATER}
beyond = {n: g for n, g in partidos.items() if n not in GREATER}
every = {**hoods, **ring, **{'~' + n: g for n, g in beyond.items()}}
near = touching({n: g for n, g in every.items() if n[0] != '~'}, .0003, .0009)
slim = {n: polys(shapely.make_valid(g), .15) for n, g in zip(every, shapely.set_precision(shapely.coverage_simplify(list(every.values()), .0006), 1e-6))}
places = []
for n in [*hoods, *ring]:
    c = max(getattr(every[n], 'geoms', [every[n]]), key=lambda p: p.area).centroid if n != 'San Fernando' else Point(-58.56, -34.45)  # its town, not its islands
    dx, dy = (c.x - OBELISK.x) * 111.32 * math.cos(math.radians(34.6)), (c.y - OBELISK.y) * 111.32
    places.append({'name': n, 'zone': 'b-city' if n in hoods else 'b-around', 'area': km2(every[n]), 'near': sorted(near[n]), 'geometry': mapping(slim[n]),
                   'km': round(math.hypot(dx, dy)), 'dir': ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][round(math.degrees(math.atan2(dx, dy)) / 45) % 8],
                   **({'comuna': max(communes, key=lambda k: communes[k].intersection(hoods[n]).area)} if n in hoods else {})})
far = box(-61.5, -37, -56, -32.5)
rest = unary_union([r['geom'] for r in rows if r['country'] == 'AR' and r['subtype'] == 'region' and r['region'] != 'AR-C']).intersection(far).simplify(.002)
rest = rest.difference(unary_union(list(every.values())).buffer(.0015))
out['b'] = {'places': places, 'other': [{'name': n, 'geometry': mapping(slim['~' + n])} for n in beyond] + [{'name': 'Outside Greater Buenos Aires', 'geometry': mapping(polys(rest, .5))}], 'water': None}
json.dump(out, open(os.path.join(work, 'places-raw.json'), 'w'))
for k, v in out.items():
    print(k, len(v['places']), 'no neighbour:', [p['name'] for p in v['places'] if not p['near']])
