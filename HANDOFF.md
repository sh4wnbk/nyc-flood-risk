# HANDOFF.md

## Current state
- **Project:** NYC 311 Street Flooding Surge Risk.
- **Repo & branch:** `https://github.com/sh4wnbk/nyc-flood-risk.git` on `feat/nyc-flood-risk`.
- **Exists:** Verified data & modeling pipeline (`scripts/`), `app/flood_model.json` (19.6 KB), `app/nyc_map.json` (11.5 KB, EPSG:26918 DCP borough boundaries + Central Park NOAA station), 3-tab React UI (`app/App.tsx`, `app/App.css`) passing `node tools/check.mjs`.
- **Interfaces:** Offline React app imports `./flood_model.json`, `./nyc_map.json`, `./App.css`, and `katex` (`output: 'mathml'`; no `katex/dist/katex.min.css`). Startup check verifies browser math against `ui_verification_vectors` and fails closed on >1e-4 drift. Optional "Use Today's Central Park Rain" button fetches from `https://api.open-meteo.com` only (allowlisted in `tools/check.mjs` via `ALLOWED_FETCH_ORIGINS`).
- **Decisions in force:** Primary model `2C_log_both` (comparison: `2C_linear`); locked test set (2024-01-01 to 2026-12-01) opened once and sealed; one task per fresh Bob chat; abort after 2 retries.
- **Bobcoin budget:** 4.09 spent / 50.00 total.
- **Tests:** 31 automated (7 Python `test_model.py` + 9 Node `app_data.test.mjs` + 15 Node `central_park_rain.test.mjs`). All green. `tools/check.mjs` passes at 4 files, 79 KB code, 32 KB data (111 KB total).
- **Next first action:** Final submission writeup review and demo prep.

## Last task
- **Date:** 2026-12-11
- **Completed:** Added optional Open-Meteo "Use Today's Central Park Rain" button to Predict tab; refactored `tools/check.mjs` with `ALLOWED_FETCH_ORIGINS` allowlist; added 15 mocked unit tests in `tests/central_park_rain.test.mjs` (31 total); updated `docs/screenshots/banner_predict.png` and `docs/screenshots/tests_green.png`; synced `README.md`, `submission/PROJECT-PAGE.md`, `AI-NOTES.md`, and `HANDOFF.md` to reflect 31 tests and 111 KB bundle.
- **Deviations:** None. `app/flood_model.json` and all test data untouched.
