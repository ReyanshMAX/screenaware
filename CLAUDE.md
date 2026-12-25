# screenaware

Windows Electron app. Watches the screen during a session the user starts, detects off-track and stuck, keeps every session as a book on a shelf with its own stats. Local AI via Ollama by default.

Read `STATUS.md` first, then `docs/PRODUCT.md` and `docs/ARCHITECTURE.md`. Decisions are in `docs/DECISIONS.md`; do not reopen them without a new fact.

Deadlines: GenHacks Dec 26 2pm PT (binding), ForgeHacks Dec 27 9am PT.

## Stack
Electron, TypeScript, electron-vite, electron-builder, `node:sqlite`, `get-windows`, `uiohook-napi`, MediaPipe Face Landmarker, Ollama. Node 22.12+.

Both `get-windows` and `uiohook-napi` are native modules. Test them in a packaged build, not only in dev.

## Commands
- `npm run dev`: run with hot reload. `npx electron . --data=<dir>` runs the last build with a separate data folder.
- `npm test`, `npm run typecheck`
- `npm run pack`: unpacked app in `release/win-unpacked`. `npm run dist`: installer.
- `npm run replay`: static web replay in `dist-replay`.
- `screenaware.exe --kill=native --out=<file>` and `--kill=webcam --out=<file>`: kill tests 2 and 3.
- `node kill-tests/run.mjs <model> <dev|images|pairs> [port]`: kill test 1. `python kill-tests/capture.py` rebuilds its images off-screen.
- Dev only: `WR_SIM=<steps.json>` plays staged windows into the real loop. `WR_RECORD=<file>` records the status stream.

## Models
- Default `qwen3-vl:4b-instruct`. `8b` works but takes about twice as long per frame on the Envy.
- The app runs its own Ollama on 127.0.0.1:11435 with `OLLAMA_IGPU_ENABLE=1` (stock Ollama ignores Intel iGPUs) and `OLLAMA_NO_CLOUD=1`.
- Never plain `qwen3-vl:8b` or `:4b`: those are Thinking builds and can run out of tokens before emitting JSON.
- Use Ollama's `format` schema, `temperature: 0`, `num_ctx: 8192`. Validate the JSON anyway.

## Hard rules
- Capture only during a session the user started, with a visible indicator.
- Never store, log, or send key content. Counts and timing only.
- Webcam video never leaves the device or touches disk, in any mode.
- In local mode nothing goes to a non-loopback address. Reject Ollama cloud models.
- BYOK sends nothing until the user approves the payload preview for that session.
- API keys go through `safeStorage` only. Never log or commit them.
- No word, line, or heatmap gaze claims. No "you reread this N times" claims.
- Typing speed is never a productivity score.
- Every score shows its inputs. Unverified is a valid answer; never invent completion.
- Never commit real screenshots or session data.

## Working rules
- Work directly on `main`: commit there and push at the end of each phase, or sooner at a working checkpoint. No feature branches or pull requests unless the user asks. Pull before starting. Never force-push.
- Do as much as possible without the user. Ask only for physical actions (webcam trials, permission prompts), real product decisions, or anything that costs money or publishes something.
- Kill tests come before feature code. Report real numbers, including failures.
- At the end of each work session update `STATUS.md` and `docs/BUILD_LOG.md`.
- New decision: `docs/DECISIONS.md`. Unresolved: `docs/OPEN_QUESTIONS.md`. Do not guess silently.
- If a request breaks the deadline, show the hours and make the user choose what to cut.
- Write to the user in short, dense, plain prose. No emojis.
