"""Approximate prefecture labels for station search. Natural Earth public-domain polygons."""
import sys, json, pathlib, urllib.request
src = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson'
j=json.loads(pathlib.Path(sys.argv[1]).read_bytes() if len(sys.argv)>1 else urllib.request.urlopen(src).read())
polys=[]
for f in j['features']:
    if f['properties']['adm0_a3']!='JPN': continue
    g=f['geometry']
    for poly in (g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]):
        ring=poly[0]
        x,y=zip(*ring)
        polys.append((min(x),min(y),max(x),max(y),f['properties']['name_ja'],ring))
def pref(x,y):
    for w,s,e,n,name,a in polys:
        if w<=x<=e and s<=y<=n:
            inside=False
            for (u,v),(i,k) in zip(a,a[1:]):
                if (v>y)!=(k>y) and x < (i-u)*(y-v)/(k-v)+u: inside=not inside
            if inside: return name
    return ''
p=pathlib.Path('public/data')
j=json.loads((p/'network.json').read_text(encoding='utf-8'))
lookup={s['id']:pref(s['lon'],s['lat']) for s in j['stations']}
print('station labels:',sum(bool(x) for x in lookup.values()),len(lookup))
(p/'prefs.json').write_text(json.dumps(lookup,ensure_ascii=False),encoding='utf-8')
