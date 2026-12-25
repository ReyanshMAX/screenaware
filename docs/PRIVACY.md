# Privacy

Each claim must be tested before it appears in a submission.

A screen can show nearly anything, so the app looks only when you ask it to and keeps as little as it can.

## When
Only during a session you start. An indicator stays visible throughout. A hotkey pauses capture.

## What

| Data | Used for | Kept |
|---|---|---|
| Image of the active window | Understanding the activity | Dropped after classification. Never written to disk |
| Text read from that image | Judging the activity, spotting new text | In memory during the session only. Never written to disk |
| Progress notes and counts of new words | The log of what you worked on | With the session. May quote text from your screen |
| App name and window title | Context, excluded apps | With the session |
| Activity label and visible evidence | Timeline | With the session. May quote text from your screen |
| Key, click, and scroll counts | Working rhythm | Counts only. Never which keys |
| Webcam video (optional) | Face present, head direction | Never saved. Only those two results are |
| Work you paste | Word count, checking criteria | Dropped after checking. Counts and short quotes stay |

## Where it goes

| | Local (default) | Your own key | AI off |
|---|---|---|---|
| Window image, or the text read from it | Ollama on this machine | Your chosen provider | Not sent |
| Task, criteria, activity labels | Ollama on this machine | Your chosen provider | Not sent |
| Pasted work | Ollama on this machine | Your chosen provider | Not sent |
| Webcam video | Never leaves the app | Never leaves the app | Never leaves the app |
| Input counts | Stay in the app | Stay in the app | Stay in the app |

Local mode accepts only an Ollama address on this machine and rejects Ollama's cloud-hosted models.

With your own key, each session starts with a preview of the kind of data that will be sent, using a real frame. Nothing is sent until you approve. Later frames in that session go without asking again. The provider's own retention policy applies.

There is no account, server, or telemetry of ours.

## Excluded apps
When an excluded app is in front, nothing is captured and the timeline says "private, not captured." Suggested defaults: password managers, banking, messaging, and private browser windows. You can edit the list.

## Your controls
Pause, delete a session, delete everything, and export. Exports contain no screenshots.

API keys are encrypted with Electron `safeStorage`, which uses Windows DPAPI. Other software running under your Windows account may still be able to decrypt them.

## Limits
- A notification that appears over the active window can end up in the image.
- Exclusion depends on app names and window titles. A site with an unhelpful title can slip through.
- Private browser windows: Edge and Firefox say so in the title. Chrome does not, so the app reads the window's accessibility name once per browser window and captures nothing until it has the answer. Tested with Chrome Incognito and Edge InPrivate on Dec 24. If that check stops working, the status window says so.
- The session database is not encrypted. Anyone with access to your Windows account can read it.
- Deleting removes data from the app's database. It is not a forensic wipe.
- This is for watching your own work. It is not built for monitoring someone else.
