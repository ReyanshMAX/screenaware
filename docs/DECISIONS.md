# Decisions

"User" means the user chose it or accepted the proposed default on Dec 24. "Claude" means an implementation choice, open to challenge.

| # | Decision | By | Why, and what was rejected |
|---|---|---|---|
| 1 | Pitch to students, usable by anyone | User | A pitch for everyone is weak on impact |
| 2 | Judge general screen work, no task-type focus | User | Rejected an essay-centred product. Replaces the earlier writing/coding/reading picker |
| 3 | The model labels each frame producing or consuming | Claude | Reading still needs more time than writing before Stuck fires, without asking the user |
| 4 | Screenshots are the main evidence of activity | User | Rejected file hashes, which miss Google Docs and most work |
| 5 | Output is checked by pasting work at the end, with word counts | User | Rejected scrolling through the work on camera: slow locally, misses content |
| 6 | Optional paste at the start too | Claude | An end count alone can't show how many words were added this session |
| 7 | Word count is a fact, not a score | Claude | More words is not better work |
| 8 | Quotes must match the pasted text or the result is unverified | Claude | Cheap check against invented evidence |
| 9 | Leaky integrate-and-fire scoring | User | Rejected fixed timers. Weak signals fade, combined ones fire |
| 10 | Separate off-track and stuck scores | User | Telling a stuck person they're distracted is wrong |
| 11 | Rereading is inferred from the screen | User | Webcam gaze error of about 200px spans several lines. Rejected gaze-based reread counts |
| 12 | Webcam optional, presence and head direction only | User | The app must work without a camera |
| 13 | Paper mode in v1, first to be dropped | User | Useful for students, but can't tell notes from a phone |
| 14 | Focus and Output only | User | Efficiency combined the other two and was hard to defend |
| 15 | Stuck time counts toward Focus | Claude | The person is working |
| 16 | One OpenAI-compatible BYOK client | User | No key to test with. Rejected four provider clients |
| 17 | Local mode is loopback only, no Ollama cloud models | Claude | Otherwise "nothing leaves this machine" could be false |
| 18 | Web replay plus Windows download for judges | User | Most won't install Ollama |
| 19 | WorkReceipt, AI + Education | User | Privacy stays in the pitch |
| 20 | Build locally on the Envy | User | The cloud container has no Windows, webcam, or Ollama |
| 21 | Quiet for 10 minutes after three ignored alerts | Claude | Repeating an ignored alert gets the app closed |
| 22 | "Part of my task" button during a session | Claude | A tutorial can look like a distraction |
| 23 | Cut redaction regions, learned thresholds, history, PDF | User | Time. Excluded apps cover the main privacy need |
| 24 | Work directly on `main` | User | One person, short deadline |
| 25 | Hackathon rules are not a blocker | User | User checked: both events are running now and there are no issues |
| 26 | The agent prepares the kill-test images | Claude | Replaces asking the user for 20 screenshots. Less personal data, but staged screens may be easier than real ones |
| 27 | 4b is the default model, not 8b | Claude | 4b got 20 of 20 at about half the time per frame. New fact from kill test 1 |
| 28 | The app runs its own Ollama process on port 11435 | Claude | Stock Ollama drops Intel iGPUs unless `OLLAMA_IGPU_ENABLE=1`. CPU took 72s a frame, iGPU 31s. Also lets us set `OLLAMA_NO_CLOUD=1` without touching the user's own setup |
| 29 | Send the model 1280px, not native size | Claude | Replaces "do not shrink". 70s against 31s, no loss on the test set |
| 30 | No confidence cutoff | Claude | It would have discarded two correct answers |
| 31 | No AI progress claims; Stuck uses an unchanged screen only | Claude, documented fallback | 1b failed |
| 32 | Credit waiting time to the off-track score | Claude | The verdict describes the moment of capture. Otherwise a 31s model delays every alert by 31s |
| 33 | No session thumbnails | Claude | "Never written to disk" is simpler to promise and to test |
| 34 | Read the accessibility name to spot Chrome Incognito | Claude | Tested: the window title is just "Example Domain - Google Chrome", so title matching misses it |
| 35 | Restart our Ollama after any failed model call | Claude | The 8b runner hung for 5 minutes on the iGPU during kill test 1 and never recovered by itself |
| 36 | Moving to another window halves the stuck score | Claude, please confirm after a real session | Quiet time in two windows was adding up to a false Stuck. Cost: bouncing between an error and its docs may never trigger it |
| 37 | The status window can't take focus | Claude | Clicking it would have made our own window the active one and stopped capture. The same alert buttons are in the main window for keyboard use |
| 38 | On task and facing the screen, Stuck outranks Drifting | Claude | The spec's order showed a student sitting still on their own essay as Drifting, against decision 10 |
| 39 | Receipt notes come from fixed rules, not the model | Claude | The 4b model wrote "Plan 15 min, but aim for 11 min next time", or was rejected for inventing numbers |
| 40 | The product is called screenaware, all lowercase | User | Replaces the name in 19. The app ID keeps the old name so upgrades replace the old app, and old data is moved over |
| 41 | Time is relabeled once its app or page is judged, and off-task time shows as Drifting at once | User | "Not judged" cluttered the timeline. Alerts still wait for the score. Glances under 15s show as drifting time but are not counted as episodes |
| 42 | Bookshelf design in the user's five blues and greys plus orange; the word receipt is gone | User | Replaces the receipt. History and trends, cut in 23, are back as Library and Stats |
| 43 | Two speeds: a fast on-task check and a slower log of what is being done | User | The app was naming the site more than understanding the work |
| 44 | Judge text read from the screen, not the picture | Claude | About 3s against 31s. 19 of 20 on kill test 1a, against 20 of 20 with the picture |
| 45 | One model for both speeds, not a dedicated decision model | Claude | Jev is hosted only, so local mode can't use it. Of the local ones tried on 10 practice screens, d1 separated work from distraction cleanly at a lower cutoff, but at 2 to 4s a screen it was no faster than the model we ship and would need another 3.3 GB of memory. Tev1 0.8B was the quickest and got 7 of 10. Kev 4B took about 2.3s and was stopped after 7 screens |
| 46 | The slow check defaults to 4b, 8b is a setting | Claude, user suggested 8b | 8b described work a little better, but both models together left 0.6 GB free on the Envy |
| 47 | Progress notes are allowed again. Replaces part of 31 | Claude | New fact: comparing text finds progress in 6 of 6 pairs, where the model alone got 3. Code decides whether there is progress; the model only words it. Stuck still uses an unchanged screen |
| 48 | The slow check's notes are not given to the fast check | Claude | With them, 4b accepted a birthday message in ChatGPT as part of an essay |
| 49 | Sitting still counts as stuck sooner in an editor, or anywhere with 30 or more keys typed. Replaces how 3 is decided in local mode | Claude | The fast check does not label producing or consuming. Editors are recognised by app name or web title |
| 50 | Going back to work shows as work at once, even while the drift score is still fading | Claude | It showed 10s of real work as Drifting |
| 51 | Not facing the screen shows as Drifting after 5s and alerts after about 30s, on its own | User, numbers by Claude | Replaces the rule that a turned head never alerts alone. The user looked away in a real session and got nothing. A lost face counts too, since turning far enough hides it |
| 52 | A switch interrupts whatever the local model is doing | User | In a real session checks waited behind windows already left: 7s typical, 20s at worst |
| 53 | Send 700 characters, and judge the description instead of the screen text | Claude | About half the reading per check. 55 of 56 test screens against 53 before |
| 54 | Alert after 15s of drifting, on screen or looking away. Replaces the 90s and the 30s in 51 | User | Costs: a page the model gets wrong now interrupts after 15s, where it had 90s to be left or corrected. A detour ends after 10s back at work, so short ones don't add up and each long one alerts |

## Corrections to the original brief
- `uiohook-napi` is not the only native dependency. `get-windows` 10.0.0 also uses a native addon on Windows and downloads or compiles it at install (checked in the npm package, Dec 24). `uiohook-napi` 1.5.5 ships a Windows x64 binary.
- 10-20s per frame is unproven on this laptop and may be optimistic. Kill test 1 measures it.
- Stuck can't be judged from one screenshot, so kill test 1 also uses before/after pairs.
