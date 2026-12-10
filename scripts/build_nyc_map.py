import json
import math
import urllib.request
from pathlib import Path

GEOJSON_URL = "https://data.cityofnewyork.us/resource/gthc-hcne.geojson"
OUT_PATH = Path("app/nyc_map.json")

TARGET_BOROUGHS = ["MANHATTAN", "BRONX", "BROOKLYN", "QUEENS", "STATEN ISLAND"]
CENTRAL_PARK_LAT = 40.77898
CENTRAL_PARK_LON = -73.96925

MIN_POLY_AREA_M2 = 500_000.0  # keep main landmasses + major islands (>= 0.5 km^2)
SIMPLIFY_TOL_M = 140.0        # crisp coastline while keeping JSON compact
SVG_W, SVG_H, PAD = 420.0, 440.0, 18.0


def lonlat_to_utm18n(lon: float, lat: float) -> tuple[float, float]:
    """Project WGS84 lon/lat to EPSG:26918 (UTM Zone 18N, meters)."""
    a = 6378137.0
    f = 1.0 / 298.257223563
    e2 = f * (2.0 - f)
    ep2 = e2 / (1.0 - e2)
    k0 = 0.9996
    lon0 = math.radians(-75.0)

    phi = math.radians(lat)
    lam = math.radians(lon)
    sin_p, cos_p, tan_p = math.sin(phi), math.cos(phi), math.tan(phi)

    N = a / math.sqrt(1.0 - e2 * sin_p * sin_p)
    T = tan_p * tan_p
    C = ep2 * cos_p * cos_p
    A = cos_p * (lam - lon0)
    M = a * (
        (1.0 - e2 / 4.0 - 3.0 * e2**2 / 64.0 - 5.0 * e2**3 / 256.0) * phi
        - (3.0 * e2 / 8.0 + 3.0 * e2**2 / 32.0 + 45.0 * e2**3 / 1024.0) * math.sin(2.0 * phi)
        + (15.0 * e2**2 / 256.0 + 45.0 * e2**3 / 1024.0) * math.sin(4.0 * phi)
        - (35.0 * e2**3 / 3072.0) * math.sin(6.0 * phi)
    )

    easting = 500000.0 + k0 * N * (
        A + (1.0 - T + C) * A**3 / 6.0 + (5.0 - 18.0 * T + T * T + 72.0 * C - 58.0 * ep2) * A**5 / 120.0
    )
    northing = k0 * (
        M
        + N
        * tan_p
        * (
            A * A / 2.0
            + (5.0 - T + 9.0 * C + 4.0 * C * C) * A**4 / 24.0
            + (61.0 - 58.0 * T + T * T + 600.0 * C - 330.0 * ep2) * A**6 / 720.0
        )
    )
    return easting, northing


def ring_area_and_centroid(pts: list[tuple[float, float]]) -> tuple[float, tuple[float, float]]:
    a2, cx, cy = 0.0, 0.0, 0.0
    for i in range(len(pts) - 1):
        x0, y0 = pts[i]
        x1, y1 = pts[i + 1]
        cross = x0 * y1 - x1 * y0
        a2 += cross
        cx += (x0 + x1) * cross
        cy += (y0 + y1) * cross
    if abs(a2) < 1e-6:
        return 0.0, pts[0]
    area = abs(a2) * 0.5
    return area, (cx / (3.0 * a2), cy / (3.0 * a2))


def dp_open(pts: list[tuple[float, float]], tol: float) -> list[tuple[float, float]]:
    if len(pts) <= 2:
        return pts
    (x1, y1), (x2, y2) = pts[0], pts[-1]
    dx, dy = x2 - x1, y2 - y1
    denom = math.hypot(dx, dy)
    max_d, idx = -1.0, 0
    for i in range(1, len(pts) - 1):
        px, py = pts[i]
        d = math.hypot(px - x1, py - y1) if denom == 0 else abs(dy * px - dx * py + x2 * y1 - y2 * x1) / denom
        if d > max_d:
            max_d, idx = d, i
    if max_d > tol:
        left = dp_open(pts[: idx + 1], tol)
        right = dp_open(pts[idx:], tol)
        return left[:-1] + right
    return [pts[0], pts[-1]]


def simplify_closed_ring(pts: list[tuple[float, float]], tol: float) -> list[tuple[float, float]]:
    if len(pts) <= 4:
        return pts
    x0, y0 = pts[0]
    far_idx = max(range(1, len(pts) - 1), key=lambda i: (pts[i][0] - x0) ** 2 + (pts[i][1] - y0) ** 2)
    h1 = dp_open(pts[: far_idx + 1], tol)
    h2 = dp_open(pts[far_idx:], tol)
    merged = h1[:-1] + h2
    return merged if len(merged) >= 4 else pts


def main() -> None:
    local_gj = Path("data_raw/nyc_boroughs.geojson")
    if local_gj.exists():
        gj = json.loads(local_gj.read_text(encoding="utf-8"))
    else:
        import ssl, certifi
        ctx = ssl.create_default_context(cafile=certifi.where())
        req = urllib.request.Request(GEOJSON_URL, headers={"User-Agent": "nyc-flood-risk-map-builder"})
        with urllib.request.urlopen(req, timeout=30, context=ctx) as resp:
            gj = json.loads(resp.read().decode("utf-8"))

    projected: dict[str, list[tuple[float, list[tuple[float, float]], tuple[float, float]]]] = {}
    all_x, all_y = [], []

    for feat in gj.get("features", []):
        props = feat.get("properties") or {}
        raw_name = (props.get("boroname") or props.get("boro_name") or "").strip().upper()
        if raw_name not in TARGET_BOROUGHS:
            continue
        geom = feat.get("geometry") or {}
        gtype = geom.get("type")
        polys = geom.get("coordinates", []) if gtype == "MultiPolygon" else [geom.get("coordinates", [])]

        kept = []
        for poly in polys:
            if not poly or not poly[0]:
                continue
            outer = [lonlat_to_utm18n(lon, lat) for lon, lat in poly[0]]
            area, centroid = ring_area_and_centroid(outer)
            if area < MIN_POLY_AREA_M2:
                continue
            simp = simplify_closed_ring(outer, SIMPLIFY_TOL_M)
            kept.append((area, simp, centroid))
            for x, y in simp:
                all_x.append(x)
                all_y.append(y)
        projected[raw_name] = kept

    assert sorted(projected.keys()) == sorted(TARGET_BOROUGHS), f"Missing boroughs: {projected.keys()}"

    min_x, max_x = min(all_x), max(all_x)
    min_y, max_y = min(all_y), max(all_y)
    span_x, span_y = max_x - min_x, max_y - min_y
    scale = min((SVG_W - 2 * PAD) / span_x, (SVG_H - 2 * PAD) / span_y)
    off_x = (SVG_W - span_x * scale) / 2.0
    off_y = (SVG_H - span_y * scale) / 2.0

    def to_svg(e: float, n: float) -> tuple[float, float]:
        sx = off_x + (e - min_x) * scale
        sy = SVG_H - off_y - (n - min_y) * scale
        return round(sx, 1), round(sy, 1)

    boroughs_out = {}
    total_pts = 0
    for name in TARGET_BOROUGHS:
        rings = sorted(projected[name], key=lambda item: item[0], reverse=True)
        path_parts = []
        for _, ring, _ in rings:
            coords = [to_svg(x, y) for x, y in ring[:-1]]
            total_pts += len(coords)
            seg = "M" + " L".join(f"{x},{y}" for x, y in coords) + " Z"
            path_parts.append(seg)
        _, _, main_centroid = rings[0]
        lx, ly = to_svg(*main_centroid)
        boroughs_out[name] = {
            "path": " ".join(path_parts),
            "label_x": lx,
            "label_y": ly,
        }

    cp_e, cp_n = lonlat_to_utm18n(CENTRAL_PARK_LON, CENTRAL_PARK_LAT)
    cp_x, cp_y = to_svg(cp_e, cp_n)
    assert 0 <= cp_x <= SVG_W and 0 <= cp_y <= SVG_H, "Central Park marker out of SVG bounds"

    payload = {
        "source": "NYC Department of City Planning — Borough Boundaries (gthc-hcne, water excluded)",
        "crs": "EPSG:26918",
        "viewBox": f"0 0 {int(SVG_W)} {int(SVG_H)}",
        "width": int(SVG_W),
        "height": int(SVG_H),
        "station": {
            "id": "USW00094728",
            "name": "Central Park Rain Gauge",
            "x": cp_x,
            "y": cp_y,
        },
        "boroughs": boroughs_out,
    }

    serialized = json.dumps(payload, indent=2, allow_nan=False)
    assert len(serialized.encode("utf-8")) < 35_000, f"Map JSON too large: {len(serialized)} bytes"
    OUT_PATH.write_text(serialized, encoding="utf-8")

    print(f"Wrote {OUT_PATH} ({len(serialized.encode('utf-8'))/1024:.1f} KB, {total_pts} vertices across 5 boroughs)")
    print(f"Central Park NOAA station SVG coords: ({cp_x}, {cp_y})")
    for b in TARGET_BOROUGHS:
        info = boroughs_out[b]
        print(f"  {b:<14} label=({info['label_x']:>5.1f}, {info['label_y']:>5.1f})")


if __name__ == "__main__":
    main()
