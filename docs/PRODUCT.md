# Product

## User
Students working alone on a laptop. The pitch is about them; nothing in the app stops anyone else using it.

## What it judges
Whether what is happening on screen moves the declared task forward. This must work for general screen work: writing, code, slides, spreadsheets, research, online coursework. No task type gets its own code path, and the user does not pick one.

## Core loop

**1. Contract.** One sentence on the task and planned minutes. AI suggests 2-3 "done" criteria, which the user can edit or skip. Optional: paste existing work, so the session page can report words added rather than only total words.

**2. Session.** The app captures the screen, combines it with other signals, and shows one state:

| State | Meaning |
|---|---|
| Locked In | Working on the task |
| Drifting | Off-track score is building or has fired |
| Stuck | On the task, but nothing is moving |
| Away | Not at the computer |

Alerts name what was seen: "Off task about 90s (YouTube)" or "Same section on screen for 6 min." Actions: back to task, break, switch task, snooze, and "this is part of my task," which marks the current app and window title as relevant for the session. That last one covers a tutorial that looks like a distraction.

Alerts appear in the HUD first. A second one in a row also uses an OS notification. After three ignored in a row, the app goes quiet for 10 minutes and records it. No sound by default, no blocking.

**3. Session page.** At the end the user can paste their work or skip. The session page shows the timeline, claimed and focused minutes, drift and stuck episodes, context switches, Focus and Output with their inputs, the criteria checklist, and at most three specific observations with one change for next time.

## Scores

**Focus** = (Locked In + Stuck minutes) / scored minutes. Stuck counts because the person is working; it is also shown separately. Breaks, private time, and time the app could not judge are not scored. The session page shows how much of the session was scored.

**Output** = criteria points / number of criteria, with met = 1, partial = 0.5, unverified = 0. Always shown with the checklist and word counts, for example "2 of 3 criteria met, 640 words." Word count is a fact on the session page, never a score.

- Nothing pasted, or no criteria: Output reads "unverified" with no number.
- Work that isn't text, such as slides or design: the session page lists changes seen on screen as "observed," which is not the same as verified.
- With AI off: word counts still work, and the user may tick criteria. Those are labelled "self-reported" and give no Output number.

## Scope

| In v1 | Cut |
|---|---|
| Contract with suggested criteria | File, folder, and git evidence |
| Screen capture and classification | Hand-drawn redaction regions |
| Off-track and stuck scores | Learned personal thresholds |
| Webcam presence and head direction (optional) |  |
| Paper mode (first to drop) | Efficiency score |
| Input counts and idle time | PDF export |
| Alerts, HUD, tray, pause hotkey | Task-type picker |
| Paste check and word count | Separate client per AI provider |
| Home shelf, library, stats, session pages, JSON and image export | macOS and Linux |
| Local, BYOK, and Off modes | |
| Excluded apps, privacy screen | |
| Web replay of a sample session | |

Also not building: calendar import, browser extension, blocking, streaks, leaderboards, team or classroom mode, screenshot archive, gaze heatmaps, chatbot coach, mobile.

**If behind, drop in this order:** paper mode, image export, BYOK, webcam. **Never drop:** the screen-to-state loop, stuck detection, session page with paste check, Off mode, web replay.

## Judge path
1. Web replay of a recorded sample session, clearly labelled as recorded sample data. No install.
2. Windows download. Off mode works with no Ollama and no key.

## Demo script (about 90 seconds, inside a video of 3 minutes or less)

| Time | Beat |
|---|---|
| 0-10s | "I sat down for two hours. How much of that was work?" |
| 10-20s | Type a task and minutes, accept suggested criteria, start |
| 20-35s | Work. The HUD shows Locked In with a specific activity label |
| 35-48s | Open an unrelated video. The score climbs, the alert names it |
| 48-62s | Sit on the same error. A different alert: stuck, not distracted |
| 62-80s | End, paste the work, the session page appears. One criterion is unverified, and it says so |
| 80-90s | Turn off Wi-Fi and show local mode still classifying |

Speeded-up footage is labelled on screen. Use at least two kinds of work so it doesn't read as an essay tool.

## Tracks
ForgeHacks: AI + Education. GenHacks: AI, Agentic Systems, Cybersecurity, and Dev Tools. Privacy is part of both pitches.
