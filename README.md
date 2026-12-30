# Ghostline

An HTML/JS attempt to accurately recreate Pac-Man gameplay — movement, ghost AI, frightened mode, Elroy speedup, and the original's quirks (corner-cutting, tunnel slowdowns, red zones, the level-256 end bug). 

![Ghostline title screen](screenshots/titleScreen.jpg)

![Info panel — player/ghost speed and scatter/chase](screenshots/infoScreen.jpg)

![Ghost pathing diagram](screenshots/pathingInfo.jpg)

![Easy Map](screenshots/easyMap.jpg)

![Medium Map](screenshots/mediumMap.jpg)

![Hard Map End-Bug](screenshots/hardMap.jpg)

### Maps

The classic 80s layout, plus generated easy, medium, and hard maps:

## Repository layout

| Path | What it is |
| --- | --- |
| `index.html`, `style.css` | Game page and styling |
| `js/` | Game code: `config`, `coords`, `state`, `maps`, `player`, `ghosts`, `rules`, `render`, `input-ui`, `main`, `info-panel`, `god-faces`, `audio` |
| `maps/` | Map JSON: `80s`, `easy`, `medium`, `hard`, `ghosthouse` |
| `bibles/` | `gamebible` — canonical record of Ghostline as it behaves; `pacbible` — reference record of the original 1980 game |
| `mapgen/` | Map generator (`mapgen.js`, `rules-check.js`, `gen-batch.js`) |
| `music/` | The "Abale Ndikuwuzeni" ABC song and its demo player |
| `screenshots/` | Screenshots used in this README |

## Credit

By gregg durishan. Special thanks to
[Jamey Pittman](https://www.gamedeveloper.com/design/the-pac-man-dossier),
[Chris Lomont](https://www.lomont.org/software/games/pacman/PacmanEmulation.pdf),
[Shaun Lebron](https://shaunlebron.github.io/pacman-mazegen/), and
[Gasper Nali](https://www.youtube.com/watch?v=0cmWi0vn5Y4).

Ghostline is licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). 
PAC-MAN™ & © 1980 Bandai Namco Entertainment Inc. 
PAC-MAN and all related characters and elements are trademarks of and © Bandai Namco Entertainment Inc. 
