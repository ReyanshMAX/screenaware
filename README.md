# screenaware

A Windows desktop app that watches your screen during a work session you start, compares what you are doing with the task you declared, notices when you are off track or stuck, and keeps each session as a book on your shelf: open one to see how focused you were, where the time went, and whether your work meets your own definition of done.

In local mode, AI runs through Ollama on your machine and screenshots never leave it. You can instead bring your own API key, or turn AI off.

## Run it

Download the [latest installer](https://github.com/ReyanshMAX/screenaware/releases/latest) for Windows 10 or 11. It is not signed, so Windows may warn you.

To build it yourself you need Node 22.12+:

```
npm install
npm run pack
release\win-unpacked\screenaware.exe
```

AI off works with nothing else installed. For local AI, install [Ollama](https://ollama.com) 0.40 or newer and run `ollama pull qwen3-vl:4b-instruct` (3.3 GB). The app starts its own Ollama process so it can use an Intel integrated GPU, which stock Ollama skips.

Test results and known problems are in [STATUS.md](STATUS.md).

## Similar tools

Judging a screen against a task is not new. Checked by web search on Dec 24, 2026, from listings and the makers' own pages, not by using the products:

- [Hawser](https://alternativeto.net/software/hawser/about/) (Windows): nudges you when your screen drifts from your task. Its [privacy policy](https://cookimpactsoftware-site.pages.dev/privacy.html) says analysis is local by default, with an optional cloud mode.
- [FocusDragon](https://focusdragon.vercel.app/faqs) (Mac): a blocker with an optional AI check. Its FAQ says text only, no screenshots.
- [aimlock.ai](https://addons.mozilla.org/addon/aimlockai-browser-extension/): a desktop app with a browser extension that sends the active tab for distraction detection.
- [Prove It](https://www.producthunt.com/products/prove-it): blocks distractions until AI accepts proof that the work is done.
- [FocusTrack](https://focustrack.vercel.app) (Mac): optional local vision through Ollama.

What we have not found elsewhere in one tool: treating being stuck as different from being off task, and a session summary that checks pasted work against your own criteria, with a quote for each claim and "unverified" when there isn't one.

## Docs

[Product](docs/PRODUCT.md) | [Architecture](docs/ARCHITECTURE.md) | [Privacy](docs/PRIVACY.md) | [Decisions](docs/DECISIONS.md) | [Open questions](docs/OPEN_QUESTIONS.md) | [Build log](docs/BUILD_LOG.md) | [Submission draft](docs/SUBMISSION.md)
