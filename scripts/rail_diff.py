"""Build drawing overlays where historical N02 exceeds the present-day corridor."""
import json
import math
from collections import defaultdict
from itertools import pairwise
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / 'public/data'
CELL = 400  # grid cells per degree, ~190 m or wider within Japan


def edges(data):
    for line in data['lines']:
        for e in line['edges']:
            yield line['name'], list(zip(e['path'][::2],e['path'][1::2]))


def index(data):
    segments = defaultdict(list)
    points = set()
    for _,line in edges(data):
        points.update(line)
        for (x,y),(u,v) in pairwise(line):
            for i in range(int(min(x,u)*CELL),int(max(x,u)*CELL)+1):
                for j in range(int(min(y,v)*CELL),int(max(y,v)*CELL)+1):
                    segments[i,j].append((x,y,u,v))
    return points,segments


def different(point,points,segments):
    if point in points:
        return False
    x,y=point
    sx,sy=111320*math.cos(math.radians(y)),111000
    i,j=int(x*CELL),int(y*CELL)
    # Samples less than 24 m apart. Use 134 m to leave a margin at the boundary.
    for dx in (-1,0,1):
        for dy in (-1,0,1):
            for a,b,c,d in segments.get((i+dx,j+dy),()):
                vx,vy=(c-a)*sx,(d-b)*sy
                rx,ry=(x-a)*sx,(y-b)*sy
                t=max(0,min(1,(vx*rx+vy*ry)/(vx*vx+vy*vy or 1)))
                if (rx-vx*t)**2 + (ry-vy*t)**2 < 134**2:
                    return False
    return True


def overlay(old,points,segments):
    out=[]
    for name,line in edges(old):
        current=[]
        def flush():
            if len(current)>=4:
                out.append({'name':name,'path':current[:]})
            current.clear()
        for p,q in pairwise(line):
            dx,dy=q[0]-p[0],q[1]-p[1]
            length=math.hypot(dx*111400,dy*111400)
            if p in points and q in points and length<235:
                flush()
                continue
            n=max(1,math.ceil(length/24))
            for k in range(n+1):
                if k==0 and current:
                    continue
                xy=round(p[0]+dx*k/n,5),round(p[1]+dy*k/n,5)
                if different(xy,points,segments):
                    current.extend(xy)
                else:
                    flush()
        flush()
    return {'paths':out}


if __name__=='__main__':
    import argparse
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--dir',type=Path,default=OUT)
    cli.add_argument('--out',type=Path,default=OUT)
    args=cli.parse_args()
    current=index(json.loads((args.dir/'rail.json').read_text(encoding='utf-8')))
    for path in sorted(args.dir.glob('rail-20??.json')):
        result=overlay(json.loads(path.read_text(encoding='utf-8')),*current)
        print(path.stem,len(result['paths']),'historical sections', flush=True)
        (args.out/path.name.replace('rail-','diff-')).write_text(json.dumps(result,separators=(',',':'),ensure_ascii=False),encoding='utf-8')
