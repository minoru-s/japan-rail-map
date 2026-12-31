"""Convert MLIT N02 passenger railway geometry to the app's offline graph (Python >=3.10)."""
import argparse
import heapq
import itertools
import json
import math
from rail_styles import style
import tempfile
import urllib.request
import zipfile
import zlib
from collections import Counter, defaultdict, deque
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / 'public/data'
CURRENT = 2025
# Long platforms at these interchanges have several source group codes.
JOIN = set('東京 池袋 武蔵小杉'.split())
KIND = {'1':'JR', '2':'JR', '3':'公営', '4':'私鉄', '5':'その他'}


def distance(a, b):
    # Used only to follow paths and match stations. Never used as commercial mileage.
    return math.hypot((b[0]-a[0]) * 90000, (b[1]-a[1])*111000)


def center(path):
    lengths = [distance(a,b) for a,b in itertools.pairwise(path)]
    rest = sum(lengths)/2
    for i, length in enumerate(lengths):
        if length >= rest and length:
            p, q = path[i:i+2]
            return i, tuple(x+(y-x)*rest/length for x,y in zip(p,q))
        rest -= length
    return 0, path[0]


def features(archive, name):
    filename = next(n for n in archive.namelist() if n.endswith('_'+name+'.geojson') and 'Shift-JIS' not in n)
    for item in json.loads(archive.read(filename))['features']:
        p, g = item['properties'], item['geometry']
        op, line = p['N02_004'].strip(), p['N02_003'].strip()
        if (op, line) == ('三国芦原線','えちぜん鉄道'):
            op, line = line, op
        parts = g['coordinates'] if g['type']=='MultiLineString' else [g['coordinates']]
        for part in parts:
            if len(part) >= 2:
                coords = [tuple(pt[:2]) for pt in part]
                # N02-24 can differ by ~1e-13 degrees even on a common endpoint.
                for i in (0,-1):
                    coords[i] = tuple(round(v,8) for v in coords[i])
                yield (op,line), p, coords


def group_stations(archive, year, reference=None):
    sites, groups, by_name, grouped = {}, {}, defaultdict(list), defaultdict(list)
    series = defaultdict(list)
    for key, p, coords in features(archive, 'Station'):
        name = p['N02_005'].strip()
        code = str(p.get('N02_005g') or '')
        _, loc = center(coords)
        sid = groups.get((name,code)) if code else None
        if not sid and (not code or name in JOIN):
            sid = next((s for s in by_name[name] if distance(loc,grouped[s][0]) < (800 if name in JOIN else 300)), None)
        if not sid:
            sid = 's'+str(int(code)) if code.isdigit() else 'h'+str(year)+'-'+str(len(sites))
            if sid in sites:
                sid = 'h'+str(year)+'-'+str(len(sites))
            sites[sid] = name
            by_name[name].append(sid)
        groups[name,code] = sid
        grouped[sid].append(loc)
        series[key].append((sid,coords))
    stations, ids, used = {}, {}, set()
    for sid, name in sites.items():
        pts = grouped[sid]
        # Pick a real platform close to the centre rather than a point in a nearby building.
        mid = tuple(sum(v)/len(v) for v in zip(*pts))
        xy = min(pts, key=lambda x:distance(x,mid))
        target = sid
        if reference is not None:
            target = f'h{year}-{sid}'
            options = [(distance(xy,pt),ref) for ref,pt in reference.get(name,[]) if ref not in used]
            if options and min(options)[0] < 550:
                target = min(options)[1]
        ids[sid] = target
        used.add(target)
        stations[target] = dict(id=target, name=name, lon=round(xy[0],5), lat=round(xy[1],5))
    return stations, {k:[(ids[s],c) for s,c in paths] for k,paths in series.items()}


def unpack(parts):
    coords = []
    for path in parts:
        assert not coords or coords[-1] == path[0]
        coords.extend(path[1:] if coords else path)
    return [round(v,5) for xy in coords for v in xy]


def graph(sections, stops):
    """Multi-source shortest paths contract non-station junctions onto the nearest station.
    Keep every original polyline, including unmatched ends and parallel paths.
    """
    station = {tuple(sorted((c[0],c[-1]))):sid for sid,c in stops}
    degree = Counter(pt for c in sections for pt in (c[0],c[-1]))
    nodes, arcs, adj = {}, [], defaultdict(list)
    def add(c):
        i = len(arcs)
        arcs.append(c)
        w = sum(distance(a,b) for a,b in itertools.pairwise(c))
        adj[c[0]].append((c[-1], w, i, 1))
        adj[c[-1]].append((c[0], w, i, -1))
    for c in sections:
        key = tuple(sorted((c[0],c[-1])))
        sid = station.get(key)
        if sid and len(stops)>1:
            if degree[c[0]] == 1 or degree[c[-1]] == 1:
                nodes[c[0] if degree[c[0]]==1 else c[-1]] = sid
            else:
                i,pt = center(c)
                nodes[pt] = sid
                add(c[:i+1]+[pt])
                add([pt]+c[i+1:])
                continue
        add(c)
    # Close only tiny endpoint gaps between distinct components. Never snap
    # adjacent tracks or crossings within the same connected component.
    component = {}
    for first in adj:
        if first in component:
            continue
        queue = [first]
        component[first] = first
        while queue:
            p = queue.pop()
            for q, *_ in adj[p]:
                if q not in component:
                    component[q]=first
                    queue.append(q)
    if len(set(component.values()))>1:
        candidates = [(distance(p,q),p,q) for p in adj if len(adj[p])==1
                      for q in adj if component[p]!=component[q] and distance(p,q)<=20]
        for _,p,q in sorted(candidates):
            if component[p]!=component[q]:
                add([p,q])
                source,target=component[p],component[q]
                for point,group in component.items():
                    if group==source:
                        component[point]=target
    used = set(nodes.values())
    for sid,c in stops:
        if sid not in used:
            p = center(c)[1]
            near = min(adj, key=lambda x:distance(x,p))
            if near not in nodes and distance(near,p)<350:
                nodes[near]=sid
    owners, ways = {}, {}
    queue = [(0,p,sid,()) for p,sid in nodes.items()]
    heapq.heapify(queue)
    while queue:
        d, p, sid, route = heapq.heappop(queue)
        if p in owners:
            continue
        owners[p], ways[p] = sid, route
        for q, w, i, direction in adj[p]:
            if q not in owners:
                heapq.heappush(queue,(d+w,q,sid,route+((i,direction),)))
    covered = set()
    edges = []
    def emit(a,b,route):
        parts = [arcs[j][::dr] for j,dr in route]
        coords = unpack(parts)
        if a and b and a!=b:
            edges.append(dict(a=a,b=b,path=coords))
        else:
            edges.append(dict(a='',b='',path=coords))
        covered.update(j for j,_ in route)
    for i,c in enumerate(arcs):
        p,q=c[0],c[-1]
        if owners.get(p) != owners.get(q):
            route = ways.get(p,()) + ((i,1),) + tuple((j,-dr) for j,dr in reversed(ways.get(q,())))
            emit(owners.get(p,''),owners.get(q,''),route)
    for i in range(len(arcs)):
        if i not in covered:
            emit('','',[(i,1)])
    assert len(covered) == len(arcs)
    return edges


def station_order(edges, stops, stations, start=None):
    """Walk the longest chain first, then list remaining branches separately."""
    adj = {sid:[] for sid,_ in stops}
    for e in edges:
        a,b = e['a'], e['b']
        if a and b and b not in adj[a]:
            adj[a].append(b)
            adj[b].append(a)
    todo = set(adj)
    def bfs(source):
        parents={source:None}
        queue=deque([source])
        while queue:
            p = queue.popleft()
            for q in adj[p]:
                if q not in parents and q in todo:
                    parents[q]=p
                    queue.append(q)
        path = []
        while p is not None:
            path.append(p)
            p=parents[p]
        return path
    result = []
    while todo:
        p = min(todo)
        first = next((s for s in adj if s in todo and stations[s]['name']==start),None)
        if first and not result: p=first
        else: p=bfs(p)[0]
        # Break ties in favour of paths calling at more stations, including
        # complete rings. A cap guards against combinatorial network changes.
        path = [p]
        pending = [[p]]
        attempts = 0
        while pending and attempts<50000:
            chain = pending.pop()
            attempts+=1
            if len(chain)>len(path):
                path=chain
            for nxt in reversed(adj[chain[-1]]):
                if nxt in todo and nxt not in chain:
                    pending.append(chain+[nxt])
        result.extend(path)
        todo.difference_update(path)
    return result


def build(archive, year, reference=None):
    stations, byline = group_stations(archive, year, reference)
    sections, kind = defaultdict(list), {}
    for key,p,c in features(archive,'RailroadSection'):
        sections[key].append(c)
        kind[key] = KIND.get(str(p['N02_002']),'その他')
    lines = []
    for key in sorted(sections):
        op, name = key
        stops = byline.get(key,[])
        edges = graph(sections[key],stops)
        line_id = 'l%08x' % zlib.crc32((op+'/'+name).encode())
        data = dict(id=line_id, name=name, operator=op, kind=kind[key])
        color, code, start = style(op,name)
        data['color'] = '#'+color
        if code: data['code'] = code
        data['stations'] = station_order(edges,stops,stations,start)
        index={s:i for i,s in enumerate(data['stations'])}
        for e in edges:
            if e['a'] and index[e['a']]>index[e['b']]:
                e['a'],e['b']=e['b'],e['a']
                e['path']=[v for p in reversed(list(zip(e['path'][::2], e['path'][1::2]))) for v in p]
        data['edges'] = sorted(edges,key=lambda e:(index.get(e['a'],9999),index.get(e['b'],9999)))
        lines.append(data)
    assert len({l['id'] for l in lines})==len(lines)
    assert {s for line in lines for s in line['stations']}==set(stations)
    print(year, 'lines',len(lines),'stations',len(stations),'matched edges',sum(bool(e['a']) for l in lines for e in l['edges']),'drawing only',sum(not e['a'] for l in lines for e in l['edges']),flush=True)
    return dict(date=f'{year}-12-31', lines=lines, stations=list(stations.values()))


def main():
    arg=argparse.ArgumentParser(description=__doc__)
    arg.add_argument('--cache',type=Path,default=Path(tempfile.gettempdir()))
    arg.add_argument('--years',nargs='*',type=int,default=[],choices=range(2020,CURRENT))
    arg.add_argument('--out',type=Path,default=OUT)
    args=arg.parse_args()
    args.cache.mkdir(parents=True,exist_ok=True)
    args.out.mkdir(parents=True,exist_ok=True)
    ref=None
    for y in [CURRENT]+args.years:
        tag=str(y)[2:]
        path=args.cache/f'rail-{tag}.zip'
        if not zipfile.is_zipfile(path):
            urllib.request.urlretrieve(f'https://nlftp.mlit.go.jp/ksj/gml/data/N02/N02-{tag}/N02-{tag}_GML.zip',path)
        with zipfile.ZipFile(path) as z:
            data=build(z,y,ref)
        if y==CURRENT:
            ref=defaultdict(list)
            for s in data['stations']:
                ref[s['name']].append((s['id'],(s['lon'],s['lat'])))
        dest=args.out/('rail.json' if y==CURRENT else f'rail-{y}.json')
        dest.write_text(json.dumps(data,separators=(',',':'),ensure_ascii=False),encoding='utf-8')

if __name__=='__main__':
    main()
