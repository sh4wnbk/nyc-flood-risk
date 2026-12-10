# HANDOFF.md

## Current state
- **Project:** NYC 311 Street Flooding Surge Risk.
- **Repo & branch:** `https://github.com/sh4wnbk/nyc-flood-risk.git` on `feat/nyc-flood-risk`.
- **Exists:** Verified data & modeling pipeline (`scripts/`), `app/flood_model.json` (19.6 KB), finished 3-tab React UI (`app/App.tsx`, `app/App.css`) passing `node tools/check.mjs` (4 files, 50 KB code, 21 KB data).
- **Interfaces:** Offline React app imports `./flood_model.json`, `./App.css`, and `katex` (`output: 'mathml'`; no `katex/dist/katex.min.css`). Startup verification checks browser math against `ui_verification_vectors` and fails closed on >1e-4 drift.
- **Decisions in force:** Primary model `2C_log_both` (comparison: `2C_linear`); locked test set (2024-01-01 to 2026-12-01) opened once and sealed; one task per fresh Bob chat; abort after 2 retries.
- **Bobcoin budget:** 2.28 spent / 50.00 total.
- **Next first action:** Finalize `AI-NOTES.md` (and `README.md` if needed), then draft the presentation slides and 3-minute demo script.

## Last task
- **Date:** 2026-12-10
- **Completed:** Refactored UI into a modern 3-tab top-navigation layout (Flood Risk Planner, Real Storms & Trends, Model & Calibration Audit) with responsive 2-column grids and `app/App.css` (0.776 Bobcoins; 2.28 total). Patched `lockedTest` binding to follow `activeModelData` and rewrote sub-1× takeaway ratios into plain language. Verified visually across all three tabs and passed `node tools/check.mjs`.
- **Deviations:** None.
