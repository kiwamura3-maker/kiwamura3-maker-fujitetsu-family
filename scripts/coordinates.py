"""Extract representative station locations from the official MLIT N02-25 archive.

Pass the downloaded archive path and a JSON list from stationList. The JR
network has some lines represented under their infrastructure names in N02,
so match by operator and explicit same-name station exceptions where necessary.
"""
import collections
import json
import sys
import zipfile
from pathlib import Path

OPERATORS = {
    'sotetsu': '相模鉄道', 'jr': '東日本旅客鉄道', 'odakyu': '小田急電鉄',
    'enoden': '江ノ島電鉄', 'shonan': '湘南モノレール', 'hakone': '小田急箱根',
    'izuhakone': '伊豆箱根鉄道', 'keikyu': '京浜急行電鉄', 'tokyu': '東急電鉄',
    'kodomonokuni': '横浜高速鉄道', 'blue': '横浜市', 'green': '横浜市',
    'minatomirai': '横浜高速鉄道',
}

def name_key(name):
    return name.replace('ヶ', 'ケ').replace('が', 'ケ').replace('ヵ', 'カ')

def candidates(archive):
    index = collections.defaultdict(list)
    with zipfile.ZipFile(archive) as bundle:
        source = json.load(bundle.open('N02-25_GML/UTF-8/N02-25_Station.geojson'))
    for feature in source['features']:
        props = feature['properties']
        geom = feature['geometry']
        points = geom['coordinates']
        if geom['type'] == 'MultiLineString':
            points = [point for section in points for point in section]
        if geom['type'] not in ('LineString', 'MultiLineString') or not points:
            continue
        lon = sum(point[0] for point in points) / len(points)
        lat = sum(point[1] for point in points) / len(points)
        if 34.95 < lat < 36.01 and 138.95 < lon < 139.85:
            index[name_key(props['N02_005'])].append((props['N02_003'], props['N02_004'], lat, lon))
    return index

def positions(stations, index):
    for station in stations:
        owners = {OPERATORS[route.split('-')[0]] for route in station['lines']}
        rows = index[name_key(station['name'])]
        matched = [(round(lat, 5), round(lon, 5)) for line, owner, lat, lon in rows
                   if owner in owners and not (station['id'] == '東京' and line == '京葉線')]
        if not matched and len(rows) == 1:
            matched = [(round(rows[0][2], 5), round(rows[0][3], 5))]
        if matched:
            yield station['id'], sorted(set(matched))
        else:
            print(f"要確認: {station['id']} {rows}", file=sys.stderr)

def main():
    archive, stations_json = sys.argv[1:]
    station_list = json.loads(Path(stations_json).read_text())
    rows = dict(positions(station_list, candidates(archive)))
    body = '\n'.join(f'  {json.dumps(key, ensure_ascii=False)}: {json.dumps(value)},' for key, value in sorted(rows.items()))
    print("// Source: MLIT National Land Numerical Information, Railway Data 2025 (N02), CC BY 4.0.")
    print("// Platform line geometry reduced to representative WGS84 coordinates with scripts/coordinates.py.")
    print("export const stationLocations: Record<string, readonly (readonly [number, number])[]> = {")
    print(body)
    print("}")

if __name__ == '__main__':
    main()
