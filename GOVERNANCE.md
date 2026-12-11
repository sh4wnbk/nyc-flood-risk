# Governance & Guardrails

This document defines the technical boundaries, verification gates, and agentic development rules for **NYC 311 Street Flooding Surge Risk**.

## 1. Model Integrity & Fail-Closed Math
- **Frozen Weights:** The `2C_log_both` logistic regression model is trained on 2015–2023 NOAA Central Park rainfall and NYC 311 street-flooding records, then frozen in `app/flood_model.json`. No runtime retraining or LLM-generated estimates occur.
- **Locked Evaluation:** Model performance (2.89% average calibration gap, 0.06027 Brier score, -0.09146 mean log10 score) was evaluated once on a locked 2024–2026 test set and sealed.
- **Fail-Closed Self-Check:** On every page load, the app recomputes its live sigmoid math against `ui_verification_vectors` in `app/flood_model.json`. If any value drifts by more than `1e-4`, the UI fails closed rather than displaying unverified numbers.

## 2. Network & Privacy Boundaries
- **Zero Backend / Zero Tracking:** The app runs 100% client-side as a static bundle on GitHub Pages with no backend servers, no API keys, and no analytics or user tracking.
- **Strict Fetch Allowlist:** `node tools/check.mjs` enforces `ALLOWED_FETCH_ORIGINS`, permitting outbound requests only to `https://api.open-meteo.com`.
- **Input Helper Only:** The optional live Central Park weather button only populates the rainfall sliders. It never modifies the frozen model, and all sliders and presets work offline.

## 3. Automated Verification
Every build is verified against **31 automated tests** plus a bundle compliance check:
- **Python (`7/7 unittest`):** Validates model math, parameters, and serialization.
- **Node (`24/24 tests`):** 9 data/asset integrity tests and 15 mocked weather tests (zero live network calls).
- **Bundle Check (`node tools/check.mjs`):** Verifies the fetch allowlist and static bundle footprint (4 files: 79 KB code, 32 KB data — 111 KB total).

## 4. IBM Bob Development Scope
IBM Bob was used inside a rule-governed workspace to scaffold and test the application under strict constraints:
- **Scaffolded by Bob:** React interface, EPSG:26918 NYC borough map, Recharts probability curves, optional Open-Meteo weather helper, accessibility controls (Day/Night/System themes, High Contrast, 4-step text scaling), and all 31 automated tests.
- **Locked / Off-Limits:** Historical training data, frozen model coefficients in `app/flood_model.json`, and the sealed 2024–2026 test set.
- **Enforcement Rules:** Governed by [`AGENTS.md`](./AGENTS.md) and [`.bob/rules/hackathon.md`](./.bob/rules/hackathon.md).
