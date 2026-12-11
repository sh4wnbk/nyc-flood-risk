# Video Script — NYC 311 Flood Surge Risk
## IBM AI Builders Challenge | Target: 2:50–3:15 | Hard cap: < 4:00

> **Speaker notes format:** `[ACTION]` = what you show on screen. Plain text = what you say.
> Word count ≈ 450 words → ~3:00 at a natural speaking pace (150 wpm).

---

### 0:00–0:30 — INTRO (30 s)

`[Show: live site at https://sh4wnbk.github.io/nyc-flood-risk/ — Tab 1, default sliders]`

> New York City gets hit by flash floods every year. But when it rains, your
> risk in Queens is not the same as your risk in Manhattan — it can be ten times
> higher. This project turns that difference into a number you can actually use.

`[Pause. Let the map sit for 1–2 seconds.]`

> My name is Shawn, and this is **NYC 311 Flood Surge Risk**: a calibrated,
> borough-level probability model built from nine years of real city data.

---

### 0:30–1:00 — PROBLEM (30 s)

`[Show: Tab 2 — the data/model overview card, borough summary table visible]`

> Every time it rains, NYC residents file hundreds of 311 street-flooding
> complaints. I asked: *can yesterday's and today's rainfall predict a "surge" —
> five or more flood reports in a single borough on a single day?*

> The answer, it turns out, depends heavily on where you live.

`[Hover over Queens row in borough summary — point to its 20.6 % test surge rate vs. Manhattan's 1.9 %]`

> Queens surges more than ten times as often as Manhattan, even under identical
> rainfall. That's the core insight the model captures.

---

### 1:00–1:45 — SOLUTION + IBM BOB (45 s)

`[Show: Tab 2 — formula card with the LaTeX equation visible]`

> The model is a logistic regression with a log-transformed rainfall feature —
> `ln(1 + rain)` — fit by exact Newton-Raphson MLE on 16,000 training rows.
> I preregistered two guesses before ever opening the test set, then opened it
> exactly once.

`[Show: Tab 2 — preregistered guesses section, both showing "Supported"]`

> Both guesses were confirmed on the held-out 2024–2026 data.

> IBM Bob — the AI assistant in my IDE — implemented the entire React app: the
> interactive SVG map, the sliders, the calibration charts, and the dark mode.
> Bob followed strict rules: it could only read the final JSON output of the
> Python model — never the raw data, never the locked test set.

`[Show: Tab 1 — briefly toggle Day/Night mode]`

> Every UI change was verified by running `node tools/check.mjs`, which enforces
> all course upload rules automatically.

---

### 1:45–2:45 — LIVE DEMO (60 s)

`[Show: Tab 1 — map with sliders at default 0.0" / 0.0"]`

> With zero rain, every borough is calm — Manhattan under 1%, Queens around 5%.

`[Drag rain_today slider to 1.0"]`

> One inch of rain today and Queens jumps to **69%**, Brooklyn to **54%**,
> while Manhattan barely moves to 8%. The borough offsets do real work.

`[Drag rain_today to 2.0", rain_yesterday to 0.5"]`

> Two inches today, half an inch yesterday — Brooklyn is at **97%**, Queens at
> **98%**. This matches the actual September 2023 and August 2026 storm events
> you can see under Tab 3.

`[Click Tab 3 — Notable storms panel. Point to Sept 29 2023 or Aug 3 2026 row]`

> These are real events from the locked test set. The model predicted high risk;
> the city filed hundreds of flood complaints.

`[Click Tab 4 — calibration chart for the primary model]`

> The calibration chart shows the model is slightly underconfident — predicted
> probabilities are a few points below observed rates — but no bin is badly off.
> Average gap: 0.029 on the locked test set.

---

### 2:45–3:15 — IMPACT & NEXT STEPS (30 s)

`[Return to Tab 1 — map view]`

> The core value here is *specificity*. A city-wide "flood watch" tells you
> nothing about your borough. This model gives Queens residents a 69% warning
> and Manhattan residents an 8% warning on the same rainy morning.

> Next steps: add hyperlocal rain gauge data for each borough, incorporate
> soil-saturation features for multi-day storm sequences, and deploy real-time
> NOAA API updates — once the course's no-network rule no longer applies.

> The full pipeline — data, model, tests, and UI — is open on GitHub.
> Thank you.

`[Hold on map for 3 seconds. Fade out.]`

---

## Timing Checklist

| Segment | Target | Notes |
|---|---|---|
| Intro | 0:00–0:30 | 2 sentences max before saying your name |
| Problem | 0:30–1:00 | End on the Queens vs Manhattan stat |
| Solution + Bob | 1:00–1:45 | Show formula + both guesses "Supported" |
| Live Demo | 1:45–2:45 | 3 slider moves, Tab 3 storm, Tab 4 calibration |
| Impact | 2:45–3:15 | End with "open on GitHub" and hold on map |

**Total target: ~3:05.** Record a practice run and trim the demo if you go over 3:15.
