# Submission draft

Draft copy. Every claim here has a test behind it, listed at the bottom. Items marked TODO need the user.

## One line
screenaware checks what is on your screen against the task you set, tells you when you are off track or stuck, and keeps every session on a shelf so you can see how it really went.

## Description
I sat down for two hours. How much of that was work?

screenaware is a Windows app for students working alone. You write one sentence about your task and what "done" means. While you work, an AI model on your own laptop reads the window in front and judges whether it serves that task. It follows the content, not just the app: when the same ChatGPT tab goes from your essay to shoe shopping, it notices. About once a minute it also logs what you worked on. A calculus video counts as work if you are studying calculus. A guitar lesson does not.

It treats two problems differently. If you drift, it names what it saw: "Off task about 90s (YouTube)". If you are on the task but the screen has not moved, it says so instead of calling you distracted.

At the end you paste what you made. The app counts the words itself and checks your own criteria, and each one it accepts comes with a quote that must really appear in your work. If there is no such quote, it says unverified.

## Privacy
- In local mode the text is read from the window image by Windows itself and judged by Ollama on the same machine. The image and the text are then dropped. Neither is written to disk. Cloud models and addresses off the machine are refused.
- With your own API key, nothing is sent until you approve a preview showing a real frame.
- Keys are counted. Which keys is never read.
- AI off works with no model and no key.

## How it was built
Electron and TypeScript, with `node:sqlite`, `get-windows`, `uiohook-napi`, MediaPipe and Ollama running qwen3-vl 4b. Alerts come from two leaky integrate-and-fire scores, so weak signals fade and strong or combined ones fire.

Stock Ollama ignores Intel integrated GPUs. Turning that on took a frame from 72s to 31s. Reading the text in the window first, instead of showing the model the picture, took it to about 3s, with 19 of the same 20 test screens right. That is what makes this usable on a laptop with no graphics card.

## What does not work well
- A new window takes about 5 to 10s to be judged. Windows with almost no text still need the picture, about 31s.
- The model could not judge progress (3 of 6 test pairs). So code finds the text that is new, and the model only describes it. Stuck still means the screen has not changed.
- Accuracy was 55 of 56, on screens we staged and had used to check earlier versions. It called a USACO problem about cows off task for someone practicing for USACO. Real use will be messier.
- The paste check can still accept a weak quote. That is why each quote is shown.
- Tested on one laptop.

## Judge path
1. Web replay: https://screenaware.vercel.app
2. Windows download: https://github.com/ReyanshMAX/screenaware/releases/latest The installer is not signed, so Windows may show a SmartScreen warning.

## Filming
Turn on "Show the status window in screen recordings" in Settings first. Label any speeded-up footage.

## Evidence
| Claim | Test |
|---|---|
| 20 of 20, 31s, 72s on CPU, 3 of 6 pairs | Kill test 1, STATUS.md |
| About 3s, 55 of 56, same-title screens | Faster checks, STATUS.md |
| Same tab, new subject noticed on a real window | `node tests/tools/real.mjs` |
| Nothing sent before approval, key not on disk in plain text, no images on disk (BYOK) | `node tests/tools/byok.mjs approve` and `decline` |
| App windows cannot reach the network | `node tests/tools/lockdown.mjs` |
| Cloud models and remote addresses refused | Checked in the installed app, Dec 24 |
| Invented quotes rejected | `npm test`, `node kill-tests/paste.mjs` |
