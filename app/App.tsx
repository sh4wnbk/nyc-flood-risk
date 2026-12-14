import { useEffect, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import model from './flood_model.json';
import mapData from './nyc_map.json';
import './App.css';

// ── Types ─────────────────────────────────────────────────────────────────────
type ModelId = '2C_log_both' | '2C_linear';
const BOROUGHS = ['MANHATTAN', 'BRONX', 'BROOKLYN', 'QUEENS', 'STATEN ISLAND'] as const;
type Borough = typeof BOROUGHS[number];
type Theme = 'day' | 'night' | 'system';
type TextSize = 'normal' | 'large' | 'xl' | 'xxl';

const BOROUGH_COLORS: Record<Borough, string> = {
  MANHATTAN:       '#4b7bec',
  BRONX:           '#e67e22',
  BROOKLYN:        '#27ae60',
  QUEENS:          '#8e44ad',
  'STATEN ISLAND': '#c0392b',
};

const TEXT_SCALE: Record<TextSize, number> = {
  normal: 1, large: 1.15, xl: 1.30, xxl: 1.50,
};

// ── Helpers ───────────────────────────────────────────────────────────────────
function titleCase(s: string): string {
  return s.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

function predict(modelId: ModelId, rainToday: number, rainYesterday: number, borough: Borough): number {
  const m = model.models[modelId];
  const p = m.parameters;
  const rt = modelId === '2C_log_both' ? Math.log(1 + rainToday)    : rainToday;
  const ry = modelId === '2C_log_both' ? Math.log(1 + rainYesterday) : rainYesterday;
  const offset = (p.borough_offsets as Record<string, number>)[borough] ?? 0;
  return sigmoid(p.intercept + p.rain_today * rt + p.rain_yesterday * ry + offset);
}

const pct  = (v: number) => `${(v * 100).toFixed(1)}%`;
const pct2 = (v: number) => `${(v * 100).toFixed(2)}%`;

function riskTier(p: number): { label: string; bg: string; color: string } {
  if (p < 0.15) return { label: 'Low',       bg: '#dcfce7', color: '#16a34a' };
  if (p < 0.35) return { label: 'Moderate',  bg: '#fef9c3', color: '#a16207' };
  if (p < 0.60) return { label: 'Elevated',  bg: '#fed7aa', color: '#c2410c' };
  if (p < 0.80) return { label: 'High',      bg: '#fecaca', color: '#dc2626' };
  return              { label: 'Very High',  bg: '#ffe4e6', color: '#be123c' };
}

function riskBarColor(p: number): string {
  if (p < 0.15) return '#16a34a';
  if (p < 0.35) return '#ca8a04';
  if (p < 0.60) return '#ea580c';
  if (p < 0.80) return '#dc2626';
  return '#be123c';
}

// ── Verification ──────────────────────────────────────────────────────────────
function runVerification(): string | null {
  const tol = 1e-4;
  for (const v of model.ui_verification_vectors) {
    const got_primary = predict('2C_log_both', v.rain_today, v.rain_yesterday, v.borough as Borough);
    const got_linear  = predict('2C_linear',   v.rain_today, v.rain_yesterday, v.borough as Borough);
    if (Math.abs(got_primary - v.prob_primary) > tol) {
      return `Primary model check failed: rain_today=${v.rain_today}, borough=${v.borough}. Expected ${v.prob_primary.toFixed(6)}, got ${got_primary.toFixed(6)}`;
    }
    if (Math.abs(got_linear - v.prob_linear) > tol) {
      return `Linear model check failed: rain_today=${v.rain_today}, borough=${v.borough}. Expected ${v.prob_linear.toFixed(6)}, got ${got_linear.toFixed(6)}`;
    }
  }
  return null;
}
const VERIFY_ERROR = runVerification();

// ── KaTeX MathML renderer ─────────────────────────────────────────────────────
function KaTexSpan({ latex }: { latex: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    try {
      katex.render(latex, ref.current, { throwOnError: false, displayMode: true, output: 'mathml' });
    } catch (_) { /* leave as text if katex fails */ }
  }, [latex]);
  return <span ref={ref} style={{ display: 'block', overflowX: 'auto', padding: '8px 0' }} aria-label={latex} />;
}

// ── SVG Probability Curves ────────────────────────────────────────────────────
function ProbCurves({
  activeModel, compareModel, showCompare, rainYesterday, rainToday, selectedBorough,
}: {
  activeModel: ModelId; compareModel: ModelId; showCompare: boolean;
  rainYesterday: number; rainToday: number; selectedBorough: Borough;
}) {
  const W = 600, H = 300, PL = 62, PR = 20, PT = 18, PB = 50;
  const xs = Array.from({ length: 41 }, (_, i) => i * 0.1);
  const toSvgX = (r: number) => PL + (r / 4) * (W - PL - PR);
  const toSvgY = (p: number) => PT + (1 - p) * (H - PT - PB);

  function makePath(mId: ModelId, borough: Borough) {
    return xs.map((r, i) => {
      const p = predict(mId, r, rainYesterday, borough);
      return `${i === 0 ? 'M' : 'L'}${toSvgX(r).toFixed(1)},${toSvgY(p).toFixed(1)}`;
    }).join(' ');
  }

  const curX     = toSvgX(rainToday);
  const selectedP = predict(activeModel, rainToday, rainYesterday, selectedBorough);
  const dotY     = toSvgY(selectedP);
  const yTicks   = [0, 0.25, 0.5, 0.75, 1.0];
  const xTicks   = [0, 1, 2, 3, 4];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label="Surge probability vs today's rainfall, all 5 boroughs"
      style={{ width: '100%', maxWidth: W, display: 'block', margin: '0 auto', background: 'var(--surface-muted)', borderRadius: 0 }}>
      {yTicks.map(t => (
        <g key={t}>
          <line x1={PL} x2={W - PR} y1={toSvgY(t)} y2={toSvgY(t)} stroke="var(--grid-line)" strokeWidth={1} />
          <text x={PL - 8} y={toSvgY(t) + 4} textAnchor="end" fontSize={10} fill="var(--grid-label)">{(t * 100).toFixed(0)}%</text>
        </g>
      ))}
      {xTicks.map(t => (
        <g key={t}>
          <line x1={toSvgX(t)} x2={toSvgX(t)} y1={PT} y2={H - PB} stroke="var(--grid-line)" strokeWidth={1} />
          <text x={toSvgX(t)} y={H - PB + 15} textAnchor="middle" fontSize={10} fill="var(--grid-label)">{t}"</text>
        </g>
      ))}
      <line x1={PL} x2={PL} y1={PT} y2={H - PB} stroke="var(--grid-axis)" strokeWidth={1.5} />
      <line x1={PL} x2={W - PR} y1={H - PB} y2={H - PB} stroke="var(--grid-axis)" strokeWidth={1.5} />
      <text x={(PL + W - PR) / 2} y={H - 4} textAnchor="middle" fontSize={11} fill="var(--grid-label)">Today's rainfall (inches)</text>
      <text x={14} y={(PT + H - PB) / 2} textAnchor="middle" fontSize={11} fill="var(--grid-label)"
        transform={`rotate(-90,14,${(PT + H - PB) / 2})`}>P(surge)</text>
      {BOROUGHS.map(b => (
        <path key={b} d={makePath(activeModel, b)} fill="none"
          stroke={BOROUGH_COLORS[b]}
          strokeWidth={b === selectedBorough ? 2.5 : 1.2}
          strokeOpacity={b === selectedBorough ? 1 : 0.35}
          aria-label={`${titleCase(b)} surge probability curve`} />
      ))}
      {showCompare && (
        <path d={makePath(compareModel, selectedBorough)} fill="none"
          stroke={BOROUGH_COLORS[selectedBorough]} strokeWidth={1.8}
          strokeDasharray="5,4" strokeOpacity={0.65}
          aria-label={`${titleCase(selectedBorough)} linear comparison model curve`} />
      )}
      <line x1={curX} x2={curX} y1={PT} y2={H - PB} stroke="var(--text)" strokeWidth={1.2} strokeDasharray="3,3" />
      <circle cx={curX} cy={dotY} r={5} fill={BOROUGH_COLORS[selectedBorough]} stroke="var(--surface)" strokeWidth={2} />
      <rect x={curX + 8} y={dotY - 14} width={56} height={18} rx={3} fill="var(--text)" fillOpacity={0.82} />
      <text x={curX + 36} y={dotY - 2} textAnchor="middle" fontSize={10} fill="var(--surface)">{pct(selectedP)}</text>
    </svg>
  );
}

// ── Reliability Diagram SVG ───────────────────────────────────────────────────
function ReliabilityDiagram({ bins }: { bins: { bin: string; n: number; pred: number; obs: number; gap: number }[] }) {
  const W = 400, H = 290, PL = 50, PR = 16, PT = 14, PB = 44;
  const toX = (v: number) => PL + v * (W - PL - PR);
  const toY = (v: number) => PT + (1 - v) * (H - PT - PB);
  const ticks = [0, 0.25, 0.5, 0.75, 1.0];
  const pts = bins.map(b => `${toX(b.pred).toFixed(1)},${toY(b.obs).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label="Reliability diagram: predicted vs observed surge rate"
      style={{ width: '100%', maxWidth: W, display: 'block', margin: '0 auto', background: 'var(--surface-muted)', borderRadius: 0 }}>
      {ticks.map(t => (
        <g key={t}>
          <line x1={PL} x2={W - PR} y1={toY(t)} y2={toY(t)} stroke="var(--grid-line)" strokeWidth={1} />
          <line x1={toX(t)} x2={toX(t)} y1={PT} y2={H - PB} stroke="var(--grid-line)" strokeWidth={1} />
          <text x={PL - 6} y={toY(t) + 4} textAnchor="end" fontSize={9} fill="var(--grid-label)">{(t * 100).toFixed(0)}%</text>
          <text x={toX(t)} y={H - PB + 13} textAnchor="middle" fontSize={9} fill="var(--grid-label)">{(t * 100).toFixed(0)}%</text>
        </g>
      ))}
      <line x1={PL} x2={PL} y1={PT} y2={H - PB} stroke="var(--grid-axis)" strokeWidth={1.5} />
      <line x1={PL} x2={W - PR} y1={H - PB} y2={H - PB} stroke="var(--grid-axis)" strokeWidth={1.5} />
      <text x={(PL + W - PR) / 2} y={H - 4} textAnchor="middle" fontSize={10} fill="var(--grid-label)">Predicted probability</text>
      <text x={12} y={(PT + H - PB) / 2} textAnchor="middle" fontSize={10} fill="var(--grid-label)"
        transform={`rotate(-90,12,${(PT + H - PB) / 2})`}>Observed rate</text>
      <line x1={toX(0)} x2={toX(1)} y1={toY(0)} y2={toY(1)} stroke="var(--grid-axis)" strokeWidth={1.5} strokeDasharray="6,4" />
      <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth={2} />
      {bins.map(b => (
        <g key={b.bin}>
          <circle cx={toX(b.pred)} cy={toY(b.obs)} r={5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
          <title>{b.bin}: n={b.n}, pred={pct(b.pred)}, obs={pct(b.obs)}, gap={b.gap > 0 ? '+' : ''}{pct(b.gap)}</title>
        </g>
      ))}
    </svg>
  );
}

// ── NYC Borough Map SVG ───────────────────────────────────────────────────────
// ── Cartographic decoration ──────────────────────────────────────────────────
// EPSG:26918 borough bounding box: ~68 000 m E-W spans ~385 SVG px → 0.005662 px/m
// 1 mile = 1 609.344 m → 9.108 px; 5 mi ≈ 45.5 px (used for scale bar)
// ── Map cartographic ornaments ────────────────────────────────────────────────
// North arrow + scale bar are placed in the open water/space to the left of
// Manhattan and above Staten Island (roughly x:12–90, y:285–415 in the
// 420×440 viewBox). Projection label sits bottom-right below the Rockaways.
// All colors use CSS variables so they adapt to light, dark, and high-contrast.

// Placement anchors (top-left group)
// viewBox is 420×440.
// Scale bar (SB): viewBox 0 0 210 56, rendered width SB_W=108.
//   Bar midpoint at x=90 in vb → rendered offset = 90*(108/210) ≈ 46.3 px from SB_X.
// North arrow (NA): viewBox 0 0 100 100, rendered width NA_W=44.
//   Arrow centre at x=50 in vb → rendered offset = 50*(44/100) = 22 px from NA_X.
// Centre arrow over bar midpoint: NA_X + 22 = SB_X + 46.3 → NA_X = SB_X + 24.3
// Choose SB_X=22 → NA_X≈46. Group spans x:22–130, y:8–131 — clear of Manhattan (y≈153).
const SB_X = 22;              // left edge of scale bar translate origin
const SB_W = 108;
const NA_W = 44;
const NA_H = 44;
const NA_X = Math.round(SB_X + (90 - 50) * (SB_W / 210));  // = 22 + 24 = 46
const NA_Y = 8;               // near top edge (~2 % from top)
const SB_Y = NA_Y + NA_H + 4; // = 56

function NorthArrow() {
  // Inline the north_arrow.svg paths, translated to the placement anchor.
  // viewBox 0 0 100 100 → scale = NA_W/100 = 0.44
  const sc = NA_W / 100;
  const tx = NA_X;
  const ty = NA_Y;
  return (
    <g aria-label="North arrow" pointerEvents="none" opacity={0.65}
       transform={`translate(${tx},${ty}) scale(${sc})`}>
      {/* "N" label */}
      <text x="50" y="15"
        fontFamily="system-ui,-apple-system,'Segoe UI',sans-serif"
        fontSize="13" fontWeight="700"
        fill="var(--text)" textAnchor="middle" letterSpacing="0.02em">
        N
      </text>
      {/* Left arc (200°→ roughly bottom-left) */}
      <path d="M 26.0 29.0 A 34 34 0 0 0 26.0 77.0"
        fill="none" stroke="var(--text)" strokeWidth="1.5"
        strokeLinecap="round" />
      {/* Right arc */}
      <path d="M 74.0 29.0 A 34 34 0 0 1 74.0 77.0"
        fill="none" stroke="var(--text)" strokeWidth="1.5"
        strokeLinecap="round" />
      {/* Left needle half — outline only */}
      <polygon points="50 19, 50 63, 34 76"
        fill="var(--surface)" stroke="var(--text)" strokeWidth="1.6"
        strokeLinejoin="round" strokeLinecap="round" />
      {/* Right needle half — filled */}
      <polygon points="50 19, 66 76, 50 63"
        fill="var(--text)" stroke="var(--text)" strokeWidth="1.6"
        strokeLinejoin="round" strokeLinecap="round" />
    </g>
  );
}

function ScaleBar() {
  // Inline the scale_bar.svg dual-line bar (miles + km).
  // viewBox 0 0 210 56 → scale = SB_W/210
  const sc = SB_W / 210;
  const tx = SB_X;
  const ty = SB_Y;
  const fam = "system-ui,-apple-system,'Segoe UI',sans-serif";
  return (
    <g aria-label="Scale bar: 0–5 miles / 0–8 km" pointerEvents="none" opacity={0.65}
       transform={`translate(${tx},${ty}) scale(${sc})`}>
      {/* ── Miles row ── */}
      <line x1="20" y1="20" x2="160" y2="20"
        stroke="var(--text)" strokeWidth="1.5" strokeLinecap="square" />
      <line x1="20"  y1="13" x2="20"  y2="20" stroke="var(--text)" strokeWidth="1.2" />
      <line x1="90"  y1="14" x2="90"  y2="20" stroke="var(--text)" strokeWidth="1.2" />
      <line x1="160" y1="13" x2="160" y2="20" stroke="var(--text)" strokeWidth="1.2" />
      <line x1="55"  y1="16" x2="55"  y2="20" stroke="var(--text)" strokeWidth="1.0" />
      <line x1="125" y1="16" x2="125" y2="20" stroke="var(--text)" strokeWidth="1.0" />
      <text x="20"  y="9" fontFamily={fam} fontSize="9.5" fontWeight="600"
        fill="var(--text)" textAnchor="middle">0</text>
      <text x="90"  y="9" fontFamily={fam} fontSize="9.5" fontWeight="600"
        fill="var(--text)" textAnchor="middle">2.5</text>
      <text x="160" y="9" fontFamily={fam} fontSize="9.5" fontWeight="600"
        fill="var(--text)" textAnchor="middle">
        <tspan>5</tspan><tspan fontSize="9" fontWeight="700" dx="2">mi</tspan>
      </text>
      {/* ── Kilometres row ── */}
      <line x1="20" y1="36" x2="160" y2="36"
        stroke="var(--text)" strokeWidth="1.5" strokeLinecap="square" />
      <line x1="20"  y1="36" x2="20"  y2="43" stroke="var(--text)" strokeWidth="1.2" />
      <line x1="90"  y1="36" x2="90"  y2="42" stroke="var(--text)" strokeWidth="1.2" />
      <line x1="160" y1="36" x2="160" y2="43" stroke="var(--text)" strokeWidth="1.2" />
      <line x1="55"  y1="36" x2="55"  y2="40" stroke="var(--text)" strokeWidth="1.0" />
      <line x1="125" y1="36" x2="125" y2="40" stroke="var(--text)" strokeWidth="1.0" />
      <text x="20"  y="52" fontFamily={fam} fontSize="9.5" fontWeight="600"
        fill="var(--text)" textAnchor="middle">0</text>
      <text x="90"  y="52" fontFamily={fam} fontSize="9.5" fontWeight="600"
        fill="var(--text)" textAnchor="middle">4</text>
      <text x="160" y="52" fontFamily={fam} fontSize="9.5" fontWeight="600"
        fill="var(--text)" textAnchor="middle">
        8 <tspan fontSize="9" fontWeight="700" dx="2">km</tspan>
      </text>
    </g>
  );
}

function ProjectionLabel() {
  // Subtle projection label bottom-right, below the Rockaways.
  // Inset 10 px from right edge, 8 px from bottom, right-aligned.
  return (
    <text
      x="410" y="432"
      textAnchor="end"
      fontFamily="system-ui,-apple-system,'Segoe UI',sans-serif"
      fontSize="7.5" fontWeight="400" letterSpacing="0.03em"
      fill="var(--text)" opacity={0.5}
      pointerEvents="none"
      aria-label="Map projection: NAD83 / UTM zone 18N, EPSG 26918">
      NAD83 / UTM 18N · EPSG:26918
    </text>
  );
}

function NycMap({
  boroughProbs, selectedBorough, onSelect,
}: {
  boroughProbs: { borough: Borough; prob: number }[];
  selectedBorough: Borough;
  onSelect: (b: Borough) => void;
}) {
  const mapBoroughs = mapData.boroughs as Record<string, { path: string; label_x: number; label_y: number }>;
  const station = mapData.station;
  const TIERS = [
    { label: 'Low (<15%)',       color: 'var(--risk-low)' },
    { label: 'Moderate',         color: 'var(--risk-moderate)' },
    { label: 'Elevated',         color: 'var(--risk-elevated)' },
    { label: 'High',             color: 'var(--risk-high)' },
    { label: 'Very High (≥80%)', color: 'var(--risk-veryhigh)' },
  ];

  function handleKey(e: React.KeyboardEvent, b: Borough) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(b); }
  }

  return (
    <div className="nyc-map-wrap">
      <div className="nyc-map-stage">
        <svg viewBox={mapData.viewBox} role="img"
          aria-label="NYC borough surge risk map"
          className="nyc-map-svg">
          {BOROUGHS.map(b => {
            const info = mapBoroughs[b];
            if (!info) return null;
            const probObj = boroughProbs.find(x => x.borough === b);
            const prob = probObj?.prob ?? 0;
            const fillColor = riskBarColor(prob);
            const isSelected = b === selectedBorough;
            // Shift Manhattan label left over the Hudson so it clears the rain gauge pin
            const lx = b === 'MANHATTAN' ? 142 : info.label_x;
            const ly = b === 'MANHATTAN' ? 148 : info.label_y;
            return (
              <g key={b}
                className="map-borough"
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={`${titleCase(b)}: ${pct(prob)} surge probability`}
                onClick={() => onSelect(b)}
                onKeyDown={e => handleKey(e, b)}>
                <path d={info.path}
                  fill={fillColor}
                  fillOpacity={isSelected ? 0.88 : 0.55}
                  stroke={isSelected ? 'var(--text)' : 'var(--surface)'}
                  strokeWidth={isSelected ? 2.5 : 0.9} />
                <text x={lx} y={ly - 6}
                  textAnchor="middle" fontSize={9.5} fontWeight={700}
                  fill="var(--text)" pointerEvents="none">
                  {titleCase(b)}
                </text>
                <text x={lx} y={ly + 6}
                  textAnchor="middle" fontSize={9.5}
                  fill="var(--text)" pointerEvents="none">
                  {pct(prob)}
                </text>
              </g>
            );
          })}
          {/* Central Park station marker */}
          <g aria-label={`${station.name} (${station.id})`}>
            <circle cx={station.x} cy={station.y} r={5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={1.5} />
            <circle cx={station.x} cy={station.y} r={2} fill="var(--surface)" />
            <title>{station.name} ({station.id}) — citywide rainfall proxy</title>
          </g>
          {/* Cartographic ornaments */}
          <NorthArrow />
          <ScaleBar />
          <ProjectionLabel />
        </svg>
      </div>
      <div className="map-footer-bar">
        <div className="map-legend" aria-label="Risk color legend">
          {TIERS.map(t => (
            <div key={t.label} className="map-legend-item">
              <span style={{ width: 12, height: 12, borderRadius: 0, background: t.color, display: 'inline-block' }} />
              {t.label}
            </div>
          ))}
        </div>
        <p className="map-caption">
          ● Central Park rain gauge ({station.id}) — citywide rainfall proxy
        </p>
      </div>
    </div>
  );
}

// ── Tab 2 — Storm 311 Bar Chart ───────────────────────────────────────────────
function StormBarChart({ storm }: {
  storm: { date: string; rain_today: number; rain_yesterday: number;
    boroughs: { borough: string; reports: number; surge: boolean; pred_primary: number; pred_linear: number }[] };
}) {
  const W = 420, H = 180, PL = 100, PR = 20, PT = 12, PB = 24;
  const maxReports = Math.max(...storm.boroughs.map(b => b.reports), 6);
  const toX = (v: number) => PL + (v / maxReports) * (W - PL - PR);
  const rowH = Math.floor((H - PT - PB) / 5);
  const surgeX = toX(5);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label="311 flood reports by borough for selected storm"
      style={{ width: '100%', maxWidth: W, display: 'block', background: 'var(--surface-muted)', borderRadius: 0 }}>
      {/* Surge threshold line */}
      <line x1={surgeX} x2={surgeX} y1={PT} y2={H - PB} stroke="#dc2626" strokeWidth={1.2} strokeDasharray="4,3" />
      <text x={surgeX + 3} y={PT + 9} fontSize={8} fill="#dc2626">surge ≥5</text>
      {storm.boroughs.map((b, i) => {
        const y = PT + i * rowH + 2;
        const barW = Math.max(toX(b.reports) - PL, 0);
        const barColor = b.surge ? '#16a34a' : '#94a3b8';
        return (
          <g key={b.borough}>
            <text x={PL - 4} y={y + rowH * 0.62} textAnchor="end" fontSize={9} fill="var(--text-muted)">
              {titleCase(b.borough)}
            </text>
            <rect x={PL} y={y + 2} width={barW} height={rowH - 6} rx={3}
              fill={barColor} fillOpacity={0.85} />
            <text x={PL + barW + 4} y={y + rowH * 0.62} fontSize={9} fill="var(--text)">
              {b.reports}
            </text>
          </g>
        );
      })}
      <line x1={PL} x2={W - PR} y1={H - PB} y2={H - PB} stroke="var(--grid-axis)" strokeWidth={1} />
      <text x={(PL + W - PR) / 2} y={H - 4} textAnchor="middle" fontSize={9} fill="var(--grid-label)">311 flood reports</text>
    </svg>
  );
}

// ── Tab 2 — Borough Surge-Day Share Paired Bar Chart ─────────────────────────
function SurgeDayShareChart() {
  const W = 420, H = 190, PL = 110, PR = 20, PT = 24, PB = 24;
  const maxRate = 0.25;
  const toX = (v: number) => PL + (v / maxRate) * (W - PL - PR);
  const rowH = Math.floor((H - PT - PB) / 5);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label="Share of borough-days with a 311 flood-report surge comparing 2015–2023 vs 2024–2026"
      style={{ width: '100%', maxWidth: W, display: 'block', background: 'var(--surface-muted)', borderRadius: 0 }}>
      <text x={PL} y={14} fontSize={9} fontWeight={700} fill="var(--text)">
        Share of borough-days with 311 surge (5+ calls)
      </text>
      {model.borough_summary.map((b, i) => {
        const y = PT + i * rowH + 2;
        const trainW = Math.max(toX(b.train_rate) - PL, 0);
        const testW  = Math.max(toX(b.test_rate) - PL, 0);
        const pairH  = (rowH - 6) / 2;
        return (
          <g key={b.borough}>
            <text x={PL - 4} y={y + rowH * 0.62} textAnchor="end" fontSize={9} fill="var(--text-muted)">
              {titleCase(b.borough)}
            </text>
            {/* Baseline bar (2015–2023) */}
            <rect x={PL} y={y + 2} width={trainW} height={pairH - 1} rx={2}
              fill="#94a3b8" fillOpacity={0.7} />
            <text x={PL + trainW + 3} y={y + 2 + pairH * 0.75} fontSize={8} fill="var(--text-muted)">
              {pct(b.train_rate)}
            </text>
            {/* Test bar (2024–2026) */}
            <rect x={PL} y={y + 2 + pairH + 1} width={testW} height={pairH - 1} rx={2}
              fill="var(--accent)" fillOpacity={0.85} />
            <text x={PL + testW + 3} y={y + 2 + pairH + 1 + pairH * 0.75} fontSize={8} fill="var(--text)">
              {pct(b.test_rate)}
            </text>
          </g>
        );
      })}
      <line x1={PL} x2={W - PR} y1={H - PB} y2={H - PB} stroke="var(--grid-axis)" strokeWidth={1} />
      {/* Legend */}
      <rect x={PL} y={H - PB + 6} width={8} height={6} rx={1} fill="#94a3b8" fillOpacity={0.7} />
      <text x={PL + 10} y={H - PB + 13} fontSize={8} fill="var(--text-muted)">2015–2023</text>
      <rect x={PL + 70} y={H - PB + 6} width={8} height={6} rx={1} fill="var(--accent)" fillOpacity={0.85} />
      <text x={PL + 82} y={H - PB + 13} fontSize={8} fill="var(--text-muted)">2024–2026</text>
    </svg>
  );
}

// ── Scenario presets ──────────────────────────────────────────────────────────
const PRESETS = [
  { label: 'Dry Day 0.0"',           today: 0.0, yesterday: 0.0 },
  { label: 'Steady Rain 0.5"',       today: 0.5, yesterday: 0.0 },
  { label: 'Heavy Storm 1.5"',       today: 1.5, yesterday: 0.0 },
  { label: 'Cloudburst 2.5"',        today: 2.5, yesterday: 0.0 },
  { label: 'Wet Ground + Storm',     today: 1.5, yesterday: 1.0 },
];

// ── Main App ──────────────────────────────────────────────────────────────────
// Open-Meteo Central Park endpoint (no API key required).
// check.mjs allowlists https://api.open-meteo.com so this URL and the fetch()
// call below pass the checker while all other external requests remain blocked.
const CP_URL = 'https://api.open-meteo.com/v1/forecast?latitude=40.7789&longitude=-73.9692&daily=precipitation_sum&precipitation_unit=inch&timezone=America%2FNew_York&past_days=1&forecast_days=1';

/** Clamp v to [0, 4] and round to one decimal place (slider step=0.1). */
function clampRain(v: number): number {
  return Math.round(Math.min(4.0, Math.max(0.0, v)) * 10) / 10;
}

type CpStatus =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ok'; yesterday: number; today: number }
  | { kind: 'error'; msg: string };

export default function App() {
  const [activeTab, setActiveTab]           = useState<0 | 1 | 2>(0);
  const [activeModel, setActiveModel]       = useState<ModelId>(model.primary_model_id as ModelId);
  const [rainToday, setRainToday]           = useState(1.0);
  const [rainYesterday, setRainYesterday]   = useState(0.0);
  const [selectedBorough, setSelectedBorough] = useState<Borough>('QUEENS');
  const [showCompare, setShowCompare]       = useState(false);
  const [calDataset, setCalDataset]         = useState<'locked' | 'validation'>('locked');
  const [stormIdx, setStormIdx]             = useState(0);
  const [cpStatus, setCpStatus]             = useState<CpStatus>({ kind: 'idle' });

  function loadCentralParkRain() {
    setCpStatus({ kind: 'loading' });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    fetch(CP_URL, { signal: controller.signal })
      .then(r => {
        clearTimeout(timer);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: { daily?: { precipitation_sum?: (number | null)[] } }) => {
        const sums = data?.daily?.precipitation_sum;
        if (!Array.isArray(sums) || sums.length < 2) {
          throw new Error('Unexpected response shape');
        }
        const yesterday = clampRain(sums[0] ?? 0);
        const today     = clampRain(sums[1] ?? 0);
        setRainYesterday(yesterday);
        setRainToday(today);
        setCpStatus({ kind: 'ok', yesterday, today });
      })
      .catch((err: Error) => {
        clearTimeout(timer);
        const isAbort = err.name === 'AbortError';
        setCpStatus({
          kind: 'error',
          msg: isAbort ? 'Request timed out. Check your connection.' : `Could not load data: ${err.message}`,
        });
      });
  }

  // ── Theme / A11y state ──────────────────────────────────────────────────────
  const [themeMode, setThemeMode]   = useState<Theme>('system');
  const [textSize, setTextSize]     = useState<TextSize>('normal');
  const [highContrast, setHighContrast] = useState(false);

  // System dark mode tracking
  const [sysDark, setSysDark] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSysDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Apply theme/contrast/text-size to <html>
  useEffect(() => {
    const root = document.documentElement;
    const isDark = themeMode === 'night' || (themeMode === 'system' && sysDark);
    root.setAttribute('data-theme', isDark ? 'night' : 'day');
    root.setAttribute('data-hc', highContrast ? 'on' : 'off');
    root.style.setProperty('--font-scale', String(TEXT_SCALE[textSize]));
  }, [themeMode, sysDark, highContrast, textSize]);

  const compareModel    = model.comparison_model_id as ModelId;
  const activeModelData = model.models[activeModel];
  const lockedTest      = activeModelData.locked_test_2024_2026;
  const { metadata }    = model;

  const boroughProbs = useMemo(
    () => BOROUGHS.map(b => ({ borough: b, prob: predict(activeModel, rainToday, rainYesterday, b) })),
    [activeModel, rainToday, rainYesterday],
  );
  const selectedProb = boroughProbs.find(b => b.borough === selectedBorough)?.prob ?? 0;
  const tier         = riskTier(selectedProb);

  const calMeta = calDataset === 'locked'
    ? activeModelData.locked_test_2024_2026
    : activeModelData.validation_2019_2023;
  const calBins = calMeta.bins as { bin: string; n: number; pred: number; obs: number; gap: number }[];

  const storms       = model.notable_test_storms;
  const selectedStorm = storms[stormIdx];

  // Dynamic takeaway sentence
  const otherBoroughLines = boroughProbs
    .filter(b => b.borough !== selectedBorough)
    .sort((a, b) => b.prob - a.prob)
    .slice(0, 1);
  const compareBorough = otherBoroughLines[0];
  const ratioStr = (() => {
    if (!compareBorough || compareBorough.prob <= 0 || selectedProb <= 0) return '';
    const ratio = selectedProb / compareBorough.prob;
    const other = `${titleCase(compareBorough.borough)}'s ${pct(compareBorough.prob)} risk`;
    if (ratio >= 1.15) return ` — ${ratio.toFixed(1)}× ${other}`;
    if (ratio <= 0.85) return ` — ${(1 / ratio).toFixed(1)}× lower than ${other}`;
    return ` — similar to ${other}`;
  })();
  const takeaway = `With ${rainToday.toFixed(1)}" today and ${rainYesterday.toFixed(1)}" yesterday, `
    + `${titleCase(selectedBorough)} has a ${pct(selectedProb)} chance of a 311 flood-report surge${ratioStr}.`;

  function fmtStormDate(d: string) {
    const dt = new Date(d + 'T12:00:00');
    return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  const TAB_DEFS = [
    { step: '1. Predict', title: 'Flood Risk Planner', sub: 'Explore predicted 311 surge probability' },
    { step: '2. Observe', title: 'Real Storms & Trends', sub: 'Compare predictions with observed 311 reports' },
    { step: '3. Audit',   title: 'Model & Calibration Audit', sub: 'See whether those probabilities are trustworthy' },
  ] as const;

  return (
    <div className="app-shell">
      {/* ── TOP HEADER + TABS ── */}
      <header className="app-header">
        <div className="app-header-inner">
          <div className="app-title-row">
            <h1 className="app-title">{metadata.title}</h1>
            {activeModel !== model.primary_model_id && (
              <span className="linear-pill">Linear Comparison Model</span>
            )}
            {/* ── Accessibility Toolbar ── */}
            <div className="a11y-bar" role="group" aria-label="Display settings">
              {/* Theme toggle */}
              <div className="a11y-group" role="group" aria-label="Theme">
                <span className="a11y-label">Theme</span>
                {(['day', 'night', 'system'] as Theme[]).map(t => (
                  <button key={t} className="a11y-btn"
                    aria-pressed={themeMode === t}
                    onClick={() => setThemeMode(t)}>
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </button>
                ))}
              </div>
              {/* Text size toggle */}
              <div className="a11y-group" role="group" aria-label="Text size">
                <span className="a11y-label">Size</span>
                {(['normal', 'large', 'xl', 'xxl'] as TextSize[]).map(s => (
                  <button key={s} className="a11y-btn"
                    aria-pressed={textSize === s}
                    onClick={() => setTextSize(s)}>
                    {s === 'normal' ? 'A' : s === 'large' ? 'A+' : s === 'xl' ? 'A++' : 'A+++'}
                  </button>
                ))}
              </div>
              {/* High contrast toggle */}
              <div className="a11y-group" role="group" aria-label="High contrast">
                <button className="a11y-btn"
                  aria-pressed={highContrast}
                  onClick={() => setHighContrast(v => !v)}>
                  High Contrast
                </button>
              </div>
            </div>
          </div>
          <p className="app-subtitle">
            Estimates the chance of {metadata.surge_threshold} or more 311 street-flooding reports in a borough on a single day
          </p>
          <nav>
            <ul className="tab-bar" role="tablist">
              {TAB_DEFS.map((tab, i) => (
                <li key={i} role="presentation">
                  <button
                    role="tab"
                    className="tab-btn"
                    aria-selected={activeTab === i}
                    onClick={() => setActiveTab(i as 0 | 1 | 2)}>
                    <span className="tab-step">{tab.step}</span>
                    <span className="tab-title">{tab.title}</span>
                    <span className="tab-sub">{tab.sub}</span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </header>

      {/* ── VERIFICATION BANNER ── */}
      {VERIFY_ERROR && (
        <div role="alert" className="verify-error">
          ⚠ Model verification failed — results may be incorrect. {VERIFY_ERROR}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 0 — 1. Predict — Flood Risk Planner
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 0 && (
        <div className="tab-panel" role="tabpanel" aria-label="Flood Risk Planner">

          {/* Top 2-col: Left=Storm Scenario+Live Brief stacked, Right=NYC Map */}
          <div className="grid-2">
            {/* Left column — Storm Scenario + Live Risk Brief stacked */}
            <div className="col-left-stack">
              {/* Storm Scenario card */}
              <div className="card">
                <h2 className="card-title">Storm Scenario</h2>
                <div className="preset-row" role="group" aria-label="Scenario presets">
                  {PRESETS.map(pr => {
                    const isActive = rainToday === pr.today && rainYesterday === pr.yesterday;
                    return (
                      <button
                        key={pr.label}
                        className={`preset-btn${isActive ? ' active' : ''}`}
                        onClick={() => { setRainToday(pr.today); setRainYesterday(pr.yesterday); }}>
                        {pr.label}
                      </button>
                    );
                  })}
                  <button
                    className="preset-btn preset-btn--live"
                    disabled={cpStatus.kind === 'loading'}
                    aria-busy={cpStatus.kind === 'loading'}
                    aria-label="Use today's Central Park rainfall from Open-Meteo"
                    onClick={loadCentralParkRain}>
                    {cpStatus.kind === 'loading' ? 'Loading…' : '📍 Use Today\'s Central Park Rain'}
                  </button>
                </div>
                {cpStatus.kind === 'ok' && (
                  <p className="cp-status cp-status--ok" role="status" aria-live="polite">
                    Loaded Central Park rain via Open-Meteo — yesterday {cpStatus.yesterday.toFixed(1)}", today {cpStatus.today.toFixed(1)}".
                    {' '}Model is trained on finalized NOAA gauge data.
                  </p>
                )}
                {cpStatus.kind === 'error' && (
                  <p className="cp-status cp-status--error" role="alert">
                    {cpStatus.msg} Sliders still work manually.
                  </p>
                )}
                <div style={{ marginBottom: 18 }}>
                  <label htmlFor="rain-today" className="slider-label">
                    Today's rainfall: <strong>{rainToday.toFixed(1)}"</strong>
                  </label>
                  <input id="rain-today" type="range" min={0} max={4} step={0.1}
                    value={rainToday} onChange={e => setRainToday(Number(e.target.value))}
                    className="slider-input"
                    aria-valuemin={0} aria-valuemax={4} aria-valuenow={rainToday} />
                  <div className="slider-range-labels"><span>0.0"</span><span>4.0"</span></div>
                </div>
                <div>
                  <label htmlFor="rain-yesterday" className="slider-label">
                    Yesterday's rainfall: <strong>{rainYesterday.toFixed(1)}"</strong>
                  </label>
                  <input id="rain-yesterday" type="range" min={0} max={4} step={0.1}
                    value={rainYesterday} onChange={e => setRainYesterday(Number(e.target.value))}
                    className="slider-input"
                    aria-valuemin={0} aria-valuemax={4} aria-valuenow={rainYesterday} />
                  <div className="slider-range-labels"><span>0.0"</span><span>4.0"</span></div>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '8px 0 0' }}>
                    Yesterday's rain accounts for already-saturated drains and soil.
                  </p>
                </div>
              </div>

              {/* Live Surge Brief — primary verdict readout */}
              <div className="verdict-card" style={{ borderLeftColor: riskBarColor(selectedProb) }}>
                <div className="risk-brief" aria-live="polite">
                  <div>
                    <p className="verdict-eyebrow">Predicted 311 Surge Risk</p>
                    <div className="verdict-head">
                      <h2 className="verdict-borough">{titleCase(selectedBorough)}</h2>
                      <span className="risk-tier-badge" style={{ background: tier.bg, color: tier.color }}>
                        {tier.label}
                      </span>
                    </div>
                  </div>
                  <div className="verdict-metric-row">
                    <div className="risk-pct" style={{ color: riskBarColor(selectedProb) }}>{pct(selectedProb)}</div>
                  </div>
                  <div className="risk-bar-track">
                    <div className="risk-bar-fill"
                      style={{ width: `${(selectedProb * 100).toFixed(1)}%`, background: riskBarColor(selectedProb) }} />
                  </div>
                  <p className="verdict-takeaway">
                    {takeaway}
                  </p>
                </div>
              </div>
            </div>

            {/* Right column — NYC Borough Surge Map */}
            <div className="card map-card">
              <h2 className="card-title">NYC Borough Surge Map</h2>
              <NycMap
                boroughProbs={boroughProbs}
                selectedBorough={selectedBorough}
                onSelect={setSelectedBorough} />
            </div>
          </div>

          {/* Borough Comparison Strip */}
          <div className="borough-strip" role="group" aria-label="Borough selector">
            {boroughProbs.map(({ borough, prob }) => {
              const isSelected = borough === selectedBorough;
              return (
                <button key={borough}
                  type="button"
                  className={`borough-card${isSelected ? ' is-selected' : ''}`}
                  onClick={() => setSelectedBorough(borough)}
                  aria-pressed={isSelected}
                  aria-label={`${titleCase(borough)}: ${pct(prob)} surge probability`}>
                  <div className="borough-card-name">
                    {titleCase(borough)}
                  </div>
                  <div className="risk-bar-track" style={{ width: '100%' }}>
                    <div className="risk-bar-fill"
                      style={{ width: `${(prob * 100).toFixed(1)}%`, background: riskBarColor(prob) }} />
                  </div>
                  <div className="borough-card-pct" style={{ color: riskBarColor(prob) }}>
                    {pct(prob)}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Full-width Probability Curve */}
          <div className="card" style={{ marginBottom: 0 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, flexWrap: 'wrap', marginBottom: 10 }}>
              <h2 className="card-title" style={{ margin: 0 }}>Surge Probability vs. Today's Rainfall</h2>
              <label style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input type="checkbox" checked={showCompare}
                  onChange={e => setShowCompare(e.target.checked)}
                  aria-label="Overlay linear comparison model for selected borough" />
                Compare with linear model
              </label>
            </div>
            <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: '0 0 12px' }}>
              Rain yesterday fixed at <strong>{rainYesterday.toFixed(1)}"</strong>. All 5 boroughs shown;
              {' '}<strong>{titleCase(selectedBorough)}</strong> highlighted. Vertical marker = current rainfall today.
            </p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
              {BOROUGHS.map(b => (
                <span key={b} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.8125rem', color: 'var(--text)' }}>
                  <span style={{ width: 16, height: 3, background: BOROUGH_COLORS[b], display: 'inline-block',
                    borderRadius: 0, opacity: b === selectedBorough ? 1 : 0.4 }} />
                  {titleCase(b)}
                </span>
              ))}
              {showCompare && (
                <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                  <span style={{ width: 16, height: 0, border: '1.5px dashed var(--text-muted)', display: 'inline-block' }} />
                  Linear (comparison)
                </span>
              )}
            </div>
            <ProbCurves activeModel={activeModel} compareModel={compareModel}
              showCompare={showCompare} rainYesterday={rainYesterday}
              rainToday={rainToday} selectedBorough={selectedBorough} />
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 1 — 2. Observe — Real Storms & Trends
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 1 && (
        <div className="tab-panel" role="tabpanel" aria-label="Real Storms and Trends">

          {/* Storm Audit Card */}
          <div className="card" style={{ marginBottom: 20 }}>
            <h2 className="card-title">Notable 2024–2026 Storms Audit</h2>
            <div className="preset-row" role="group" aria-label="Select storm">
              {storms.map((s, i) => (
                <button key={s.date}
                  className={`preset-btn${stormIdx === i ? ' active' : ''}`}
                  onClick={() => setStormIdx(i)}
                  aria-pressed={stormIdx === i}>
                  {fmtStormDate(s.date)} · {s.rain_today.toFixed(2)}"
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginBottom: 14,
              padding: '12px 16px', background: 'var(--surface-muted)', borderRadius: 0 }}>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Date </span>
                <strong style={{ color: 'var(--text)' }}>{fmtStormDate(selectedStorm.date)}</strong>
              </div>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Today </span>
                <strong style={{ color: 'var(--text)' }}>{selectedStorm.rain_today.toFixed(2)}"</strong>
              </div>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Yesterday </span>
                <strong style={{ color: 'var(--text)' }}>{selectedStorm.rain_yesterday.toFixed(2)}"</strong>
              </div>
            </div>

            {/* Storm bar chart + table side by side */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, alignItems: 'start' }}>
              <div>
                <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0 0 6px', fontWeight: 600 }}>
                  311 flood reports — dashed line = 5-call surge threshold
                </p>
                <div className="chart-block">
                  <StormBarChart storm={selectedStorm} />
                </div>
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table" aria-label={`Storm ${selectedStorm.date} borough details`}>
                  <thead>
                    <tr>
                      <th>Borough</th>
                      <th className="num">Predicted %</th>
                      <th className="num">Reports</th>
                      <th style={{ textAlign: 'center' }}>Surge</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedStorm.boroughs.map((b: { borough: string; reports: number; surge: boolean; pred_primary: number; pred_linear: number }) => (
                      <tr key={b.borough}>
                        <td style={{ fontWeight: 600 }}>{titleCase(b.borough)}</td>
                        <td className="num" style={{ fontFamily: 'monospace', color: riskBarColor(b.pred_primary) }}>{pct(b.pred_primary)}</td>
                        <td className="num" style={{ fontFamily: 'monospace' }}>{b.reports}</td>
                        <td style={{ textAlign: 'center' }}>
                          <span className={`badge ${b.surge ? 'badge-green' : 'badge-yellow'}`}>
                            {b.surge ? 'Yes' : 'No'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* 2-column: Borough Surge Rate Shift + Before-Looking Guesses */}
          <div className="grid-2">
            {/* Left — Borough Surge Rate Shift */}
            <div className="card">
              <h2 className="card-title">Borough Surge Rate Shift (2015–2023 → 2024–2026)</h2>

              {/* Paired bar chart */}
              <div className="chart-block" style={{ marginBottom: 16 }}>
                <SurgeDayShareChart />
              </div>

              <div style={{ overflowX: 'auto', marginBottom: 16 }}>
                <table className="data-table" aria-label="Borough surge rate shift">
                  <thead>
                    <tr>
                      <th>Borough</th>
                      <th className="num">Train</th>
                      <th className="num">Test</th>
                      <th className="num">Drift</th>
                    </tr>
                  </thead>
                  <tbody>
                    {model.borough_summary.map(b => {
                      const drift = b.test_rate - b.train_rate;
                      const barW = Math.min(Math.abs(drift) / 0.08 * 100, 100);
                      const barColor = drift > 0.01 ? '#dc2626' : drift < -0.01 ? '#16a34a' : 'var(--text-muted)';
                      return (
                        <tr key={b.borough}>
                          <td style={{ fontWeight: 600, minWidth: 110 }}>{titleCase(b.borough)}</td>
                          <td className="num" style={{ fontFamily: 'monospace' }}>{pct(b.train_rate)}</td>
                          <td className="num" style={{ fontFamily: 'monospace' }}>{pct(b.test_rate)}</td>
                          <td className="num">
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}>
                              <div style={{ width: 48, height: 6, background: 'var(--border)', borderRadius: 0, overflow: 'hidden' }}>
                                <div style={{ width: `${barW}%`, height: '100%', background: barColor, borderRadius: 0 }} />
                              </div>
                              <span style={{ fontFamily: 'monospace', fontSize: '0.75rem', color: barColor, fontWeight: 600 }}>
                                {drift > 0 ? '+' : ''}{pct(drift)}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="callout-amber">
                <strong>Key Finding:</strong> Overall NYC surge frequency rose from <strong>{pct(metadata.train_surge_rate)}</strong> (2015–2023)
                to <strong>{pct(metadata.test_surge_rate)}</strong> (2024–2026), concentrated in Queens and Brooklyn while Manhattan stayed nearly flat.
                The frozen model reads <strong>underconfident</strong> in mid-range bins — calibrated to a lower base-rate world.
              </div>
            </div>

            {/* Right — Before-Looking Guesses */}
            <div className="card">
              <h2 className="card-title">Before-Looking Guesses</h2>
              <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: '0 0 14px' }}>
                Written before opening the locked test set; now checked against model and 2024–2026 data.
              </p>
              {model.preregistered_guesses.map(g => (
                <div key={g.id} className={`guess-card ${g.supported ? 'guess-supported' : 'guess-unsupported'}`}>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                    <span className={`badge ${g.supported ? 'badge-green' : 'badge-red'}`}>
                      {g.supported ? '✓ SUPPORTED' : '✗ NOT SUPPORTED'}
                    </span>
                    <span className="badge badge-yellow">{g.confidence_pct}% confidence</span>
                  </div>
                  <p style={{ margin: '0 0 6px', fontWeight: 600, fontSize: '0.875rem', color: 'var(--text)' }}>{g.claim}</p>
                  <p style={{ margin: '0 0 4px', fontSize: '0.75rem', color: 'var(--text)' }}>
                    <strong>Model:</strong> {g.model_check}
                  </p>
                  <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text)' }}>
                    <strong>Locked test:</strong> {g.test_set_check}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 2 — 3. Audit — Model & Calibration Audit
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 2 && (
        <div className="tab-panel" role="tabpanel" aria-label="Model and Calibration Audit">

          {/* Model Toggle + note */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 24,
            padding: '14px 18px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 0 }}>
            <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-muted)' }}>Active model:</span>
            <div role="group" aria-label="Model selection" style={{ display: 'flex', gap: 6 }}>
              {([model.primary_model_id, model.comparison_model_id] as ModelId[]).map(mid => {
                const isPrimary = mid === model.primary_model_id;
                const active = activeModel === mid;
                return (
                  <button key={mid} onClick={() => setActiveModel(mid)} aria-pressed={active}
                    style={{
                      padding: '6px 14px', borderRadius: 0, border: `2px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                      background: active ? 'var(--accent)' : 'var(--surface)', color: active ? '#fff' : 'var(--text)',
                      fontWeight: 600, fontSize: '0.8125rem', cursor: 'pointer',
                    }}>
                    {isPrimary ? 'Primary Model: Log Rainfall' : 'Comparison: Linear Rainfall'}
                  </button>
                );
              })}
            </div>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: 'auto' }}>
              Locked test set (2024–2026) opened once and sealed.
            </span>
          </div>

          {/* 5-metric grid */}
          <div className="metric-grid">
            <div className="metric-card">
              <div className="metric-label">Score (log₁₀ likelihood)</div>
              <div className="metric-value">{lockedTest.total_log10.toFixed(2)}</div>
            </div>
            <div className="metric-card">
              <div className="metric-label">Mean log₁₀ / day</div>
              <div className="metric-value">{lockedTest.mean_log10.toFixed(5)}</div>
            </div>
            <div className="metric-card">
              <div className="metric-label">Calibration Avg Gap</div>
              <div className="metric-value" style={{ color: 'var(--risk-elevated)' }}>{pct2(lockedTest.avg_gap)}</div>
              <span className="badge badge-yellow" style={{ marginTop: 6 }}>{lockedTest.verdict}</span>
            </div>
            <div className="metric-card">
              <div className="metric-label">Observed Test Rate (2024–2026)</div>
              <div className="metric-value">{pct(metadata.test_surge_rate)}</div>
              <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', marginTop: 4 }}>
                {metadata.test_surges}/{metadata.test_rows} borough-days
              </div>
            </div>
            <div className="metric-card">
              <div className="metric-label">Baseline Train Rate (2015–2023)</div>
              <div className="metric-value" style={{ color: 'var(--text-muted)' }}>{pct(metadata.train_surge_rate)}</div>
              <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', marginTop: 4 }}>
                {metadata.train_surges}/{metadata.train_rows} borough-days
              </div>
            </div>
          </div>

          {/* Calibration card */}
          <div className="card" style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, flexWrap: 'wrap', marginBottom: 14 }}>
              <h2 className="card-title" style={{ margin: 0 }}>Calibration (Reliability Diagram)</h2>
              <div role="group" aria-label="Calibration dataset" style={{ display: 'flex', gap: 6 }}>
                {(['locked', 'validation'] as const).map(ds => (
                  <button key={ds} onClick={() => setCalDataset(ds)} aria-pressed={calDataset === ds}
                    style={{
                      padding: '4px 12px', borderRadius: 0, fontSize: '0.8125rem', cursor: 'pointer', fontWeight: 600,
                      border: `2px solid ${calDataset === ds ? 'var(--accent)' : 'var(--border)'}`,
                      background: calDataset === ds ? 'var(--accent)' : 'var(--surface)',
                      color: calDataset === ds ? '#fff' : 'var(--text)',
                    }}>
                    {ds === 'locked' ? 'Locked Test (2024–2026)' : 'Validation (2019–2023)'}
                  </button>
                ))}
              </div>
            </div>
            <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: '0 0 16px' }}>
              Dashed line = perfect calibration. Points above = underconfident; points below = overconfident.
              Avg gap: <strong>{pct2(calMeta.avg_gap)}</strong> · Verdict: <strong>{calMeta.verdict}</strong>
            </p>
            <div className="grid-2" style={{ marginBottom: 0 }}>
              <div>
                <ReliabilityDiagram bins={calBins} />
              </div>
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table" aria-label="Calibration bins">
                  <thead>
                    <tr>
                      <th>Bin</th>
                      <th className="num">n</th>
                      <th className="num">Pred</th>
                      <th className="num">Obs</th>
                      <th className="num">Gap</th>
                    </tr>
                  </thead>
                  <tbody>
                    {calBins.map(b => (
                      <tr key={b.bin}>
                        <td>{b.bin}</td>
                        <td className="num" style={{ fontFamily: 'monospace' }}>{b.n.toLocaleString()}</td>
                        <td className="num" style={{ fontFamily: 'monospace' }}>{pct(b.pred)}</td>
                        <td className="num" style={{ fontFamily: 'monospace' }}>{pct(b.obs)}</td>
                        <td className="num" style={{ fontFamily: 'monospace',
                          color: b.gap < 0 ? '#dc2626' : '#16a34a', fontWeight: 600 }}>
                          {b.gap > 0 ? '+' : ''}{pct(b.gap)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Model Spec + Ladder */}
          <div className="grid-2">
            {/* Left — Equation + Params */}
            <div className="card">
              <h2 className="card-title">Model Formula</h2>
              <KaTexSpan latex={activeModelData.latex_formula} />
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '4px 0 16px' }}>
                σ = sigmoid, R<sub>t</sub> = today's rain, R<sub>t−1</sub> = yesterday's rain, γ = borough offset (Manhattan = 0).
              </p>
              <table className="data-table" aria-label="Model parameters">
                <thead>
                  <tr>
                    <th>Parameter</th>
                    <th className="num">Value</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Intercept (β₀)</td>
                    <td className="num" style={{ fontFamily: 'monospace' }}>
                      {activeModelData.parameters.intercept.toFixed(6)}
                    </td>
                  </tr>
                  <tr>
                    <td>Rain today (β₁)</td>
                    <td className="num" style={{ fontFamily: 'monospace' }}>
                      {activeModelData.parameters.rain_today.toFixed(6)}
                    </td>
                  </tr>
                  <tr>
                    <td>Rain yesterday (β₂)</td>
                    <td className="num" style={{ fontFamily: 'monospace' }}>
                      {activeModelData.parameters.rain_yesterday.toFixed(6)}
                    </td>
                  </tr>
                  {Object.entries(activeModelData.parameters.borough_offsets as Record<string, number>).map(([b, v]) => (
                    <tr key={b}>
                      <td>γ {titleCase(b)}</td>
                      <td className="num" style={{ fontFamily: 'monospace' }}>{(v as number).toFixed(6)}</td>
                    </tr>
                  ))}
                  <tr style={{ background: 'var(--surface-muted)' }}>
                    <td>Rain transform</td>
                    <td className="num">{activeModelData.rain_transform}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Right — 5-Model Ladder */}
            <div className="card">
              <h2 className="card-title">5-Model Comparison Ladder</h2>
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table" aria-label="Model comparison ladder">
                  <thead>
                    <tr>
                      <th>Model</th>
                      <th className="num">Val Score</th>
                      <th className="num">Test Score</th>
                      <th className="num">Avg Gap</th>
                      <th style={{ textAlign: 'center' }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {model.model_ladder.map(m => (
                      <tr key={m.id}
                        style={{ background: m.is_primary ? 'var(--row-hi-bg)' : undefined,
                          fontWeight: m.is_primary ? 700 : undefined }}>
                        <td style={{ maxWidth: 160, fontSize: '0.75rem', color: 'var(--text)' }}>
                          {m.is_primary && <span style={{ color: 'var(--accent)', marginRight: 4 }}>★</span>}
                          {m.label}
                        </td>
                        <td className="num" style={{ fontFamily: 'monospace' }}>{m.val_log10.toFixed(2)}</td>
                        <td className="num" style={{ fontFamily: 'monospace' }}>{m.test_log10.toFixed(2)}</td>
                        <td className="num" style={{ fontFamily: 'monospace' }}>{pct2(m.test_avg_gap)}</td>
                        <td style={{ textAlign: 'center' }}>
                          <span className="badge badge-yellow">{m.test_verdict}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── PERSISTENT FOOTER ── */}
      <footer className="app-footer">
        <div className="app-footer-grid">
          <div>
            <h3 className="footer-heading">Data Sources</h3>
            <div className="source-pills">
              {metadata.sources.map(s => (
                <a key={s.url} href={s.url} className="source-pill">{s.name}</a>
              ))}
              <a href="https://data.cityofnewyork.us/d/gthc-hcne" className="source-pill">
                NYC DCP Borough Boundaries (gthc-hcne)
              </a>
            </div>
          </div>
          <div>
            <h3 className="footer-heading">Scope &amp; Caveats</h3>
            <ul className="caveat-list">
              {metadata.caveats.map((c, idx) => (
                <li key={idx}>{c}</li>
              ))}
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
}

