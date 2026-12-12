# AI Notes

## How AI tools were used
- **Gemini:** System design, data-fetching, exact Newton-Raphson MLE, and EPSG:26918 map builder Python scripts (`scripts/`), code review, visual QA, and targeted patches.
- **IBM Bob IDE:** React UI implementation across scoped tasks in fresh chats (`app/App.tsx`, `app/App.css`), consuming precomputed local JSON artifacts (`app/flood_model.json`, `app/nyc_map.json`). Total Bob spend: **4.09 / 50.00 Bobcoins**.

## Session log — 2026-12-11

### Bob did
- **Open-Meteo Central Park weather button:** Added optional "Use Today's Central Park Rain" button to the Predict tab (`app/App.tsx`). Fetches yesterday's total + today's daily forecast from `https://api.open-meteo.com` and pre-fills the sliders. Never retrains `app/flood_model.json` or accesses the sealed 2024–2026 test set. Manual sliders remain fully offline.
- **`tools/check.mjs` `ALLOWED_FETCH_ORIGINS` allowlist:** Refactored the fetch-URL check in `tools/check.mjs` to enforce an explicit `ALLOWED_FETCH_ORIGINS` set (only `https://api.open-meteo.com`), so any future fetch to an unapproved origin fails the gate immediately.
- **15 new mocked unit tests (`tests/central_park_rain.test.mjs`):** Covers JSON parsing, rain-value clamping (0–4"), and fetch error handling (HTTP errors, network errors, missing/malformed JSON fields). Zero live network calls; all 15 pass green.
- **Updated screenshots:** Regenerated `docs/screenshots/banner_predict.png` (shows new live-weather button on Predict tab) and `docs/screenshots/tests_green.png` (shows all 31 tests passing).
- **Synced all docs:** Updated `README.md`, `submission/PROJECT-PAGE.md`, `AI-NOTES.md`, and `HANDOFF.md` to reflect 31 automated tests (7 Python + 9 app_data + 15 central_park_rain), 111 KB bundle (79 KB code + 32 KB data), and Open-Meteo as optional data source.

### Student decided
- To add the live weather button as a convenience input (not part of the model pipeline).
- To keep manual sliders as the primary offline-ready interface.

## Human decisions and guardrails
- **Preregistered before looking at data:** Locked the target definition (5+ NYC 311 street-flooding reports per borough per day), feature family (`2C`), cutoff date (`2026-12-01`), train/test split (`2015–2023` train vs. `2024–2026` locked test), and two before-looking guesses before running models.
- **Strict separation of math and UI:** All statistical modeling and map projection stayed in Python. `.bobignore` blocked IBM Bob from reading raw data or the locked test set, and every number and polygon in the React app comes from `app/flood_model.json` and `app/nyc_map.json`.
- **Fail-closed verification ("nothing approves its own work"):**
  - Python scripts assert zero missing rainfall days, zero train/test date leakage, exact MLE gradient convergence (`< 1e-9`), and exact match (`atol=1e-5`) between JSON-reconstructed probabilities and Python predictions.
  - The React app verifies its live sigmoid math against `ui_verification_vectors` from `app/flood_model.json` on startup and raises an error banner if any value drifts by `> 1e-4`.
  - Every UI change was verified with `node tools/check.mjs` and inspected manually in the browser across Day, Night, and High Contrast modes.

## Issues caught and fixed during verification
1. **Optimizer precision errors:** SciPy `BFGS` and `trust-ncg` hit floating-point line-search failures on summed negative log-likelihood; replaced with an exact Newton-Raphson solver on mean NLL.
2. **Bad extrapolation on extreme rain:** Testing a quadratic term (`2C_quad`) on 2019–2023 validation showed risk curving downward above ~4.36 inches of rain; rejected in favor of `2C_log_both` ($\ln(1+\text{rain})$).
3. **KaTeX CSS and duplicate math:** Bob imported `katex/dist/katex.min.css` (blocked by `tools/check.mjs`), and removing the stylesheet caused KaTeX to render duplicate HTML + MathML equations; patched to `output: 'mathml'`.
4. **UI polish & metric sync bugs:** Visual inspection caught clipped SVG axis labels, `"Staten island"` casing, raw decimal gap formatting, awkward sub-1× ratio text on Tab 1, Tab 3 headline cards staying pinned to the primary model when switching to the linear comparison model, Night mode contrast on callout/guess cards, an unnecessary Manhattan leader line, click bounding boxes on SVG boroughs, and Live Surge Brief needing stronger verdict hierarchy. All were patched and re-verified visually and with `node tools/check.mjs`.
5. **Open-Meteo fetch allowlist:** `tools/check.mjs` previously flagged any `fetch(` call as a violation; refactored to `ALLOWED_FETCH_ORIGINS` so the Open-Meteo button passes the gate while any other fetch origin still fails.

## Session log — 2026-12-12

### Bob did
- **Data Sources link update:** Replaced raw API/JSON endpoint URLs with human-readable dataset pages in all four locations:
  - `app/flood_model.json` — updated `sources[*].url` for NOAA NCEI, 311 archive, and 311 current.
  - `app/App.tsx` — updated hardcoded borough boundaries href in the footer.
  - `README.md` — rewrote plain-text citation as Markdown links pointing to dataset pages.
  - `SOURCES.md` — added "Dataset page:" links as the primary citation and kept the raw API endpoint labelled explicitly as "(API endpoint, used for download)" for reproducibility.
  - Verified with `node tools/check.mjs` (pass: 4 files, 79 KB code, 32 KB data) and all 24/24 Node tests pass. `app/flood_model.json` model math untouched.

### Student decided
- To keep both the human-readable page URL and the raw API endpoint in `SOURCES.md` so the data download is reproducible.
