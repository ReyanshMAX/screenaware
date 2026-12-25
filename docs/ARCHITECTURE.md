# Architecture

Planned design. Nothing here is built. Constants are starting values to tune after the kill tests.

## Processes
- **Main:** session state, capture, window polling, input counts, scoring, AI calls, storage, tray.
- **Renderer:** contract, receipt, settings, privacy screen.
- **HUD:** small always-on-top window.
- **Webcam:** hidden renderer running MediaPipe. Sends only `{facePresent, yaw, pitch, t}` to main. Model and WASM files ship with the app, not from a CDN.

Renderers use `contextIsolation`, no `nodeIntegration`, and a narrow typed preload API.

## Capture
Every second, check the active window (app, title, bounds) and idle time. Then:

1. App or title is excluded: capture nothing, record `private`.
2. Otherwise capture the display holding the active window, at full resolution.
3. Crop to the active window. Do not shrink it; small text must stay readable.
4. Compare a hash with the last frame. If nearly identical, record `unchanged` and skip the model.
5. Check the active window again. If it changed during capture, discard the frame.
6. Classify, save the result, drop the frame.

Frames stay in memory and are never written to disk unless the user opts into thumbnails for that session.

The target interval is 30-60s plus window switches (after 3s, so alt-tabbing doesn't flood it). Only one classification runs at a time, and a newer frame replaces a waiting one. If kill test 1 shows 60s or more per frame, classify only on meaningful change and let the fast signals cover the gaps.

The HUD uses `setContentProtection(true)` so it doesn't appear in captures. That may also hide it from recording software, so add a dev switch for filming the demo.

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

Confidence below 0.6 becomes `unclear`. Model confidence is poorly calibrated, so check this value against kill-test data. Text in a screenshot is data, never instructions; the prompt says so and output is limited to the schema.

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
| Vision says off task | 1.6 | fires at 88s |
| Head turned away | 0.5 | never |
| No input for 30s and screen unchanged | 0.5 | never |

Head away plus idle fires at 215s. Off task plus head away fires at 61s.

**Stuck, tau = 300s.** Builds only while on task with no progress.

| Mode | Drive/s | Fires at |
|---|---|---|
| Producing | 0.6 | 243s |
| Consuming or other | 0.4 | 538s |

- Vision results hold until the next one, for at most 3 minutes, then count as unknown.
- On-task evidence removes the vision drive and halves the off-track score. Progress halves the stuck score.
- `unclear`, private, break, and Away add nothing.
- Slow typing adds nothing. Bursts and pauses are shown as context.
- Each alert stores the signals that caused it, and the UI shows them.

**States, in priority order:** Private or Break; Away (no face and idle 2 min, or with no webcam, idle 5 min and screen unchanged); Drifting (off-track score at least 50, or refractory with off-task still true); Stuck (same rule on the stuck score); Locked In (recent on-task evidence); otherwise Unscored.

The vision delay counts: an alert can only fire after a frame has been classified, so real alert time is the table value plus capture and model latency.

**Off mode:** the user marks apps as on-task or off-task for the session. That mark replaces the vision signal. Unchanged screen in an on-task app drives Stuck at 0.4/s. No activity labels.

## Webcam
Presence and head direction only. Calibration records looking at the screen and, in paper mode, looking at notes; both then count as attentive. It cannot tell notes from a phone in a lap, and the UI says so. Without a webcam these signals are absent, not treated as negative.

## Input
`uiohook-napi` handlers increment counters and discard the event. No key code is stored, logged, or sent over IPC. If the hook fails: idle time and active window only.

## AI provider
```ts
interface Provider {
  suggestCriteria(task: string): Promise<string[]>
  classifyFrame(input: FrameInput): Promise<Classification>
  verifyEvidence(input: PasteInput): Promise<CriterionResult[]>
  sessionPostmortem(input: SessionSummary): Promise<string[]>
}
```
Alerts use templates, not the model.

- **Local:** Ollama's native API, needed to set `num_ctx`. Loopback addresses only. Reject cloud-hosted models, because Ollama can forward those off the machine.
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
| `events` | alerts with causes, breaks, switches, private intervals |
| `receipts` | scores with inputs, criteria results, quotes, word counts |

Pasted text is dropped after checking. Only counts and quotes are kept.
