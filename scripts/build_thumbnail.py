import html
import json
import math
from pathlib import Path

MODEL_PATH = Path("app/flood_model.json")
MAP_PATH = Path("app/nyc_map.json")
OUT_SVG = Path("thumbnail/thumbnail.svg")

BOROUGH_ORDER = ["MANHATTAN", "BRONX", "BROOKLYN", "QUEENS", "STATEN ISLAND"]
BOROUGH_LABELS = {
    "MANHATTAN": "Manhattan",
    "BRONX": "Bronx",
    "BROOKLYN": "Brooklyn",
    "QUEENS": "Queens",
    "STATEN ISLAND": "Staten Island",
}
CURVE_COLORS = {
    "MANHATTAN": "#58a6ff",
    "BRONX": "#3fb950",
    "BROOKLYN": "#d29922",
    "QUEENS": "#f85149",
    "STATEN ISLAND": "#bc8cff",
}


def sigmoid(z: float) -> float:
    if z >= 0:
        return 1.0 / (1.0 + math.exp(-z))
    ez = math.exp(z)
    return ez / (1.0 + ez)


def risk_color(p: float) -> str:
    if p < 0.15:
        return "#16a34a"
    if p < 0.35:
        return "#ca8a04"
    if p < 0.55:
        return "#ea580c"
    if p < 0.80:
        return "#dc2626"
    return "#be123c"


def predict_prob(model_spec: dict, borough: str, rain_today: float, rain_yesterday: float) -> float:
    params = model_spec["parameters"]
    b0 = float(params["intercept"])
    b_today = float(params["rain_today"])
    b_yest = float(params["rain_yesterday"])
    offsets = params.get("borough_offsets") or {}
    b_boro = float(offsets.get(borough, 0.0))

    r0 = max(0.0, rain_today)
    r1 = max(0.0, rain_yesterday)
    if model_spec.get("rain_transform") == "ln1p":
        f_today = math.log1p(r0)
        f_yest = math.log1p(r1)
    else:
        f_today = r0
        f_yest = r1

    return sigmoid(b0 + b_today * f_today + b_yest * f_yest + b_boro)


def main() -> None:
    model = json.loads(MODEL_PATH.read_text(encoding="utf-8"))
    nyc_map = json.loads(MAP_PATH.read_text(encoding="utf-8"))

    primary_id = model["primary_model_id"]
    primary_spec = model["models"][primary_id]
    threshold = model["metadata"]["surge_threshold"]

    rain_today = 1.0
    rain_yesterday = 0.0
    probs = {b: predict_prob(primary_spec, b, rain_today, rain_yesterday) for b in BOROUGH_ORDER}

    # Verify against ui_verification_vectors if matching vector exists
    for vec in model.get("ui_verification_vectors", []):
        if (
            abs(vec["rain_today"] - rain_today) < 1e-9
            and abs(vec["rain_yesterday"] - rain_yesterday) < 1e-9
            and vec["borough"] in probs
        ):
            diff = abs(probs[vec["borough"]] - vec["prob_primary"])
            assert diff < 1e-4, f"Probability mismatch for {vec['borough']}: {diff}"

    cx0, cy0, cw, ch = 84.0, 215.0, 540.0, 410.0

    def x_to_px(rain_in: float) -> float:
        return cx0 + (rain_in / 4.0) * cw

    def p_to_py(prob_val: float) -> float:
        return cy0 + ch - prob_val * ch

    grid_lines = []
    for tick_p in [0.0, 0.25, 0.5, 0.75, 1.0]:
        py = p_to_py(tick_p)
        grid_lines.append(
            f'<line x1="{cx0:.1f}" y1="{py:.1f}" x2="{cx0 + cw:.1f}" y2="{py:.1f}" stroke="#21262d" stroke-width="1"/>'
            f'<text x="{cx0 - 10:.1f}" y="{py + 4:.1f}" fill="#8b949e" font-size="13" text-anchor="end">{int(tick_p * 100)}%</text>'
        )
    for r_in in [0, 1, 2, 3, 4]:
        px = x_to_px(float(r_in))
        grid_lines.append(
            f'<line x1="{px:.1f}" y1="{cy0:.1f}" x2="{px:.1f}" y2="{cy0 + ch:.1f}" stroke="#21262d" stroke-width="1"/>'
            f'<text x="{px:.1f}" y="{cy0 + ch + 22:.1f}" fill="#8b949e" font-size="13" text-anchor="middle">{r_in}&quot;</text>'
        )

    marker_x = x_to_px(rain_today)
    grid_lines.append(
        f'<line x1="{marker_x:.1f}" y1="{cy0:.1f}" x2="{marker_x:.1f}" y2="{cy0 + ch:.1f}" stroke="#e6edf3" stroke-width="1.5" stroke-dasharray="4 4"/>'
        f'<text x="{marker_x + 6:.1f}" y="{cy0 + 16:.1f}" fill="#e6edf3" font-size="12" font-weight="700">1.0&quot; today</text>'
    )

    curve_paths = []
    for b in BOROUGH_ORDER:
        pts = []
        for step in range(81):
            x_val = step * 0.05
            y_prob = predict_prob(primary_spec, b, x_val, rain_yesterday)
            pts.append(f"{'M' if step == 0 else 'L'}{x_to_px(x_val):.1f},{p_to_py(y_prob):.1f}")
        sw = "3.2" if b in ("QUEENS", "BROOKLYN", "MANHATTAN") else "2.0"
        curve_paths.append(
            f'<path d="{" ".join(pts)}" fill="none" stroke="{CURVE_COLORS[b]}" stroke-width="{sw}"/>'
        )

    # Compact legend in lower-right of curve panel
    leg_x, leg_y = cx0 + cw - 178.0, cy0 + ch - 134.0
    curve_paths.append(
        f'<rect x="{leg_x:.1f}" y="{leg_y:.1f}" width="168" height="122" fill="#0d1117" fill-opacity="0.9" stroke="#30363d" stroke-width="1"/>'
    )
    for idx_b, b in enumerate(BOROUGH_ORDER):
        ly_item = leg_y + 18.0 + idx_b * 21.0
        curve_paths.append(
            f'<line x1="{leg_x + 10:.1f}" y1="{ly_item - 4:.1f}" x2="{leg_x + 26:.1f}" y2="{ly_item - 4:.1f}" stroke="{CURVE_COLORS[b]}" stroke-width="2.5"/>'
            f'<text x="{leg_x + 32:.1f}" y="{ly_item:.1f}" fill="#e6edf3" font-size="11">{html.escape(BOROUGH_LABELS[b])} ({probs[b]*100:.1f}%)</text>'
        )

    map_w = float(nyc_map["width"])
    map_h = float(nyc_map["height"])
    map_box_x, map_box_y, map_box_w, map_box_h = 655.0, 200.0, 285.0, 425.0
    m_scale = min(map_box_w / map_w, map_box_h / map_h)
    m_off_x = map_box_x + (map_box_w - map_w * m_scale) / 2.0
    m_off_y = map_box_y + (map_box_h - map_h * m_scale) / 2.0

    map_items = []
    for b in BOROUGH_ORDER:
        info = nyc_map["boroughs"].get(b)
        if not info:
            continue
        p = probs[b]
        col = risk_color(p)
        lx = m_off_x + (115.0 if b == "MANHATTAN" else float(info["label_x"])) * m_scale
        ly = m_off_y + (148.0 if b == "MANHATTAN" else float(info["label_y"])) * m_scale
        map_items.append(
            f'<g transform="translate({m_off_x:.1f},{m_off_y:.1f}) scale({m_scale:.4f})">'
            f'<path d="{info["path"]}" fill="{col}" fill-opacity="0.82" stroke="#0d1117" stroke-width="1.4"/>'
            f'</g>'
            f'<text x="{lx:.1f}" y="{ly - 5:.1f}" fill="#ffffff" font-size="11.5" font-weight="700" text-anchor="middle" stroke="#0d1117" stroke-width="3" paint-order="stroke">{html.escape(BOROUGH_LABELS[b])}</text>'
            f'<text x="{lx:.1f}" y="{ly + 9:.1f}" fill="#ffffff" font-size="11.5" font-weight="700" text-anchor="middle" stroke="#0d1117" stroke-width="3" paint-order="stroke">{p*100:.1f}%</text>'
        )

    st = nyc_map["station"]
    st_x = m_off_x + float(st["x"]) * m_scale
    st_y = m_off_y + float(st["y"]) * m_scale
    map_items.append(
        f'<circle cx="{st_x:.1f}" cy="{st_y:.1f}" r="5" fill="#58a6ff" stroke="#ffffff" stroke-width="1.5"/>'
    )

    chip_items = []
    for idx, b in enumerate(BOROUGH_ORDER):
        p = probs[b]
        c = risk_color(p)
        by = 198.0 + idx * 74.0
        chip_items.append(
            f'<rect x="958" y="{by:.1f}" width="242" height="62" fill="#161b22" stroke="{c}" stroke-width="1.8"/>'
            f'<text x="970" y="{by + 24:.1f}" fill="#8b949e" font-size="12" font-weight="600">{html.escape(BOROUGH_LABELS[b])}</text>'
            f'<text x="1188" y="{by + 43:.1f}" fill="{c}" font-size="22" font-weight="800" text-anchor="end">{p*100:.1f}%</text>'
        )

    subtitle_text = html.escape(
        f"P({threshold}+ 311 reports/day)  ·  1.0\" rain today, 0.0\" yesterday  ·  Model: {primary_id}"
    )

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
  <rect width="1280" height="720" fill="#0d1117"/>
  <text x="64" y="114" fill="#e6edf3" font-family="system-ui, -apple-system, sans-serif" font-size="40" font-weight="800">NYC 311 FLOOD SURGE RISK</text>
  <text x="64" y="152" fill="#8b949e" font-family="system-ui, -apple-system, sans-serif" font-size="18">{subtitle_text}</text>

  <rect x="64" y="176" width="576" height="480" fill="#161b22" stroke="#30363d" stroke-width="1"/>
  <text x="84" y="202" fill="#e6edf3" font-family="system-ui, -apple-system, sans-serif" font-size="15" font-weight="700">Surge Probability vs. Today&apos;s Rainfall (Yesterday = 0.0&quot;)</text>
  {"".join(grid_lines)}
  {"".join(curve_paths)}
  <text x="{cx0 + cw / 2:.1f}" y="{cy0 + ch + 46:.1f}" fill="#8b949e" font-family="system-ui, -apple-system, sans-serif" font-size="13" text-anchor="middle">Today&apos;s rainfall at Central Park (inches)</text>

  <rect x="652" y="176" width="294" height="480" fill="#161b22" stroke="#30363d" stroke-width="1"/>
  <text x="668" y="202" fill="#e6edf3" font-family="system-ui, -apple-system, sans-serif" font-size="15" font-weight="700">NYC Borough Map (EPSG:26918)</text>
  {"".join(map_items)}

  {"".join(chip_items)}
</svg>
"""

    OUT_SVG.parent.mkdir(parents=True, exist_ok=True)
    OUT_SVG.write_text(svg, encoding="utf-8")
    print(f"Generated {OUT_SVG.resolve()} (1280x720)")


if __name__ == "__main__":
    main()
