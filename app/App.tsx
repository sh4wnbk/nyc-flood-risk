import { useEffect, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import model from './flood_model.json';
import './App.css';

// ── Types ─────────────────────────────────────────────────────────────────────
type ModelId = '2C_log_both' | '2C_linear';
const BOROUGHS = ['MANHATTAN', 'BRONX', 'BROOKLYN', 'QUEENS', 'STATEN ISLAND'] as const;
type Borough = typeof BOROUGHS[number];

const BOROUGH_COLORS: Record<Borough, string> = {
  MANHATTAN:       '#4b7bec',
  BRONX:           '#e67e22',
  BROOKLYN:        '#27ae60',
  QUEENS:          '#8e44ad',
  'STATEN ISLAND': '#c0392b',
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
      style={{ width: '100%', maxWidth: W, display: 'block', margin: '0 auto', background: '#f7f8fa', borderRadius: 8 }}>
      {yTicks.map(t => (
        <g key={t}>
          <line x1={PL} x2={W - PR} y1={toSvgY(t)} y2={toSvgY(t)} stroke="#e5e7eb" strokeWidth={1} />
          <text x={PL - 8} y={toSvgY(t) + 4} textAnchor="end" fontSize={10} fill="#57606a">{(t * 100).toFixed(0)}%</text>
        </g>
      ))}
      {xTicks.map(t => (
        <g key={t}>
          <line x1={toSvgX(t)} x2={toSvgX(t)} y1={PT} y2={H - PB} stroke="#e5e7eb" strokeWidth={1} />
          <text x={toSvgX(t)} y={H - PB + 15} textAnchor="middle" fontSize={10} fill="#57606a">{t}"</text>
        </g>
      ))}
      <line x1={PL} x2={PL} y1={PT} y2={H - PB} stroke="#adb5bd" strokeWidth={1.5} />
      <line x1={PL} x2={W - PR} y1={H - PB} y2={H - PB} stroke="#adb5bd" strokeWidth={1.5} />
      <text x={(PL + W - PR) / 2} y={H - 4} textAnchor="middle" fontSize={11} fill="#57606a">Today's rainfall (inches)</text>
      <text x={14} y={(PT + H - PB) / 2} textAnchor="middle" fontSize={11} fill="#57606a"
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
      <line x1={curX} x2={curX} y1={PT} y2={H - PB} stroke="#1f2328" strokeWidth={1.2} strokeDasharray="3,3" />
      <circle cx={curX} cy={dotY} r={5} fill={BOROUGH_COLORS[selectedBorough]} stroke="#fff" strokeWidth={2} />
      <rect x={curX + 8} y={dotY - 14} width={56} height={18} rx={3} fill="#1f2328" fillOpacity={0.82} />
      <text x={curX + 36} y={dotY - 2} textAnchor="middle" fontSize={10} fill="#fff">{pct(selectedP)}</text>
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
      style={{ width: '100%', maxWidth: W, display: 'block', margin: '0 auto', background: '#f7f8fa', borderRadius: 8 }}>
      {ticks.map(t => (
        <g key={t}>
          <line x1={PL} x2={W - PR} y1={toY(t)} y2={toY(t)} stroke="#e5e7eb" strokeWidth={1} />
          <line x1={toX(t)} x2={toX(t)} y1={PT} y2={H - PB} stroke="#e5e7eb" strokeWidth={1} />
          <text x={PL - 6} y={toY(t) + 4} textAnchor="end" fontSize={9} fill="#57606a">{(t * 100).toFixed(0)}%</text>
          <text x={toX(t)} y={H - PB + 13} textAnchor="middle" fontSize={9} fill="#57606a">{(t * 100).toFixed(0)}%</text>
        </g>
      ))}
      <line x1={PL} x2={PL} y1={PT} y2={H - PB} stroke="#adb5bd" strokeWidth={1.5} />
      <line x1={PL} x2={W - PR} y1={H - PB} y2={H - PB} stroke="#adb5bd" strokeWidth={1.5} />
      <text x={(PL + W - PR) / 2} y={H - 4} textAnchor="middle" fontSize={10} fill="#57606a">Predicted probability</text>
      <text x={12} y={(PT + H - PB) / 2} textAnchor="middle" fontSize={10} fill="#57606a"
        transform={`rotate(-90,12,${(PT + H - PB) / 2})`}>Observed rate</text>
      <line x1={toX(0)} x2={toX(1)} y1={toY(0)} y2={toY(1)} stroke="#adb5bd" strokeWidth={1.5} strokeDasharray="6,4" />
      <polyline points={pts} fill="none" stroke="#3b82d4" strokeWidth={2} />
      {bins.map(b => (
        <g key={b.bin}>
          <circle cx={toX(b.pred)} cy={toY(b.obs)} r={5} fill="#3b82d4" stroke="#fff" strokeWidth={2} />
          <title>{b.bin}: n={b.n}, pred={pct(b.pred)}, obs={pct(b.obs)}, gap={b.gap > 0 ? '+' : ''}{pct(b.gap)}</title>
        </g>
      ))}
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
export default function App() {
  const [activeTab, setActiveTab]           = useState<0 | 1 | 2>(0);
  const [activeModel, setActiveModel]       = useState<ModelId>(model.primary_model_id as ModelId);
  const [rainToday, setRainToday]           = useState(1.0);
  const [rainYesterday, setRainYesterday]   = useState(0.0);
  const [selectedBorough, setSelectedBorough] = useState<Borough>('QUEENS');
  const [showCompare, setShowCompare]       = useState(false);
  const [calDataset, setCalDataset]         = useState<'locked' | 'validation'>('locked');
  const [stormIdx, setStormIdx]             = useState(0);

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

  // Format storm date
  function fmtStormDate(d: string) {
    const dt = new Date(d + 'T12:00:00');
    return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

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
          </div>
          <p className="app-subtitle">
            Estimates the chance of {metadata.surge_threshold} or more 311 street-flooding reports in a borough on a single day
          </p>
          <nav>
            <ul className="tab-bar" role="tablist">
              {(['Flood Risk Planner', 'Real Storms & Trends', 'Model & Calibration Audit'] as const).map((label, i) => (
                <li key={i} role="presentation">
                  <button
                    role="tab"
                    className="tab-btn"
                    aria-selected={activeTab === i}
                    onClick={() => setActiveTab(i as 0 | 1 | 2)}
                  >
                    {label}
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
          TAB 0 — Flood Risk Planner
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 0 && (
        <div className="tab-panel" role="tabpanel" aria-label="Flood Risk Planner">

          {/* Top 2-col: Storm Scenario + Live Risk Brief */}
          <div className="grid-2">
            {/* Left — Storm Scenario */}
            <div className="card">
              <h2 className="card-title">Storm Scenario</h2>

              <div className="preset-row" role="group" aria-label="Scenario presets">
                {PRESETS.map(pr => {
                  const isActive = rainToday === pr.today && rainYesterday === pr.yesterday;
                  return (
                    <button
                      key={pr.label}
                      className={`preset-btn${isActive ? ' active' : ''}`}
                      onClick={() => { setRainToday(pr.today); setRainYesterday(pr.yesterday); }}
                    >
                      {pr.label}
                    </button>
                  );
                })}
              </div>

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
                <p style={{ fontSize: 12, color: '#57606a', margin: '8px 0 0' }}>
                  Yesterday's rain accounts for already-saturated drains and soil.
                </p>
              </div>
            </div>

            {/* Right — Live Risk Brief */}
            <div className="card">
              <h2 className="card-title">Live Risk Brief</h2>
              <div className="risk-brief">
                <div>
                  <div style={{ fontSize: 12, color: '#57606a', marginBottom: 2, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Selected Borough</div>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{titleCase(selectedBorough)}</div>
                </div>
                <div>
                  <div className="risk-pct" style={{ color: riskBarColor(selectedProb) }}>{pct(selectedProb)}</div>
                  <span className="risk-tier-badge" style={{ background: tier.bg, color: tier.color, marginTop: 4 }}>
                    {tier.label}
                  </span>
                </div>
                <div>
                  <div className="risk-bar-track">
                    <div className="risk-bar-fill"
                      style={{ width: `${(selectedProb * 100).toFixed(1)}%`, background: riskBarColor(selectedProb) }} />
                  </div>
                </div>
                <p style={{ fontSize: 14, color: '#374151', margin: 0, lineHeight: 1.6 }}>
                  {takeaway}
                </p>
              </div>
            </div>
          </div>

          {/* Borough Comparison Strip */}
          <div className="borough-strip" role="group" aria-label="Borough selector">
            {boroughProbs.map(({ borough, prob }) => {
              const isSelected = borough === selectedBorough;
              const col = BOROUGH_COLORS[borough];
              return (
                <button key={borough}
                  onClick={() => setSelectedBorough(borough)}
                  aria-pressed={isSelected}
                  aria-label={`${titleCase(borough)}: ${pct(prob)} surge probability`}
                  style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
                    padding: '12px 8px', borderRadius: 10, cursor: 'pointer',
                    border: `2px solid ${isSelected ? col : '#e5e7eb'}`,
                    background: isSelected ? '#1f2328' : '#fff',
                  }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: isSelected ? '#fff' : '#57606a' }}>
                    {titleCase(borough)}
                  </div>
                  <div className="risk-bar-track" style={{ width: '100%' }}>
                    <div className="risk-bar-fill"
                      style={{ width: `${(prob * 100).toFixed(1)}%`, background: riskBarColor(prob) }} />
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: isSelected ? '#fff' : riskBarColor(prob) }}>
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
              <label style={{ fontSize: 13, color: '#57606a', display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input type="checkbox" checked={showCompare}
                  onChange={e => setShowCompare(e.target.checked)}
                  aria-label="Overlay linear comparison model for selected borough" />
                Compare with linear model
              </label>
            </div>
            <p style={{ fontSize: 13, color: '#57606a', margin: '0 0 12px' }}>
              Rain yesterday fixed at <strong>{rainYesterday.toFixed(1)}"</strong>. All 5 boroughs shown;
              {' '}<strong>{titleCase(selectedBorough)}</strong> highlighted. Vertical marker = current rainfall today.
            </p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
              {BOROUGHS.map(b => (
                <span key={b} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13 }}>
                  <span style={{ width: 16, height: 3, background: BOROUGH_COLORS[b], display: 'inline-block',
                    borderRadius: 2, opacity: b === selectedBorough ? 1 : 0.4 }} />
                  {titleCase(b)}
                </span>
              ))}
              {showCompare && (
                <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, color: '#57606a' }}>
                  <span style={{ width: 16, height: 0, border: '1.5px dashed #888', display: 'inline-block' }} />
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
          TAB 1 — Real Storms & Trends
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
              padding: '12px 16px', background: '#f7f8fa', borderRadius: 8 }}>
              <div>
                <span style={{ fontSize: 12, color: '#57606a' }}>Date </span>
                <strong>{fmtStormDate(selectedStorm.date)}</strong>
              </div>
              <div>
                <span style={{ fontSize: 12, color: '#57606a' }}>Today </span>
                <strong>{selectedStorm.rain_today.toFixed(2)}"</strong>
              </div>
              <div>
                <span style={{ fontSize: 12, color: '#57606a' }}>Yesterday </span>
                <strong>{selectedStorm.rain_yesterday.toFixed(2)}"</strong>
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table className="data-table" aria-label={`Storm ${selectedStorm.date} borough details`}>
                <thead>
                  <tr>
                    <th>Borough</th>
                    <th className="num">Model Predicted %</th>
                    <th className="num">Actual 311 Reports</th>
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

          {/* 2-column: Shift table + Before-Looking Guesses */}
          <div className="grid-2">
            {/* Left — Borough Surge Rate Shift */}
            <div className="card">
              <h2 className="card-title">Borough Surge Rate Shift (2015–2023 → 2024–2026)</h2>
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
                      const barColor = drift > 0.01 ? '#dc2626' : drift < -0.01 ? '#16a34a' : '#57606a';
                      return (
                        <tr key={b.borough}>
                          <td style={{ fontWeight: 600, minWidth: 110 }}>{titleCase(b.borough)}</td>
                          <td className="num" style={{ fontFamily: 'monospace' }}>{pct(b.train_rate)}</td>
                          <td className="num" style={{ fontFamily: 'monospace' }}>{pct(b.test_rate)}</td>
                          <td className="num">
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end' }}>
                              <div style={{ width: 48, height: 6, background: '#e5e7eb', borderRadius: 3, overflow: 'hidden' }}>
                                <div style={{ width: `${barW}%`, height: '100%', background: barColor, borderRadius: 3 }} />
                              </div>
                              <span style={{ fontFamily: 'monospace', fontSize: 12, color: barColor, fontWeight: 600 }}>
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
              <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 8,
                padding: '12px 14px', fontSize: 13, lineHeight: 1.7 }}>
                <strong>Key Finding:</strong> Overall NYC surge frequency rose from <strong>7.33%</strong> (2015–2023)
                to <strong>9.31%</strong> (2024–2026), concentrated in Queens and Brooklyn while Manhattan stayed nearly flat.
                The frozen model reads <strong>underconfident</strong> in mid-range bins — calibrated to a lower base-rate world.
              </div>
            </div>

            {/* Right — Before-Looking Guesses */}
            <div className="card">
              <h2 className="card-title">Before-Looking Guesses</h2>
              <p style={{ fontSize: 13, color: '#57606a', margin: '0 0 14px' }}>
                Written before opening the locked test set; now checked against model and 2024–2026 data.
              </p>
              {model.preregistered_guesses.map(g => (
                <div key={g.id} style={{
                  border: `1px solid ${g.supported ? '#bbf7d0' : '#fecaca'}`,
                  borderRadius: 10, padding: '14px 16px', marginBottom: 12,
                  background: g.supported ? '#f0fdf4' : '#fef2f2',
                }}>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                    <span className={`badge ${g.supported ? 'badge-green' : 'badge-red'}`}>
                      {g.supported ? '✓ SUPPORTED' : '✗ NOT SUPPORTED'}
                    </span>
                    <span className="badge badge-yellow">{g.confidence_pct}% confidence</span>
                  </div>
                  <p style={{ margin: '0 0 6px', fontWeight: 600, fontSize: 14 }}>{g.claim}</p>
                  <p style={{ margin: '0 0 4px', fontSize: 12, color: '#374151' }}>
                    <strong>Model:</strong> {g.model_check}
                  </p>
                  <p style={{ margin: 0, fontSize: 12, color: '#374151' }}>
                    <strong>Locked test:</strong> {g.test_set_check}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          TAB 2 — Model & Calibration Audit
      ══════════════════════════════════════════════════════════════════════ */}
      {activeTab === 2 && (
        <div className="tab-panel" role="tabpanel" aria-label="Model and Calibration Audit">

          {/* Model Toggle + note */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 24,
            padding: '14px 18px', background: '#fff', border: '1px solid #e5e7eb', borderRadius: 10 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#57606a' }}>Active model:</span>
            <div role="group" aria-label="Model selection" style={{ display: 'flex', gap: 6 }}>
              {([model.primary_model_id, model.comparison_model_id] as ModelId[]).map(mid => {
                const isPrimary = mid === model.primary_model_id;
                const active = activeModel === mid;
                return (
                  <button key={mid} onClick={() => setActiveModel(mid)} aria-pressed={active}
                    style={{
                      padding: '6px 14px', borderRadius: 6, border: `2px solid ${active ? '#3b82d4' : '#e5e7eb'}`,
                      background: active ? '#3b82d4' : '#fff', color: active ? '#fff' : '#1f2328',
                      fontWeight: 600, fontSize: 13, cursor: 'pointer',
                    }}>
                    {isPrimary ? 'Primary Model: Log Rainfall' : 'Comparison: Linear Rainfall'}
                  </button>
                );
              })}
            </div>
            <span style={{ fontSize: 12, color: '#57606a', marginLeft: 'auto' }}>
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
              <div className="metric-value" style={{ color: '#ea580c' }}>{pct2(lockedTest.avg_gap)}</div>
              <span className="badge badge-yellow" style={{ marginTop: 6 }}>{lockedTest.verdict}</span>
            </div>
            <div className="metric-card">
              <div className="metric-label">Observed Test Rate (2024–2026)</div>
              <div className="metric-value">{pct(metadata.test_surge_rate)}</div>
              <div style={{ fontSize: 11, color: '#57606a', marginTop: 4 }}>
                {metadata.test_surges}/{metadata.test_rows} borough-days
              </div>
            </div>
            <div className="metric-card">
              <div className="metric-label">Baseline Train Rate (2015–2023)</div>
              <div className="metric-value" style={{ color: '#57606a' }}>{pct(metadata.train_surge_rate)}</div>
              <div style={{ fontSize: 11, color: '#57606a', marginTop: 4 }}>
                {metadata.train_surges}/{metadata.train_rows} borough-days
              </div>
            </div>
          </div>

          {/* Calibration card: diagram + bin table */}
          <div className="card" style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, flexWrap: 'wrap', marginBottom: 14 }}>
              <h2 className="card-title" style={{ margin: 0 }}>Calibration (Reliability Diagram)</h2>
              <div role="group" aria-label="Calibration dataset" style={{ display: 'flex', gap: 6 }}>
                {(['locked', 'validation'] as const).map(ds => (
                  <button key={ds} onClick={() => setCalDataset(ds)} aria-pressed={calDataset === ds}
                    style={{
                      padding: '4px 12px', borderRadius: 6, fontSize: 13, cursor: 'pointer', fontWeight: 600,
                      border: `2px solid ${calDataset === ds ? '#3b82d4' : '#e5e7eb'}`,
                      background: calDataset === ds ? '#3b82d4' : '#fff',
                      color: calDataset === ds ? '#fff' : '#1f2328',
                    }}>
                    {ds === 'locked' ? 'Locked Test (2024–2026)' : 'Validation (2019–2023)'}
                  </button>
                ))}
              </div>
            </div>
            <p style={{ fontSize: 13, color: '#57606a', margin: '0 0 16px' }}>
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
              <p style={{ fontSize: 12, color: '#57606a', margin: '4px 0 16px' }}>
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
                  <tr style={{ background: '#f7f8fa' }}>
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
                        style={{ background: m.is_primary ? '#eff6ff' : undefined,
                          fontWeight: m.is_primary ? 700 : undefined }}>
                        <td style={{ maxWidth: 160, fontSize: 12 }}>
                          {m.is_primary && <span style={{ color: '#3b82d4', marginRight: 4 }}>★</span>}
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
        <strong>Data:</strong>{' '}
        {metadata.sources.map((s, i) => (
          <span key={s.url}>
            <a href={s.url}>{s.name}</a>
            {i < metadata.sources.length - 1 ? '; ' : '.'}
          </span>
        ))}
        <br />
        <strong>Caveats:</strong> {metadata.caveats.join(' · ')}
      </footer>
    </div>
  );
}
