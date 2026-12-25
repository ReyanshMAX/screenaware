# Open questions

| Question | Decided by | When |
|---|---|---|
| Does paper mode work with real notes? Head-down is detected, but no trial used paper | User, in a real session | Phase 3 |
| Do the score weights feel right in real use? | User | After a real 30-minute session |
| Longest paste the local model can check in reasonable time? | Claude, by measuring | Phase 4 |
| Does the unsigned installer trigger SmartScreen, and what do judges need to be told? | Claude, by testing | Phase 6 |

## Answered

| Question | Answer |
|---|---|
| How long does one frame take on the Envy? | 4b: 31s median warm on the iGPU, 72s on CPU |
| Is accuracy at least 85%? | Yes for 4b, 20 of 20 on staged screens |
| Are AI progress claims possible? | Not from the model alone (3 of 6 pairs). Comparing on-screen text gets 6 of 6, so code finds the progress and the model words it |
| Do both native modules work in a packaged build? | Yes |
| Is head direction at least 80% reliable? | Yes, 28 of 30 |
| Is 0.6 the right confidence cutoff? | No cutoff. The lowest scores were correct |
| Are the competitor claims accurate? | Partly. Hawser is also local by default on Windows, so that is not our difference. FocusDragon's FAQ says it uses text, not screenshots. README corrected |
| Where is the web replay hosted? | Vercel, plain for now |
