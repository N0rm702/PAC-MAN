// Classic 28x31 Namco arcade Pac-Man maze + 5 uploaded background themes
// Rendered with crisp double-line pixelated arcade walls so the uploaded pixel art
// shines through vividly behind the playable corridors.
(function (global) {
  'use strict';

  const COLS = 28;
  const ROWS = 31;
  const TILE = 16; // 28*16 = 448, 31*16 = 496 (plus 48 top HUD + 32 bottom HUD = 576)
  const MAZE_OFFSET_Y = 48;

  // Authentic 28x31 arcade layout:
  // '#' wall, '.' pellet, 'o' power pellet, '-' ghost house door,
  // ' ' empty walkable, 'h' ghost house interior, 't' tunnel (walkable, slow ghosts)
  const RAW_LAYOUT = [
    '############################',
    '#............##............#',
    '#.####.#####.##.#####.####.#',
    '#o####.#####.##.#####.####o#',
    '#.####.#####.##.#####.####.#',
    '#..........................#',
    '#.####.##.########.##.####.#',
    '#.####.##.########.##.####.#',
    '#......##....##....##......#',
    '######.##### ## #####.######',
    '     #.##### ## #####.#     ',
    '     #.##          ##.#     ',
    '     #.## ###--### ##.#     ',
    '######.## #hhhhhh# ##.######',
    'tttttt.   #hhhhhh#   .tttttt',
    '######.## #hhhhhh# ##.######',
    '     #.## ######## ##.#     ',
    '     #.##          ##.#     ',
    '     #.## ######## ##.#     ',
    '######.## ######## ##.######',
    '#............##............#',
    '#.####.#####.##.#####.####.#',
    '#.####.#####.##.#####.####.#',
    '#o..##.......  .......##..o#',
    '###.##.##.########.##.##.###',
    '###.##.##.########.##.##.###',
    '#......##....##....##......#',
    '#.##########.##.##########.#',
    '#.##########.##.##########.#',
    '#..........................#',
    '############################',
  ];

  // The 5 uploaded background themes (looped for Stage 6+)
  const LEVEL_THEMES = [
    {
      id: 1,
      name: 'SKY ANGEL',
      bgSrc: 'assets/bg_level1.jpg',
      wallOuter: '#35A8FF',
      wallInner: '#0C2B54',
      wallHighlight: '#9BE0FF',
      pelletColor: '#FFF3B0',
      pelletGlow: '#091020',
      doorColor: '#F8AEFD',
      scrimRGB: '6, 12, 26',
    },
    {
      id: 2,
      name: 'BRICK FACE',
      bgSrc: 'assets/bg_level2.jpg',
      wallOuter: '#5CFF3B',
      wallInner: '#0E3308',
      wallHighlight: '#C6FF99',
      pelletColor: '#FFF7AE',
      pelletGlow: '#061404',
      doorColor: '#F8AEFD',
      scrimRGB: '4, 14, 4',
    },
    {
      id: 3,
      name: 'FIRE DITHER',
      bgSrc: 'assets/bg_level3.jpg',
      wallOuter: '#FF2E5B',
      wallInner: '#360711',
      wallHighlight: '#FF9BB2',
      pelletColor: '#FFFFFF',
      pelletGlow: '#1C0308',
      doorColor: '#5FFDFC',
      scrimRGB: '14, 3, 6',
    },
    {
      id: 4,
      name: 'GOLD WILLOW',
      bgSrc: 'assets/bg_level4.jpg',
      wallOuter: '#FFB820',
      wallInner: '#3D2603',
      wallHighlight: '#FFF09A',
      pelletColor: '#FFFFFF',
      pelletGlow: '#201300',
      doorColor: '#F8AEFD',
      scrimRGB: '16, 10, 2',
    },
    {
      id: 5,
      name: 'FOREST SONG',
      bgSrc: 'assets/bg_level5.jpg',
      wallOuter: '#6BE39B',
      wallInner: '#102C1E',
      wallHighlight: '#C9FFE0',
      pelletColor: '#FFE8A3',
      pelletGlow: '#05120B',
      doorColor: '#F8AEFD',
      scrimRGB: '4, 12, 8',
    },
  ];

  // Unlockable high-score background skin rewards
  const BG_REWARDS = [
    {
      id: 'default',
      name: 'LEVEL CYCLE',
      badge: '5 STAGE BGS',
      unlockScore: 0,
      theme: null,
    },
    {
      id: 'monalisa',
      name: 'MONA LISA',
      badge: 'RENAISSANCE PIXEL ART',
      unlockScore: 8000,
      theme: {
        id: 'monalisa',
        name: 'MONA LISA',
        bgSrc: 'assets/bg_monalisa.jpg',
        wallOuter: '#D9A441',
        wallInner: '#241B10',
        wallHighlight: '#FFE49E',
        pelletColor: '#FFF5CC',
        pelletGlow: '#171005',
        doorColor: '#F8AEFD',
        scrimRGB: '14, 10, 4',
      },
    },
  ];

  function getTheme(level) {
    return LEVEL_THEMES[(Math.max(1, level) - 1) % LEVEL_THEMES.length];
  }

  function getBgReward(id) {
    return BG_REWARDS.find(b => b.id === id) || BG_REWARDS[0];
  }

  function getActiveTheme(level, bgRewardId) {
    const rw = getBgReward(bgRewardId);
    if (rw && rw.theme) return rw.theme;
    return getTheme(level);
  }

  function isWallChar(ch) {
    return ch === '#';
  }

  function createGrid() {
    const grid = [];
    let totalDots = 0;
    for (let r = 0; r < ROWS; r++) {
      const row = RAW_LAYOUT[r].split('');
      for (let c = 0; c < COLS; c++) {
        if (row[c] === '.' || row[c] === 'o') totalDots++;
      }
      grid.push(row);
    }
    return { grid, totalDots };
  }

  // Helper: check if (r, c) is a wall cell (out-of-bounds horizontal treated as empty for tunnels)
  function wallAt(r, c) {
    if (r < 0 || r >= ROWS) return true;
    if (c < 0 || c >= COLS) return false;
    return RAW_LAYOUT[r][c] === '#';
  }

  // Check if a tile is part of the outside void (to make walls draw crisp single/double arcade edges)
  function renderMazeWalls(ctx, theme, flashWhite) {
    const T = TILE;
    const oy = MAZE_OFFSET_Y;
    const outer = flashWhite ? '#FFFFFF' : theme.wallOuter;
    const inner = flashWhite ? '#7FAFFF' : theme.wallInner;
    const hi = flashWhite ? '#FFFFFF' : theme.wallHighlight;

    // Draw crisp pixelated arcade double-walls with dark outer backing so they pop cleanly
    // over the uploaded pixel backgrounds while letting corridors stay transparent!
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (!wallAt(r, c)) continue;

        const x = c * T;
        const y = oy + r * T;
        const n = wallAt(r - 1, c);
        const s = wallAt(r + 1, c);
        const w = wallAt(r, c - 1);
        const e = wallAt(r, c + 1);
        const nw = wallAt(r - 1, c - 1);
        const ne = wallAt(r - 1, c + 1);
        const sw = wallAt(r + 1, c - 1);
        const se = wallAt(r + 1, c + 1);

        // Lightly tinted translucent inner wall body so the full BG painting shines vividly through
        // while keeping the exact neon arcade double-line maze rails crystal sharp!
        ctx.save();
        ctx.globalAlpha = flashWhite ? 0.78 : 0.16;
        ctx.fillStyle = inner;
        ctx.fillRect(x, y, T, T);
        ctx.restore();

        // Outer neon pixel edge (2px thick, strictly grid-aligned)
        const b = 2;
        const pad = 2;

        // Subtle dark rail backing so neon walls jump off bright BG pixels without blocking artwork
        ctx.fillStyle = 'rgba(0,0,0,0.52)';
        if (!n) ctx.fillRect(x, y, T, b + 1);
        if (!s) ctx.fillRect(x, y + T - b - 1, T, b + 1);
        if (!w) ctx.fillRect(x, y, b + 1, T);
        if (!e) ctx.fillRect(x + T - b - 1, y, b + 1, T);

        // Primary neon wall rails
        ctx.fillStyle = outer;
        if (!n) ctx.fillRect(x + (w ? 0 : pad), y + pad, T - (w ? 0 : pad) - (e ? 0 : pad), b);
        if (!s) ctx.fillRect(x + (w ? 0 : pad), y + T - pad - b, T - (w ? 0 : pad) - (e ? 0 : pad), b);
        if (!w) ctx.fillRect(x + pad, y + (n ? 0 : pad), b, T - (n ? 0 : pad) - (s ? 0 : pad));
        if (!e) ctx.fillRect(x + T - pad - b, y + (n ? 0 : pad), b, T - (n ? 0 : pad) - (s ? 0 : pad));

        // 1px specular pixel highlight on top/left outer rails (classic 90s beveled arcade feel)
        ctx.fillStyle = hi;
        if (!n) ctx.fillRect(x + (w ? 0 : pad), y + pad, T - (w ? 0 : pad) - (e ? 0 : pad), 1);
        if (!w) ctx.fillRect(x + pad, y + (n ? 0 : pad), 1, T - (n ? 0 : pad) - (s ? 0 : pad));

        // Outer corners pixel fill (stepped 90s rounded feel!)
        ctx.fillStyle = outer;
        if (!n && !w) {
          ctx.fillRect(x + pad, y + pad, b + 1, b);
          ctx.fillRect(x + pad, y + pad, b, b + 1);
        }
        if (!n && !e) {
          ctx.fillRect(x + T - pad - b - 1, y + pad, b + 1, b);
          ctx.fillRect(x + T - pad - b, y + pad, b, b + 1);
        }
        if (!s && !w) {
          ctx.fillRect(x + pad, y + T - pad - b, b + 1, b);
          ctx.fillRect(x + pad, y + T - pad - b - 1, b, b + 1);
        }
        if (!s && !e) {
          ctx.fillRect(x + T - pad - b - 1, y + T - pad - b, b + 1, b);
          ctx.fillRect(x + T - pad - b, y + T - pad - b - 1, b, b + 1);
        }

        // Inner concave corners (connect L-bends cleanly)
        if (n && w && !nw) ctx.fillRect(x, y, pad + b, pad + b);
        if (n && e && !ne) ctx.fillRect(x + T - pad - b, y, pad + b, pad + b);
        if (s && w && !sw) ctx.fillRect(x, y + T - pad - b, pad + b, pad + b);
        if (s && e && !se) ctx.fillRect(x + T - pad - b, y + T - pad - b, pad + b, pad + b);
      }
    }

    // Ghost house door (crisp horizontal pink/cyan laser gate at row 12, cols 13-14)
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillRect(13 * T, oy + 12 * T + 5, 2 * T, 6);
    ctx.fillStyle = flashWhite ? '#FFFFFF' : theme.doorColor;
    ctx.fillRect(13 * T, oy + 12 * T + 6, 2 * T, 4);
  }

  function renderPellets(ctx, grid, theme, powerBlinkOn) {
    const T = TILE;
    const oy = MAZE_OFFSET_Y;

    for (let r = 0; r < ROWS; r++) {
      const row = grid[r];
      for (let c = 0; c < COLS; c++) {
        const ch = row[c];
        if (ch === '.') {
          const px = c * T + 6;
          const py = oy + r * T + 6;
          // Slim translucent pixel halo keeps pellets crisp while revealing more of the BG art
          ctx.fillStyle = 'rgba(0,0,0,0.55)';
          ctx.fillRect(px - 1, py - 1, 6, 6);
          ctx.fillStyle = theme.pelletColor;
          ctx.fillRect(px, py, 4, 4);
        } else if (ch === 'o' && powerBlinkOn) {
          const px = c * T + 2;
          const py = oy + r * T + 2;
          // Subtle dark halo + classic stepped arcade circle power pellet (12x12)
          ctx.fillStyle = 'rgba(0,0,0,0.55)';
          ctx.fillRect(px + 2, py - 1, 8, 14);
          ctx.fillRect(px - 1, py + 2, 14, 8);
          ctx.fillRect(px + 1, py + 1, 10, 10);

          ctx.fillStyle = theme.pelletColor;
          ctx.fillRect(px + 4, py, 4, 12);
          ctx.fillRect(px, py + 4, 12, 4);
          ctx.fillRect(px + 2, py + 2, 8, 8);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(px + 3, py + 3, 2, 2);
        }
      }
    }
  }

  function getWalkableInfo(r, c, isGhost, ghostState) {
    if (r < 0 || r >= ROWS) return false;
    // Horizontal tunnel warp
    if (c < 0 || c >= COLS) return r === 14;
    const ch = RAW_LAYOUT[r][c];
    if (ch === '#') return false;
    if (ch === '-') {
      if (!isGhost) return false;
      return ghostState === 'leaving' || ghostState === 'eaten' || ghostState === 'entering';
    }
    if (ch === 'h') {
      if (!isGhost) return false;
      return true;
    }
    return true;
  }

  global.Maze = {
    COLS,
    ROWS,
    TILE,
    MAZE_OFFSET_Y,
    RAW_LAYOUT,
    LEVEL_THEMES,
    BG_REWARDS,
    getTheme,
    getBgReward,
    getActiveTheme,
    createGrid,
    isWallChar,
    wallAt,
    getWalkableInfo,
    renderMazeWalls,
    renderPellets,
  };
})(window);
