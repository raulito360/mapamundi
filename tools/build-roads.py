"""The main roads of Perth: downloads road segments (Overture Maps, ODbL), joins them into one line per road and writes ../roads.js.
    pip install pyarrow shapely && python build-perth.py WORKDIR && python build-roads.py WORKDIR
Uses perth-raw.json from build-perth.py for the suburbs each road passes. The download is kept in WORKDIR and reused."""
import collections, concurrent.futures as cf, json, math, os, re, sys
import numpy as np
import pyarrow as pa, pyarrow.compute as pc, pyarrow.fs as fs, pyarrow.parquet as pq
import shapely
from shapely.geometry import LineString, MultiLineString, Point, shape
from shapely.ops import linemerge, substring, unary_union

work = sys.argv[1]
SEGMENTS = 'overturemaps-us-west-2/release/2026-12-16.0/theme=transportation/type=segment/'
VIEW = (115.35, -32.75, 116.6, -31.3)
CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary']
KX, KY = 111320 * math.cos(math.radians(32)), 111320  # degrees to metres near Perth
CBD = Point(115.8613 * KX, -31.9523 * KY)
# The set, chosen by hand: freeways, highways, numbered state routes and other busy roads
ROADS = {
    'r-big': 'Mitchell Freeway, Kwinana Freeway, Graham Farmer Freeway, Tonkin Highway, Roe Highway, Reid Highway, Leach Highway, Canning Highway, Stirling Highway, Albany Highway, West Coast Highway, '
             'Great Eastern Highway, Great Eastern Highway Bypass, Great Northern Highway, South Western Highway, Brookton Highway',
    'r-city': 'Riverside Drive, Mounts Bay Road, St Georges Terrace, Adelaide Terrace, Hay Street, Wellington Street, William Street, Beaufort Street, Fitzgerald Street, Charles Street, Loftus Street, Thomas Street, '
              'Vincent Street, Newcastle Street, Lord Street, East Parade, Walcott Street, Cambridge Street, Scarborough Beach Road, Guildford Road, Shepperton Road, Causeway, Kings Park Road',
    'r-north': 'Marmion Avenue, Wanneroo Road, Morley Drive, Karrinyup Road, Hepburn Avenue, Gnangara Road, Ocean Reef Road, Alexander Drive, Beach Road, Joondalup Drive, Whitfords Avenue, Mirrabooka Avenue, '
               'Marangaroo Drive, Warwick Road, Benara Road, Beechboro Road North, Burns Beach Road, Connolly Drive, Grand Promenade, Erindale Road, Neaves Road, Indian Ocean Drive, West Coast Drive, Cedric Street, Walter Road West, Oceanic Drive, Pinjar Road',
    'r-south': 'Armadale Road, Beeliar Drive, Thomas Road, Rockingham Road, Stock Road, Ennis Avenue, Patterson Road, South Street, Orrong Road, Mandurah Road, Nicholson Road, North Lake Road, Safety Bay Road, Ranford Road, '
               'Warnbro Sound Avenue, Cockburn Road, Warton Road, Karel Avenue, Gilmore Avenue, Manning Road, High Road, Mundijong Road, Russell Road, Read Street, Spencer Road, Southern River Road, Spearwood Avenue, '
               'Farrington Road, Marmion Street, Hampton Road, Baldivis Road, Anketell Road, Murdoch Drive',
    'r-east': 'Toodyay Road, West Swan Road, Drumpellier Drive, Kalamunda Road, Canning Road, Mundaring Weir Road, Welshpool Road, Abernethy Road, Hale Road, Kelvin Road, Lloyd Street',
}
SAME = {'Morley Drive': ['Morley Drive East'], 'Welshpool Road': ['Welshpool Road East'], 'Walter Road West': ['Walter Road East'], 'Beechboro Road North': ['Beechboro Road South']}  # drawn as one road
SHOW = {'Walter Road West': 'Walter Road', 'Beechboro Road North': 'Beechboro Road', 'Causeway': 'The Causeway'}
PLACE = {'William Street': 'Perth', 'Lord Street': 'East Perth', 'Hale Road': 'Forrestfield'}  # which of several roads with this name; otherwise the longest
WHOLE = {'Great Eastern Highway'}  # has a gap, in Guildford
ALSO = {'Graham Farmer Freeway': ['Northbridge Tunnel'], 'Great Eastern Highway Bypass': ['Great Eastern Bypass']}
SHORT = {'Freeway': ['Fwy'], 'Highway': ['Hwy'], 'Road': ['Rd'], 'Street': ['St'], 'Avenue': ['Ave', 'Av'], 'Drive': ['Dr', 'Drv'], 'Terrace': ['Tce', 'Terr'], 'Parade': ['Pde'], 'Promenade': ['Prom']}


def segments():
    path = os.path.join(work, 'segments.parquet')
    if not os.path.exists(path):
        s3 = fs.S3FileSystem(anonymous=True, region='us-west-2')

        def read(p):
            f = pq.ParquetFile(p, filesystem=s3); out = []
            names = [f.metadata.schema.column(i).path for i in range(f.metadata.num_columns)]
            for g in range(f.metadata.num_row_groups):
                st = {k: f.metadata.row_group(g).column(names.index('bbox.' + k)).statistics for k in ('xmin', 'xmax', 'ymin', 'ymax')}
                if st['xmin'].min <= VIEW[2] and st['xmax'].max >= VIEW[0] and st['ymin'].min <= VIEW[3] and st['ymax'].max >= VIEW[1]:
                    t = f.read_row_group(g, columns=['id', 'names', 'subtype', 'class', 'subclass', 'routes', 'road_flags', 'connectors', 'bbox', 'geometry'])
                    b = t['bbox'].combine_chunks()
                    t = t.filter(pc.and_(pc.and_(pc.less(b.field('xmin'), VIEW[2]), pc.greater(b.field('xmax'), VIEW[0])), pc.and_(pc.less(b.field('ymin'), VIEW[3]), pc.greater(b.field('ymax'), VIEW[1]))))
                    out.append(t.filter(pc.is_in(t['class'], value_set=pa.array(CLASSES))))
            return out
        found = [f.path for f in s3.get_file_info(fs.FileSelector(SEGMENTS)) if f.path.endswith('.parquet')]
        with cf.ThreadPoolExecutor(10) as ex:
            pq.write_table(pa.concat_tables([t for ts in ex.map(read, found) for t in ts]), path)
    return pq.read_table(path).to_pylist()


flat = lambda g: shapely.transform(g, lambda a: a * [KX, KY])
lines = lambda g: [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'LineString' and p.length > 0]
raw = json.load(open(os.path.join(work, 'perth-raw.json')))
pid = lambda n: 'p-' + re.sub('[^a-z]+', '-', n.lower())
suburbs = {pid(s['name']): (s['name'], flat(shapely.make_valid(shape(s['geometry'])))) for s in raw['suburbs'] if s['region']}
metro = unary_union([g for _, g in suburbs.values()] + [flat(shapely.make_valid(shape(o['geometry']))) for o in raw['other']]).buffer(400).buffer(-300)
shapely.prepare(metro)

by = collections.defaultdict(list)
for s in segments():
    if s['subtype'] == 'road' and s['subclass'] != 'link' and s['names'] and not any('is_under_construction' in (f['values'] or []) for f in s['road_flags'] or []):
        by[s['names']['primary']].append((flat(shapely.from_wkb(s['geometry'])), s['class'], [(r['network'], r['ref']) for r in s['routes'] or [] if r['ref']]))


def centre(parts, apart):
    """One line where a road has two carriageways: go along the longest stretches first, and skip what runs beside a stretch already kept."""
    kept, mids = [], []
    for c in sorted(lines(linemerge(unary_union(parts))), key=lambda c: -c.length):
        n = max(1, round(c.length / 120)); mine = []
        for i in range(n):
            bit = substring(c, i / n, (i + 1) / n, normalized=True); mid = bit.interpolate(.5, normalized=True)
            before = mids + [b for j, b in mine if j < i - 3]  # not the piece it carries on from
            if not before or shapely.distance(np.array(before), mid).min() > apart:
                mine.append((i, bit))
        kept += [b for _, b in mine]; mids += [b for _, b in mine]
    whole = lines(linemerge(MultiLineString(kept))) if len(kept) > 1 else kept
    # Close the gaps this leaves, where the road itself carries on
    road = unary_union(parts).buffer(70); shapely.prepare(road)
    ends = [(i, Point(p.coords[k])) for i, p in enumerate(whole) for k in (0, -1)]
    pairs = sorted((p.distance(q), m, n) for m, (i, p) in enumerate(ends) for n, (j, q) in enumerate(ends) if i < j and p.distance(q) < 900)
    group = list(range(len(whole))); used = set(); links = []
    for d, m, n in pairs:
        (i, p), (j, q) = ends[m], ends[n]
        if group[i] == group[j] or m in used or n in used or (d > 60 and LineString([p, q]).difference(road).length > .25 * d):
            continue
        group = [group[i] if g == group[j] else g for g in group]; used |= {m, n}
        if d:
            links.append(LineString([p, q]))
    whole = lines(linemerge(MultiLineString(whole + links))) if len(whole + links) > 1 else whole
    whole = [p for p in whole if p.length > 250] or whole; total = sum(p.length for p in whole)
    whole = [p for p in whole if p.length > .1 * total or min(p.distance(q) for q in whole if q is not p) > 130]  # leftovers of the other carriageway
    return MultiLineString(whole) if len(whole) > 1 else whole[0]


def groups(parts, gap=1500):
    g = unary_union([p.buffer(gap / 2, quad_segs=4) for p in parts])
    return [[p for p in parts if a.intersects(p)] for a in getattr(g, 'geoms', [g])]


roads, notes = [], []
for region, names in ROADS.items():
    for name in (n.strip() for n in names.split(',')):
        found = [x for n in [name, *SAME.get(name, [])] for x in by[n]]
        inside = [x for x in found if metro.intersects(x[0])]
        assert inside, name
        gs = sorted(groups([x[0] for x in inside]), key=lambda g: -sum(p.length for p in g))
        if name in WHOLE:
            gs = [[p for g in gs for p in g]]
        if name in PLACE:
            gs.sort(key=lambda g: min(p.distance(suburbs[pid(PLACE[name])][1]) for p in g))
        if len(gs) > 1:
            notes.append(f"{name}: kept {sum(p.length for p in gs[0]) / 1000:.1f} km, dropped {[round(sum(p.length for p in g) / 1000, 1) for g in gs[1:]]}")
        keep = set(map(id, gs[0])); inside = [x for x in inside if id(x[0]) in keep]
        line = centre([x[0] for x in inside], 130 if 'Freeway' in name else 80 if any(x[1] in ('motorway', 'trunk') for x in inside) else 45).intersection(metro)
        line = linemerge(line) if line.geom_type == 'MultiLineString' else line
        refs, cls = collections.Counter(), collections.Counter()
        for g, c, rs in inside:
            cls[c] += g.length
            for n, r in set(rs):
                refs[n, r] += g.length
        best = [k for k in refs if refs[k] > .3 * sum(cls.values()) and not k[0].split(':')[-1].startswith(('T', 'ALT'))]
        best = sorted(best, key=lambda k: ({'NH': 0, 'S': 1, 'NR': 2}[k[0].split(':')[-1]], -refs[k]))[:1]
        route = f"{ {'NH': 'National Highway', 'S': 'State Route', 'NR': 'National Route'}[best[0][0].split(':')[-1]]} {best[0][1]}" if best else ''
        ends = [Point(c) for l in lines(line) for c in (l.coords[0], l.coords[-1])]
        a, b = max(((p, q) for p in ends for q in ends), key=lambda t: t[0].distance(t[1]))
        a, b = sorted((a, b), key=lambda p: p.distance(CBD))
        beyond = unary_union([x[0] for x in found]).difference(metro)
        where = lambda p: '' if not beyond.is_empty and p.distance(beyond) < 300 else min(suburbs, key=lambda i: suburbs[i][1].distance(p))
        via = [i for i, (_, g) in suburbs.items() if g.distance(line) < 40 and g.buffer(40).intersection(line).length > min(300, line.length * .15)]
        along = max(lines(line), key=lambda l: l.length)
        via.sort(key=lambda i: a.distance(suburbs[i][1].representative_point()))
        show = SHOW.get(name, name); last = show.split()[-1]
        roads.append(dict(name=show, region=region, level=1 if 'Freeway' in name or cls.most_common(1)[0][0] == 'motorway' else 2 if region == 'r-big' or cls.most_common(1)[0][0] == 'trunk' else 3, route=route, km=max(1, round(line.length / 1000)),
                          ends=[where(a), where(b)], via=via, line=line, also=ALSO.get(show, []) + [' '.join(show.split()[:-1] + [x]) for x in SHORT.get(last, [])]))
bare = collections.Counter(' '.join(r['name'].split()[:-1]) for r in roads)
names = {r['name'] for r in roads}
for r in roads:
    r['id'] = 'r-' + re.sub('[^a-z]+', '-', r['name'].lower())
    b = ' '.join(r['name'].split()[:-1])
    if bare[b] == 1 and b not in names and b != 'The':
        r['also'].append(b)
    r['near'] = [o for o in roads if o is not r and o['line'].distance(r['line']) < 104]  # wide junctions included
for r in roads:
    r['near'] = [o['id'] if 'id' in o else 0 for o in sorted(r['near'], key=lambda o: (o['level'], -o['km']))]
# Colours: roads that meet differ, and the same colour stays as far apart as possible
at = {r['id']: r['line'] for r in roads}; color = {}; nb = {r['id']: set(r['near']) for r in roads}
while len(color) < len(roads):
    i = max((i for i in at if i not in color), key=lambda i: (len({color[n] for n in nb[i] if n in color}), len(nb[i])))
    free = [c for c in range(6) if c not in {color.get(n) for n in nb[i]}] or list(range(6))
    use = collections.Counter(color.values())
    color[i] = max(free, key=lambda c: (min([at[i].distance(at[j]) for j in color if color[j] == c] or [1e9]) // 1500, -use[c]))
clash = [(i, n) for i in at for n in nb[i] if color[i] == color[n] and i < n]


def pack(line):  # longitude and latitude in units of 0.00001 degrees (about 1 m): a start, then steps
    out = []
    for l in lines(line.simplify(5)):
        xy = [(round(x / KX * 1e5), round(y / KY * 1e5)) for x, y in l.coords]
        out.append([*xy[0], *(d for p, q in zip(xy, xy[1:]) for d in (q[0] - p[0], q[1] - p[1]))])
    return out


rows = [json.dumps({**{k: r[k] for k in ('id', 'name', 'region', 'level', 'route', 'km', 'ends', 'via', 'near', 'also')}, 'color': color[r['id']], 'line': pack(r['line'])}, separators=(',', ':'), ensure_ascii=False) for r in roads]
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../roads.js')
open(path, 'w').write('// Generated by tools/build-roads.py. Roads: Overture Maps, December 2026, and OpenStreetMap contributors (ODbL). `line`: a start, then steps, in units of 0.00001 degrees.\nconst ROADS = [\n' + ',\n'.join(rows) + '\n];\n')
print(len(roads), 'roads', os.path.getsize(path) >> 10, 'KB', 'colour clashes', clash); print('\n'.join(notes))
nm = lambda i: suburbs[i][0] if i else 'EDGE'
for r in roads:
    double = sum(x[0].intersection(metro).length for n in [r['name']] for x in by[n]) / 1000
    print(f"{r['level']} {r['name']} | {r['route']} | {r['km']} km (all lanes {double:.0f}) {nm(r['ends'][0])} > {nm(r['ends'][1])} | parts {len(lines(r['line']))} | via {len(r['via'])} | meets {len(r['near'])}")
