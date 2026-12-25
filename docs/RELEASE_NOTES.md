screenaware for Windows 10 and 11 (x64).

You set a task, work, and get told when you are off track or stuck. At the end you paste your work and see it checked against your own definition of done.

**Install:** download `screenaware-Setup-0.3.0.exe` and run it. The installer is not signed, so Windows may warn you about an unknown publisher.

**AI off** needs nothing else. You mark which apps are part of your task.

**Local AI** needs [Ollama](https://ollama.com) 0.40 or newer and one 3.3 GB model:

```
ollama pull qwen3-vl:4b-instruct
```

**Known limits**
- On the one laptop tested (Core Ultra 7 155U, no graphics card), reading a window took about 31 seconds, and longer the first time.
- Correct on 20 of 20 test screens, but those were staged. Expect mistakes in real use, and use "Part of my task" when it is wrong.
- "Stuck" means nothing on screen has moved. It does not judge progress.
- The paste check can accept a weak quote. Each quote is shown so you can judge.
- The session history is stored unencrypted on your PC until you delete it.

**New in 0.3.0**
- A new home screen: your last 7 days, a start button, and a bookshelf where every session is a book. Click one for that session's own stats.
- A library with a shelf for each week, and a stats page for 7 days, 30 days or all time.
- Time is relabeled as soon as an app or page is judged, and every page you visit gets judged, even a short visit.
- The receipt is gone. Sessions from older versions are kept and show up on the shelf.
