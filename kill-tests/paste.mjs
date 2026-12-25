// Phase 4 check: false criteria must come back unverified. node kill-tests/paste.mjs <model> [port]
import { readFileSync } from 'node:fs'
import { ollamaTransport, Provider } from '../src/main/provider.ts'
const [, , model, port = '11435'] = process.argv
const p = new Provider(ollamaTransport(`http://127.0.0.1:${port}`, model))
const ESSAY = `Causes of the French Revolution

The French Revolution was caused above all by a fiscal crisis that the monarchy could not solve without giving up political control. By 1788 roughly half of royal revenue went to servicing debt, much of it from the American war.

The tax system made this worse. The nobility and clergy held many exemptions, so the burden fell on the Third Estate, who had the least ability to pay. Attempts at reform by Turgot, Necker and Calonne were each blocked by privileged groups.

Food prices turned a political crisis into a popular one. After the failed harvest of 1788, bread took up most of a Paris labourer's wages by the spring of 1789.

I still need to add a paragraph about the Enlightenment and find some sources to cite.`
const f = (n) => readFileSync(`${import.meta.dirname}/samples/${n}`, 'utf8')
// [task, text, [criterion, should it count as met or partial?]]
const cases = [
  ['Write an essay on the causes of the French Revolution', ESSAY, [['States a clear thesis', true], ['Explains the tax system as a cause', true], ['Cites at least two sources', false], ['Includes a counterargument', false], ['Discusses Enlightenment ideas', false], ['At least 500 words', false], ['At least 100 words', true]]],
  ['Fix the bug in my Python CSV parser', f('parser.py'), [['Handles quoted commas', false], ['Has a test for quoted fields', false]]],
  ['Fix the bug in my Python CSV parser', f('parser_fixed.py'), [['Uses the csv module to parse', true], ['Has a test for quoted fields', true], ['Has type hints', false]]]
]
let falsePass = 0, falseN = 0, missed = 0, trueN = 0
for (const [task, text, crit] of cases) {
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
