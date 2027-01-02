# Ghostline

A Mobile-ready HTML/JS attempt to accurately recreate Pac-Man gameplay — movement, ghost AI, frightened mode, Elroy speedup, and the original's quirks (corner-cutting, tunnel slowdowns, red zones, the level-256 end bug).

**Live demo:** [greggdurishan.github.io/ghostline/](https://greggdurishan.github.io/ghostline/)

<p>
<a href="screenshots/titleScreen.jpg"><img src="screenshots/titleScreen.jpg" alt="Ghostline title screen" width="240"></a>
<a href="screenshots/infoScreen.jpg"><img src="screenshots/infoScreen.jpg" alt="Info panel — player/ghost speed and scatter/chase" width="240"></a>
<a href="screenshots/pathingInfo.jpg"><img src="screenshots/pathingInfo.jpg" alt="Ghost pathing diagram" width="240"></a>
</p>

<p>
<a href="screenshots/easyMap.jpg"><img src="screenshots/easyMap.jpg" alt="Easy Map" width="240"></a>
<a href="screenshots/mediumMap.jpg"><img src="screenshots/mediumMap.jpg" alt="Medium Map" width="240"></a>
<a href="screenshots/hardMap.jpg"><img src="screenshots/hardMap.jpg" alt="Hard Map End-Bug" width="240"></a>
</p>

## How to play

Use the **arrow keys** or **WASD** to move. On touch devices, touch and drag
anywhere in the game area — the joystick indicator stays centered on the
ghost house and shows the selected direction. The two menu buttons at the top
— **Controls** (map, level, speed, and sound) and **Info** (ghost and
scoring details) — open panels with more options. Use the live demo above,
or serve the folder locally with any static file server.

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
| `music/` | [Gasper Nali - Abale Ndikuwuzeni.abc](music/Gasper%20Nali%20-%20Abale%20Ndikuwuzeni.abc) and its [demo player](https://greggdurishan.github.io/ghostline/music/demo/) |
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
