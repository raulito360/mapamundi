"""Step 1 of the Perth map: downloads suburb and council boundaries (Geoscape Administrative Boundaries, CC BY 4.0)
and lakes and rivers (Overture Maps, ODbL) and writes perth-raw.json for build-perth.mjs.
    pip install pyarrow shapely && python build-perth.py WORKDIR && node build-perth.mjs WORKDIR
Downloads are kept in WORKDIR and reused."""
import collections, concurrent.futures as cf, json, math, os, sys
import pyarrow as pa, pyarrow.compute as pc, pyarrow.fs as fs, pyarrow.parquet as pq
import shapely
from shapely.geometry import MultiPolygon, Point, box, mapping
from shapely.ops import unary_union
from shapely.strtree import STRtree

work = sys.argv[1]
GEOSCAPE = 'minus34.com/opendata/geoscape-202611/geoparquet/'
WATER = 'overturemaps-us-west-2/release/2026-12-16.0/theme=base/type=water/'
VIEW = (115.35, -32.75, 116.6, -31.3)
FAR = (113, -34.6, 119, -29.8)  # plain grey land out to here, so the edge of the data never shows
CBD = Point(115.8613, -31.9523)
# Map areas and the councils in them
AREAS = {
    'perth-city': ['Perth', 'Vincent', 'South Perth', 'Victoria Park'],
    'perth-west': ['Cambridge', 'Claremont', 'Cottesloe', 'Mosman Park', 'Nedlands', 'Peppermint Grove', 'Subiaco'],
    'perth-stirling': ['Stirling', 'Bayswater', 'Bassendean'],
    'perth-joondalup': ['Joondalup'],
    'perth-wanneroo': ['Wanneroo'],
    'perth-swan': ['Swan'],
    'perth-hills': ['Mundaring', 'Kalamunda'],
    'perth-canning': ['Belmont', 'Canning', 'Gosnells'],
    'perth-armadale': ['Armadale', 'Serpentine-Jarrahdale'],
    'perth-fremantle': ['Fremantle', 'East Fremantle', 'Melville'],
    'perth-cockburn': ['Cockburn'],
    'perth-rockingham': ['Rockingham', 'Kwinana'],
}
AREA_OF = {l: a for a, ls in AREAS.items() for l in ls}
KEEP = {'GARDEN ISLAND', 'PERON'}  # few addresses, but places people know


def files(s3, d):
    return [f.path for f in s3.get_file_info(fs.FileSelector(d)) if f.path.endswith('.parquet') and '/part-' in f.path]


def boundaries(name):
    path = os.path.join(work, name + '.parquet')
    if not os.path.exists(path):
        s3 = fs.S3FileSystem(anonymous=True, region='ap-southeast-2')
        read = lambda p: (lambda t: t.filter(pc.equal(t['state'], 'WA')))(pq.read_table(p, filesystem=s3))
        with cf.ThreadPoolExecutor(5) as ex:
            pq.write_table(pa.concat_tables(list(ex.map(read, files(s3, GEOSCAPE + name)))), path)
    return pq.read_table(path).to_pylist()


def water():
    path = os.path.join(work, 'water.parquet')
    if not os.path.exists(path):
        s3 = fs.S3FileSystem(anonymous=True, region='us-west-2')
        out = []
        for p in files(s3, WATER):
            f = pq.ParquetFile(p, filesystem=s3)
            names = [f.metadata.schema.column(i).path for i in range(f.metadata.num_columns)]
            for g in range(f.metadata.num_row_groups):
                st = {k: f.metadata.row_group(g).column(names.index('bbox.' + k)).statistics for k in ('xmin', 'xmax', 'ymin', 'ymax')}
                if st['xmin'].min <= VIEW[2] and st['xmax'].max >= VIEW[0] and st['ymin'].min <= VIEW[3] and st['ymax'].max >= VIEW[1]:
                    t = f.read_row_group(g, columns=['names', 'subtype', 'class', 'bbox', 'geometry'])
                    b = t['bbox'].combine_chunks()
                    out.append(t.filter(pc.and_(pc.and_(pc.less(b.field('xmin'), VIEW[2]), pc.greater(b.field('xmax'), VIEW[0])),
                                                pc.and_(pc.less(b.field('ymin'), VIEW[3]), pc.greater(b.field('ymax'), VIEW[1])))))
        pq.write_table(pa.concat_tables(out), path)
    return pq.read_table(path).to_pylist()


def km2(g):
    return g.area * 111.32 ** 2 * math.cos(math.radians(32))


def polys(g, least=0.0):
    ps = [p for p in getattr(g, 'geoms', [g]) if p.geom_type == 'Polygon']
    big = [p for p in ps if km2(p) >= least]
    return MultiPolygon([shapely.geometry.polygon.orient(p, -1) for p in (big or sorted(ps, key=lambda p: -p.area)[:1])])  # clockwise, as d3 wants


def title(s):
    s = s.title().replace("'S", "'s")
    return s.replace("O'connor", "O'Connor")


councils = collections.defaultdict(list)
for r in boundaries('local_government_areas'):
    if r['name'] in AREA_OF:
        councils[r['name']].append(shapely.make_valid(shapely.from_wkb(r['geom'])))
councils = {k: unary_union(v) for k, v in councils.items()}
assert len(councils) == len(AREA_OF), set(AREA_OF) - set(councils)
metro = unary_union(list(councils.values())).buffer(0)

loc = collections.defaultdict(list); info = {}; far = []
view, wider = box(*VIEW), box(*FAR)
for r in boundaries('locality_bdys'):
    g = shapely.make_valid(shapely.from_wkb(r['geom']))
    if g.intersects(view):
        loc[r['locality_pid']].append(g); info[r['locality_pid']] = r
    elif g.intersects(wider) and km2(g) > 5:
        far.append(g.simplify(.004).buffer(.004))
wet = [shapely.make_valid(shapely.from_wkb(r['geometry'])) for r in water() if r['subtype'] in ('river', 'lake', 'reservoir', 'water') or r['class'] == 'lagoon']
wet = unary_union([g for g in wet if 'Polygon' in g.geom_type]).intersection(view)
wet = polys(wet, .2)
suburbs, other, outside = [], [], []
for pid, gs in loc.items():
    g, r = unary_union(gs), info[pid]
    share = sorted(((g.intersection(c).area / g.area, n) for n, c in councils.items() if c.intersects(g)), reverse=True)
    if sum(s for s, _ in share) < .5:
        outside.append(g); continue
    if r['address_count'] < 20 and r['locality_name'] not in KEEP:
        other.append({'name': title(r['locality_name']), 'geometry': mapping(polys(g, .05))}); continue
    c = max(g.geoms, key=lambda p: p.area).centroid if hasattr(g, 'geoms') else g.centroid
    dx, dy = (c.x - CBD.x) * 111.32 * math.cos(math.radians(32)), (c.y - CBD.y) * 111.32
    name = title(r['locality_name'])
    suburbs.append({'pid': pid, 'name': name, 'post': r['postcode'], 'homes': r['address_count'],
                    'area': round(km2(g), 1), 'council': [n for s, n in share if s > .12] or [share[0][1]],
                    'region': '' if name == 'Rottnest Island' else AREA_OF[share[0][1]],  # only on the map of all Perth
                    'km': round(math.hypot(dx, dy)), 'dir': ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][round(math.degrees(math.atan2(dx, dy)) / 45) % 8],
                    'geom': g, 'geometry': mapping(polys(g.difference(wet), .03))})  # boundaries run down the middle of the river
# Neighbours share a border of at least 60 m, or face each other across less than about 40 m
wide = [shapely.buffer(s['geom'], .0002) for s in suburbs]; tree = STRtree(wide)
for i, s in enumerate(suburbs):
    s['near'] = []
    for j in tree.query(wide[i]):
        if i != j and wide[i].intersection(wide[j]).area > 60 / 111320 * .0003:
            s['near'].append(suburbs[j]['name'])
    s['near'].sort()
for s in suburbs:
    s['shape'] = s.pop('geom'); del s['pid']
beyond = unary_union([unary_union(outside).buffer(.00005).buffer(-.00005), unary_union(far).intersection(wider).difference(unary_union([s['shape'] for s in suburbs]).buffer(.002))])
for s in suburbs:
    del s['shape']
json.dump({'suburbs': suburbs, 'other': other, 'outside': mapping(polys(beyond, .3)), 'water': mapping(wet)},
          open(os.path.join(work, 'perth-raw.json'), 'w'))
n = collections.Counter(s['region'] for s in suburbs)
print(len(suburbs), dict(n)); print('left out:', sorted(o['name'] for o in other))
print([(s['name'], s['km'], s['dir'], s['council'], s['near']) for s in suburbs if s['name'] in ('Joondalup', 'Mount Lawley', 'Peppermint Grove', 'Applecross')])
print('no neighbour:', [s['name'] for s in suburbs if not s['near']])
