screenaware for Windows 10 and 11 (x64).

You set a task, work, and get told when you are off track or stuck. At the end you paste your work and see it checked against your own definition of done.

**Install:** download `screenaware-Setup-0.4.3.exe` and run it. The installer is not signed, so Windows may warn you about an unknown publisher.

**AI off** needs nothing else. You mark which apps are part of your task.

**Local AI** needs [Ollama](https://ollama.com) 0.40 or newer and one 3.3 GB model:

```
ollama pull qwen3-vl:4b-instruct
```

**Known limits**
- On the one laptop tested (Core Ultra 7 155U, no graphics card), a new window is usually judged within 5 to 10 seconds. The first one after the model loads takes longer. Windows with little text, such as games, take about 30 seconds.
- Correct on 55 of 56 test screens. All of them were staged, and most had been used to check earlier versions, so expect mistakes in real use, and use "Part of my task" when it is wrong.
- Progress notes are written by a small model and can be worded wrongly. They never affect your scores.
- With your own API key, the app still judges pictures and writes no progress notes.
- "Stuck" means nothing on screen has moved. It does not judge progress.
- The webcam follows your head, not your eyes. Looking at a phone without turning your head is not noticed.
- The paste check can accept a weak quote. Each quote is shown so you can judge.
- The session history is stored unencrypted on your PC until you delete it.

**New in 0.4.3**
- Alerts after 15 seconds of drifting, instead of 90 for an off-task screen and 30 for looking away.
- Being back at work for 10 seconds ends a detour. Quick glances don't add up, and every longer detour gets its own alert. Before, the app stayed silent for 2 minutes after an alert.

**New in 0.4.2**
- Switching to another app or tab now interrupts any other check, so what you are looking at is judged first.
- Each check reads about half as much, so it finishes sooner.
- Local AI shares the graphics chip. Browsers playing video or animation can slow it down a lot.

**New in 0.4.1**
- Fixed: with the webcam on, looking away did nothing. It now shows as Drifting after a few seconds and alerts at about 30 seconds, also when you turn so far that your face is hidden.
- The status window says what the camera sees.
- If you were working, for example on a second screen, press "I was working" and that position stops counting. Typing while turned counts as work.

**New in 0.4.0**
- Judges what is on the screen, not which app or site it is. It reads the text in the window, so the same tab going from your essay to shopping is caught.
- Much faster with local AI: a check takes about 3 seconds instead of 31.
- Keeps track of what you are working on. About once a minute it notes what you wrote or read, live and on each session's page.
- Optional: use a larger model for the progress notes (Settings). It needs a lot more memory.
- Going back to work shows as Locked in right away.

Sessions and settings from older versions are kept.
