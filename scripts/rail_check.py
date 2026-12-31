"""Validate each generated railway graph against its source ZIP (run after rail.py)."""
import argparse
import json
import tempfile
import zipfile
from pathlib import Path

from rail import CURRENT, OUT, features


def validate(path, cache):
    data = json.loads(path.read_bytes())
    year = int(data['date'][:4])
    assert data['date'] == f'{year}-12-31'
    stations = {s['id']: s['name'] for s in data['stations']}
    assert len(stations) == len(data['stations'])
    assert len({line['id'] for line in data['lines']}) == len(data['lines'])
    assert {s for line in data['lines'] for s in line['stations']} == set(stations)
    represented = {}
    n_edges = n_draw = n_unique = n_vertices = 0
    for line in data['lines']:
        key = line['operator'],line['name']
        assert key not in represented
        represented[key] = set()
        ids = line['stations']
        assert len(set(ids)) == len(ids)
        pairs = set()
        for e in line['edges']:
            a,b = e['a'],e['b']
            if a or b:
                assert a in ids and b in ids and a != b
                pairs.add(tuple(sorted((a,b))))
                n_edges += 1
            else:
                n_draw += 1
            assert 'km' not in e
            xy = e['path']
            assert len(xy) >= 4 and len(xy)%2 == 0
            points = set(zip(xy[::2], xy[1::2]))
            assert len(points) >= 2
            assert all(122 < x < 150 and 23 < y < 47 for x,y in points)
            represented[key].update(points)
        n_unique += len(pairs)
        if year == CURRENT and key == ('東海旅客鉄道','東海道新幹線'):
            assert [stations[ids[0]],stations[ids[-1]]] == ['東京','新大阪']
            assert len(pairs) == 16
        if year == CURRENT and key == ('近畿日本鉄道','名古屋線'):
            assert [stations[ids[0]],stations[ids[-1]]] == ['近鉄名古屋','伊勢中川']
            assert len(pairs) == 43
    with zipfile.ZipFile(cache / f'rail-{year%100:02}.zip') as archive:
        for key, _, points in features(archive,'RailroadSection'):
            for x,y in points:
                assert (round(x,5),round(y,5)) in represented[key], (year,key,x,y)
            n_vertices += len(points)
    if year != CURRENT:
        for item in json.loads((path.parent/f'diff-{year}.json').read_bytes())['paths']:
            assert item['name'] and len(item['path']) >= 4 and len(item['path'])%2 == 0
    print(year, len(represented),'lines',len(stations),'stations',n_edges,'edges',
          n_unique,'pairs',n_draw,'unassigned',n_vertices,'source vertices checked')


if __name__=='__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--cache',type=Path,default=Path(tempfile.gettempdir()))
    cli.add_argument('--dir',type=Path,default=OUT)
    args = cli.parse_args()
    for file in sorted(args.dir.glob('rail*.json')):
        if file.name == 'rail.json' or file.match('rail-20??.json'):
            validate(file,args.cache)
