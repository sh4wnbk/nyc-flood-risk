# HANDOFF.md

## Current state
- **Project:** NYC 311 Street Flooding Surge Risk.
- **Repo & branch:** `https://github.com/sh4wnbk/nyc-flood-risk.git` on `feat/nyc-flood-risk`.
- **Exists:** Verified data & modeling pipeline (`scripts/`), `app/flood_model.json` (19.6 KB), `app/nyc_map.json` (11.5 KB, EPSG:26918 DCP borough boundaries + Central Park NOAA station), 3-tab React UI (`app/App.tsx`, `app/App.css`).
- **Interfaces:** Offline React app imports `./flood_model.json`, `./nyc_map.json`, `./App.css`, and `katex` (`output: 'mathml'`; no `katex/dist/katex.min.css`). Startup check verifies browser math against `ui_verification_vectors` and fails closed on >1e-4 drift.
- **Decisions in force:** Primary model `2C_log_both` (comparison: `2C_linear`); locked test set (2024-01-01 to 2026-12-01) opened once and sealed; one task per fresh Bob chat; abort after 2 retries.
- **Bobcoin budget:** 2.28 spent / 50.00 total.
- **Next first action:** Run Bob Task 4 in a fresh chat to add Day/Night/System theme, 4-step text sizing + High Contrast, numbered Predict→Observe→Audit navigation, the interactive NYC orientation map on Tab 1, and the two plain-language bar charts on Tab 2.

## Last task
- **Date:** 2026-12-10
- **Completed:** Built `scripts/build_nyc_map.py` and generated `app/nyc_map.json` (11.5 KB, 857 vertices, EPSG:26918) from official NYC DCP borough boundaries (`gthc-hcne`), updated `SOURCES.md`, and removed starter `app/flips.json`.
- **Deviations:** Cached GeoJSON locally at `data_raw/nyc_boroughs.geojson` via PowerShell TLS due to Windows `uv` Python cert store.
