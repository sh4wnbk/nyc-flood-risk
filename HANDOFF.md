# HANDOFF.md

## Current state
- **Project:** NYC 311 Street Flooding Surge Risk.
- **Repo & branch:** `https://github.com/sh4wnbk/nyc-flood-risk.git` on `feat/nyc-flood-risk`.
- **Exists:** Verified data & modeling pipeline (`scripts/`), `app/flood_model.json` (19.6 KB), `app/nyc_map.json` (11.5 KB, EPSG:26918 DCP borough boundaries + Central Park NOAA station), 3-tab React UI (`app/App.tsx`, `app/App.css`) passing `node tools/check.mjs`.
- **Interfaces:** Offline React app imports `./flood_model.json`, `./nyc_map.json`, `./App.css`, and `katex` (`output: 'mathml'`; no `katex/dist/katex.min.css`). Startup check verifies browser math against `ui_verification_vectors` and fails closed on >1e-4 drift.
- **Decisions in force:** Primary model `2C_log_both` (comparison: `2C_linear`); locked test set (2024-01-01 to 2026-12-01) opened once and sealed; one task per fresh Bob chat; abort after 2 retries.
- **Bobcoin budget:** 4.09 spent / 50.00 total.
- **Next first action:** Generate the 16:9 thumbnail (`thumbnail/`) and complete the submission writeup/demo prep.

## Last task
- **Date:** 2026-12-10
- **Completed:** Completed Task 4 (Day/Night/System theme, 4-step text sizing + High Contrast, numbered `1. Predict → 2. Observe → 3. Audit` tabs, interactive NYC orientation map, and Tab 2 bar charts; 4.09 Bobcoins total) plus 0-Bobcoin UI polish: removed Manhattan leader line and click bounding box, enlarged map with bottom-pinned legend, turned tabs into equal 3-step cards aligned with the header/grid, fixed Night mode contrast on callout/guess cards, redesigned the footer into a 2-column layout, and styled Live Surge Brief as a risk-striped verdict readout.
- **Deviations:** None.
