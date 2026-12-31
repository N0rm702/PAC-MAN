// Pixel-accurate sprite renderer matching the user's uploaded reference sheet
// (Pac-Man 13x13 yellow + Blinky/Pinky/Inky/Clyde 14x14 ghosts with bold white/blue eyes).
(function (global) {
  'use strict';

  // Exact colors sampled from uploaded characters_ref.jpg
  const COLORS = {
    pacman: '#FEFD05',
    blinky: '#F30204',
    pinky: '#F8AEFD',
    inky: '#5FFDFC',
    clyde: '#F8AB07',
    eyeWhite: '#FFFFFF',
    eyeBlue: '#2311D8',
    frightBlue: '#2121DE',
    frightFace: '#FFB897',
    frightFlash: '#DEDEDE',
    frightFlashFace: '#F30204',
  };

  // Exact 13x13 Pac-Man frames (facing RIGHT; rotated for left/up/down)
  // Wide frame matches the uploaded Pac-Man silhouette pixel-for-pixel (mirrored horizontally for left).
  const PAC_CLOSED = [
    '....#####....',
    '..#########..',
    '.###########.',
    '.###########.',
    '#############',
    '#############',
    '#############',
    '#############',
    '#############',
    '.###########.',
    '.###########.',
    '..#########..',
    '....#####....',
  ];

  const PAC_MID = [
    '....#####....',
    '..#########..',
    '.###########.',
    '.###########.',
    '##########...',
    '#######......',
    '#####........',
    '#######......',
    '##########...',
    '.###########.',
    '.###########.',
    '..#########..',
    '....#####....',
  ];

  const PAC_WIDE = [
    '....######...',
    '..##########.',
    '.############',
    '.############',
    '###########..',
    '########.....',
    '####.........',
    '########.....',
    '###########..',
    '.############',
    '.############',
    '..##########.',
    '....######...',
  ];

  const PAC_FRAMES = [PAC_CLOSED, PAC_MID, PAC_WIDE, PAC_MID];

  // Classic 11-frame arcade death animation (13x13)
  const PAC_DEATH = [
    [
      '....#####....',
      '..#########..',
      '.###########.',
      '.####...####.',
      '###.......###',
      '##.........##',
      '#############',
      '#############',
      '#############',
      '.###########.',
      '.###########.',
      '..#########..',
      '....#####....',
    ],
    [
      '.............',
      '..###...###..',
      '.####...####.',
      '.###.....###.',
      '###.......###',
      '###.......###',
      '##.........##',
      '#############',
      '#############',
      '.###########.',
      '.###########.',
      '..#########..',
      '....#####....',
    ],
    [
      '.............',
      '.............',
      '..#.......#..',
      '.###.....###.',
      '###.......###',
      '###.......###',
      '####.....####',
      '#############',
      '#############',
      '.###########.',
      '.###########.',
      '..#########..',
      '....#####....',
    ],
    [
      '.............',
      '.............',
      '.............',
      '.............',
      '##.........##',
      '####.....####',
      '#####...#####',
      '#############',
      '.###########.',
      '.###########.',
      '..#########..',
      '...#######...',
      '....#####....',
    ],
    [
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '###.......###',
      '#####...#####',
      '.###########.',
      '.###########.',
      '..#########..',
      '...#######...',
      '....#####....',
      '.............',
    ],
    [
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.##.......##.',
      '..###...###..',
      '..#########..',
      '...#######...',
      '....#####....',
      '.............',
      '.............',
    ],
    [
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '...##...##...',
      '....#####....',
      '....#####....',
      '.....###.....',
      '.............',
      '.............',
    ],
    [
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '......#......',
      '.....###.....',
      '......#......',
      '.............',
      '.............',
      '.............',
    ],
    [
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.....#.#.....',
      '....#...#....',
      '.....#.#.....',
      '.............',
      '.............',
      '.............',
    ],
    [
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '..#...#...#..',
      '....#...#....',
      '..#...#...#..',
      '....#...#....',
      '..#...#...#..',
      '.............',
      '.............',
    ],
    [
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
      '.............',
    ],
  ];

  // Exact 14x14 ghost body matching uploaded characters_ref.jpg
  // Frame 0: 3-point scalloped skirt exactly as in uploaded image
  const GHOST_BODY_0 = [
    '.....####.....',
    '...########...',
    '..##########..',
    '.############.',
    '.############.',
    '.############.',
    '##############',
    '##############',
    '##############',
    '##############',
    '##############',
    '##############',
    '####.####.####',
    '.##...##...##.',
  ];

  // Frame 1: classic arcade alternating skirt wobble (4-leg outer notch)
  const GHOST_BODY_1 = [
    '.....####.....',
    '...########...',
    '..##########..',
    '.############.',
    '.############.',
    '.############.',
    '##############',
    '##############',
    '##############',
    '##############',
    '##############',
    '##############',
    '##..######..##',
    '#....####....#',
  ];

  const GHOST_BODIES = [GHOST_BODY_0, GHOST_BODY_1];

  // Exact bold blocky 4x5 eye sclera matching uploaded image
  const EYE_SCLERA = [
    '.##.',
    '####',
    '####',
    '####',
    '.##.',
  ];

  // Directional offsets for the two eyes and the 2x2 blue pupils
  const EYE_DIR = {
    left:  { ex: 0, ey: 3, px: 0, py: 2 }, // exact match to uploaded image!
    right: { ex: 2, ey: 3, px: 2, py: 2 },
    up:    { ex: 1, ey: 2, px: 1, py: 0 },
    down:  { ex: 1, ey: 4, px: 1, py: 3 },
  };

  function drawPacMan(ctx, cx, cy, dir, frameIdx, pxSize) {
    const p = pxSize || 2;
    const grid = PAC_FRAMES[frameIdx % PAC_FRAMES.length];
    const size = 13;
    const ox = Math.round(cx - (size * p) / 2);
    const oy = Math.round(cy - (size * p) / 2);

    ctx.fillStyle = COLORS.pacman;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        let sr = r;
        let sc = c;
        if (dir === 'left') {
          sc = size - 1 - c;
        } else if (dir === 'up') {
          // Rotate right->up (90 deg CCW)
          sr = c;
          sc = size - 1 - r;
        } else if (dir === 'down') {
          // Rotate right->down (90 deg CW)
          sr = size - 1 - c;
          sc = r;
        }
        if (grid[sr][sc] === '#') {
          ctx.fillRect(ox + c * p, oy + r * p, p, p);
        }
      }
    }
  }

  function drawPacDeath(ctx, cx, cy, stepIdx, pxSize) {
    const p = pxSize || 2;
    const idx = Math.max(0, Math.min(PAC_DEATH.length - 1, Math.floor(stepIdx)));
    const grid = PAC_DEATH[idx];
    const size = 13;
    const ox = Math.round(cx - (size * p) / 2);
    const oy = Math.round(cy - (size * p) / 2);

    ctx.fillStyle = COLORS.pacman;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c] === '#') {
          ctx.fillRect(ox + c * p, oy + r * p, p, p);
        }
      }
    }
  }

  function drawGhostEyes(ctx, ox, oy, dir, p) {
    const d = EYE_DIR[dir] || EYE_DIR.left;
    // Left eye base x=1+ex, Right eye base x=7+ex
    const eyeXs = [1 + d.ex, 7 + d.ex];
    const eyeY = d.ey;

    ctx.fillStyle = COLORS.eyeWhite;
    for (const ex of eyeXs) {
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 4; c++) {
          if (EYE_SCLERA[r][c] === '#') {
            ctx.fillRect(ox + (ex + c) * p, oy + (eyeY + r) * p, p, p);
          }
        }
      }
    }

    ctx.fillStyle = COLORS.eyeBlue;
    for (const ex of eyeXs) {
      ctx.fillRect(ox + (ex + d.px) * p, oy + (eyeY + d.py) * p, p * 2, p * 2);
    }
  }

  function drawGhost(ctx, cx, cy, color, dir, animFrame, mode, flashWhite, pxSize) {
    const p = pxSize || 2;
    const size = 14;
    const ox = Math.round(cx - (size * p) / 2);
    const oy = Math.round(cy - (size * p) / 2);
    const body = GHOST_BODIES[animFrame % 2];

    if (mode === 'eaten') {
      drawGhostEyes(ctx, ox, oy, dir, p);
      return;
    }

    if (mode === 'frightened') {
      ctx.fillStyle = flashWhite ? COLORS.frightFlash : COLORS.frightBlue;
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (body[r][c] === '#') {
            ctx.fillRect(ox + c * p, oy + r * p, p, p);
          }
        }
      }
      // Classic frightened square eyes + zig-zag mouth
      ctx.fillStyle = flashWhite ? COLORS.frightFlashFace : COLORS.frightFace;
      ctx.fillRect(ox + 4 * p, oy + 5 * p, p * 2, p * 2);
      ctx.fillRect(ox + 8 * p, oy + 5 * p, p * 2, p * 2);
      const mouth = [
        [2, 10], [3, 9], [4, 9], [5, 10], [6, 10], [7, 9], [8, 9], [9, 10], [10, 10], [11, 9],
      ];
      for (const [mx, my] of mouth) {
        ctx.fillRect(ox + mx * p, oy + my * p, p, p);
      }
      return;
    }

    ctx.fillStyle = color;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (body[r][c] === '#') {
          ctx.fillRect(ox + c * p, oy + r * p, p, p);
        }
      }
    }
    drawGhostEyes(ctx, ox, oy, dir, p);
  }

  // Pixel-art bonus fruits (12x12 grids)
  const FRUITS = {
    cherry: {
      pts: 100,
      pal: { R: '#F30204', W: '#FFFFFF', B: '#8C4A1C', G: '#43FF2E' },
      grid: [
        '.......BB...',
        '......B..B..',
        '.....B....B.',
        '....B.....B.',
        '...B......B.',
        '..RRR....RRR',
        '.RWRRR..RWRR',
        '.RRRRR..RRRR',
        '.RRRRR..RRRR',
        '..RRR....RRR',
        '............',
        '............',
      ],
    },
    strawberry: {
      pts: 300,
      pal: { R: '#F30204', W: '#FFFFFF', G: '#43FF2E' },
      grid: [
        '.....WW.....',
        '...GGGGGG...',
        '..GGRRRRGG..',
        '.RRWRRRWRRR.',
        '.RRRRWRRRRR.',
        '.RWRRRRRRWR.',
        '..RRRRWRRR..',
        '..RRWRRRRR..',
        '...RRRRWR...',
        '....WRRR....',
        '.....RR.....',
        '............',
      ],
    },
    orange: {
      pts: 500,
      pal: { O: '#F8AB07', Y: '#FEFD05', G: '#43FF2E', B: '#8C4A1C' },
      grid: [
        '......BB....',
        '.....BGGG...',
        '....OOOOOO..',
        '..OOOOOOOOO.',
        '.OOOYYOOOOO.',
        '.OOYOOOOOOO.',
        '.OOOOOOOOOO.',
        '.OOOOOOOOOO.',
        '..OOOOOOOO..',
        '...OOOOOO...',
        '............',
        '............',
      ],
    },
    apple: {
      pts: 700,
      pal: { R: '#F30204', W: '#FFFFFF', B: '#8C4A1C', G: '#43FF2E' },
      grid: [
        '......B.....',
        '.....BGG....',
        '..RRR.RRR...',
        '.RRWRRRRRR..',
        '.RWRRRRRRRR.',
        '.RRRRRRRRRR.',
        '.RRRRRRRRRR.',
        '.RRRRRRRRRR.',
        '..RRRRRRRR..',
        '...RR..RR...',
        '............',
        '............',
      ],
    },
    melon: {
      pts: 1000,
      pal: { G: '#43FF2E', D: '#1E8B18', B: '#C8A165', W: '#B4FFAA' },
      grid: [
        '......B.....',
        '....BBBBB...',
        '....GGGGG...',
        '..GDDGGDDG..',
        '.GDGGWDGGDG.',
        '.GDDGGGDGDG.',
        '.GDGDDGGDDG.',
        '.GDDGGGDDGG.',
        '..GDGGDGDG..',
        '...GGGGGG...',
        '............',
        '............',
      ],
    },
    galaxian: {
      pts: 2000,
      pal: { Y: '#FEFD05', B: '#2311D8', R: '#F30204', W: '#FFFFFF' },
      grid: [
        '.....RR.....',
        '....RRRR....',
        '.Y..YYYY..Y.',
        '.YY.YYYY.YY.',
        '..YYBBBBYY..',
        '...YBBBBY...',
        '...YYYYYY...',
        '....YWWY....',
        '.....YY.....',
        '.....YY.....',
        '............',
        '............',
      ],
    },
    bell: {
      pts: 3000,
      pal: { Y: '#FEFD05', C: '#5FFDFC', W: '#FFFFFF', B: '#F8AB07' },
      grid: [
        '.....YY.....',
        '....YYYY....',
        '...YWYYYY...',
        '...YWYYYY...',
        '..YYWYYYYY..',
        '..YYYYYYYY..',
        '..YYYYYYYY..',
        '.YYBBBBBBYY.',
        '.YYBCCCCBYY.',
        '....BCCB....',
        '............',
        '............',
      ],
    },
    key: {
      pts: 5000,
      pal: { C: '#5FFDFC', W: '#FFFFFF', B: '#2311D8' },
      grid: [
        '...CCCCC....',
        '..CBBBBBC...',
        '..CC...CC...',
        '..CCCCCCC...',
        '....WWW.....',
        '....WWW.....',
        '....WWWWW...',
        '....WWW.....',
        '....WWWWW...',
        '....WWW.....',
        '............',
        '............',
      ],
    },
  };

  const FRUIT_ORDER = ['cherry', 'strawberry', 'orange', 'apple', 'melon', 'galaxian', 'bell', 'key'];

  function getFruitForLevel(level) {
    if (level === 1) return 'cherry';
    if (level === 2) return 'strawberry';
    if (level === 3) return 'orange';
    if (level === 4) return 'apple';
    if (level === 5) return 'melon';
    if (level === 6) return 'galaxian';
    if (level === 7) return 'bell';
    return 'key';
  }

  function drawFruit(ctx, cx, cy, key, pxSize) {
    const p = pxSize || 2;
    const f = FRUITS[key] || FRUITS.cherry;
    const ox = Math.round(cx - 6 * p);
    const oy = Math.round(cy - 6 * p);
    for (let r = 0; r < f.grid.length; r++) {
      const row = f.grid[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch !== '.' && f.pal[ch]) {
          ctx.fillStyle = f.pal[ch];
          ctx.fillRect(ox + c * p, oy + r * p, p, p);
        }
      }
    }
  }

  global.Sprites = {
    COLORS,
    FRUITS,
    FRUIT_ORDER,
    getFruitForLevel,
    drawPacMan,
    drawPacDeath,
    drawGhost,
    drawFruit,
  };
})(window);
