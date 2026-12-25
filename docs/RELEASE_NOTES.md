WorkReceipt for Windows 10 and 11 (x64).

You set a task, work, and get told when you are off track or stuck. At the end you paste your work and get a receipt that checks it against your own definition of done.

**Install:** download `WorkReceipt-Setup-0.1.1.exe` and run it. The installer is not signed, so Windows may warn you about an unknown publisher.

**AI off** needs nothing else. You mark which apps are part of your task.

**Local AI** needs [Ollama](https://ollama.com) 0.40 or newer and one 3.3 GB model:

```
ollama pull qwen3-vl:4b-instruct
```

**Known limits**
- On the one laptop tested (Core Ultra 7 155U, no graphics card), reading a window took about 31 seconds, and longer the first time.
- Correct on 20 of 20 test screens, but those were staged. Expect mistakes in real use, and use "Part of my task" when it is wrong.
- "Stuck" means nothing on screen has moved. It does not judge progress.
- The paste check can accept a weak quote. The receipt shows each quote so you can judge.
- The session history is stored unencrypted on your PC until you delete it.

**Changed since 0.1.0:** a pause after a stuck alert no longer puts you straight back to "Stuck", and the receipt's notes come from fixed rules because the model's were unreliable.
