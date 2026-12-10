# HANDOFF.md

## Current state
- **Project:** NYC 311 Street Flooding Surge Risk.
- **Repo & branch:** `https://github.com/sh4wnbk/nyc-flood-risk.git` on `feat/nyc-flood-risk`.
- **Exists:** Verified data & modeling pipeline (`scripts/`), `app/flood_model.json` (19.6 KB), full Task 1 + Task 2 React UI in `app/App.tsx` (passing `node tools/check.mjs`).
- **Interfaces:** Offline React app in `app/App.tsx` (and optional `app/App.css`) imports `./flood_model.json` and `katex` (`output: 'mathml'`; never import `katex/dist/katex.min.css`).
- **Decisions in force:** Primary model `2C_log_both` (comparison: `2C_linear`); locked test set (2024-01-01 to 2026-12-01) opened once and sealed; never let time constraints degrade quality; one task per fresh Bob chat; abort after 2 retries.
- **Bobcoin budget:** 1.51 spent / 50.00 total.
- **Next first action:** Run Bob Task 3 in a fresh chat to refactor the UI into a modern, policymaker-friendly 3-tab top-navigation layout while preserving 100% of the data, math, and audit rigor.

## Last task
- **Date:** 2026-12-10
- **Completed:** Finished Task 2 (headline metrics, drift callout, SVG reliability diagram + bin table, 5-model ladder, borough shift table, 8-storm audit explorer, plus Task 1 SVG/casing/percent fixes). Passed `node tools/check.mjs` (0.829 Bobcoins; 1.51 total).
- **Deviations:** None.
