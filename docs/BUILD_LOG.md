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
