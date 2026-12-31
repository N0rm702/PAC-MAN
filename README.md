# PAC-MAN // 90s Arcade Edition

A zero-dependency retro 90s arcade Pac-Man game built with **HTML5 Canvas**, **vanilla JavaScript**, **CSS**, and the **Web Audio API**.

### Live Demo
**[Play Now — pac-man-pi-wine.vercel.app](https://pac-man-pi-wine.vercel.app/)**

---

## Screenshots

| Main Menu | Gameplay |
| :---: | :---: |
| ![Main Menu](docs/screenshots/main-menu.jpg) | ![Gameplay](docs/screenshots/gameplay.jpg) |

| Rewards — Avatars | Rewards — Background Skins |
| :---: | :---: |
| ![Rewards Avatars](docs/screenshots/rewards-avatars.jpg) | ![Rewards Backgrounds](docs/screenshots/rewards-backgrounds.jpg) |

---

## Features
- **Authentic 90s Arcade Visuals:** Integer-scaled `448×576` pixelated canvas, custom built-in 8×8 bitmap font (zero blur even offline), double-line neon maze walls, optional CRT scanlines, and faithful animated pixel sprites.
- **Custom Pixel-Art Level Backgrounds:** 5 rotating stage backgrounds—**Sky Angel**, **Brick Face**, **Fire Dither**, **Gold Willow**, and **Forest Song**—rendered vividly behind translucent neon maze walls, slimmed pellet halos, and compact contact drop-shadows.
- **Classic Arcade Gameplay:** Buffered directional turns with smooth corner-cutting, horizontal tunnel wrap-around with ghost slowdown, classic Scatter / Chase / Frightened / Eaten ghost AI (**Blinky** with Cruise Elroy speedup, **Pinky**, **Inky**, and **Clyde**), escalating bonus fruits, an extra life at 10,000 points, and persistent `localStorage` high score.
- **High-Score Rewards System:** Unlock and equip **7 playable avatars** and a **Mona Lisa background skin** directly from **`REWARDS`** (`AVATARS` and `BG SKINS` tabs) or through **`SELECT AVATAR`** after clicking **`START`**, complete with mid-game unlock toasts, chimes, and progress bars.
- **Full Menus & Independent Chiptune Audio:** Complete **Main Menu** (`START`, `REWARDS`, `SETTINGS`, `QUIT`), interactive **Pause Menu**, and synthesized **Web Audio API** background music and sound effects with separate ON/OFF toggles and `0%–100%` volume sliders saved across sessions.
- **Desktop & Mobile Ready:** Supports keyboard (`Arrows`/`WASD`, `Enter`, `P`/`Esc`), mouse hover/click, touch D-pad, and swipe controls.

---

## Rewards & Unlock Milestones

| Reward | Type | Unlock High Score | Notes |
| :--- | :--- | ---: | :--- |
| **Classic** | Avatar | Default (`0 PTS`) | Original pixel Pac-Man & classic pixel ghosts |
| **3D Pac-Man** | Avatar | `500 PTS` | Includes matching **glossy 3D ghosts** |
| **Sonic** | Avatar | `1,500 PTS` | Pixel Sonic with bouncy run animation |
| **Egg Bot** | Avatar | `2,500 PTS` | Classic retro Robotnik |
| **Jet Bot** | Avatar | `4,000 PTS` | Jetpack Robotnik with hover animation |
| **Run Bot** | Avatar | `6,000 PTS` | Sprinting Robotnik |
| **Mona Lisa** | Background Skin | `8,000 PTS` | Pixelated Mona Lisa with warm gold neon maze walls |
| **Mecha Bot** | Avatar | `10,000 PTS` | Mecha-arms Robotnik |

---

## Controls

| Action | Desktop | Mobile |
| :--- | :--- | :--- |
| Move / Navigate Menus | `Arrow Keys` or `WASD` | Touch D-pad / Swipe |
| Confirm / Start | `Enter`, `Space`, or Click | Tap `GO` or Tap Button |
| Pause / Resume | `P` or `Esc` | Tap `PAUSE` |
| Preview Stage BG (Menu) | `1`–`5` or `< STAGE >` arrows | Tap `<` / `>` arrows |
| Switch Rewards Tabs | `Left` / `Right` / `Tab` | Tap `AVATARS` / `BG SKINS` |

---

## Project Structure

```text
pacman-arcade/
├── index.html          # Arcade cabinet shell & canvas entry point
├── style.css           # CRT bezel, scanlines, and responsive styling
├── js/
│   ├── font.js         # Built-in 8x8 pixelated arcade bitmap font
│   ├── sprites.js      # Classic Pac-Man, ghosts, and fruit pixel matrices
│   ├── avatars.js      # Reward avatar catalog, unlocks, and rendering
│   ├── audio.js        # Web Audio API chiptune music & SFX synthesizer
│   ├── maze.js         # 28x31 arcade maze, 5 stage themes & Mona Lisa BG
│   └── game.js         # Game loop, physics, ghost AI, menus, and UI
├── assets/             # Stage backgrounds & extracted transparent sprites
└── docs/screenshots/   # README screenshots
```

---

## Run Locally

Serve the folder with any static HTTP server:

```bash
python -m http.server 8765
```

Then open **http://127.0.0.1:8765** in your browser.
