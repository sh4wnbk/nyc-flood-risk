# Low-Token Hackathon Rules

- Follow root `AGENTS.md` at all times. Never edit or delete it.
- Keep Python scripts (`scripts/`), raw data (`data_raw/`), and archives (`docs/history/`) outside `app/`. Only React code, CSS, images, and cleaned `.json` files belong in `app/`.
- One source of truth: render metrics, model parameters, and citations directly from local JSON—never hardcode numbers in `app/App.tsx`.
- Never inspect or print locked test set data until I say "open the locked test set."
- Read only the files and next action named in my prompt. Do not scan `docs/history/` or full logs.
- Stop after 2 failed retries on any error. Report the blocker in 3 lines instead of looping.
- Run `node tools/check.mjs` after every edit in `app/` and fix all errors before finishing.
- End each task with a 2-line summary (`Bob did: ...` / `Next: ...`) so I can update `AI-NOTES.md` and `HANDOFF.md`.
