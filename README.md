# Neon Duel

Neon Duel is a one-on-one 3D first-person arena shooter that runs in the browser. You fight a computer-controlled opponent using the keyboard, take cover behind pillars, collect health packs, and try to be the first to win three rounds.

## Contents

- [Getting Started](#getting-started)
- [Startup Options](#startup-options)
- [Controls](#controls)
- [How to Play](#how-to-play)
- [Heads-Up Display](#heads-up-display)
- [Pause and Match Results](#pause-and-match-results)
- [Project Structure](#project-structure)
- [Customization and Debugging](#customization-and-debugging)
- [Troubleshooting](#troubleshooting)
- [Credits](#credits)

## Getting Started

### Requirements

- A modern desktop browser with WebGL support, such as Chrome, Edge, or Firefox
- A keyboard

The game is a set of static files. Three.js is bundled in the `vendor` folder, so the game runs offline with no installation or build step.

### Open the game directly

1. Open the `neon_duel` folder in your file manager.
2. Double-click `index.html`, or drag it into a browser window.

You can also open it from a terminal in the project folder:

```powershell
# Windows (PowerShell)
start index.html
```

```bash
# macOS
open index.html

# Linux
xdg-open index.html
```

Keep `index.html` in the same folder as the other game files and the `vendor` folder.

### Run with a local web server

A local server is optional and can be handy while editing the game. Run one of these commands from the project folder.

**With Python:**

```bash
python -m http.server 8000
```

On some systems the command is `python3 -m http.server 8000` or, on Windows, `py -m http.server 8000`.

**With Node.js** (requires an internet connection the first time):

```bash
npx http-server -p 8000 -c-1
```

Then open [http://localhost:8000](http://localhost:8000) in your browser. Press `Ctrl+C` in the terminal to stop the server.

## Startup Options

The main menu appears when the game loads. Choose an opponent and a difficulty, then start the match. The defaults are **Sentinel** on **Normal**.

| Option | Mouse | Keyboard |
| --- | --- | --- |
| Choose opponent | Click an opponent card | `↑` / `↓` |
| Choose difficulty | Click Easy, Normal, or Hard | `←` / `→` |
| Start the match | Click **Enter Arena** | `Space` or `Enter` |

Your choices are kept when you return to the menu and reset to the defaults when you reload the page.

### Opponents

Each opponent has its own look and fighting style. The menu shows a short description and ratings out of 5.

| Opponent | Style | Health | Speed | Power | Description |
| --- | --- | --- | --- | --- | --- |
| **Sentinel** (default) | Balanced | 3/5 | 3/5 | 3/5 | Combat robot with steady aim and even stats. |
| **Zorblax** | Agile | 2/5 | 5/5 | 2/5 | Quick alien that dodges often but has less health. |
| **Magma Golem** | Tank | 5/5 | 1/5 | 5/5 | Slow and tough. Its fireballs hit hard. |
| **Wisp Drone** | Burst fire | 2/5 | 4/5 | 3/5 | Hovering drone that fires in three-shot bursts. |

The following traits apply at every difficulty. Multipliers scale the base values of the chosen difficulty, and a lower shot delay means more frequent attacks.

| Opponent | Health | Hits to defeat | Speed | Damage | Shot delay | Dodge | Shots per attack | Shot speed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Sentinel | 100 | 9 | ×1.0 | ×1.0 | ×1.0 | ×1.0 | 1 | 30 m/s |
| Zorblax | 80 | 7 | ×1.3 | ×0.9 | ×0.9 | ×1.6 | 1 | 33 m/s |
| Magma Golem | 150 | 13 | ×0.7 | ×1.6 | ×1.5 | ×0.2 | 1 | 25.5 m/s |
| Wisp Drone | 90 | 8 | ×1.1 | ×0.55 | ×1.8 | ×1.1 | 3 | 34.5 m/s |

"Hits to defeat" assumes the opponent does not heal during the round. The Wisp Drone's three shots are 0.14 seconds apart, and its shot delay applies between bursts.

### Difficulty

Difficulty sets how fast, accurate, and dangerous the opponent is. These are the base values before opponent multipliers are applied.

| Setting | Easy | Normal (default) | Hard |
| --- | --- | --- | --- |
| Movement speed | 4.5 m/s | 6 m/s | 7.5 m/s |
| Damage per shot | 7 | 10 | 12 |
| Shot delay | 1.25 s | 0.85 s | 0.6 s |
| Aim error | ±6.3° | ±3.7° | ±2.0° |
| Reaction time | 0.8 s | 0.5 s | 0.3 s |
| Dodge chance | 10% | 35% | 60% |
| Target leading | 20% | 55% | 90% |

- **Easy:** The opponent moves slowly, aims loosely, and takes longer to react.
- **Normal:** A middle ground in speed, damage, and accuracy.
- **Hard:** The opponent moves and fires quickly, aims precisely, and often dodges your shots.

Reaction time is how long the opponent must have you in sight before it can fire. Target leading is how far ahead of your movement it aims. The actual delay between attacks varies by up to 20% in either direction.

### Combined opponent stats

Damage is rounded to a whole number, and dodge chance is capped at 90%. The values below use the same rounding as the in-game display.

| Opponent | Difficulty | Speed (m/s) | Damage | Shot delay | Dodge |
| --- | --- | --- | --- | --- | --- |
| Sentinel | Easy | 4.5 | 7 | 1.25 s | 10% |
| Sentinel | Normal | 6.0 | 10 | 0.85 s | 35% |
| Sentinel | Hard | 7.5 | 12 | 0.60 s | 60% |
| Zorblax | Easy | 5.9 | 6 | 1.13 s | 16% |
| Zorblax | Normal | 7.8 | 9 | 0.77 s | 56% |
| Zorblax | Hard | 9.8 | 11 | 0.54 s | 90% |
| Magma Golem | Easy | 3.1 | 11 | 1.88 s | 2% |
| Magma Golem | Normal | 4.2 | 16 | 1.27 s | 7% |
| Magma Golem | Hard | 5.3 | 19 | 0.90 s | 12% |
| Wisp Drone | Easy | 5.0 | 3 × 4 | 2.25 s | 11% |
| Wisp Drone | Normal | 6.6 | 3 × 6 | 1.53 s | 39% |
| Wisp Drone | Hard | 8.3 | 3 × 7 | 1.08 s | 66% |

## Controls

| Key | Action |
| --- | --- |
| `↑` | Move forward |
| `↓` | Move backward |
| `←` / `→` | Turn left or right |
| `Space` | Fire (hold for rapid fire) |
| `P` or `Esc` | Pause or resume |
| `M` | Mute or unmute sound |
| `H` | Switch between the full and compact HUD |

Tap `←` or `→` briefly for fine aim adjustments. Turning also slows down when your aim is close to the opponent.

## How to Play

### Rounds

- Each round begins with a three-second countdown.
- A round ends when either fighter's health reaches zero. There is no time limit.
- The first fighter to win three rounds wins the match.
- Health and health packs reset every round, and starting positions rotate between three pairs of spawn points.

### Your fighter

| Stat | Value |
| --- | --- |
| Health | 100 |
| Damage per shot | 12 |
| Time between shots | 0.28 s |
| Shot speed | 70 m/s |
| Movement speed | 9 m/s (75% of that when moving backward) |

Ammunition is unlimited.

### Arena and health packs

- The arena is 48 × 48 meters with a symmetrical layout of pillars and walls that block movement and shots.
- Four green health packs sit along the middle of the arena.
- Walking over a pack while hurt restores up to 35 health. The pack respawns after 15 seconds.
- Both you and the opponent can use health packs.

### Opponent behavior

- The opponent hunts you down when it cannot see you.
- In combat it strafes, closing in when you are far away and backing off when you get close.
- It may dodge when you fire toward it.
- At half health or below, it heads for a nearby available health pack.

## Heads-Up Display

| Element | What it shows |
| --- | --- |
| Scoreboard | Rounds won, current round, and elapsed round time |
| Minimap | You (cyan arrow), the opponent (red dot), cover, available health packs (green), and shots. A dashed line means the opponent can see you. |
| Health and weapon | Your health and whether your weapon is ready to fire |
| Opponent meter | The opponent's health and its distance from you |
| Crosshair | Turns red when aimed at the opponent with a clear line of fire. An amber marker flashes on a hit. |
| Opponent tag | The opponent's name and health above it when it is in view |
| Direction indicators | A red arrow points toward the opponent when it is off to the side or behind you. A red arc shows where a hit came from. |
| Alerts | Warnings for incoming fire, low health (30 or below), and the opponent seeking health, plus round status |

The full HUD adds three more panels. Press `H` to hide or show them.

- **Opponent panel:** Current action, line of sight, time until the next shot, and the opponent's stats for this match.
- **Event feed:** Recent events such as hits, near misses, dodges, and healing.
- **Combat stats:** Accuracy, damage dealt, damage taken, and the number of available health packs.

## Pause and Match Results

### Pause menu

Press `P` or `Esc` to pause. The game also pauses automatically when the browser window loses focus.

- **Resume:** Continue playing. You can also press `P`, `Esc`, `Space`, or `Enter`.
- **Quit to menu:** Abandon the match and return to the main menu.

### Results screen

When the match ends, the results screen shows the outcome, final score, accuracy, shots fired, and total playing time.

- **Rematch:** Play again with the same opponent and difficulty. You can also press `Space` or `Enter`.
- **Main menu:** Return to the menu to change your choices. You can also press `Esc`.

## Project Structure

```text
neon_duel/
├── index.html             Page layout for the menus and HUD
├── style.css              Styling for the menus and HUD
├── game.js                Arena, input, combat, opponent AI, audio, and match flow
├── avatars.js             Opponent definitions, stats, and 3D models
├── hud.js                 Status panels, event feed, alerts, and floating text
└── vendor/
    ├── three.min.js       Three.js r160
    └── three-LICENSE      Three.js MIT license
```

## Customization and Debugging

Reload the page after editing any file.

- **Difficulty and player stats:** Edit `LEVELS` and the constants at the top of `game.js`, such as `WIN_ROUNDS`, `PLAYER_SPEED`, and `PLAYER_DAMAGE`.
- **Arena layout:** Edit `OBSTACLES` and `SPAWNS` in `game.js`.
- **Opponents:** Edit the entries in `window.ENEMY_AVATARS` at the end of `avatars.js`.

To inspect the current match, run this in the browser console:

```js
neonDuel.state
```

It returns a snapshot of the game state, score, stats, and both fighters' positions and health.

## Troubleshooting

- **"WebGL unavailable":** Enable hardware acceleration in your browser settings and reload the page. Make sure `vendor/three.min.js` is present.
- **Keys do nothing:** Click inside the game window to give it focus.
- **No sound:** Press `M` during a match to check that sound is on, and confirm the browser tab is not muted.
- **Some HUD details are missing:** Press `H` to restore the full HUD. The opponent's stats and the on-screen control hints are hidden in smaller windows, so enlarge the window to see them.
- **A deprecation warning about `three.min.js` in the console:** This comes from the bundled Three.js build and does not affect gameplay.

## Credits

3D rendering is powered by [Three.js](https://threejs.org/), distributed under the MIT license. See [`vendor/three-LICENSE`](vendor/three-LICENSE).
