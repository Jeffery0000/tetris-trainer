# Tetris Trainer

Learn the Mech Heart opener and its infinite loop: https://jeffery0000.github.io/tetris-trainer/

- `js/engine.js` board, rotation, spins
- `js/tetrio.js` TETR.IO Season 2 attack, B2B Surge, Blitz, VS score, garbage, finesse
- `js/mech.js` every Mech Heart bag and the coach
- `js/bot.js` the Versus opponent, `js/ranks.js` its ranks with real TETRA LEAGUE averages
- `js/match.js` how a match looks: countdown, KO, results
- `js/game.js` rules of one game, `js/app.js` screen and keys, `js/sound.js` sounds
- `python serve.py` runs it locally on port 8123. `node test/sim.js 10 46` and `node test/friendly.js begin 30 3` test the coach.

The long Mech Heart opener and loop follow the tutorial by int-asterisk-p: https://www.bilibili.com/opus/1082451171610722310
The short opener follows the guide by Naru: https://www.youtube.com/watch?v=ucR4c_Jnz3o
SDPC, Stickspin and New DT Cannon boards: https://four.lol. MS2 boards: https://harddrop.com/wiki/Mountainous_Stacking_2
`node test/find.js sdpc 14` and `node test/finder.js sdpc 40` check the opener finder (`sdpc:m` for the mirror side). More tests: `node test/openers.js ms2 50 0`, `node test/coach.js six 100 1`, `node test/modes.js dig 10 3`, `node test/tetrio.js`, `node test/versus.js s 4` (bot stats against the real rank).
