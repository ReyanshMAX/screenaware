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

**Later the same session**
- The user ran the webcam trial: 28 of 30.
- The user reported the status window creeping down the screen. A side chat suggested rounding as the cause. Measured at 1.5px a second, enough to push alerts off screen within minutes. Fixed.
- Claude blamed one odd jump on the user dragging the window. The user said they had not. It is still unexplained and did not recur.
- Staged sessions exposed three bugs unit tests had missed: stuck time adding up across windows, sitting still on your own work showing as Drifting, and two Ollama servers starting at once with the app tracking the wrong one.
- The first explanation for the Ollama bug (taskkill failing) was wrong. Repeating it outside the app showed that.
- The paste check first let 4 of 7 false criteria through. Asking about one criterion at a time and adding a sceptical second pass brought unseen cases to 0 of 6.
- Published v0.1.0.
- The user renamed the product from WorkReceipt to screenaware. Tested the upgrade from the real 0.1.1 installer: old app replaced, settings and encrypted key kept. Published v0.2.0.

## Dec 24 to 25, redesign
- The user rejected the receipt idea and, in turn: an up-and-down chart look, a card dashboard, three mockups, a music-app layout and a trail map. Picking colors for Claude (five blues and greys) and naming the closest sketch (an upright bookshelf) is what settled it.
- The user asked for books that rise under the mouse, a full page per book, shade instead of an orange strip, and no "not judged" time.
- Testing that last one showed that a page visited briefly could be dropped from the model's queue and never judged. Each window now has its own place in line.

## Dec 25, two speeds
- The user said the app classified the site more than it understood the work, and suggested a fast decision model like Jev plus a slower 8b model keeping track of progress.
- Jev is hosted only. Tried three local decision models through Ollama's `/v1/systemone`: no faster here, more mistakes. The real cost was the picture. Reading the text first cut a check from 31s to 3s on the model already shipped.
- Told the task first, 4b described a Discord bot as a "CSV parser bug fix". It now describes the screen before hearing the task.
- Feeding the slow check's notes to the fast one looked sensible and made it worse. Left out.
- Claude first thought 4b and 8b evicted each other. They fit, but leave almost no memory. That is why 8b is a setting.
- The first staged run quietly used the user's own Ollama, because ours took over 20s to start. The limit is now 45s.
- A review caught that the test chat had an almost empty sidebar. With a realistic one the switch would have been missed. Then a run on a real window named the shopping correctly and still passed it as on task, because the sidebar listed other schoolwork. Both fixed.
- In a staged session, one ChatGPT tab went from the essay to shoe shopping with the same title. The app called it drifting 6s later and alerted at 87s.
- Published v0.4.0. The user had installed 0.3.0 themselves, so the upgrade was tested with a second pair of installers under a throwaway app ID, not on their copy.

## Dec 25, webcam audit
- The user ran a real 10-minute session with the webcam, looked away, and got nothing. The saved head angles showed the camera had seen it: 25 to 36 degrees off at three readings, then no face for the last 4 minutes.
- Kill test 3 had only measured the detector. What the app did with it was broken: a turned head settled at 60 of the 100 needed for an alert, a lost face counted for nothing until 2 minutes without input, and an alert fired over open work would have been cleared a second later. A unit test even asserted that a turned head never alerts.
- Fixed all of it, showed the camera's view in the status window, and added "I was working" for false alarms. `node tests/tools/facing.mjs <turned|lost> <port>` runs it through the whole app with scripted head angles.
- Eye tracking was offered and started, then dropped by the user as not useful right now. No code was written.
- Claude's upgrade test removed the user's installed copy. The throwaway uninstaller could not see its own registry entry (the app Claude runs in has a private registry view), so it fell back to the default folder, `Programs\screenaware`. Session data was not touched. Checked that 0.4.1 installs normally over the missing copy.
- Rule from now on: never run a test uninstaller on this machine. Delete the test folder and registry keys by name.
- Published v0.4.1.

## Dec 26, faster checks
- The user said Qwen was slow and asked for switches to jump the queue. Two causes: checks waited behind windows already left, and other programs were using about 95% of the graphics chip.
- Made local checks interruptible and halved what each one reads. A cold test run exposed a bug in the change: with the line full, an interrupted check was dropped. The line is now 8 long.
- Published v0.4.2.

## Dec 26, 15-second alerts
- The user asked for drift alerts after 15s of continued behaviour instead of 90 or 30.
- Raising the numbers alone was not enough: quick glances would have added up, and the 2-minute silence after an alert would have hidden the next detour. Ten seconds back at work now ends a detour and clears both.
- Took idle time out of the off-track score. It could never alert alone, but it would have made some alerts come early.
- Published v0.4.3.
