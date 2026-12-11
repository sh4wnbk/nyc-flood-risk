# NYC 311 Flood Surge Risk — Event Platform Project Page

> **Ready-to-paste text** for the IBM AI Builders Challenge submission form.
> Copy each section into the corresponding field on the event platform.

---

## Project Overview

**NYC 311 Flood Surge Risk** is an interactive probability explorer that answers
one practical question every New Yorker faces on a rainy morning: *"How likely
is my borough to flood today?"*

The app uses a logistic-regression model trained on 9 years of real data
(2015–2023) — NYC 311 street-flooding service requests paired with Central Park
daily rainfall — to output a live surge probability for each of the five NYC
boroughs. Users can drag sliders for today's and yesterday's rainfall and watch
borough risk update in real time on an SVG map, alongside calibration charts,
preregistered guesses, and a head-to-head model comparison.

An optional **"Use Today's Central Park Rain"** button on the Predict tab fetches
yesterday's total and today's daily forecast for Central Park from the Open-Meteo
API and pre-fills the sliders as an input convenience. It never retrains
`app/flood_model.json` or touches the sealed 2024–2026 test set. Manual sliders
work fully offline; the fetch is the only outbound request the app ever makes and
is explicitly allowlisted via `ALLOWED_FETCH_ORIGINS` in `tools/check.mjs`.

**Live URL:** <https://sh4wnbk.github.io/nyc-flood-risk/>

---

## Problem & Solution

**Problem:** Flash flooding is New York City's most frequent weather emergency,
yet public risk communication is typically binary ("flood watch issued") and
city-wide. Residents in flood-prone Queens or Brooklyn face very different odds
than residents in Manhattan, even on the same rainy day.

**Solution:** A calibrated, borough-level probability model built from first
principles in the Stanford *Probability for AI* framework:

| Layer | What it does |
|---|---|
| **Data pipeline** | Downloads NOAA rain totals and 311 flood reports; joins them into a 3,287-day training set (5 boroughs × days) |
| **Model** | Logistic regression with ln(1 + rain) feature transform; MLE via exact Newton-Raphson (gradient < 1 × 10⁻⁹) |
| **Validation** | Held-out 2019–2023 calibration + locked 2024–2026 test set opened only once |
| **UI** | 100% static React app — no backend servers, API keys, or user tracking; every number rendered from local JSON; `node tools/check.mjs` enforces all course upload rules and allowlists only `https://api.open-meteo.com` |

---

## How It Works

### 1 — The Probabilistic Model

The primary model (`2C_log_both`) is a logistic regression with two log-transformed
rainfall features and a per-borough fixed offset:

```
P(surge) = σ( β₀ + β₁·ln(1 + rain_today) + β₂·ln(1 + rain_yesterday) + γ_borough )
```

Parameters fit by Newton-Raphson MLE on 16,435 training rows:

| Parameter | Value |
|---|---|
| Intercept (β₀) | −6.2068 |
| rain_today (β₁) | +5.3585 |
| rain_yesterday (β₂) | +2.5757 |
| Borough offset — Queens | +3.2988 |
| Borough offset — Brooklyn | +2.6349 |
| Borough offset — Staten Island | +1.7646 |
| Borough offset — Bronx | +0.5270 |
| Borough offset — Manhattan | 0.00 (reference) |

The log transform was chosen after rejecting a quadratic variant (`2C_quad`)
whose test predictions curved *downward* above 4.36" of rain — an implausible
physical extrapolation.

### 2 — Preregistered Guesses (before looking at the data)

Two guesses were locked before any test-set evaluation:

1. **Rainfall claim (70% confidence):** "2 inches of same-day rain produces >50%
   surge probability in at least one borough." → **Supported**: 4 of 5 boroughs
   exceed 50% at 2.0" today.
2. **Borough claim (65% confidence):** "Queens and Brooklyn have higher surge
   probabilities than Manhattan at the same rainfall." → **Supported**: Queens
   +3.30 offset, Brooklyn +2.63 offset vs. Manhattan 0.00.

### 3 — Fail-Closed Verification Chain

- Python scripts assert zero date leakage, zero missing rainfall days, and exact
  MLE convergence (`< 1e-9`).
- `app/flood_model.json` embeds `ui_verification_vectors`; the React app checks
  its own sigmoid math against them on startup and raises an error banner if any
  value drifts by `> 1e-4`.
- `node tools/check.mjs` runs after every UI edit and enforces all course rules
  (no unsafe APIs, file size limits) and allowlists only `https://api.open-meteo.com`
  via `ALLOWED_FETCH_ORIGINS`.
- **31 automated tests** provide regression coverage:
  - `tests/test_model.py` — 7 Python unittest cases (JSON integrity, sigmoid math, monotonicity, borough ordering)
  - `tests/app_data.test.mjs` — 9 Node cases (borough maps, SVG paths, station coords, thumbnail)
  - `tests/central_park_rain.test.mjs` — 15 mocked Node cases (JSON parsing, rain-value clamping, fetch error handling; zero live network calls)

---

## IBM Bob Usage Summary

IBM Bob (the AI coding assistant built into the IDE) was used exclusively for
React UI implementation — never for statistical modeling, data fetching, or
test-set evaluation. The separation is enforced by `.bobignore`, which blocks
Bob from reading `data_raw/` or any locked test files.

**Concrete contributions with evidence:**

| Contribution | Evidence |
|---|---|
| Initial `app/App.tsx` scaffold — SVG borough map, slider controls, sigmoid rendering | Commit history; `AI-NOTES.md` entry "React UI implementation across scoped tasks" |
| KaTeX MathML patch (removed blocked CSS import, switched to `output: 'mathml'`) | `AI-NOTES.md` issue #3; `AGENTS.md` rule 2 (no blocked imports) |
| Night mode / High Contrast accessibility pass | `AI-NOTES.md` issue #4; `AGENTS.md` rule 7 (contrast ≥ 3:1) |
| All UI edits verified by running `node tools/check.mjs` after each change | Enforced by `hackathon.md` workspace rule: "Run `node tools/check.mjs` after every edit in `app/` and fix all errors before finishing" |
| `tests/test_model.py`, `tests/app_data.test.mjs`, and `tests/central_park_rain.test.mjs` written with Bob | This submission pack; all 31 test cases pass green |

**Total Bob spend:** 4.09 / 50.00 Bobcoins.

The student made all major decisions: research question, model family, parameter
estimation method, train/test split, locked test set boundary, and interpretation
of results. See `AI-NOTES.md` for the full log.

---

*Data sources: NOAA NCEI (USW00094728), NYC Open Data 311 (76ig-c548, erm2-nwe9),
NYC DCP Borough Boundaries (gthc-hcne), Open-Meteo (api.open-meteo.com, optional live input only).
See `SOURCES.md` for full citations and licenses.*

*Bundle: 111 KB total (79 KB code, 32 KB data) — verified by `node tools/check.mjs`.*
