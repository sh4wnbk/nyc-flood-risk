# NYC 311 Street Flooding Surge Risk

![NYC 311 Street Flooding Surge Risk — Predict Tab](docs/screenshots/banner_predict.png)

NYC 311 Street Flooding Surge Risk estimates the daily probability of **5 or more 311 street-flooding reports** in each NYC borough from today's and yesterday's rainfall at Central Park.

**Calibrated borough risk. Not a flat rainfall guess.**

**[Open the live app](https://sh4wnbk.github.io/nyc-flood-risk/)**

**[Presentation Video](https://drive.google.com/file/d/1VeehkFJHDC-FWt6KhcdtzFv2u-wo86wt/view?usp=sharing) · [Google Slides Deck](https://docs.google.com/presentation/d/14rBZttgg3ZaED1Jxj-tr4xLXKFgBCBVZjUdnZbc15_M/edit?usp=sharing)**
| 2. Observe (Real Storms & Trends) | 3. Audit (Model & Calibration) | Automated Verification (IBM Bob) |
| :-------------------------------: | :----------------------------: | :------------------------------: |
| ![Tab 2: Notable storms and preregistered guesses](docs/screenshots/tab2_observe.png) | ![Tab 3: Calibration bins and model comparison](docs/screenshots/tab3_audit.png) | ![All 31 automated tests and check.mjs passing](docs/screenshots/tests_green.png) |

## AI for Good & Responsible AI

- **Challenge Tracks:** Disaster Preparedness & Response · Sustainability & Environment
- **Practical ML (Not an Add-On):** Uses a calibrated logistic regression model trained on 9 years of NOAA rainfall and NYC 311 data—zero hallucinations, exact probabilities, built inside a rule-governed IBM Bob workspace.
- **Privacy:** Runs 100% static with zero tracking, logins, backend servers, or API keys. The only external request is an optional, user-triggered fetch to `https://api.open-meteo.com` to pre-fill the rain sliders; it carries no credentials and is explicitly allowlisted in `tools/check.mjs`. Manual slider entry works fully offline.
- **Fairness:** Exposes uneven borough-level flood risk rather than a single citywide average.
- **Transparency:** Open weights (`app/flood_model.json`), preregistered hypotheses, a locked 2024–2026 test set, and a fail-closed math self-check on every load.
- **Accessibility:** Day/Night/System themes, High Contrast mode, 4-step text scaling, and keyboard/ARIA support.

## Who it's for

NYC residents, community groups, and local planners are the users: people who need to know how unevenly a rainstorm hits the five boroughs before water pools on the street. At `1.0"` of rain today (`0.0"` yesterday), Queens carries a **69.1%** surge probability while Manhattan sits at **7.6%**.

This repo is a working client-side proof of concept trained on public historical records. It can pull live Central Park rainfall to estimate current risk, but it is not connected to an official municipal alerting or live 311 feed.

## How it works

```mermaid
flowchart LR
  noaa["NOAA Central Park<br/>Daily Rainfall"] --> mle["Python MLE Pipeline<br/>Log-Rainfall Logistic Regression"]
  nyc311["NYC Open Data 311<br/>Street Flooding"] --> mle
  dcp["NYC DCP Boundaries<br/>EPSG:26918"] --> map["app/nyc_map.json"]
  mle --> model["app/flood_model.json<br/>+ verification vectors"]
  model --> check["Fail-closed UI self-check<br/>tolerance < 1e-4"]
  map --> app["React App<br/>built with IBM Bob"]
  check --> app
  om["Open-Meteo API<br/>Central Park Rain"] -. "optional live input" .-> app
  app --> pages["GitHub Pages<br/>107 KB static bundle"]
```

- **Rainfall & flood records:** Trained on 2015–2023 NOAA Central Park daily rainfall (`USW00094728`) and NYC 311 street-flooding requests, then evaluated once on a locked 2024–2026 test set.
- **Model:** Logistic regression using `ln(1 + rain)` for today's and yesterday's rainfall plus borough-specific offsets. On the locked 2024–2026 test set: mean log10 score **-0.09146**, Brier score **0.06027**, average calibration gap **0.02889**.
- **IBM Bob:** Built inside a rule-governed workspace (`AGENTS.md` + `.bob/rules/hackathon.md`) to scaffold the React interface, `EPSG:26918` borough map, Recharts curves, and 31 automated tests.
- **Static delivery:** Everything runs in the browser on GitHub Pages. The only outbound request is the optional, user-triggered fetch to `https://api.open-meteo.com` (allowlisted in `tools/check.mjs`); it only populates the UI sliders and never touches the Python MLE pipeline or frozen `app/flood_model.json`. Manual sliders work offline. Bundle: **111 KB** (79 KB code, 32 KB data).

## What is verified

- **Fail-closed startup check:** Every time the app loads, it recomputes its live sigmoid math against `ui_verification_vectors` in `app/flood_model.json` and fails closed if any value drifts by `> 1e-4`.
- **Python model tests (`tests/test_model.py`):** **7/7 passing** — verifies JSON integrity, exact `ln(1 + rain)` sigmoid math (`< 1e-5`), strict monotonicity across all five boroughs, and borough risk ordering (`Queens > Brooklyn > Staten Island > Bronx > Manhattan`).
- **Node data & asset tests (`tests/app_data.test.mjs`):** **9/9 passing** — verifies all five boroughs exist in both JSON files, non-empty SVG paths, valid Central Park station coordinates, and the 1280×720 thumbnail.
- **Node Open-Meteo unit tests (`tests/central_park_rain.test.mjs`):** **15/15 passing** — mocked unit tests for JSON parsing, rain-value clamping, and fetch error handling; zero live network calls.
- **Bundle & compliance gate (`tools/check.mjs`):** Passing at **4 files, 79 KB code, 32 KB data** (111 KB total). Enforces `ALLOWED_FETCH_ORIGINS` (only `https://api.open-meteo.com`).

## Built with IBM

| Part | What it does here | Evidence |
| ---- | ----------------- | -------- |
| IBM Bob | Scaffolded the React app, `EPSG:26918` map, Recharts curves, accessibility controls, and 31 automated tests | [`submission/PROJECT-PAGE.md`](submission/PROJECT-PAGE.md) |

## Judging criteria

| Criterion | Where this project stands | Evidence |
| --------- | ------------------------- | -------- |
| Technical Execution | Live GitHub Pages deployment, fail-closed math verification, 31 automated tests, and strict bundle checks | [`tests/test_model.py`](tests/test_model.py), [`tests/app_data.test.mjs`](tests/app_data.test.mjs), [`tests/central_park_rain.test.mjs`](tests/central_park_rain.test.mjs) |
| Innovation | Preregistered hypotheses before looking at test data, self-verifying JSON vectors, and rule-governed IBM Bob guardrails | [`app/flood_model.json`](app/flood_model.json) |
| Challenge Fit & Real-World Impact | Addresses uneven urban flood risk across NYC boroughs using real NOAA and NYC 311 data (AI for Good) | [Live App](https://sh4wnbk.github.io/nyc-flood-risk/) |
| Feasibility & Implementation | 100% static 111 KB bundle on GitHub Pages — zero hosting cost, open public data, reproducible pipeline | [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) |

## What runs where

| Where | What | At visit time |
| ----- | ---- | ------------- |
| GitHub Pages | The React app, `flood_model.json`, and `nyc_map.json` | 100% static — no backend servers, API keys, or user tracking. The only outbound request is the optional, user-triggered fetch to `https://api.open-meteo.com`; sliders work offline without it. |
| Local / Offline | Python MLE fitting, `scripts/build_thumbnail.py`, and the 31-test verification suite | Run ahead of deployment |

## Limits and what's next

- **Single rain gauge:** Uses Central Park (`USW00094728`) daily totals; localized cloudbursts in outer boroughs can be missed.
- **Daily resolution:** Hourly rain intensity (inches/hour) is planned next to capture flash-flooding spikes.
- **Forecast vs. gauge input:** The optional live button fetches Open-Meteo daily forecast / recent totals as an input helper only. The locked model was trained on finalized NOAA gauge readings (`USW00094728`), so forecast-based inputs may differ from post-processed gauge values and should be treated as estimates.

## Run locally & test

```bash
npm install
npm run dev
```

```bash
python -m unittest discover -s tests -v
node --test tests/app_data.test.mjs
node --test tests/central_park_rain.test.mjs
node tools/check.mjs
```

---

### Data Sources
- [NOAA NCEI Daily Summaries — Central Park (USW00094728)](https://www.ncei.noaa.gov/cdo-web/datasets/GHCND/stations/GHCND:USW00094728/detail)
- [NYC Open Data 311 Service Requests (2010–2019)](https://data.cityofnewyork.us/d/76ig-c548)
- [NYC Open Data 311 Service Requests (2020–Present)](https://data.cityofnewyork.us/d/erm2-nwe9)
- [NYC DCP Borough Boundaries](https://data.cityofnewyork.us/d/gthc-hcne) (projected to `EPSG:26918`)
- [Open-Meteo](https://open-meteo.com/) (`api.open-meteo.com`, optional live input only)




