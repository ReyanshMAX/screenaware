# Build log

Written as work happens, for the Vixentio multi-agent prize. Record who did what, decisions, dead ends, and numbers. Do not backfill or embellish.

## Dec 24, session 1: Claude Code, cloud
**Agents:** one. No subagents.

**Done:** questioned the user on scope, cut features, wrote the documentation. No feature code.

**What changed through discussion**
- The user proposed an integrate-and-fire score, replacing fixed drift timers.
- Claude pushed back on counting rereads by webcam; it became a screen-based signal.
- Claude proposed scrolling through finished work for verification. The user rejected it for pasting.
- The user rejected an essay focus. The task-type picker was removed.

**Found:** the brief said there was one native dependency. Inspecting the npm packages showed two.

**Not tested:** everything that needs Windows, a webcam, or Ollama.

**Workflow:** the user moved all work to `main` and to a local session.

**Handoff:** a local session on the laptop runs the kill tests.

## Dec 24, session 2: Claude Code, on the Envy
**Agents:** one. No subagents.

**Done:** kill tests 1 and 2, app scaffold, scoring, session loop, storage, HUD, contract, receipt, settings, web replay code.

**Numbers:** in STATUS.md.

**Found**
- Ollama 0.23.1 was too old for qwen3-vl. Upgraded to 0.40.25.
- Stock Ollama ignores Intel iGPUs. With `OLLAMA_IGPU_ENABLE=1`, 4b went from 72s to 31s a frame.
- Moving the task into a cached system prompt saved no time and flipped a 4b answer to wrong. Reverted.
- Chrome no longer puts "Incognito" in the window title. The app reads the accessibility name instead.
- Hawser is also local by default on Windows, so that came out of the README as a difference.

**Dead ends and mistakes**
- The 8b run hung for 5 minutes. Restarted it, which led to the timeout-restart in the app.
- Claude then waited on 8b although it could not change the decision. The user objected, and it was stopped at 10 of 20.
