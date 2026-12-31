// Reward System & Avatar Catalog
// Manages high-score-unlocked avatars (Classic Pac-Man, 3D Pac-Man + 3D Ghosts,
// Sonic, and 4 Robotnik variants), persistence, and crisp canvas rendering.
(function (global) {
  'use strict';

  const SELECTED_KEY = 'pacman_90s_avatar_v1';
  const UNLOCKED_KEY = 'pacman_90s_unlocked_v1';

  const CATALOG = [
    {
      id: 'classic',
      name: 'CLASSIC',
      shortLabel: 'CLASSIC',
      unlockScore: 0,
      badge: 'ARCADE ORIGINAL',
      src: null, // uses built-in exact 13x13 pixel Pac-Man
      smooth: false,
      drawSize: 26,
      previewSize: 48,
      use3DGhosts: false,
    },
    {
      id: 'pac3d',
      name: '3D PAC-MAN',
      shortLabel: '3D PAC',
      unlockScore: 500,
      badge: '+ 3D GHOSTS!',
      src: 'assets/avatars/pac3d.png',
      smooth: true,
      drawSize: 25,
      previewSize: 54,
      use3DGhosts: true,
    },
    {
      id: 'sonic',
      name: 'SONIC',
      shortLabel: 'SONIC',
      unlockScore: 1500,
      badge: 'BLUE BLUR',
      src: 'assets/avatars/sonic.png',
      smooth: false,
      drawSize: 27,
      previewSize: 60,
      use3DGhosts: false,
    },
    {
      id: 'egg_classic',
      name: 'EGG BOT',
      shortLabel: 'EGG BOT',
      unlockScore: 2500,
      badge: 'RETRO ROBOTNIK',
      src: 'assets/avatars/egg_classic.png',
      smooth: false,
      drawSize: 26,
      previewSize: 56,
      use3DGhosts: false,
    },
    {
      id: 'egg_jet',
      name: 'JET BOT',
      shortLabel: 'JET BOT',
      unlockScore: 4000,
      badge: 'JETPACK EGGMAN',
      src: 'assets/avatars/egg_jet.png',
      smooth: false,
      drawSize: 27,
      previewSize: 62,
      use3DGhosts: false,
    },
    {
      id: 'egg_run',
      name: 'RUN BOT',
      shortLabel: 'RUN BOT',
      unlockScore: 6000,
      badge: 'TURBO ROBOTNIK',
      src: 'assets/avatars/egg_run.png',
      smooth: false,
      drawSize: 28,
      previewSize: 62,
      use3DGhosts: false,
    },
    {
      id: 'egg_mecha',
      name: 'MECHA BOT',
      shortLabel: 'MECHA',
      unlockScore: 10000,
      badge: 'ARMS ROBOTNIK',
      src: 'assets/avatars/egg_mecha.png',
      smooth: false,
      drawSize: 28,
      previewSize: 64,
      use3DGhosts: false,
    },
  ];

  const GHOST3D_SRCS = {
    blinky: 'assets/avatars/ghost3d_blinky.png',
    pinky:  'assets/avatars/ghost3d_pinky.png',
    inky:   'assets/avatars/ghost3d_inky.png',
    clyde:  'assets/avatars/ghost3d_clyde.png',
  };

  // Preload all avatar & 3D ghost images
  const images = {};
  for (const av of CATALOG) {
    if (av.src) {
      const im = new Image();
      im.src = av.src;
      images[av.id] = im;
    }
  }
  const ghost3DImages = {};
  for (const [id, src] of Object.entries(GHOST3D_SRCS)) {
    const im = new Image();
    im.src = src;
    ghost3DImages[id] = im;
  }

  function formatShortScore(n) {
    if (n >= 1000) {
      const k = n / 1000;
      return (Number.isInteger(k) ? k : k.toFixed(1)) + 'K';
    }
    return String(n);
  }

  function getById(id) {
    return CATALOG.find(a => a.id === id) || CATALOG[0];
  }

  function loadSelectedId() {
    try {
      const id = localStorage.getItem(SELECTED_KEY);
      if (id && CATALOG.some(a => a.id === id)) return id;
    } catch (e) {}
    return 'classic';
  }

  function saveSelectedId(id) {
    try { localStorage.setItem(SELECTED_KEY, id); } catch (e) {}
  }

  function loadUnlockedSet(highScore) {
    const set = new Set(['classic']);
    try {
      const raw = localStorage.getItem(UNLOCKED_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          for (const id of arr) {
            if (CATALOG.some(a => a.id === id)) set.add(id);
          }
        }
      }
    } catch (e) {}
    for (const av of CATALOG) {
      if (highScore >= av.unlockScore) set.add(av.id);
    }
    return set;
  }

  function saveUnlockedSet(set) {
    try {
      localStorage.setItem(UNLOCKED_KEY, JSON.stringify(Array.from(set)));
    } catch (e) {}
  }

  function checkNewUnlocks(score, unlockedSet) {
    const newly = [];
    for (const av of CATALOG) {
      if (!unlockedSet.has(av.id) && score >= av.unlockScore) {
        unlockedSet.add(av.id);
        newly.push(av);
      }
    }
    if (newly.length) saveUnlockedSet(unlockedSet);
    return newly;
  }

  function drawImageFitted(ctx, im, cx, cy, maxSize, opts) {
    if (!im || !im.complete || im.naturalWidth === 0) return false;
    const iw = im.naturalWidth;
    const ih = im.naturalHeight;
    const scale = maxSize / Math.max(iw, ih);
    const dw = Math.round(iw * scale);
    const dh = Math.round(ih * scale);

    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy + (opts.bobY || 0)));
    if (opts.rotate) ctx.rotate(opts.rotate);
    if (opts.flipX) ctx.scale(-1, 1);
    if (opts.scaleX || opts.scaleY) ctx.scale(opts.scaleX || 1, opts.scaleY || 1);
    if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
    ctx.imageSmoothingEnabled = !!opts.smooth;
    ctx.drawImage(im, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
    return true;
  }

  function drawAvatar(ctx, avatarId, cx, cy, dir, frameIdx, t, moving, sizeOverride, alpha) {
    const av = getById(avatarId);
    if (av.id === 'classic' || !images[av.id]) {
      const px = sizeOverride ? Math.max(1, Math.round(sizeOverride / 13)) : 2;
      ctx.save();
      if (alpha !== undefined) ctx.globalAlpha = alpha;
      Sprites.drawPacMan(ctx, cx, cy, dir, frameIdx, px);
      ctx.restore();
      return;
    }

    const im = images[av.id];
    const sz = sizeOverride || av.drawSize;
    const opts = {
      smooth: av.smooth,
      alpha: alpha,
      flipX: false,
      rotate: 0,
      bobY: 0,
      scaleX: 1,
      scaleY: 1,
    };

    if (av.id === 'pac3d') {
      // Rotate to match movement direction + subtle glossy chomp pulse!
      if (dir === 'left') opts.flipX = true;
      else if (dir === 'up') opts.rotate = -Math.PI / 2;
      else if (dir === 'down') opts.rotate = Math.PI / 2;
      if (moving) {
        const pulse = Math.sin(t * 18) * 0.08;
        opts.scaleX = 1 - pulse;
        opts.scaleY = 1 + pulse;
      }
    } else if (av.id === 'sonic') {
      if (dir === 'left') opts.flipX = true;
      if (moving) {
        opts.bobY = Math.sin(t * 20) * 2.2;
        opts.rotate = (dir === 'up' ? -0.18 : dir === 'down' ? 0.18 : 0);
      }
    } else if (av.id === 'egg_classic') {
      if (moving) {
        opts.bobY = Math.abs(Math.sin(t * 14)) * -2.0;
        opts.rotate = Math.sin(t * 10) * 0.08;
      }
    } else if (av.id === 'egg_jet') {
      if (dir === 'left') opts.flipX = true;
      opts.bobY = Math.sin(t * 7) * 2.5;
    } else if (av.id === 'egg_run') {
      if (dir === 'left') opts.flipX = true;
      if (moving) {
        opts.bobY = Math.abs(Math.sin(t * 18)) * -2.4;
      }
    } else if (av.id === 'egg_mecha') {
      if (dir === 'left') opts.flipX = true;
      if (moving) {
        opts.bobY = Math.sin(t * 11) * 1.8;
        opts.rotate = Math.sin(t * 8) * 0.06;
      }
    }

    drawImageFitted(ctx, im, cx, cy, sz, opts);
  }

  function draw3DGhost(ctx, ghostId, cx, cy, dir, t) {
    const im = ghost3DImages[ghostId];
    if (!im || !im.complete || im.naturalWidth === 0) return false;
    const opts = {
      smooth: true,
      flipX: dir === 'left',
      bobY: Math.sin(t * 9 + (ghostId.length * 1.3)) * 1.4,
    };
    return drawImageFitted(ctx, im, cx, cy, 26, opts);
  }

  function drawPadlock(ctx, cx, cy, scale) {
    const s = scale || 2;
    const ox = Math.round(cx - 4 * s);
    const oy = Math.round(cy - 4 * s);
    // Shackle
    ctx.fillStyle = '#E0E0E0';
    ctx.fillRect(ox + 2 * s, oy, 4 * s, s);
    ctx.fillRect(ox + s, oy + s, s, 2 * s);
    ctx.fillRect(ox + 6 * s, oy + s, s, 2 * s);
    // Gold lock body
    ctx.fillStyle = '#FEFD05';
    ctx.fillRect(ox, oy + 3 * s, 8 * s, 5 * s);
    // Keyhole
    ctx.fillStyle = '#181828';
    ctx.fillRect(ox + 3 * s, oy + 5 * s, 2 * s, 2 * s);
  }

  global.Avatars = {
    CATALOG,
    getById,
    formatShortScore,
    loadSelectedId,
    saveSelectedId,
    loadUnlockedSet,
    saveUnlockedSet,
    checkNewUnlocks,
    drawAvatar,
    draw3DGhost,
    drawPadlock,
  };
})(window);
