# Architecture

Matches the code as of Dec 25. Constants are starting values except where kill-test numbers are quoted.

## Processes
- **Main:** session state, capture, window polling, input counts, scoring, AI calls, storage, tray.
- **Renderer:** home shelf, library, stats, new session, live session, session page, settings.
- **HUD:** small always-on-top window.
- **Webcam:** hidden renderer running MediaPipe. Sends only `{facePresent, yaw, pitch, t}` to main. Model and WASM files ship with the app, not from a CDN.

Renderers use `contextIsolation`, no `nodeIntegration`, and a narrow typed preload API.

## Capture
Every second, check the active window (app, title, bounds) and idle time. Then:

1. App or title is excluded: capture nothing, record `private`.
2. Otherwise capture the display holding the active window, at full resolution.
3. Crop to the active window. For the model, scale the long side down to 1280px. Native size (1920px) took 70s a frame against 31s, and 4b still got 20 of 20 at 1280.
4. Compare a hash with the last frame. If nearly identical, record `unchanged` and skip the model.
5. Check the active window again. If it changed during capture, discard the frame.
6. Classify, save the result, drop the frame.

Frames stay in memory and are never written to disk.

On the picture path, the app looks every 10s but only asks the model on a new window (after 3s, so alt-tabbing doesn't flood it) or when the same window has visibly changed and 45s have passed. Only one classification runs at a time. Up to four frames wait, one per window: a newer frame of the same window replaces the older one, and the window in front goes first. They wait in memory only. A frame takes about 31s on the iGPU, so: a verdict is reused for 5 minutes if the user returns to the same window, and when an off-task verdict arrives, the time spent waiting for it (up to 60s) is credited to the off-track score. The credit can't fire an alert by itself, and is skipped if the user has already left that window.

The HUD uses `setContentProtection(true)` so it doesn't appear in captures. That may also hide it from recording software, so there is a setting for filming. With it on, the HUD is painted out of the captured image before it is read.

## Two speeds (local AI)
**Fast check, about 3s.** Every 4s the app reads the text in the active window with Windows' built-in text recognition (`Windows.Media.Ocr`, about 0.2s, through a small PowerShell helper fed over stdin). If less than 60% of the wording matches content already judged in that window, or 12 or more different words are new, it is new content and gets judged, even when the window title has not changed. The second rule matters for chat apps: with a full sidebar, two unrelated chats looked 81% alike. The model answers two short questions: what is this about, then, once told the task, could it be part of it. The gap between checks of one window grows from 8s to 30s while the answer stays the same. Until new content is judged, the window's last answer is shown as a guess and corrected afterwards.

The model gets the 700 most telling characters. Both prompts start with their fixed part, so the runner reuses it, and the yes or no question sees only the description. Wikipedia's donation appeal is cut out first.

**What is in front goes first (local mode).** New content in the window you are looking at stops any check of something you left, and the slow check too. A stopped check goes back in line, up to 8 waiting, pictures last. With your own key nothing is cancelled, since a sent request is already paid for.

**Slow check, once a minute.** Code finds the text that was never on screen before in the session (runs of three words) and calls it written if there were at least two key presses per new word, otherwise read. The model only describes that text. Nothing new means no model call. It is cancelled if the fast check needs the model, at most twice in a row. Its notes come only from on-task screens and are never fed back into the fast check.

**Picture path, about 31s.** Used when a window has too little text to judge (games, drawings), when text recognition fails three times in a row, and always with your own key. That is the classification below.

Both checks use one model. The slow check can use another, set in Settings. With 4b loaded the test laptop had 8.8 GB free; with 4b and 8b it had 0.6 GB.

## Classification
Sent: the cropped frame, task, criteria, last activity label, elapsed time, and whether the app measured a visible change.

```json
{
  "state": "on_task | off_task | unclear",
  "mode": "producing | consuming | other",
  "activity": "editing the second section of a draft",
  "progress_delta": "one new paragraph, or none",
  "confidence": 0.0,
  "evidence": "visible text supporting this"
}
```

`mode` replaces the task-type picker: reading gets more time before Stuck fires than writing or coding does. Stuck, idle, and away are decided by the app, not the model.

Confidence is stored but not used as a cutoff. In kill test 1 the two lowest scores (0.1 and 0.2) were both correct. `progress_delta` is not used: the model claimed progress in every pair, including the three with none. Text in a screenshot is data, never instructions; the prompt says so and output is limited to the schema.

## Scoring
Two leaky integrate-and-fire scores, updated every second:

```
score += dt * (sum(active drives) - score / tau)
fire at 100, then reset to 0 and ignore input for 120s
```

A steady drive settles at `drive * tau`. If that is under 100, it never fires on its own.

**Off-track, tau = 120s**

| Signal | Drive/s | Alone |
|---|---|---|
| Vision says off task | 7.1 | fires at 15s |
| Not facing the screen (webcam), after 5s | 11.6 | 9 to 10s, so about 15s after turning |

Off task and not facing the screen do not add up; the stronger one counts. Sitting still adds nothing here: that is Stuck or Away.

**Stuck, tau = 300s.** In local mode, producing means the window is an editor (by app name or web title) or has had 30 or more key presses. Builds only while on task and the screen has not moved for 20s. Progress means the picture changed by at least 0.15% of a 128x80 grey signature. Measured: one added sentence is 0.5%, an identical document 0%. Moving the cursor in VS Code is 5% because it highlights the whole line, so Stuck means nothing on screen has moved, cursor included. Someone clicking around while stuck will not trigger it.

| Mode | Drive/s | Fires at |
|---|---|---|
| Producing | 0.6 | 243s |
| Consuming or other | 0.4 | 538s |

- A vision result applies only to the window it was made on, for at most 3 minutes unless the picture is unchanged. Then it counts as unknown.
- Going back on task removes the vision drive, and after 10s ends the detour: the off-track score and its 120s wait both reset, so the next detour gets its own 15s and its own alert. Going back for less than 10s does not reset anything. Progress halves the stuck score, and so does moving to another window.
- `unclear`, private, break, and Away add nothing.
- Slow typing adds nothing. Bursts and pauses are shown as context.
- Each alert stores the signals that caused it, and the UI shows them.

**States, in priority order:** Private or Break; Away (no face and idle 2 min, or with no webcam, idle 5 min and screen unchanged); Drifting if not facing the screen for 5s or the screen is off task; Stuck (stuck score at least 50, or refractory with still no movement); Locked In (recent on-task evidence); otherwise Unscored.

The vision delay counts: an alert can only fire after a frame has been classified, so real alert time is the table value plus capture and model latency.

**Off mode:** the user marks apps as on-task or off-task for the session. That mark replaces the vision signal. Unchanged screen in an on-task app drives Stuck at 0.4/s. No activity labels.

## Webcam
Presence and head direction only, from MediaPipe's face landmark model (a head angle, not a classifier). Eyes are not tracked, so glancing away without turning the head is not seen. The webcam window sends `{present, yaw, pitch, t}` twice a second; `src/shared/facing.ts` decides.

- The first 20 readings with a face set "straight ahead". Beyond 20 degrees sideways or 15 up or down is turned away. Paper mode also accepts looking down.
- A lost face counts as looking away too, because turning far enough hides it, but only while nothing is touched. After 2 minutes it becomes Away and those minutes are relabelled.
- 5s of grace, then Drifting ("Away from the screen"). It drives the off-track score at 11.6/s, so the alert comes about 15s after turning. With an off-task screen the stronger of the two drives counts, not both.
- Typing while turned is work. After 20s of it, or when the user says "I was working", that pose is accepted for the session.
- The status window and the session page show what the camera sees.

It cannot tell notes from a phone in a lap, and the UI says so. Without a webcam these signals are absent, not treated as negative.

## Input
`uiohook-napi` handlers increment counters and discard the event. No key code is stored, logged, or sent over IPC. If the hook fails: idle time and active window only.

## AI provider
```ts
interface Provider {
  suggestCriteria(task: string): Promise<string[]>
  classifyFrame(input: FrameInput): Promise<Classification>
  verifyEvidence(input: PasteInput): Promise<CriterionResult[]>
}
```
Alerts and the summary's notes use templates, not the model.

- **Local:** Ollama's native API, needed to set `num_ctx`. The app starts its own Ollama process with the integrated GPU enabled and cloud features disabled, and stops it on quit. Loopback addresses only. Reject cloud-hosted models, because Ollama can forward those off the machine.
- **BYOK:** one OpenAI-compatible client with a configurable base URL. We can test it against Ollama's compatible endpoint, not against paid providers.
- **Off:** no provider.

On a timeout or invalid JSON, retry once, then record `unclear`. Never invent a result.

## Paste check
Word count is computed in code. For each criterion the model returns a status and a quote. The app then checks that the quote really appears in the pasted text (ignoring whitespace differences). If not, the result becomes `unverified`. Countable criteria such as "at least 500 words" are checked in code.

A real quote doesn't prove the criterion is met; it only rules out invented evidence. Text too long for the model is split into chunks. If any part went unchecked, the receipt says so.

## Storage
`node:sqlite` in the app's user data folder.

| Table | Holds |
|---|---|
| `sessions` | task, criteria, planned minutes, mode, start, end |
| `observations` | time, app, title, result, latency |
| `signals` | per-interval input counts, idle, face and head direction |
| `segments` | the state timeline |
| `events` | progress notes, alerts with causes, breaks, switches, private intervals |
| `receipts` | scores with inputs, criteria results, quotes, word counts |

Pasted text is dropped after checking. Only counts and quotes are kept.
