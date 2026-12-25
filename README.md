# WorkReceipt

Status: pre-build. Specification only, no working app yet. See [STATUS.md](STATUS.md).

A Windows desktop app that watches your screen during a work session you start, compares what you are doing with the task you declared, notices when you are off track or stuck, and ends with a receipt: claimed time, focused time, and output checked against your own definition of done.

In local mode, AI runs through Ollama on your machine and screenshots never leave it. You can instead bring your own API key, or turn AI off.

## Similar tools

Screen-vs-task judging already exists. This comparison comes from our initial research and must be rechecked before submission (see [open questions](docs/OPEN_QUESTIONS.md)).

- FocusDragon (Mac): screenshots judged by a cloud model, closes distractions.
- Hawser, AimlockAI (Windows): watch the screen and notify.
- RescueTime, Rize: log and categorize apps and sites.

What we do differently: local by default on Windows, separate detection of being stuck as opposed to being off task, and a receipt that checks output instead of assuming it.

## Docs

[Product](docs/PRODUCT.md) | [Architecture](docs/ARCHITECTURE.md) | [Privacy](docs/PRIVACY.md) | [Decisions](docs/DECISIONS.md) | [Open questions](docs/OPEN_QUESTIONS.md) | [Build log](docs/BUILD_LOG.md)
