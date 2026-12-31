# PAC-MAN // 90s Arcade Edition

A zero-dependency retro 90s arcade Pac-Man game built with **HTML5 Canvas**, **vanilla JavaScript**, **CSS**, and the **Web Audio API**.

## Features
- **Authentic 90s Arcade Visuals:** Integer-scaled `448×576` pixelated canvas, custom built-in 8×8 bitmap font (works offline with zero blur), double-line neon maze walls, optional CRT scanlines, and faithful animated sprites.
- **Custom Pixel-Art Level Backgrounds:** 5 rotating stage backgrounds (*Sky Angel*, *Brick Face*, *Fire Dither*, *Gold Willow*, *Forest Song*) displayed brightly behind translucent neon maze walls, slimmed pellet halos, and compact drop shadows.
- **Classic Arcade Gameplay:** Buffered turns with smooth corner-cutting, horizontal tunnel wrap-around with ghost slowdown, classic Scatter/Chase/Frightened/Eaten ghost AI (Blinky/Elroy, Pinky, Inky, Clyde), bonus fruits, extra life at 10,000 pts, and persistent `localStorage` high score.
- **High-Score Rewards System:** Unlock and equip 7 playable avatars and a special background skin through **`REWARDS`** (`AVATARS` and `BG SKINS` tabs) or **`SELECT AVATAR`** (`START` → `BEGIN`):
  - **Classic** *(Default)*
  - **3D Pac-Man + glossy 3D Ghosts** *(500 pts)*
  - **Sonic** *(1,500 pts)*
  - **Egg Bot / Classic Robotnik** *(2,500 pts)*
  - **Jet Bot / Jetpack Robotnik** *(4,000 pts)*
  - **Run Bot / Turbo Robotnik** *(6,000 pts)*
  - **Mona Lisa Background Skin** *(8,000 pts)*
  - **Mecha Bot / Mecha-Arms Robotnik** *(10,000 pts)*
- **Menus & Audio Controls:** Main Menu (`START`, `REWARDS`, `SETTINGS`, `QUIT`), Pause Menu, and independent **Web Audio chiptune music** and **SFX** ON/OFF toggles + `0%–100%` volume bars saved across sessions.
- **Desktop & Mobile Controls:** Keyboard (`Arrows`/`WASD`, `Enter`, `P`/`Esc`), mouse hover/click, touch D-pad, and swipe controls.

## Running Locally
Serve the directory with any static HTTP server, for example:

```bash
python -m http.server 8765
```

Then open `http://127.0.0.1:8765` in your browser.
