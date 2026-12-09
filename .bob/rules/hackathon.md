# Hackathon + Course Workspace Rules

Follow the root `AGENTS.md` at all times. Never overwrite or delete `AGENTS.md`.

## Folder discipline
- Keep all data-prep scripts (Python) and raw downloads outside `app/` (for example, in `scripts/` and `data_raw/`).
- Put only the final React code, CSS, images, and cleaned `.json` files inside `app/`.
- Never add npm packages to `package.json`.

## Locked test set rule
- Do not inspect, tune on, or print results from the locked test set until I explicitly say "open the locked test set."
- Keep training and locked test splits separate in `scripts/`.

## Evidence logging (for IBM Bob submission & Stanford AI policy)
- After every completed task, append a dated bullet to `AI-NOTES.md` with two lines:
  - **What IBM Bob did:** files changed, logic written, or bugs fixed.
  - **What I decided:** choices, parameters, or approvals I gave.
- Whenever you add or transform a dataset, update `SOURCES.md` (name, URL, license) and make sure the source line also appears in `app/App.tsx`.

## Verification before finishing any step
- Run `node tools/check.mjs` after every edit inside `app/` and fix all errors before reporting done.
- Use course vocabulary only: "model," "parameter" (never "knob"), "score" (log10 likelihood), "locked test set," and "calibrated / overconfident / underconfident" with "average gap."
- When we hit a clean milestone (working chart, passing check, final test results), remind me to take a screenshot for the hackathon slide deck.