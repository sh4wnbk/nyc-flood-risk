# HANDOFF.md

## Current state
- **Project:** NYC 311 Street Flooding Surge Risk (IBM AI Builders Challenge + Stanford PAI final project).
- **Repo & branch:** `https://github.com/sh4wnbk/nyc-flood-risk.git` on `feat/nyc-flood-risk`.
- **Exists:** Verified data & modeling pipeline (`scripts/fetch_and_split.py`, `scripts/fit_and_validate.py`, `scripts/evaluate_and_export.py`), single source of truth `app/flood_model.json` (19.6 KB), starter React app in `app/`.
- **Interfaces:** Offline React app in `app/App.tsx` imports `./flood_model.json` only. No network calls or extra npm packages.
- **Decisions in force:** Primary model `2C_log_both` (comparison: `2C_linear`); locked test set (2024-01-01 to 2026-12-01) opened once and sealed; never let time constraints degrade quality; one task per fresh Bob chat; abort after 2 retries.
- **Bobcoin budget:** 0 spent / ~50 total (Caps: 15 Task 1 core UI, 15 Task 2 calibration/evaluation, 10 polish/a11y, 10 reserve).
- **Open items:** Build React UI in two focused Bob tasks, then create slides and 3-minute demo video (deadline: Fri Dec 11, 3:00 PM ET).
- **Next first action:** Run Bob Task 1 (Core interactive risk explorer, probability curves, KaTeX formula, and before-looking guess check).

## Last task
- **Date:** 2026-12-10
- **Completed:** Pulled NOAA Central Park rainfall + 38,905 NYC 311 flood records (both archives, both descriptors), validated 6 specs chronologically on 2015–2023 via exact Newton-Raphson MLE, selected `2C_log_both`, opened locked 2024–2026 test set once (`-487.47` log10 score, `2.89%` avg gap, both preregistered guesses supported), and exported `app/flood_model.json`.
- **Deviations:** Replaced SciPy BFGS/trust-ncg with exact Newton-Raphson on mean NLL to eliminate floating-point line-search errors.
