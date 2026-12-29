<h1 align="center">
  <img src="public/mark.svg" width="40" height="40" align="center" alt=""> mantistype
</h1>

<p align="center">
  A quiet place to practice typing and work on the words that slow you down.
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/practice-paper.png">
    <img src="docs/practice-obsidian.png" width="100%" alt="A timed typing test with live speed, a caret in the word easy, and the Y key highlighted on the keyboard.">
  </picture>
</p>

## How practice works

Start typing and the controls fade away. Your pace stays above the text, and the keyboard shows which finger to use next.

| Practice | What you can do |
| --- | --- |
| **Pick a pace** | Race the clock, choose a word count, or practice without a timer in Zen. |
| **Build precision** | Start with keyboard row drills, follow a pace marker, or take an Expert or Master challenge. |
| **Choose your text** | Choose from 2,000 English words, 54 passages and 66 code exercises in eight languages, or bring your own text. |
| **Practice what trips you up** | Repeat a passage, practice just the missed words, or let Adaptive bring back difficult phrases. |
| **Make it yours** | Switch between six themes, change the font and choose a keyboard layout that matches your own. |
| **Review a test** | See how your speed changed, where mistakes happened, and which keys need attention. |

**Leaderboard** sits beside Stats. Browse registered players by format and time period, then select a name to explore their records.

**Alt + S** opens Settings. **Alt + Q** opens quick appearance. Press **Esc** to search commands.
See the [practice and shortcut guide](docs/practice-guide.md) for training ideas, scoring and controls.

<details>
  <summary><strong>See a sample 15-second report</strong></summary>
  <br>
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/results-paper.png">
    <img src="docs/results-obsidian.png" width="100%" alt="Example report showing 86 words per minute, 96% accuracy and four errors marked on the speed graph.">
  </picture>
</details>

**Learn** brings together a guided course, weak-key review, speed workouts, books, coding and keypad practice. See the [studio guide](docs/learn.md) for a route through the exercises.

Guests can practice and see their results immediately. Sign in for history, account sync, shared rooms and eligible public scores.

## Built with

- **Interface** · React, TypeScript, Tailwind CSS, Lucide and Vite
- **Typing and feedback** · SVG keyboard, Web Audio, Web Workers for scoring, and Workbox for offline practice
- **Accounts and history** · Node.js, Express, MongoDB and Zod
- **Testing** · Vitest, Playwright and axe-core

---

<p align="center">
  I built mantistype for my own daily practice. I hope you enjoy using it, too.<br>
  More features are on the way. Stay tuned!<br><br>
  <strong><a href="https://github.com/Rajdeep582">Rajdeep Biswas</a></strong>
</p>
