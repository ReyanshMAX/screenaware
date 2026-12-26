# Status

Updated Dec 26, 1pm PT. About an hour to the GenHacks deadline (Dec 26, 2pm PT).

**Installer:** [v0.4.3](https://github.com/ReyanshMAX/screenaware/releases/tag/v0.4.3), public, unsigned, with 15-second alerts. The packaged files passed the self-test and the head-angle checks; the upgrade itself was last tested for 0.4.1 and the installer setup has not changed. Checked for 0.4.1: the installer holds exactly the tested files, an upgrade from 0.4.0 replaces it (under a throwaway app ID, not on the user's copy), a session from an old version opens, the packaged self-test passes, and looking away alerts at about 30s on the packaged code with scripted head angles.

| Phase | State |
|---|---|
| 1. Kill tests | Done |
| 2. Capture, classification, timeline | Works on staged screenshots. **The real 15-minute session has not happened** |
| 3. Contract, scores, alerts, webcam | On staged screenshots with local AI, drift fired 87s after the switch and stuck after about 4 minutes of no movement. Webcam: fixed Dec 25 after it stayed silent in the user's first real session with it; shipped in 0.4.1, not yet retried by the user on a real camera |
| 4. Session page and paste check | Done. A false criterion came back unverified |
| 5. Off mode, BYOK, privacy screen | Off mode ran a full session and starts no Ollama. BYOK tested against a mock provider only |
| 6. Web replay, HUD, packaging | Installer done. Plain replay page live at https://screenaware.vercel.app, deploys on every push, in the bookshelf design |
| 7. Video and submission | Draft copy in docs/SUBMISSION.md |

**Needs the user:** one real 15-minute session, the video, the submission.

**Paste check, 4b, final design.** False criteria that wrongly passed: 1 of 7 and 2 of 6 on the cases used while tuning, 0 of 6 on new cases written before the final design ran. True criteria missed: 0 of 16. It takes about 5 to 7s per criterion. The receipt shows every quote because some weak ones will get through.

**Known limits**
- A new window or new content takes about 5 to 10s to be judged. Those seconds are labelled afterwards. The first one takes longer if the model is still loading.
- Windows with little text (games, drawings, full-screen video) still use the picture, about 31s.
- Progress notes are written by a 4b model. The word counts are measured, the wording can be off.
- SmartScreen has not been tested. The installer is unsigned.

## 15-second alerts (Dec 26, in 0.4.3)

Off-task screens and looking away both alert after 15s. In the real app with staged windows: 14s after each of two switches with local AI, 14s with AI off, 15 to 16s with scripted head angles. The user's recorded webcam trials, replayed: 20 of 20 looking away or gone alert at 15 to 16s, 0 of 10 while reading. A page the model gets wrong now interrupts after 15s too. Not tried in a real session.

## Faster checks (Dec 26, in 0.4.2)

Shorter prompts and interruptible checks. Same screens as below: 20 of 20, 14 of 14, 13 of 14 (a USACO problem about cows, called off task for USACO practice), 8 of 8, medians 2.6 to 3.7s. These sets have been looked at before, so they are not fresh, but the new wording was tuned on the practice screens only.

`node tests/tools/burst.mjs <port> <textless image>`: quick switches with a picture check running. The window landed on was judged in 4 to 6s, and in 11s in one run when the laptop was slow. 0.4.1 took 6s in the same test, warm.

**The graphics chip is shared.** With Atlas and an automated Chrome using about 95% of it, the old check took 7 to 12s with nothing queued, against 2 to 4s on an idle chip.

## Fast check (Dec 25)

The app now reads the text on screen instead of sending the picture. Same laptop, 4b, using the app's own code: `node kill-tests/read.mjs <ocr.json>`, then `node kill-tests/fast.mjs <port> <ocr.json> <sets>`.

| Set | Result | Note |
|---|---|---|
| The 20 screenshots of test 1a | 19 of 20, worst 6.5s | The miss: a Calvin cycle article for a photosynthesis deck, called off task. The picture path got 20 of 20 at 31s |
| 14 screens whose title gives nothing away | 14 of 14, median 2.9s | 13 of 14 on first sight, then used for tuning |
| 14 more, written after that | 14 of 14, median 2.5s | 13 of 14 on first sight. The miss, a capitals set on Quizlet during a Spanish task, went away with a later wording change |
| 8 chats beside a full sidebar | 8 of 8, median 2.7s | Written after a real-capture run got one wrong |
| 10 practice screens | 10 of 10 | Used for tuning |
| Progress or not, 6 pairs of test 1b | 6 of 6 | By comparing text, no model. Needs 5 or more new words |

All of these are staged or made up. None is a real work session. The fair first-sight figure for hard cases is 26 of 28.

**Real capture** (`node tests/tools/real.mjs <port>`): on a real Chrome window the script opens, essay chat judged on task after 10s, and the same tab called drifting 9s after it turned into shopping. The packaged self-test reads text, counts keys and paints out its own status window.

**Staged sessions:** drift alert 87s after the change, stuck alert after about 4 minutes on an untouched document, a game with no text judged from its picture in 33s.

## Kill tests

| Test | Pass | Result |
|---|---|---|
| 1a. On/off-task accuracy, 20 screenshots | 85% (17 of 20) | **Pass on 4b: 20 of 20** (10 on, 10 off, none unclear). 8b stopped early at 10 of 10, on-task images only, so no 8b result |
| 1b. Progress or no progress, 6 before/after pairs | 5 of 6 | **Fail on 4b: 3 of 6.** It claimed progress every time. 8b not run |
| 1c. Time per frame, warm | 20s or less | **Fail.** 4b on the iGPU: median 30.8s, worst 34.0s, cold 45.9s. 8b: median about 60s, worst 76s, cold 93.5s |
| 2. `uiohook-napi` and `get-windows` in a packaged build | Both work | **Pass.** 5 of 5 synthetic keys counted, active window and pixel crop correct at 150% scaling, `node:sqlite` works |
| 3. Face and head direction, 10 each of read, look away, leave | 80% | **Pass: 28 of 30.** Read 10 of 10, look away 8 of 10, leave 10 of 10. Both misses were heads turned so far that no face was found. The app ignored a lost face, so in use it was worse than this score. Since Dec 25 a lost face counts: the same recordings give 10 of 10 looking away, 10 of 10 left, 0 of 10 false |

Measured Dec 24 on the Envy (Core Ultra 7 155U, no discrete GPU), 1280px images, one prompt for accuracy and timing, other apps open. On CPU, 4b took 72s a frame, so the app starts Ollama with the integrated GPU enabled.

**8b was cut short.** It was twice as slow, 4b had already passed, and it hung once for 5 minutes and had to be restarted. 1b is therefore only known to fail on 4b, the model we ship.

**Fallbacks taken:** 4b, classify only on change, and Stuck uses an unchanged screen. Progress notes came back on Dec 25 with code, not the model, deciding what is new.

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
