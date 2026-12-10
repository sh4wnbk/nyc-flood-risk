import { useEffect, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import model from './flood_model.json';

// ── Types inferred from JSON ──────────────────────────────────────────────────
type ModelId = '2C_log_both' | '2C_linear';
const BOROUGHS = ['MANHATTAN', 'BRONX', 'BROOKLYN', 'QUEENS', 'STATEN ISLAND'] as const;
type Borough = typeof BOROUGHS[number];

const BOROUGH_COLORS: Record<Borough, string> = {
  MANHATTAN:     '#4b7bec',
  BRONX:         '#e67e22',
  BROOKLYN:      '#27ae60',
  QUEENS:        '#8e44ad',
  'STATEN ISLAND': '#c0392b',
};

// ── Sigmoid / prediction helpers ─────────────────────────────────────────────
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

// ── KaTeX renderer ────────────────────────────────────────────────────────────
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

// ── Percent formatter ─────────────────────────────────────────────────────────
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

// ── Colour by risk level ──────────────────────────────────────────────────────
function riskColor(p: number) {
  if (p < 0.2) return '#27ae60';
  if (p < 0.5) return '#f39c12';
  if (p < 0.75) return '#e67e22';
  return '#c0392b';
}

// ── Verification at startup ───────────────────────────────────────────────────
function runVerification(): string | null {
  const tol = 1e-4;
  for (const v of model.ui_verification_vectors) {
    const got_primary = predict('2C_log_both', v.rain_today, v.rain_yesterday, v.borough as Borough);
    const got_linear  = predict('2C_linear',  v.rain_today, v.rain_yesterday, v.borough as Borough);
    if (Math.abs(got_primary - v.prob_primary) > tol) {
      return `Verification failed (primary model): rain_today=${v.rain_today}, borough=${v.borough}. Expected ${v.prob_primary.toFixed(6)}, got ${got_primary.toFixed(6)}`;
    }
    if (Math.abs(got_linear - v.prob_linear) > tol) {
      return `Verification failed (linear model): rain_today=${v.rain_today}, borough=${v.borough}. Expected ${v.prob_linear.toFixed(6)}, got ${got_linear.toFixed(6)}`;
    }
  }
  return null;
}

const VERIFY_ERROR = runVerification();

// ── SVG Probability Curves ────────────────────────────────────────────────────
function ProbCurves({
  activeModel, compareModel, showCompare, rainYesterday, rainToday, selectedBorough,
}: {
  activeModel: ModelId; compareModel: ModelId; showCompare: boolean;
  rainYesterday: number; rainToday: number; selectedBorough: Borough;
}) {
  const W = 560, H = 260, PL = 48, PR = 20, PT = 16, PB = 40;
  const steps = 41;
  const xs = Array.from({ length: steps }, (_, i) => i * 0.1); // 0.0 … 4.0

  const toSvgX = (r: number) => PL + (r / 4) * (W - PL - PR);
  const toSvgY = (p: number) => PT + (1 - p) * (H - PT - PB);

  function makePath(mId: ModelId, borough: Borough) {
    return xs.map((r, i) => {
      const p = predict(mId, r, rainYesterday, borough);
      return `${i === 0 ? 'M' : 'L'}${toSvgX(r).toFixed(1)},${toSvgY(p).toFixed(1)}`;
    }).join(' ');
  }

  const curX = toSvgX(rainToday);
  const selectedP = predict(activeModel, rainToday, rainYesterday, selectedBorough);
  const dotY = toSvgY(selectedP);

  // Y-axis ticks
  const yTicks = [0, 0.25, 0.5, 0.75, 1.0];
  const xTicks = [0, 1, 2, 3, 4];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label="Probability of surge vs today's rainfall for all 5 boroughs"
      style={{ width: '100%', maxWidth: W, display: 'block', margin: '0 auto', background: '#f7f8fa', borderRadius: 6 }}
    >
      {/* grid lines */}
      {yTicks.map(t => (
        <g key={t}>
          <line x1={PL} x2={W - PR} y1={toSvgY(t)} y2={toSvgY(t)} stroke="#e5e7eb" strokeWidth={1} />
          <text x={PL - 6} y={toSvgY(t) + 4} textAnchor="end" fontSize={10} fill="#57606a">{(t * 100).toFixed(0)}%</text>
        </g>
      ))}
      {xTicks.map(t => (
        <g key={t}>
          <line x1={toSvgX(t)} x2={toSvgX(t)} y1={PT} y2={H - PB} stroke="#e5e7eb" strokeWidth={1} />
          <text x={toSvgX(t)} y={H - PB + 14} textAnchor="middle" fontSize={10} fill="#57606a">{t}"</text>
        </g>
      ))}
      {/* axes */}
      <line x1={PL} x2={PL} y1={PT} y2={H - PB} stroke="#adb5bd" strokeWidth={1.5} />
      <line x1={PL} x2={W - PR} y1={H - PB} y2={H - PB} stroke="#adb5bd" strokeWidth={1.5} />
      {/* axis labels */}
      <text x={(PL + W - PR) / 2} y={H} textAnchor="middle" fontSize={11} fill="#57606a">Today's rainfall (inches)</text>
      <text x={8} y={(PT + H - PB) / 2} textAnchor="middle" fontSize={11} fill="#57606a" transform={`rotate(-90,8,${(PT + H - PB) / 2})`}>P(surge)</text>

      {/* all borough curves — dim non-selected */}
      {BOROUGHS.map(b => {
        const isSelected = b === selectedBorough;
        const col = BOROUGH_COLORS[b];
        return (
          <path
            key={b}
            d={makePath(activeModel, b)}
            fill="none"
            stroke={col}
            strokeWidth={isSelected ? 2.5 : 1.2}
            strokeOpacity={isSelected ? 1 : 0.35}
            aria-label={`${b} surge probability curve`}
          />
        );
      })}

      {/* optional comparison dashed curve for selected borough */}
      {showCompare && (
        <path
          d={makePath(compareModel, selectedBorough)}
          fill="none"
          stroke={BOROUGH_COLORS[selectedBorough]}
          strokeWidth={1.8}
          strokeDasharray="5,4"
          strokeOpacity={0.7}
          aria-label={`${selectedBorough} comparison model curve`}
        />
      )}

      {/* vertical line at rainToday */}
      <line x1={curX} x2={curX} y1={PT} y2={H - PB} stroke="#1f2328" strokeWidth={1.2} strokeDasharray="3,3" />

      {/* dot on selected borough */}
      <circle cx={curX} cy={dotY} r={5} fill={BOROUGH_COLORS[selectedBorough]} stroke="#fff" strokeWidth={2} />
      <rect x={curX + 8} y={dotY - 14} width={56} height={18} rx={3} fill="#1f2328" fillOpacity={0.82} />
      <text x={curX + 36} y={dotY - 2} textAnchor="middle" fontSize={10} fill="#fff">{pct(selectedP)}</text>
    </svg>
  );
}

// ── Borough risk bar ──────────────────────────────────────────────────────────
function BoroughBar({ borough, prob, selected, onClick }: {
  borough: Borough; prob: number; selected: boolean; onClick: () => void;
}) {
  const col = BOROUGH_COLORS[borough];
  const label = borough === 'STATEN ISLAND' ? 'S.I.' : borough.charAt(0) + borough.slice(1).toLowerCase();
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
        background: selected ? '#1f2328' : '#f7f8fa',
        border: `2px solid ${selected ? col : '#e5e7eb'}`,
        borderRadius: 8, padding: '10px 8px', cursor: 'pointer', flex: 1, minWidth: 0,
      }}
      aria-pressed={selected}
      aria-label={`${borough}: ${pct(prob)} surge probability`}
    >
      <div style={{ fontSize: 12, fontWeight: 600, color: selected ? '#fff' : '#57606a', whiteSpace: 'nowrap' }}>{label}</div>
      <div style={{ width: '100%', height: 8, background: '#e5e7eb', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ width: `${(prob * 100).toFixed(1)}%`, height: '100%', background: riskColor(prob), transition: 'width 0.2s' }} />
      </div>
      <div style={{ fontSize: 14, fontWeight: 700, color: selected ? '#fff' : riskColor(prob) }}>{pct(prob)}</div>
    </button>
  );
}

// ── Parameter Table ───────────────────────────────────────────────────────────
function ParamTable({ modelId }: { modelId: ModelId }) {
  const m = model.models[modelId];
  const p = m.parameters;
  const offsets = p.borough_offsets as Record<string, number>;
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 15 }} aria-label="Model parameters">
      <thead>
        <tr style={{ background: '#f7f8fa' }}>
          <th style={thStyle}>Parameter</th>
          <th style={{ ...thStyle, textAlign: 'right' }}>Value</th>
        </tr>
      </thead>
      <tbody>
        <tr><td style={tdStyle}>Intercept (β₀)</td><td style={{ ...tdStyle, textAlign: 'right', fontFamily: 'monospace' }}>{p.intercept.toFixed(6)}</td></tr>
        <tr><td style={tdStyle}>Rain today (β₁)</td><td style={{ ...tdStyle, textAlign: 'right', fontFamily: 'monospace' }}>{p.rain_today.toFixed(6)}</td></tr>
        <tr><td style={tdStyle}>Rain yesterday (β₂)</td><td style={{ ...tdStyle, textAlign: 'right', fontFamily: 'monospace' }}>{p.rain_yesterday.toFixed(6)}</td></tr>
        {Object.entries(offsets).map(([b, v]) => (
          <tr key={b}><td style={tdStyle}>γ {b.charAt(0) + b.slice(1).toLowerCase()}</td><td style={{ ...tdStyle, textAlign: 'right', fontFamily: 'monospace' }}>{(v as number).toFixed(6)}</td></tr>
        ))}
        <tr style={{ background: '#f7f8fa' }}>
          <td style={tdStyle}>Rain transform</td>
          <td style={{ ...tdStyle, textAlign: 'right' }}>{m.rain_transform}</td>
        </tr>
      </tbody>
    </table>
  );
}
const thStyle: React.CSSProperties = { padding: '7px 10px', textAlign: 'left', borderBottom: '2px solid #e5e7eb', fontWeight: 600 };
const tdStyle: React.CSSProperties = { padding: '6px 10px', borderBottom: '1px solid #e5e7eb' };

// ── Main App ──────────────────────────────────────────────────────────────────
export default function App() {
  const [activeModel, setActiveModel] = useState<ModelId>(model.primary_model_id as ModelId);
  const [rainToday, setRainToday] = useState(1.0);
  const [rainYesterday, setRainYesterday] = useState(0.0);
  const [selectedBorough, setSelectedBorough] = useState<Borough>('QUEENS');
  const [showCompare, setShowCompare] = useState(false);

  const compareModel = model.comparison_model_id as ModelId;
  const activeModelData = model.models[activeModel];

  const boroughProbs = useMemo(
    () => BOROUGHS.map(b => ({ borough: b, prob: predict(activeModel, rainToday, rainYesterday, b) })),
    [activeModel, rainToday, rainYesterday],
  );

  const selectedProb = boroughProbs.find(b => b.borough === selectedBorough)?.prob ?? 0;

  return (
    <main style={{ fontFamily: '-apple-system, "Segoe UI", system-ui, sans-serif', fontSize: 16, maxWidth: 760, margin: '0 auto', padding: '24px 16px 48px', color: '#1f2328', lineHeight: 1.6 }}>

      {/* ── Verification error banner ── */}
      {VERIFY_ERROR && (
        <div role="alert" style={{ background: '#fce8e6', border: '2px solid #c0392b', borderRadius: 8, padding: '12px 16px', marginBottom: 24, color: '#7b241c', fontWeight: 600 }}>
          ⚠ Sigmoid verification failed — results may be wrong. {VERIFY_ERROR}
        </div>
      )}

      {/* ── Header ── */}
      <header style={{ marginBottom: 24 }}>
        <h1 style={{ fontSize: 26, fontWeight: 700, margin: 0, lineHeight: 1.3 }}>
          {model.metadata.title}
        </h1>
        <p style={{ margin: '8px 0 0', color: '#57606a', fontSize: 15 }}>
          {model.metadata.target_definition}
        </p>

        {/* target banner */}
        <div style={{ marginTop: 14, background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: 8, padding: '12px 16px', fontSize: 15 }}>
          <strong>Target:</strong> surge = {model.metadata.surge_threshold}+ unique street-flooding 311 reports in one borough on one day.
          &nbsp;<span style={{ color: '#57606a' }}>
            Train: {model.metadata.train_period} &nbsp;·&nbsp; Test (locked): {model.metadata.test_period}
          </span>
        </div>

        {/* model toggle */}
        <div style={{ marginTop: 14, display: 'flex', gap: 8, flexWrap: 'wrap' }} role="group" aria-label="Model selection">
          {([model.primary_model_id, model.comparison_model_id] as ModelId[]).map(mid => {
            const isPrimary = mid === model.primary_model_id;
            const active = activeModel === mid;
            return (
              <button
                key={mid}
                onClick={() => setActiveModel(mid)}
                aria-pressed={active}
                style={{
                  padding: '7px 16px', borderRadius: 6, border: `2px solid ${active ? '#3b82d4' : '#e5e7eb'}`,
                  background: active ? '#3b82d4' : '#fff', color: active ? '#fff' : '#1f2328',
                  fontWeight: 600, fontSize: 14, cursor: 'pointer',
                }}
              >
                {isPrimary ? '★ Primary' : 'Linear Comparison'}: {model.models[mid].label}
              </button>
            );
          })}
        </div>
      </header>

      {/* ── Interactive Scenario Explorer ── */}
      <section aria-labelledby="explorer-heading" style={{ marginBottom: 32 }}>
        <h2 id="explorer-heading" style={{ fontSize: 20, fontWeight: 700, marginBottom: 16 }}>Interactive Scenario Explorer</h2>

        {/* sliders */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 20 }}>
          <div>
            <label htmlFor="rain-today" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
              Today's rainfall: <strong>{rainToday.toFixed(1)}"</strong>
            </label>
            <input
              id="rain-today" type="range" min={0} max={4} step={0.1}
              value={rainToday} onChange={e => setRainToday(Number(e.target.value))}
              style={{ width: '100%' }}
              aria-valuemin={0} aria-valuemax={4} aria-valuenow={rainToday}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#57606a' }}><span>0"</span><span>4"</span></div>
          </div>
          <div>
            <label htmlFor="rain-yesterday" style={{ display: 'block', fontWeight: 600, marginBottom: 4 }}>
              Yesterday's rainfall: <strong>{rainYesterday.toFixed(1)}"</strong>
            </label>
            <input
              id="rain-yesterday" type="range" min={0} max={4} step={0.1}
              value={rainYesterday} onChange={e => setRainYesterday(Number(e.target.value))}
              style={{ width: '100%' }}
              aria-valuemin={0} aria-valuemax={4} aria-valuenow={rainYesterday}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#57606a' }}><span>0"</span><span>4"</span></div>
          </div>
        </div>

        {/* borough selector bar */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }} role="group" aria-label="Borough selector and risk summary">
          {boroughProbs.map(({ borough, prob }) => (
            <BoroughBar key={borough} borough={borough} prob={prob} selected={borough === selectedBorough} onClick={() => setSelectedBorough(borough)} />
          ))}
        </div>

        {/* selected borough headline */}
        <div style={{
          background: '#1f2328', borderRadius: 10, padding: '18px 24px', color: '#fff',
          display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap',
        }}>
          <div>
            <div style={{ fontSize: 13, color: '#8b949e', marginBottom: 2 }}>Selected borough</div>
            <div style={{ fontSize: 22, fontWeight: 700 }}>{selectedBorough.charAt(0) + selectedBorough.slice(1).toLowerCase()}</div>
          </div>
          <div>
            <div style={{ fontSize: 13, color: '#8b949e', marginBottom: 2 }}>Surge probability</div>
            <div style={{ fontSize: 36, fontWeight: 800, color: riskColor(selectedProb) }}>{pct(selectedProb)}</div>
          </div>
          <div style={{ flex: 1, minWidth: 160 }}>
            <div style={{ fontSize: 13, color: '#8b949e', marginBottom: 4 }}>Risk level</div>
            <div style={{ background: '#fff2', borderRadius: 6, height: 14, overflow: 'hidden' }}>
              <div style={{ width: `${(selectedProb * 100).toFixed(1)}%`, height: '100%', background: riskColor(selectedProb), transition: 'width 0.2s' }} />
            </div>
            <div style={{ fontSize: 12, color: '#8b949e', marginTop: 4 }}>
              {selectedProb < 0.2 ? 'Low' : selectedProb < 0.5 ? 'Moderate' : selectedProb < 0.75 ? 'High' : 'Very High'}
            </div>
          </div>
          <div style={{ fontSize: 13, color: '#8b949e' }}>
            Model: <strong style={{ color: '#fff' }}>{activeModelData.id}</strong>
          </div>
        </div>
      </section>

      {/* ── Probability Curve ── */}
      <section aria-labelledby="curve-heading" style={{ marginBottom: 32 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, flexWrap: 'wrap', marginBottom: 12 }}>
          <h2 id="curve-heading" style={{ fontSize: 20, fontWeight: 700, margin: 0 }}>Surge Probability vs. Today's Rainfall</h2>
          <label style={{ fontSize: 14, color: '#57606a', display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={showCompare}
              onChange={e => setShowCompare(e.target.checked)}
              aria-label="Overlay comparison model for selected borough"
            />
            Overlay linear comparison (dashed)
          </label>
        </div>
        <p style={{ fontSize: 14, color: '#57606a', margin: '0 0 12px' }}>
          Rain yesterday fixed at <strong>{rainYesterday.toFixed(1)}"</strong>. All 5 boroughs shown; <strong>{selectedBorough.charAt(0) + selectedBorough.slice(1).toLowerCase()}</strong> highlighted. Vertical line = current rain today.
        </p>

        {/* legend */}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
          {BOROUGHS.map(b => (
            <span key={b} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13 }}>
              <span style={{ width: 16, height: 3, background: BOROUGH_COLORS[b], display: 'inline-block', borderRadius: 2, opacity: b === selectedBorough ? 1 : 0.4 }} />
              {b.charAt(0) + b.slice(1).toLowerCase()}
            </span>
          ))}
          {showCompare && (
            <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 13, color: '#57606a' }}>
              <span style={{ width: 16, height: 0, border: '1.5px dashed #888', display: 'inline-block' }} />
              Linear (comparison)
            </span>
          )}
        </div>

        <ProbCurves
          activeModel={activeModel}
          compareModel={compareModel}
          showCompare={showCompare}
          rainYesterday={rainYesterday}
          rainToday={rainToday}
          selectedBorough={selectedBorough}
        />
      </section>

      {/* ── Equation & Parameter Card ── */}
      <section aria-labelledby="eq-heading" style={{ marginBottom: 32, background: '#f7f8fa', border: '1px solid #e5e7eb', borderRadius: 10, padding: '20px 24px' }}>
        <h2 id="eq-heading" style={{ fontSize: 20, fontWeight: 700, margin: '0 0 12px' }}>Model Formula & Parameters</h2>
        <p style={{ fontSize: 14, color: '#57606a', margin: '0 0 10px' }}>Active model: <strong>{activeModelData.label}</strong></p>
        <KaTexSpan latex={activeModelData.latex_formula} />
        <p style={{ fontSize: 13, color: '#57606a', margin: '8px 0 16px' }}>
          where σ is the sigmoid function, R<sub>t</sub> = today's rain, R<sub>t−1</sub> = yesterday's rain, and γ is the borough offset (MANHATTAN = 0).
        </p>
        <ParamTable modelId={activeModel} />
        <p style={{ fontSize: 13, color: '#57606a', margin: '12px 0 0' }}>
          Fitted via exact Newton-Raphson MLE on {model.metadata.train_days.toLocaleString()} training days ({model.metadata.train_period}).
          Validation score: <strong>{activeModelData.validation_2019_2023.total_log10} log₁₀</strong>, avg gap: <strong>{activeModelData.validation_2019_2023.avg_gap}</strong> ({activeModelData.validation_2019_2023.verdict}).
        </p>
      </section>

      {/* ── Before-Looking Guesses Card ── */}
      <section aria-labelledby="guesses-heading" style={{ marginBottom: 32 }}>
        <h2 id="guesses-heading" style={{ fontSize: 20, fontWeight: 700, margin: '0 0 16px' }}>Before-Looking Guesses</h2>
        <p style={{ fontSize: 14, color: '#57606a', margin: '0 0 16px' }}>
          These guesses were written down before opening the locked test set. Each is now checked against the fitted model and the locked 2024–2026 test data.
        </p>
        {model.preregistered_guesses.map(g => (
          <div key={g.id} style={{ border: `1px solid ${g.supported ? '#bbf7d0' : '#fecaca'}`, borderRadius: 10, padding: '16px 20px', marginBottom: 14, background: g.supported ? '#f0fdf4' : '#fef2f2' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
              <span style={{
                fontSize: 12, fontWeight: 700, padding: '3px 8px', borderRadius: 20,
                background: g.supported ? '#16a34a' : '#dc2626', color: '#fff', whiteSpace: 'nowrap', marginTop: 2,
              }}>
                {g.supported ? '✓ SUPPORTED' : '✗ NOT SUPPORTED'}
              </span>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#57606a', background: '#e5e7eb', padding: '2px 8px', borderRadius: 4 }}>
                    {g.confidence_pct}% confidence
                  </span>
                </div>
                <p style={{ margin: '0 0 8px', fontWeight: 600, fontSize: 15 }}>{g.claim}</p>
                <p style={{ margin: '0 0 4px', fontSize: 13, color: '#374151' }}>
                  <strong>Model check:</strong> {g.model_check}
                </p>
                <p style={{ margin: 0, fontSize: 13, color: '#374151' }}>
                  <strong>Locked test check:</strong> {g.test_set_check}
                </p>
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* ── Task 2 Placeholder ── */}
      <section aria-labelledby="task2-heading" style={{ marginBottom: 40, border: '2px dashed #e5e7eb', borderRadius: 10, padding: '28px 24px', textAlign: 'center', color: '#57606a' }}>
        <h2 id="task2-heading" style={{ fontSize: 20, fontWeight: 700, margin: '0 0 8px', color: '#1f2328' }}>
          Locked Test Evaluation &amp; Calibration (Task 2)
        </h2>
        <p style={{ margin: 0, fontSize: 15 }}>
          Score summary, calibration bins (average gap = {model.models[model.primary_model_id as ModelId].locked_test_2024_2026.avg_gap}), notable storm table, and model ladder will appear here.
        </p>
      </section>

      {/* ── Footer / Sources ── */}
      <footer style={{ borderTop: '1px solid #e5e7eb', paddingTop: 16, fontSize: 13, color: '#57606a' }}>
        <strong>Data:</strong>{' '}
        {model.metadata.sources.map((s, i) => (
          <span key={s.url}>
            <a href={s.url} style={{ color: '#3b82d4' }}>{s.name}</a>
            {i < model.metadata.sources.length - 1 ? '; ' : '.'}
          </span>
        ))}
        <br />
        <strong>Caveats:</strong> {model.metadata.caveats.join(' · ')}
      </footer>
    </main>
  );
}
