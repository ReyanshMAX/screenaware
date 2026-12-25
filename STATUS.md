# Status

Updated Dec 24, 7:45pm PT. About 42 hours to the GenHacks deadline (Dec 26, 2pm PT).

**Installer:** [v0.1.1](https://github.com/ReyanshMAX/screenaware/releases/tag/v0.1.1), public, unsigned.

| Phase | State |
|---|---|
| 1. Kill tests | Done |
| 2. Capture, classification, timeline | Works on staged screenshots. **The real 15-minute session has not happened** |
| 3. Contract, scores, alerts, webcam | On staged screenshots with local AI, drift fired 87s after the switch and stuck after about 4 minutes of no movement. Webcam trial passed, but not yet used in a full session |
| 4. Receipt and paste check | Done. A false criterion came back unverified |
| 5. Off mode, BYOK, privacy screen | Off mode ran a full session and starts no Ollama. BYOK tested against a mock provider only |
| 6. Web replay, HUD, packaging | Installer done. Plain replay page builds locally with a new recording but is **not hosted**: the Vercel connector was refused (403) and the CLI is logged out, so the user has to import the repo. The user will restyle it later |
| 7. Video and submission | Draft copy in docs/SUBMISSION.md |

**Needs the user:** importing the repo on Vercel, one real 15-minute session, the video, the submission.

**Paste check, 4b, final design.** False criteria that wrongly passed: 1 of 7 and 2 of 6 on the cases used while tuning, 0 of 6 on new cases written before the final design ran. True criteria missed: 0 of 16. It takes about 5 to 7s per criterion. The receipt shows every quote because some weak ones will get through.

**Known limits**
- After opening a new window, the state is unknown for about 35 to 40s while the model reads it. Those seconds are labelled afterwards.
- SmartScreen has not been tested. The installer is unsigned.

## Kill tests

| Test | Pass | Result |
|---|---|---|
| 1a. On/off-task accuracy, 20 screenshots | 85% (17 of 20) | **Pass on 4b: 20 of 20** (10 on, 10 off, none unclear). 8b stopped early at 10 of 10, on-task images only, so no 8b result |
| 1b. Progress or no progress, 6 before/after pairs | 5 of 6 | **Fail on 4b: 3 of 6.** It claimed progress every time. 8b not run |
| 1c. Time per frame, warm | 20s or less | **Fail.** 4b on the iGPU: median 30.8s, worst 34.0s, cold 45.9s. 8b: median about 60s, worst 76s, cold 93.5s |
| 2. `uiohook-napi` and `get-windows` in a packaged build | Both work | **Pass.** 5 of 5 synthetic keys counted, active window and pixel crop correct at 150% scaling, `node:sqlite` works |
| 3. Face and head direction, 10 each of read, look away, leave | 80% | **Pass: 28 of 30.** Read 10 of 10, look away 8 of 10, leave 10 of 10. Both misses were heads turned so far that no face was found |

Measured Dec 24 on the Envy (Core Ultra 7 155U, no discrete GPU), 1280px images, one prompt for accuracy and timing, other apps open. On CPU, 4b took 72s a frame, so the app starts Ollama with the integrated GPU enabled.

**8b was cut short.** It was twice as slow, 4b had already passed, and it hung once for 5 minutes and had to be restarted. 1b is therefore only known to fail on 4b, the model we ship.

**Fallbacks taken:** 4b, classify only on change, and no AI progress claims (Stuck uses an unchanged screen).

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
