# 60-Second Video Script (143 spoken words)

| Seconds | Part | On screen | Spoken script |
| --- | --- | --- | --- |
| 0 to 15 | Why it's interesting (35 words) | **Tab 1 — Flood Risk Planner** at `1.0"` today, `0.0"` yesterday showing the 5 borough cards. | When an inch of rain hits New York City, why does Queens flood while Manhattan stays mostly dry? I'm Shawn Blackman, and I built a tool to predict borough-level street flooding surges from daily rainfall. |
| 15 to 40 | The probability highlight (62 words) | Drag the rainfall slider, hover the **5-borough probability curve**, then briefly toggle **Compare with linear model**. | I defined a surge as five or more 311 street-flooding calls in one borough on one day, then fit a logistic regression model using Central Park rain today, rain yesterday for wet ground, and a borough offset. Taking the log of rainfall beat a linear model because flood risk jumps fast on the first inch and levels off smoothly on extreme storms. |
| 40 to 60 | Results (46 words) | Switch to **Tab 2 — Real Storms & Trends** (Borough Shift + Guesses), then end on **Tab 3 — Reliability Diagram** (`Locked Test`). | Trained on 2015 through 2023 and opened once on a locked 2024 to 2026 test set, the model confirmed both before-looking guesses. At one inch of rain, Queens hits 69% risk versus Manhattan's 8%—and the test set revealed outer-borough surges rising from 7.3% to 9.3% citywide. |

## Recording notes
- Keep total length at 60 seconds or under (MP4, WebM, or MOV, under 250 MB).
- Camera can stay off; add captions if possible.
