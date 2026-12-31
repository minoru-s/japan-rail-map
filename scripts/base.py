"""Build offline coastlines, lakes, rivers and airport labels. See docs/base-data.md."""
import argparse
import gzip
import io
import json
import shutil
import struct
import time
import urllib.request
from pathlib import Path
from zipfile import ZipFile

import mapbox_vector_tile
import numpy as np
import shapefile
import shapely as geo

ROOT = Path(__file__).resolve().parents[1]
MLIT = "https://nlftp.mlit.go.jp/ksj/gml/data/"
SOURCES = {
    "areas.zip": MLIT + "N03/N03-2025/N03-20250101_GML.zip",
    "lakes.zip": MLIT + "W09/W09-05/W09-05_GML.zip",
    "air.zip": MLIT + "C28/C28-21/C28-21_GML.zip",
    "hydro.zip": "https://www1.gsi.go.jp/geowww/globalmap-gsi/download/data/gm-japan/gm-jpn-hydro_u_2.zip",
}
# Keep sea walls, canals and airport islands legible at urban zoom levels.
PORTS = [
    (139.55, 35.21, 140.16, 35.73),  # Tokyo Bay
    (136.70, 34.79, 137.03, 35.17),  # Ise Bay
    (135.05, 34.35, 135.53, 34.76),  # Osaka Bay
    (130.18, 33.53, 130.48, 33.73),  # Hakata
    (132.28, 34.18, 132.65, 34.42),  # Hiroshima and Kure
    (127.58, 26.15, 127.75, 26.31),  # Naha
]
AIR_NAMES = {
    "東京国際空港": "羽田空港", "大阪国際空港": "伊丹空港", "百里飛行場": "茨城空港",
    "札幌飛行場": "丘珠空港", "三沢飛行場": "三沢空港", "岩国飛行場": "岩国空港",
    "美保飛行場": "米子空港", "名古屋飛行場": "県営名古屋空港", "小松飛行場": "小松空港",
    "徳島飛行場": "徳島空港", "但馬飛行場": "但馬空港", "天草飛行場": "天草空港",
}


# Zoom 11 at GSI Vector, inclusive tile bounds.
CITIES = [
    (1817, 804, 1820, 808),  # Tokyo, Yokohama
    (1801, 808, 1803, 811),  # Nagoya
    (1792, 810, 1796, 814),  # Osaka, Kobe, Kyoto
    (1765, 819, 1766, 821),  # Fukuoka
    (1827, 751, 1828, 752),  # Sapporo
    (1776, 814, 1778, 815),  # Hiroshima
]


def tile_footprint(x, y):
    def coords(i, j):
        return i * 360 / 2048 - 180, np.degrees(np.arctan(np.sinh(np.pi * (1 - j / 1024))))
    return geo.box(*coords(x, y+1), *coords(x+1, y))


def split_holes(polygon):
    # The client stores flat, single-ring polygons. Partition around islands so
    # that a river looping around downtown does not flood an entire district.
    if polygon.area < 2.5e-7:
        return
    if not polygon.interiors:
        yield flat(polygon.exterior.coords)
        return
    x0, y0, x1, y1 = polygon.bounds
    hole = geo.Polygon(polygon.interiors[len(polygon.interiors) // 2])
    x, y = hole.representative_point().coords[0]
    parts = (geo.box(x0, y0, x, y1), geo.box(x, y0, x1, y1)) if x1 - x0 > y1 - y0 else (
             geo.box(x0, y0, x1, y), geo.box(x0, y, x1, y1))
    for part in parts:
        for region in geo.get_parts(polygon.intersection(part)):
            if region.geom_type == "Polygon":
                yield from split_holes(region)


def detailed_water(cache):
    points = []
    covered = []
    for x0, y0, x1, y1 in CITIES:
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                path = cache / f"hydro-{x}-{y}.pbf"
                if not path.exists():
                    url = f"https://cyberjapandata.gsi.go.jp/xyz/experimental_bvmap/11/{x}/{y}.pbf"
                    time.sleep(.35)
                    with urllib.request.urlopen(url, timeout=60) as src:
                        path.write_bytes(src.read())
                packet = path.read_bytes()
                raw = gzip.decompress(packet) if packet[:2] == b"\x1f\x8b" else packet
                data = mapbox_vector_tile.decode(raw).get("waterarea")
                footprint = tile_footprint(x, y)
                covered.append(footprint)
                if not data:
                    continue
                extent = data["extent"]

                def on_globe(coords):
                    lon = (x + coords[:, 0] / extent) * 360 / 2048 - 180
                    fy = y + 1 - coords[:, 1] / extent
                    lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - fy / 1024))))
                    return np.column_stack((lon, lat))

                for f in data["features"]:
                    raw_geo = geo.geometry.shape(f["geometry"])
                    water = geo.transform(raw_geo, on_globe)
                    if not water.is_valid:
                        water = water.buffer(0)
                    for part in geo.get_parts(water.intersection(footprint)):
                        if part.geom_type != "Polygon" or part.area < 2.8e-6:
                            continue
                        reduced = part.simplify(.00022)
                        reduced = geo.set_precision(reduced, .00001)
                        for poly in geo.get_parts(reduced):
                            points.extend(split_holes(poly))
    return points, geo.union_all(covered)


def prepare(cache):
    cache.mkdir(parents=True, exist_ok=True)
    for filename, url in SOURCES.items():
        path = cache / filename
        if not path.exists():
            print("Downloading", url, flush=True)
            tmp = path.with_suffix(".part")
            with urllib.request.urlopen(url, timeout=180) as f, tmp.open("wb") as dest:
                shutil.copyfileobj(f, dest, 1024 * 1024)
            with ZipFile(tmp) as z:
                if not z.namelist():
                    raise ValueError(f"Empty archive {tmp}")
            tmp.replace(path)


def prefectures(archive):
    # The nationwide N03 prefecture layer has single-polygon records, including islands.
    # Read SHP coordinates as arrays to avoid building millions of Python tuples.
    with ZipFile(archive) as z, z.open("N03-20250101_prefecture.shp") as src:
        src.read(100)
        while record := src.read(8):
            data = src.read(2 * int.from_bytes(record[4:], "big"))
            if len(data) < 44:
                continue
            kind, x0, y0, x1, y1, parts, count = struct.unpack_from("<i4dii", data)
            if kind != 5:
                raise ValueError("Expected SHP polygon records")
            if (x1 - x0) * (y1 - y0) < 1e-6:
                continue
            points = np.frombuffer(data, "<f8", 2 * count, 44 + 4 * parts).reshape(-1, 2)
            offsets = np.frombuffer(data, "<i4", parts, 44)
            rings = np.split(points, offsets[1:]) if parts > 1 else (points,)
            yield geo.Polygon(rings[0], rings[1:])


def flat(coords):
    pts = np.round(np.asarray(coords)[:, :2], 5)
    pts = pts[np.r_[True, (np.diff(pts, axis=0) != 0).any(axis=1)]]
    return pts.ravel().tolist()


def shoreline(ring, nearby):
    xy = np.asarray(ring.coords)
    mid = np.arange(0, len(xy) - 1, 384)
    # Chunking confines the high-resolution data to coastal cities and rail stations.
    ends = np.minimum(mid + 384, len(xy) - 1)
    out = []
    for a, b in zip(mid, ends):
        part = xy[a:b + 1]
        x, y = part[len(part) // 2]
        if any(x0 <= x <= x1 and y0 <= y <= y1 for x0, y0, x1, y1 in PORTS):
            tol = .000085
        elif (int(x * 50), int(y * 50)) in nearby:
            tol = .00031
        else:
            tol = .00145
        line = geo.LineString(part).simplify(tol, preserve_topology=False)
        out.append(geo.get_coordinates(line)[:-1])
    return np.concatenate([*out, xy[:1]])


def land(cache, stations):
    nearby = {(int(s["lon"] * 50) + i, int(s["lat"] * 50) + j)
              for s in stations for i in (-1, 0, 1) for j in (-1, 0, 1)}
    wkb = cache / "shore.wkb"
    if wkb.exists() and wkb.stat().st_mtime > (cache / "areas.zip").stat().st_mtime:
        coast = geo.from_wkb(wkb.read_bytes())
    else:
        coast = geo.coverage_union_all(list(prefectures(cache / "areas.zip")))
        wkb.write_bytes(coast.wkb)
    for polygon in sorted(coast.geoms, key=lambda p: -p.area):
        points = shoreline(polygon.exterior, nearby)
        if len(points) < 4:
            continue
        outline = geo.Polygon(points)
        if not outline.is_valid:
            outline = outline.buffer(0)
        for piece in geo.get_parts(geo.set_precision(outline, .00001)):
            if piece.area > 6e-7:
                yield flat(piece.exterior.coords)


def lakes(cache, covered):
    with shapefile.Reader(str(cache / "lakes.zip"), encoding="cp932") as src:
        for feature in src.iterShapes():
            area = geo.geometry.shape(feature.__geo_interface__)
            for polygon in geo.get_parts(area):
                if polygon.area > .00007 and not covered.contains(polygon):
                    for part in geo.get_parts(geo.set_precision(polygon.simplify(.00055), .00001)):
                        yield from split_holes(part)


def rivers(cache, covered):
    with ZipFile(cache / "hydro.zip") as z:
        data = io.BytesIO(z.read("gm-jpn-hydro_u_2/riverl_jpn.shp"))
    with shapefile.Reader(shp=data) as src:
        segments = [geo.LineString(part.coords) for feature in src.iterShapes()
                    for part in geo.get_parts(geo.geometry.shape(feature.__geo_interface__))]
    for line in geo.get_parts(geo.line_merge(geo.MultiLineString(segments))):
        if line.length > .041:
            for part in geo.get_parts(line.difference(covered)):
                if part.geom_type == "LineString" and part.length > .002:
                    yield flat(part.simplify(.00155, preserve_topology=False).coords)


def airports(cache):
    with ZipFile(cache / "air.zip") as z:
        def features(layer):
            return json.loads(z.read(f"UTF-8/C28-21_{layer}.geojson"))["features"]
        points = {f["properties"]["C28_000"]: f["geometry"]["coordinates"]
                  for f in features("AirportReferencePoint")}
        result = {}
        for feature in features("Airport"):
            p = feature["properties"]
            if p["C28_004"] != "供用中":
                continue
            name = p["C28_005"]
            lon, lat = points[p["C28_101"].removeprefix("#")]
            result[name] = dict(name=AIR_NAMES.get(name, name), lon=round(lon, 5), lat=round(lat, 5))
        return list(result.values())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=Path.home() / ".cache/japan-rail-map/base")
    parser.add_argument("--output", type=Path, default=ROOT / "public/data/base.json")
    parser.add_argument("--rail", type=Path, default=ROOT / "public/data/rail.json")
    args = parser.parse_args()
    prepare(args.cache)
    stations = json.loads(args.rail.read_text("utf-8"))["stations"]
    print("Processing city waterways and coastlines", flush=True)
    urban, covered = detailed_water(args.cache)
    result = dict(land=list(land(args.cache, stations)), water=list(lakes(args.cache, covered)) + urban,
                  rivers=list(rivers(args.cache, covered)), airports=airports(args.cache))
    for layer, records in result.items():
        if not records:
            raise ValueError(f"No {layer} found")
        if layer != "airports":
            shape = geo.LineString if layer == "rivers" else geo.Polygon
            for record in records:
                geom = shape(np.asarray(record).reshape(-1, 2))
                if not geom.is_valid or (layer != "rivers" and record[:2] != record[-2:]):
                    raise ValueError(f"Invalid {layer} geometry near {record[:2]}")
        print(f"{layer}: {len(records)} features")
    raw = json.dumps(result, separators=(",", ":"), allow_nan=False, ensure_ascii=False).encode("utf-8")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    tmp = args.output.with_suffix(".tmp")
    tmp.write_bytes(raw)
    tmp.replace(args.output)
    print(f"{args.output}: {len(raw):,} bytes")


if __name__ == "__main__":
    main()
