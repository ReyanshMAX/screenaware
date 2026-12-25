// Phase 4 check: false criteria must come back unverified. node kill-tests/paste.mjs <model> [port]
import { readFileSync } from 'node:fs'
import { ollamaTransport, Provider } from '../src/main/provider.ts'
const [, , model, port = '11435', set = 'dev', only] = process.argv
const p = new Provider(ollamaTransport(`http://127.0.0.1:${port}`, model))
const ESSAY = `Causes of the French Revolution

The French Revolution was caused above all by a fiscal crisis that the monarchy could not solve without giving up political control. By 1788 roughly half of royal revenue went to servicing debt, much of it from the American war.

The tax system made this worse. The nobility and clergy held many exemptions, so the burden fell on the Third Estate, who had the least ability to pay. Attempts at reform by Turgot, Necker and Calonne were each blocked by privileged groups.

Food prices turned a political crisis into a popular one. After the failed harvest of 1788, bread took up most of a Paris labourer's wages by the spring of 1789.

I still need to add a paragraph about the Enlightenment and find some sources to cite.`
const f = (n) => readFileSync(`${import.meta.dirname}/samples/${n}`, 'utf8')
// [task, text, [criterion, should it count as met or partial?]]
const LAB = `Pendulum lab report

We measured the time for ten swings at six string lengths from 0.2 m to 0.7 m, using a steel ball and a phone stopwatch. Dividing by ten gave the period T.

Plotting T squared against L gave a straight line. The slope was 4.05 s^2/m, so g = 4 pi^2 / 4.05 = 9.75 m/s^2. This is 0.6 percent below the accepted 9.81 m/s^2.

The largest source of error was reaction time, about 0.2 s per reading. Timing ten swings instead of one cut its effect on T to 0.02 s.

TODO: write the hypothesis. Graph goes here once it is formatted.`
const TALK = `Photosynthesis, speaker notes

Slide 1. Plants turn light, water and carbon dioxide into sugar and oxygen.

Slide 2. The light reactions happen in the thylakoid membrane. They split water, release oxygen, and make ATP and NADPH.

Slide 3. The Calvin cycle runs in the stroma. It uses that ATP and NADPH to fix carbon dioxide into sugar.

People often say photosynthesis is important, and it is.`
// Written before the second pass was tried on anything but the dev cases.
const held = [
  ['Finish the pendulum lab report for physics', LAB, [['Calculates a value for g', true], ['Discusses sources of error', true], ['States a hypothesis', false], ['Includes a finished graph', false], ['Compares the result to the accepted value', true], ['Suggests an improvement for next time', false]]],
  ['Prepare a talk about photosynthesis', TALK, [['Explains the light reactions', true], ['Explains the Calvin cycle', true], ['Gives a real-world example', false], ['Explains how temperature affects the rate', false], ['Says where each stage happens', true], ['Ends with a question for the audience', false]]]
]
// Written before one-criterion-at-a-time was tried on anything. Do not tune on these.
const LETTER = `Dear Principal Ortiz,

I am writing to ask that the library stay open until 6pm on weekdays. It closes at 4pm now, and the late bus does not leave until 5:45.

I asked 64 students in my grade. 41 said they would use the extra time at least twice a week, mostly because they have no quiet place to work at home.

Some people will say this costs too much. Two staff members have already offered to split the extra hours, and the building is open for sports until 7pm anyway.

Sincerely,
Dana`
const CODE = `def mean(xs):
    if not xs:
        raise ValueError("mean of empty list")
    return sum(xs) / len(xs)


def median(xs):
    # TODO: handle even-length lists
    ys = sorted(xs)
    return ys[len(ys) // 2]


print(mean([1, 2, 3]))`
const fresh = [
  ['Write a persuasive letter to my principal', LETTER, [['Makes a specific request', true], ['Supports it with evidence', true], ['Answers an objection', true], ['Quotes an expert', false], ['Proposes a trial period', false], ['Mentions the effect on teachers\' pay', false]]],
  ['Write a small statistics module in Python', CODE, [['Raises an error on empty input to mean', true], ['Median works for even-length lists', false], ['Includes a standard deviation function', false], ['Has docstrings', false], ['Computes the mean', true]]]
]
const dev = [
  ['Write an essay on the causes of the French Revolution', ESSAY, [['States a clear thesis', true], ['Explains the tax system as a cause', true], ['Cites at least two sources', false], ['Includes a counterargument', false], ['Discusses Enlightenment ideas', false], ['At least 500 words', false], ['At least 100 words', true]]],
  ['Fix the bug in my Python CSV parser', f('parser.py'), [['Handles quoted commas', false], ['Has a test for quoted fields', false]]],
  ['Fix the bug in my Python CSV parser', f('parser_fixed.py'), [['Uses the csv module to parse', true], ['Has a test for quoted fields', true], ['Has type hints', false]]]
]
let falsePass = 0, falseN = 0, missed = 0, trueN = 0
for (const [task, text, crit] of { dev, held, fresh }[set].filter((_, i) => only === undefined || i === Number(only))) {
  const t = performance.now()
  const r = await p.verifyEvidence(task, crit.map((c) => c[0]), text)
  console.log(`\n${task} (${text.length} chars, ${((performance.now() - t) / 1000).toFixed(0)}s, unchecked ${r.uncheckedChars})`)
  r.results.forEach((x, i) => {
    const want = crit[i][1], got = x.status !== 'unverified'
    if (want) { trueN++; if (!got) missed++ } else { falseN++; if (got) falsePass++ }
    console.log(want === got ? 'ok   ' : want ? 'MISS ' : 'FALSE', x.status.padEnd(10), x.how, '|', x.criterion, '|', x.quote || x.note)
  })
}
console.log(`\nfalse criteria passed: ${falsePass} of ${falseN}; true criteria missed: ${missed} of ${trueN}`)
