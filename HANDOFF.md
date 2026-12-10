# HANDOFF.md

## Current state
- **Project:** NYC Street Flooding Risk (IBM AI Builders Challenge — AI for Good; Stanford PAI final project).
- **Repo & branch:** `https://github.com/sh4wnbk/nyc-flood-risk.git` on `feat/nyc-flood-risk`.
- **Exists:** Starter bundle verified (`npm install`, `node tools/check.mjs` passing), Python env `.nyc-flood-env` active (`pandas`, `numpy`, `requests`, `scikit-learn`), `.bob/rules/hackathon.md`, `docs/history/`.
- **Interfaces:** Offline React app in `app/App.tsx` reading a single local JSON (`app/flood_model.json`, not yet generated). No network calls or extra npm packages.
- **Decisions in force:** Deterministic logistic regression in Python; Bob builds UI/charts only; one task per fresh Bob chat; abort after 2 retries.
- **Bobcoin budget:** 0 spent / ~50 total (Caps: 15 core UI, 15 calibration + KaTeX, 10 check/a11y, 10 reserve).
- **Open items:** Lock 4 model choices (threshold, parameters, locked test set, before-looking guess) and run Python data-prep script.
- **Next first action:** Lock the 4 choices and pull NOAA Central Park + NYC 311 Street Flooding data in Python.

## Last task
- **Date:** 2026-12-09
- **Completed:** Initialized Git repo, pushed `main` and `feat/nyc-flood-risk` to GitHub, created `.nyc-flood-env`, set up `docs/history/`, added 2-retry cap to `.bob/rules/hackathon.md`, and switched `HANDOFF.md` to Current state + Last task format.
- **Deviations:** None.
