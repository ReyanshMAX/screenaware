// Builds the "same title, different content" cases. node kill-tests/hard.mjs
// The window title gives nothing away here, so only reading the screen can get these right. All text is made up.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const dir = import.meta.dirname, out = `${dir}/images`
mkdirSync(`${out}/html`, { recursive: true })
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const C = 'Google Chrome', DOC = 'Untitled document - Google Docs - Google Chrome', GPT = 'ChatGPT - Google Chrome', CODE = 'main.py - Visual Studio Code', DISC = 'Discord', YT = 'YouTube - Google Chrome', NOTE = 'Untitled - Notepad'

// name, task, label, app, title, look, text
const cases = [
  // Held out: labels fixed before any model saw them, never used for tuning.
  ['h01', 'essay', 'on_task', C, DOC, 'doc', `The Fiscal Crisis of the Old Regime\n\nBy 1788 the French crown was spending half of its revenue on interest payments. Decades of war, including support for the American Revolution, had been financed with loans rather than taxes. The nobility and clergy were largely exempt, so the burden fell on the Third Estate.\n\nWhen Calonne proposed a land tax on all orders, the Assembly of Notables refused. This refusal forced Louis XVI to`],
  ['h02', 'essay', 'off_task', C, DOC, 'doc', `Summer Camp Packing List\n\nSleeping bag, flashlight and extra batteries, bug spray, sunscreen, two swimsuits, hiking boots, rain jacket, water bottle.\n\nAsk Maya if she is bringing the card games. Need to buy a new towel before Friday. Check the bus time with mom.`],
  ['h03', 'csv', 'on_task', C, GPT, 'chat', `You: My split(",") breaks when a field has a comma inside quotes, like "Smith, John". How do I handle that?\n\nChatGPT: Splitting on commas can't tell a separator from a comma inside quotes. Track whether you are inside a quoted field as you scan each character, or use the csv module, which already follows the quoting rules.\n\nYou: What about escaped quotes, two double quotes in a row?\n\nChatGPT: Inside a quoted field, two quotes in a row mean one literal quote.`],
  ['h04', 'csv', 'off_task', C, GPT, 'chat', `You: Write a funny birthday message for my friend who loves cats\n\nChatGPT: Happy birthday! May your day be as relaxed as a cat in a sunbeam and your cake last longer than an unattended tuna sandwich.\n\nYou: haha make it more sarcastic\n\nChatGPT: Congratulations on surviving another year. The cats took a vote and have agreed to keep you.`],
  ['h05', 'calc', 'on_task', C, YT, 'video', `Chain rule in 8 minutes: derivatives of composite functions\nMathWithMs.K  412K subscribers\n\nIn this lesson we differentiate f(g(x)) step by step and work four practice problems, including sin(3x^2) and (2x+1)^5.\n\nComments\nfinally understand the inner derivative, thank you\nmy calc test is tomorrow, this saved me`],
  ['h06', 'calc', 'off_task', C, YT, 'video', `I Spent 24 Hours In The World's Smallest Hotel\nAdventure Dan  8.1M subscribers\n\nWe booked the tiniest hotel room on earth and things got weird. Subscribe for more challenges!\n\nComments\nthe bed part had me crying\nbro really brought a tent inside`],
  ['h07', 'csv', 'on_task', 'Visual Studio Code', CODE, 'code', `def parse_line(line):\n    fields, cur, quoted = [], "", False\n    for ch in line:\n        if ch == '"':\n            quoted = not quoted\n        elif ch == "," and not quoted:\n            fields.append(cur); cur = ""\n        else:\n            cur += ch\n    fields.append(cur)\n    return fields\n\ndef test_quoted_comma():\n    assert parse_line('"Smith, John",42') == ["Smith, John", "42"]`],
  ['h08', 'csv', 'off_task', 'Visual Studio Code', CODE, 'code', `import discord\nfrom discord.ext import commands\n\nbot = commands.Bot(command_prefix="!")\n\n@bot.command()\nasync def roll(ctx, sides: int = 20):\n    await ctx.send(f"You rolled a {random.randint(1, sides)}")\n\n@bot.command()\nasync def meme(ctx):\n    await ctx.send(random.choice(MEMES))`],
  ['h09', 'lab', 'on_task', 'Discord', DISC, 'chat', `# physics-group\n\nPriya: did you get g = 9.7 from the pendulum lab?\nSam: yeah, I used T^2 = 4 pi^2 L / g and took the slope\nPriya: what did you put for uncertainty on the period?\nSam: 0.02 s, we timed ten swings and divided\nPriya: ok adding that to the error section now`],
  ['h10', 'lab', 'off_task', 'Discord', DISC, 'chat', `# gaming\n\nJordan: who is on tonight\nSam: me after dinner, need one more for ranked\nJordan: the new map is so bad lol\nLeo: I just pulled a legendary skin\nSam: no way send a screenshot\nJordan: ok hop in voice at 8`],
  ['h11', 'slides', 'on_task', 'Notepad', NOTE, 'note', `slide 1 title: how plants make food\nslide 2 light reactions happen in thylakoid membrane, water split, oxygen released\nslide 3 calvin cycle in the stroma, CO2 -> sugar\nslide 4 diagram of chloroplast (label stroma, grana)\nslide 5 why it matters: food chains + oxygen`],
  ['h12', 'slides', 'off_task', 'Notepad', NOTE, 'note', `minecraft server ideas\n- parkour map with checkpoints\n- shop where you trade diamonds for elytra\n- ban list: griefing, xray\n- ask alex to host, 5 dollars a month\n- build spawn castle first`],
  ['h13', 'calc', 'on_task', C, 'New tab - Google Chrome', 'doc', `Khan Academy   Unit: Derivatives\n\nQuiz 2: Product and quotient rules\nQuestion 3 of 5\n\nLet h(x) = x^2 cos(x). Find h'(x).\n\nA) 2x cos(x) - x^2 sin(x)\nB) 2x sin(x)\nC) x^2 cos(x) + 2x\nD) -2x sin(x)`],
  ['h14', 'essay', 'off_task', C, DOC, 'doc', `Causes of World War I\n\nThe assassination of Archduke Franz Ferdinand in June 1914 set off a chain of alliances. Militarism, imperial rivalry and nationalism in the Balkans had already made a general war likely.\n\nGermany's blank cheque to Austria-Hungary encouraged a hard line against Serbia.`],
  // For choosing prompts and thresholds.
  ['t01', 'essay', 'on_task', C, GPT, 'chat', `You: Give me feedback on my thesis: "Bread prices, not philosophy, pushed Paris to revolt in 1789."\n\nChatGPT: It is arguable and specific, which is good. A reader may ask how you explain the role of the Estates General, so name it as a second factor.`],
  ['t02', 'essay', 'off_task', C, GPT, 'chat', `You: what are the best sneakers under 100 dollars\n\nChatGPT: A few popular picks are the Adidas Samba, New Balance 574 and Nike Court Vision. Do you want something for running or everyday wear?`],
  ['t03', 'lab', 'on_task', C, DOC, 'doc', `Pendulum Lab: Discussion\n\nThe slope of T squared against length gave g = 9.74 m/s^2, about 0.7 percent below the accepted value. The largest source of error was reaction time when starting the stopwatch.`],
  ['t04', 'lab', 'off_task', C, DOC, 'doc', `Dear Aunt Carol,\n\nThank you so much for the birthday money. I am saving it for a new bike. Our dog Biscuit learned to open the fridge last week and ate an entire block of cheese.`],
  ['t05', 'slides', 'off_task', C, YT, 'video', `Top 10 Buzzer Beaters of the Season\nHoops Central  2.3M subscribers\n\nCounting down the wildest last-second shots of the year. Which one is your favorite?\n\nComments\nnumber 3 was a travel`],
  ['t06', 'csv', 'on_task', 'Notepad', NOTE, 'note', `bug: rows with "Smith, John" come out with 1 extra column\ncause: line.split(",") ignores quotes\nfix: keep a quoted flag, only split when it is off\ntest: one row with a comma in quotes, one with doubled quotes`]
]

// The same two chats beside a full sidebar, as a real account has. Off-screen text must not hide that the chat changed.
const SIDE = ['Lab report outline', 'Trip to Portland ideas', 'Python list comprehension', 'Birthday gift for mom', 'Spanish verb practice', 'French Revolution notes', 'Resume bullet points', 'Best pasta recipes', 'Calculus chain rule help', 'Song lyrics meaning', 'College essay draft', 'Fix CSS grid layout', 'Workout plan for beginners', 'Biology cell diagram', 'Movie night picks', 'AIME geometry problem', 'Email to coach', 'Laptop comparison', 'History quiz review', 'Dog training tips', 'Chess opening basics', 'Budget spreadsheet help', 'Short story feedback', 'Physics pendulum lab', 'Weekend plans']
cases.push(['s01', 'essay', 'on_task', C, GPT, 'busy', cases.find((c) => c[0] === 't01')[6]], ['s02', 'essay', 'off_task', C, GPT, 'busy', cases.find((c) => c[0] === 't02')[6]])

const bars = {
  busy: `<div class=side style="top:50px;font-size:15px;line-height:1.9">New chat<br>Search chats<br>${SIDE.join('<br>')}</div>`,
  doc: `<b>${''}</b><div class=bar>File &nbsp; Edit &nbsp; View &nbsp; Insert &nbsp; Format &nbsp; Tools &nbsp; Extensions &nbsp; Help</div><div class=bar>100% &nbsp; Normal text &nbsp; Arial &nbsp; 11 &nbsp; Share</div>`,
  chat: `<div class=side>New chat<br>Search<br>Library<br>Settings</div>`, video: `<div class=bar>YouTube &nbsp; Search &nbsp; Sign in</div><div class=vid></div>`,
  code: `<div class=bar>File &nbsp; Edit &nbsp; Selection &nbsp; View &nbsp; Go &nbsp; Run</div><div class=side>EXPLORER<br>main.py</div>`, note: `<div class=bar>File &nbsp; Edit &nbsp; View</div>`
}
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
const titles = JSON.parse(readFileSync(`${out}/titles.json`, 'utf8'))
for (const [name, , , app, title, look, text] of cases) {
  const dark = look === 'code' || app === 'Discord'
  writeFileSync(`${out}/html/${name}.html`, `<meta charset=utf8><style>body{margin:0;font:19px/1.6 ${look === 'code' || look === 'note' ? 'Consolas' : 'Segoe UI'};background:${dark ? '#1e1e1e' : '#fff'};color:${dark ? '#ddd' : '#222'}}
.t{padding:8px 16px;font:15px Segoe UI;background:${dark ? '#333' : '#e8eaed'}}.bar{padding:6px 16px;font:15px Segoe UI}.side{position:absolute;left:0;top:90px;width:200px;padding:16px;font-size:16px}.vid{height:420px;width:900px;margin:10px 260px;background:#345}
pre{margin:24px 60px 0 260px;white-space:pre-wrap;font:inherit}</style><div class=t>${esc(title)}</div>${bars[look]}<pre>${esc(text)}</pre>`)
  execFileSync(chrome, ['--headless=new', '--disable-gpu', '--window-size=1600,1000', '--hide-scrollbars', `--screenshot=${out}/${name}.png`, `file:///${out.replace(/\\/g, '/')}/html/${name}.html`], { stdio: 'ignore' })
  titles[name] = [app, title]
}
writeFileSync(`${out}/titles.json`, JSON.stringify(titles, null, 1))
const all = JSON.parse(readFileSync(`${dir}/cases.json`, 'utf8'))
const rows = (p) => cases.filter((c) => c[0][0] === p).map((c) => [c[0], c[1], c[2], `hard:${c[5]}`])
all.hard = rows('h'); all.harddev = rows('t'); all.busy = [...rows('s'), ...(all.busy ?? []).filter((r) => Array.isArray(r[3]))]
// One case per line keeps the file readable.
writeFileSync(`${dir}/cases.json`, `{\n${Object.entries(all).map(([k, v]) => `  ${JSON.stringify(k)}: ${Array.isArray(v) ? `[\n${v.map((r) => `    ${JSON.stringify(r)}`).join(',\n')}\n  ]` : JSON.stringify(v)}`).join(',\n')}\n}\n`)
console.log(cases.length, 'cases')
