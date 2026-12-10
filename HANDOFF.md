# HANDOFF.md

## Current state
- **Project:** NYC 311 Street Flooding Surge Risk (IBM AI Builders Challenge + Stanford PAI final project).
- **Repo & branch:** `https://github.com/sh4wnbk/nyc-flood-risk.git` on `feat/nyc-flood-risk`.
- **Exists:** Verified data & modeling pipeline (`scripts/`), `app/flood_model.json` (19.6 KB), Task 1 React UI in `app/App.tsx` (passing `node tools/check.mjs`).
- **Interfaces:** Offline React app in `app/App.tsx` imports `./flood_model.json` and `katex` (using `output: 'mathml'`; do NOT import `katex/dist/katex.min.css`).
- **Decisions in force:** Primary model `2C_log_both` (comparison: `2C_linear`); locked test set (2024-01-01 to 2026-12-01) opened once and sealed; never let time constraints degrade quality; one task per fresh Bob chat; abort after 2 retries.
- **Bobcoin budget:** 0.677 spent / 50.00 total.
- **Open items:** Bob Task 2 (Locked Test Evaluation, calibration chart, model ladder, borough drift, notable 2024–2026 storms, plus 3 minor Task 1 visual fixes), then slides + 3-minute demo video (deadline: Fri Dec 11, 3:00 PM ET).
- **Next first action:** Run Bob Task 2 in a fresh chat to replace the Task 2 placeholder section in `app/App.tsx`.

## Last task
- **Date:** 2026-12-10
- **Completed:** Built Task 1 UI (header, model toggle, interactive rainfall sliders, 5-borough summary, SVG probability curves, KaTeX MathML equation, parameter table, before-looking guesses, startup verification gate). Passed `node tools/check.mjs` (0.677 Bobcoins).
- **Deviations:** Removed `katex/dist/katex.min.css` import (blocked by `check.mjs`) and switched `katex.render` to `output: 'mathml'`.
