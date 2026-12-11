# NYC 311 Street Flooding Surge Risk

![NYC 311 Street Flooding Surge Risk — Predict Tab](docs/screenshots/banner_predict.png)

NYC 311 Street Flooding Surge Risk estimates the daily probability of **5 or more 311 street-flooding reports** in each NYC borough from today's and yesterday's rainfall at Central Park.

**Calibrated borough risk. Not a flat rainfall guess.**

**[Open the live app](https://sh4wnbk.github.io/nyc-flood-risk/)**

**[Watch the video](#)** · **[See the slides](#)** *(update links once uploaded)*

| 2. Observe (Real Storms & Trends) | 3. Audit (Model & Calibration) | Automated Verification (IBM Bob) |
| :-------------------------------: | :----------------------------: | :------------------------------: |
| ![Tab 2: Notable storms and preregistered guesses](docs/screenshots/tab2_observe.png) | ![Tab 3: Calibration bins and model comparison](docs/screenshots/tab3_audit.png) | ![All 16 automated tests and check.mjs passing](docs/screenshots/tests_green.png) |

## AI for Good & Responsible AI

- **Challenge Tracks:** Disaster Preparedness & Response · Sustainability & Environment
- **Practical ML (Not an Add-On):** Uses a calibrated logistic regression model (`2C_log_both`) trained on 9 years of NOAA rainfall and NYC 311 data—zero hallucinations, exact probabilities, built inside a rule-governed IBM Bob workspace.
- **Privacy:** Runs 100% client-side with zero tracking, logins, or backend servers.
- **Fairness:** Exposes uneven borough-level flood risk rather than a single citywide average.
- **Transparency:** Open weights (`app/flood_model.json`), preregistered hypotheses, a locked 2024–2026 test set, and a fail-closed math self-check on every load.
- **Accessibility:** Day/Night/System themes, High Contrast mode, 4-step text scaling, and keyboard/ARIA support.

## Who it's for

NYC residents, community groups, and local planners are the users: people who need to know how unevenly a rainstorm hits the five boroughs before water pools on the street. At `1.0"` of rain today (`0.0"` yesterday), Queens carries a **69.1%** surge probability while Manhattan sits at **7.6%**.

This repo is a working client-side proof of concept built on public historical records. It is not connected to a live municipal alerting feed yet.

## How it works

```mermaid
flowchart LR
  noaa["NOAA Central Park<br/>Daily Rainfall"] --> mle["Python MLE Pipeline<br/>Model 2C_log_both"]
  nyc311["NYC Open Data 311<br/>Street Flooding"] --> mle
  dcp["NYC DCP Boundaries<br/>EPSG:26918"] --> map["app/nyc_map.json"]
  mle --> model["app/flood_model.json<br/>+ verification vectors"]
  model --> check["Fail-closed UI self-check<br/>tolerance < 1e-4"]
  map --> app["React App<br/>built with IBM Bob"]
  check --> app
  app --> pages["GitHub Pages<br/>107 KB static bundle"]
```

- **Rainfall & flood records:** Trained on 2015–2023 NOAA Central Park daily rainfall (`USW00094728`) and NYC 311 street-flooding requests, then evaluated once on a locked 2024–2026 test set.
- **Model (`2C_log_both`):** Logistic regression using `ln(1 + rain)` for today's and yesterday's rainfall plus borough-specific offsets. On the locked 2024–2026 test set: mean log10 score **-0.09146**, Brier score **0.06027**, average calibration gap **0.02889**.
- **IBM Bob:** Built inside a rule-governed workspace (`AGENTS.md` + `.bob/rules/hackathon.md`) to scaffold the React interface, `EPSG:26918` borough map, Recharts curves, and 16 automated tests.
- **Static delivery:** Everything runs in the browser on GitHub Pages with zero backend servers or API keys.

## What is verified

- **Fail-closed startup check:** Every time the app loads, it recomputes its live sigmoid math against `ui_verification_vectors` in `app/flood_model.json` and fails closed if any value drifts by `> 1e-4`.
- **Python model tests (`tests/test_model.py`):** **7/7 passing** — verifies JSON integrity, exact `ln(1 + rain)` sigmoid math (`< 1e-5`), strict monotonicity across all five boroughs, and borough risk ordering (`Queens > Brooklyn > Staten Island > Bronx > Manhattan`).
- **Node data & asset tests (`tests/app_data.test.mjs`):** **9/9 passing** — verifies all five boroughs exist in both JSON files, non-empty SVG paths, valid Central Park station coordinates, and the 1280×720 thumbnail.
- **Bundle & compliance gate (`tools/check.mjs`):** Passing at **4 files, 75 KB code, 32 KB data**.

## Built with IBM

| Part | What it does here | Evidence |
| ---- | ----------------- | -------- |
| IBM Bob | Scaffolded the React app, `EPSG:26918` map, Recharts curves, accessibility controls, and 16 automated tests | [`submission/PROJECT-PAGE.md`](submission/PROJECT-PAGE.md) |

## Judging criteria

| Criterion | Where this project stands | Evidence |
| --------- | ------------------------- | -------- |
| Technical Execution | Live GitHub Pages deployment, fail-closed math verification, 16 automated tests, and strict bundle checks | [`tests/test_model.py`](tests/test_model.py), [`tests/app_data.test.mjs`](tests/app_data.test.mjs) |
| Innovation | Preregistered hypotheses before looking at test data, self-verifying JSON vectors, and rule-governed IBM Bob guardrails | [`app/flood_model.json`](app/flood_model.json) |
| Challenge Fit & Real-World Impact | Addresses uneven urban flood risk across NYC boroughs using real NOAA and NYC 311 data (AI for Good) | [Live App](https://sh4wnbk.github.io/nyc-flood-risk/) |
| Feasibility & Implementation | 100% client-side 107 KB bundle on GitHub Pages — zero hosting cost, open public data, reproducible pipeline | [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) |

## What runs where

| Where | What | At visit time |
| ----- | ---- | ------------- |
| GitHub Pages | The React app, `flood_model.json`, and `nyc_map.json` | Serves static files only; calls no external API |
| Local / Offline | Python MLE fitting, `scripts/build_thumbnail.py`, and the 16-test verification suite | Run ahead of deployment |

## Limits and what's next

- **Single rain gauge:** Uses Central Park (`USW00094728`) daily totals; localized cloudbursts in outer boroughs can be missed.
- **Daily resolution:** Hourly rain intensity (inches/hour) is planned next to capture flash-flooding spikes.
- **Historical inputs:** Nothing is live yet; connecting to National Weather Service (NWS) forecast feeds and local elevation/drainage layers is the next step.

## Run locally & test

```bash
npm install
npm run dev
```

```bash
python -m unittest discover -s tests -v
node --test tests/app_data.test.mjs
node tools/check.mjs
```

---

Data sources: NOAA NCEI Daily Summaries — Central Park (`USW00094728`), NYC Open Data 311 Service Requests (`76ig-c548`, `erm2-nwe9`), and NYC Department of City Planning Borough Boundaries (`gthc-hcne`, projected to `EPSG:26918`).



