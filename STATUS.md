# Status

Updated Dec 24, 5:15pm PT. About 45 hours to the GenHacks deadline (Dec 26, 2pm PT), with roughly 15 hours of build time.

**Works:** nothing yet. Specification only.
**Next:** kill tests, on the Windows laptop.
**Known bugs:** none, no code.

## Kill tests

| Test | Pass | Result |
|---|---|---|
| 1a. On/off-task accuracy, 20 screenshots | 85% (17 of 20) | Not run |
| 1b. Progress or no progress, 6 before/after pairs | 5 of 6 | Not run |
| 1c. Time per frame, warm | 20s or less | Not run |
| 2. `uiohook-napi` and `get-windows` in a packaged build | Both work | Not run |
| 3. Face and head direction, 10 each of read, look away, leave | 80% | Not run |

**Test 1.** Images go in `kill-tests/images/`, which is gitignored. The agent makes these itself: open sample documents, code, and public web pages in separate windows and capture only those windows. Do not capture the user's own windows without asking. Mix writing, code, slides or spreadsheets, research, and distractions, plus a tutorial that is relevant to its task. Label them before running the model. Run both models; report cold and warm times separately, and median and worst. Check whether Ollama is using the GPU with `ollama ps`. These are staged screens, so also check the results against the real 15-minute session in phase 2. This is a small sample, so report counts, not only percentages.

**If a test fails**
- Slow: try the 4b model, then classify only on change. At 60s or more per frame, use the slow-model plan in ARCHITECTURE.md.
- 1a fails on both models: stop and decide with the user. The core claim doesn't hold locally.
- 1b fails: drop AI progress claims. Stuck uses unchanged-screen detection only.
- 2 fails: idle time and in-app signals; find another way to read the active window.
- 3 fails: presence only, and drop paper mode.

## Plan

| Phase | Hours | Done when |
|---|---|---|
| 1. Kill tests | 1.5 | Numbers are in the table above |
| 2. Capture, classification, timeline | 3 | A real 15-minute session gives a sensible timeline |
| 3. Contract, scores, alerts, webcam | 2.5 | Off-track and stuck each fire correctly in a live test |
| 4. Receipt and paste check | 2 | A false criterion comes back unverified |
| 5. Off mode, BYOK, privacy screen | 2 | Off mode runs a full session with Ollama closed |
| 6. Web replay, HUD, packaging | 2.5 | The installer works and the replay opens in incognito |
| 7. Video and submission | 1.5 | Submitted, links checked in incognito |

**Cut line:** if phase 4 isn't done by Dec 25, 10pm PT, start dropping features in the order in PRODUCT.md. Feature freeze Dec 26, 9am PT.

## Submittable means
A real session goes from contract to receipt on the laptop, Off mode works, the replay is live, the video is 3 minutes or less, and every claim in the submission has been tested.
