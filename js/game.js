// Authentic 90s Arcade Pac-Man Engine
// Crisp pixelated visuals, exact uploaded character sprites & 5 uploaded level backgrounds,
// corner-cutting arcade movement, classic Blinky/Pinky/Inky/Clyde AI, and chiptune audio.
(function () {
  'use strict';

  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;

  const WIDTH = 448;
  const HEIGHT = 576;
  const T = Maze.TILE; // 16
  const OY = Maze.MAZE_OFFSET_Y; // 48
  const COLS = Maze.COLS; // 28
  const ROWS = Maze.ROWS; // 31

  const DIRS = {
    left:  { dx: -1, dy: 0, opp: 'right' },
    right: { dx: 1,  dy: 0, opp: 'left'  },
    up:    { dx: 0,  dy: -1, opp: 'down' },
    down:  { dx: 0,  dy: 1,  opp: 'up'   },
  };
  const DIR_LIST = ['up', 'left', 'down', 'right']; // Classic arcade tie-break order!

  // Background brightness presets (full vibrant BG by default!)
  const BG_LEVELS = [
    { label: '100%', alpha: 1.00, scrim: 0.06 },
    { label: '85%', alpha: 0.85, scrim: 0.14 },
    { label: '60%', alpha: 0.60, scrim: 0.28 },
    { label: '35%', alpha: 0.35, scrim: 0.46 },
  ];

  // Preload the 5 uploaded background images + unlockable BG rewards (Mona Lisa)
  const bgImages = {};
  for (const theme of Maze.LEVEL_THEMES) {
    const img = new Image();
    img.src = theme.bgSrc;
    bgImages[theme.id] = img;
  }
  for (const rw of Maze.BG_REWARDS) {
    if (rw.theme && rw.theme.bgSrc) {
      const img = new Image();
      img.src = rw.theme.bgSrc;
      bgImages[rw.theme.id] = img;
    }
  }

  const audio = new ArcadeAudio();

  // Persistent high score
  let highScore = 0;
  try {
    highScore = parseInt(localStorage.getItem('pacman_90s_hi') || '0', 10) || 0;
  } catch (e) {
    highScore = 0;
  }

  // UI elements
  const btnPause = document.getElementById('btnPause');
  const arcadeBar = document.getElementById('arcadeBar');
  const scanlines = document.getElementById('scanlines');

  // Interactive canvas hitboxes (rebuilt on every menu render)
  let menuHitboxes = [];

  // Persistent avatar & background reward selection/unlocks
  const BG_SELECTED_KEY = 'pacman_90s_bg_v1';
  const BG_UNLOCKED_KEY = 'pacman_90s_bgs_v1';

  function loadUnlockedBgs(hi) {
    const set = new Set(['default']);
    try {
      const raw = localStorage.getItem(BG_UNLOCKED_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          for (const id of arr) {
            if (Maze.BG_REWARDS.some(b => b.id === id)) set.add(id);
          }
        }
      }
    } catch (e) {}
    for (const b of Maze.BG_REWARDS) {
      if (hi >= b.unlockScore) set.add(b.id);
    }
    return set;
  }

  function saveUnlockedBgs(set) {
    try { localStorage.setItem(BG_UNLOCKED_KEY, JSON.stringify(Array.from(set))); } catch (e) {}
  }

  function loadSelectedBg(unlockedSet) {
    try {
      const id = localStorage.getItem(BG_SELECTED_KEY);
      if (id && unlockedSet.has(id)) return id;
    } catch (e) {}
    return 'default';
  }

  function saveSelectedBg(id) {
    try { localStorage.setItem(BG_SELECTED_KEY, id); } catch (e) {}
  }

  const initSelectedAvatar = Avatars.loadSelectedId();
  const initUnlocked = Avatars.loadUnlockedSet(highScore);
  const initUnlockedBgs = loadUnlockedBgs(highScore);
  const initSelectedBg = loadSelectedBg(initUnlockedBgs);

  // Game state
  const state = {
    mode: 'title', // title | avatars | rewards | settings | quit | ready | playing | eatfreeze | dying | levelclear | gameover | paused
    prevMode: 'playing',
    settingsReturnMode: 'title',
    mainMenuIdx: 0,     // 0=START, 1=REWARDS, 2=SETTINGS, 3=QUIT
    settingsMenuIdx: 0, // 0=BG MUSIC, 1=MUSIC VOL, 2=SFX SOUND, 3=SFX VOL, 4=BACK
    pauseMenuIdx: 0,    // 0=RESUME, 1=SETTINGS, 2=MAIN MENU
    selectedAvatarId: initUnlocked.has(initSelectedAvatar) ? initSelectedAvatar : 'classic',
    unlockedAvatars: initUnlocked,
    avatarCursorIdx: Math.max(0, Avatars.CATALOG.findIndex(a => a.id === (initUnlocked.has(initSelectedAvatar) ? initSelectedAvatar : 'classic'))),
    avatarHoverIdx: -1,
    selectedBgId: initSelectedBg,
    unlockedBgs: initUnlockedBgs,
    rewardsTab: 'avatars', // 'avatars' | 'bgs'
    bgCursorIdx: Math.max(0, Maze.BG_REWARDS.findIndex(b => b.id === initSelectedBg)),
    avatarLockedFlash: 0,
    unlockToast: null,  // { name, timer }
    level: 1,
    score: 0,
    lives: 3,
    extraLifeGiven: false,
    grid: [],
    totalDots: 244,
    dotsRemaining: 244,
    dotsEaten: 0,
    timer: 0,
    globalTime: 0,
    bgPresetIdx: 0,
    crtOn: true,
    flashOn: false,
    ghostCombo: 0,
    freezePopups: [],
    scorePopups: [],
    fruit: null, // { key, x, y, timer, pts }
    fruitsSpawned: 0,
    waveIdx: 0,
    waveTimer: 0,
    ghostMode: 'scatter', // scatter | chase
    frightTimer: 0,
    frightDuration: 7,
    levelClearTimer: 0,
    deathTimer: 0,
    deathStartWait: 0,
    titleStage: 1,
    titleChaseX: -40,
    titleCycleTimer: 0,
    readyIsFirst: true,
    dotPauseTimer: 0,
  };

  function syncAudioButtons() {
    // Audio toggles now live cleanly inside the Settings menu.
  }

  // Helper coordinate transforms
  function tileCenterX(c) { return c * T + T / 2; }
  function tileCenterY(r) { return OY + r * T + T / 2; }
  function pixelToCol(x) { return Math.floor(x / T); }
  function pixelToRow(y) { return Math.floor((y - OY) / T); }

  function canWalkTile(r, c, isGhost, gState) {
    return Maze.getWalkableInfo(r, c, isGhost, gState);
  }

  function levelSpeedFactor(level) {
    // Authentic escalating arcade pace (gentle on L1, brisk by L5+)
    return Math.min(1.32, 1 + (level - 1) * 0.065);
  }

  function getFrightDuration(level) {
    const table = [7.0, 5.5, 4.5, 3.5, 2.8, 2.2, 1.8, 1.4, 1.0];
    return table[Math.min(table.length - 1, level - 1)];
  }

  function getWaveSchedule(level) {
    if (level === 1) return [7, 20, 7, 20, 5, 20, 5, 9999];
    if (level <= 4)  return [7, 20, 7, 20, 5, 35, 1, 9999];
    return [5, 20, 5, 20, 5, 45, 1, 9999];
  }

  // Entities
  const pac = {
    x: 14 * T,
    y: tileCenterY(23),
    dir: 'left',
    nextDir: 'left',
    moving: false,
    mouthTimer: 0,
    mouthFrame: 2,
    speed: 102, // px/s (approx 6.4 tiles/sec -> crisp arcade pace!)
  };

  function createGhost(id, name, nickname, color, homeCol, homeRow, scatterCol, scatterRow, dotLimit, timeLimit) {
    return {
      id,
      name,
      nickname,
      color,
      homeCol,
      homeRow,
      scatterCol,
      scatterRow,
      dotLimit,
      timeLimit,
      x: 0,
      y: 0,
      dir: 'left',
      state: 'house', // house | leaving | normal | frightened | eaten | entering
      houseTimer: 0,
      bobDir: 1,
      bobOffset: 0,
      lastDecisionTile: '',
      animFrame: 0,
    };
  }

  let ghosts = [];

  function resetEntities(keepHouseDots) {
    pac.x = 14 * T;
    pac.y = tileCenterY(23);
    pac.dir = 'left';
    pac.nextDir = 'left';
    pac.moving = false;
    pac.mouthFrame = 2; // iconic open mouth matching uploaded image!
    pac.mouthTimer = 0;

    state.waveIdx = 0;
    state.waveTimer = 0;
    state.ghostMode = 'scatter';
    state.frightTimer = 0;
    state.ghostCombo = 0;
    state.freezePopups = [];
    state.dotPauseTimer = 0;

    const dl = keepHouseDots ? 0 : 1;
    ghosts = [
      createGhost('blinky', 'BLINKY', 'SHADOW',  Sprites.COLORS.blinky, 13.5, 11, 25, -2, 0, 0),
      createGhost('pinky',  'PINKY',  'SPEEDY',  Sprites.COLORS.pinky,  13.5, 14, 2,  -2, 0, 1.2),
      createGhost('inky',   'INKY',   'BASHFUL', Sprites.COLORS.inky,   11.5, 14, 27, 31, 24 * dl, 4.5),
      createGhost('clyde',  'CLYDE',  'POKEY',   Sprites.COLORS.clyde,  15.5, 14, 0,  31, 52 * dl, 8.0),
    ];

    ghosts[0].x = 14 * T;
    ghosts[0].y = tileCenterY(11);
    ghosts[0].state = 'normal';
    ghosts[0].dir = 'left';

    ghosts[1].x = 14 * T;
    ghosts[1].y = tileCenterY(14);
    ghosts[1].state = 'house';
    ghosts[1].dir = 'up';

    ghosts[2].x = 12 * T;
    ghosts[2].y = tileCenterY(14);
    ghosts[2].state = 'house';
    ghosts[2].dir = 'up';

    ghosts[3].x = 16 * T;
    ghosts[3].y = tileCenterY(14);
    ghosts[3].state = 'house';
    ghosts[3].dir = 'down';
  }

  function loadLevel(lvl, resetScore) {
    state.level = Math.max(1, lvl);
    const { grid, totalDots } = Maze.createGrid();
    state.grid = grid;
    state.totalDots = totalDots;
    state.dotsRemaining = totalDots;
    state.dotsEaten = 0;
    state.fruitsSpawned = 0;
    state.fruit = null;
    state.scorePopups = [];
    state.frightDuration = getFrightDuration(state.level);

    if (resetScore) {
      state.score = 0;
      state.lives = 3;
      state.extraLifeGiven = false;
    }

    resetEntities(false);
    updateLevelChips();
  }

  function startGame(startLvl) {
    audio.unlock();
    audio.playCoin();
    loadLevel(startLvl || state.titleStage || 1, true);
    state.mode = 'ready';
    state.readyIsFirst = true;
    state.timer = Math.min(2.6, audio.playIntro() * 0.62);
    // Keep it snappy & fun while letting the arcade intro motif ring out!
    state.timer = 2.4;
    updateLevelChips();
  }

  function jumpToLevel(lvl) {
    audio.unlock();
    audio.playBlip();
    state.titleStage = lvl;
    updateLevelChips();

    if (state.mode === 'title') {
      state.level = lvl;
      return;
    }
    loadLevel(lvl, false);
    state.mode = 'ready';
    state.readyIsFirst = false;
    state.timer = 1.65;
  }

  function updateLevelChips() {
    if (arcadeBar) {
      const inPlay = ['ready', 'playing', 'eatfreeze', 'dying', 'levelclear', 'paused'].includes(state.mode);
      arcadeBar.style.display = inPlay ? 'flex' : 'none';
    }
  }

  function addScore(pts) {
    state.score += pts;
    if (state.score > highScore) {
      highScore = state.score;
      try { localStorage.setItem('pacman_90s_hi', String(highScore)); } catch (e) {}
    }
    const newlyUnlocked = Avatars.checkNewUnlocks(highScore, state.unlockedAvatars);
    if (newlyUnlocked.length > 0) {
      const av = newlyUnlocked[newlyUnlocked.length - 1];
      audio.playExtraLife();
      state.unlockToast = { name: av.name, timer: 3.4 };
    }
    // Check background skin reward unlocks (e.g. Mona Lisa at 8,000 PTS!)
    for (const bg of Maze.BG_REWARDS) {
      if (!state.unlockedBgs.has(bg.id) && highScore >= bg.unlockScore) {
        state.unlockedBgs.add(bg.id);
        saveUnlockedBgs(state.unlockedBgs);
        audio.playExtraLife();
        state.unlockToast = { name: 'BG: ' + bg.name, timer: 3.8 };
      }
    }
    if (!state.extraLifeGiven && state.score >= 10000) {
      state.extraLifeGiven = true;
      state.lives++;
      audio.playExtraLife();
      state.scorePopups.push({ text: '1UP!', x: pac.x, y: pac.y - 16, color: '#5FFDFC', timer: 1.4 });
    }
  }

  function spawnPopup(text, x, y, color, dur) {
    state.scorePopups.push({
      text: String(text),
      x,
      y,
      color: color || '#5FFDFC',
      timer: dur || 1.0,
    });
  }

  // Controls
  function setDesiredDir(dir) {
    if (!DIRS[dir]) return;
    pac.nextDir = dir;
  }

  function togglePause() {
    if (state.mode === 'playing' || state.mode === 'ready') {
      state.prevMode = state.mode;
      state.mode = 'paused';
      state.pauseMenuIdx = 0;
      audio.playBlip();
      btnPause.textContent = 'RESUME';
    } else if (state.mode === 'paused') {
      state.mode = state.prevMode;
      audio.playBlip();
      btnPause.textContent = 'PAUSE';
    }
  }

  function openSettings(returnMode) {
    state.settingsReturnMode = returnMode || state.mode;
    state.settingsMenuIdx = 0;
    state.mode = 'settings';
    updateLevelChips();
    audio.playSelect();
  }

  function closeSettings() {
    state.mode = state.settingsReturnMode || 'title';
    updateLevelChips();
    audio.playBlip();
  }

  function returnToMainMenu() {
    state.mode = 'title';
    state.mainMenuIdx = 0;
    btnPause.textContent = 'PAUSE';
    updateLevelChips();
    audio.playBlip();
  }

  function triggerQuit() {
    state.mode = 'quit';
    btnPause.textContent = 'PAUSE';
    updateLevelChips();
    try { window.close(); } catch (e) {}
  }

  function openAvatarSelect() {
    state.unlockedAvatars = Avatars.loadUnlockedSet(highScore);
    const idx = Avatars.CATALOG.findIndex(a => a.id === state.selectedAvatarId);
    state.avatarCursorIdx = idx >= 0 ? idx : 0;
    state.avatarHoverIdx = -1;
    state.avatarLockedFlash = 0;
    state.mode = 'avatars';
    updateLevelChips();
    audio.playSelect();
  }

  function trySelectAvatar(idx) {
    const av = Avatars.CATALOG[idx];
    if (!av) return false;
    state.avatarCursorIdx = idx;
    if (state.unlockedAvatars.has(av.id)) {
      state.selectedAvatarId = av.id;
      Avatars.saveSelectedId(av.id);
      audio.playSelect();
      return true;
    } else {
      state.avatarLockedFlash = 0.55;
      audio.tone(180, 120, 0.12, 'square', 0.08, 0);
      return false;
    }
  }

  function beginFromAvatarSelect() {
    // Always launch with the avatar the user actually equipped (never corrupted by mouse hover).
    if (!state.unlockedAvatars.has(state.selectedAvatarId)) {
      state.selectedAvatarId = 'classic';
      Avatars.saveSelectedId('classic');
    }
    startGame(state.titleStage);
  }

  function openRewards() {
    state.unlockedAvatars = Avatars.loadUnlockedSet(highScore);
    state.unlockedBgs = loadUnlockedBgs(highScore);
    const idx = Avatars.CATALOG.findIndex(a => a.id === state.selectedAvatarId);
    state.avatarCursorIdx = idx >= 0 ? idx : 0;
    state.avatarHoverIdx = -1;
    const bidx = Maze.BG_REWARDS.findIndex(b => b.id === state.selectedBgId);
    state.bgCursorIdx = bidx >= 0 ? bidx : 0;
    state.avatarLockedFlash = 0;
    state.mode = 'rewards';
    updateLevelChips();
    audio.playSelect();
  }

  function trySelectBgReward(idx) {
    const bg = Maze.BG_REWARDS[idx];
    if (!bg) return false;
    state.bgCursorIdx = idx;
    if (state.unlockedBgs.has(bg.id)) {
      state.selectedBgId = bg.id;
      saveSelectedBg(bg.id);
      audio.playSelect();
      return true;
    } else {
      state.avatarLockedFlash = 0.55;
      audio.tone(180, 120, 0.12, 'square', 0.08, 0);
      return false;
    }
  }

  function confirmMainMenu() {
    if (state.mainMenuIdx === 0) {
      openAvatarSelect();
    } else if (state.mainMenuIdx === 1) {
      openRewards();
    } else if (state.mainMenuIdx === 2) {
      openSettings('title');
    } else {
      triggerQuit();
    }
  }

  function confirmPauseMenu() {
    if (state.pauseMenuIdx === 0) {
      togglePause();
    } else if (state.pauseMenuIdx === 1) {
      openSettings('paused');
    } else {
      returnToMainMenu();
    }
  }

  function adjustSettingsRow(idx, dir) {
    audio.unlock();
    if (idx === 0) {
      audio.toggleMusic();
      syncAudioButtons();
      audio.playNav();
    } else if (idx === 1) {
      if (dir !== 0) {
        audio.changeMusicVolume(dir * 10);
        if (dir > 0 && !audio.musicEnabled) audio.setMusicEnabled(true);
        syncAudioButtons();
        audio.playNav();
      }
    } else if (idx === 2) {
      audio.toggleSfx();
      syncAudioButtons();
      if (audio.sfxEnabled) audio.playNav();
    } else if (idx === 3) {
      if (dir !== 0) {
        audio.changeSfxVolume(dir * 10);
        if (dir > 0 && !audio.sfxEnabled) audio.setSfxEnabled(true);
        syncAudioButtons();
        audio.playBlip();
      }
    } else if (idx === 4 && dir === 0) {
      closeSettings();
    }
  }

  function cycleBg() {
    state.bgPresetIdx = (state.bgPresetIdx + 1) % BG_LEVELS.length;
    audio.playBlip();
  }

  function toggleCrt() {
    state.crtOn = !state.crtOn;
    scanlines.classList.toggle('off', !state.crtOn);
  }

  function toggleMute() {
    audio.unlock();
    audio.toggleMute();
    syncAudioButtons();
    if (audio.sfxEnabled) audio.playBlip();
  }

  function jumpToLevelSafe(lvl) {
    if (state.mode === 'title' || state.mode === 'avatars' || state.mode === 'settings' || state.mode === 'quit') {
      state.titleStage = lvl;
      state.level = lvl;
      updateLevelChips();
      audio.playBlip();
    }
  }

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
      e.preventDefault();
    }
    audio.unlock();

    if (k === 'm') { toggleMute(); return; }
    if (k === 'b') { cycleBg(); return; }
    if (k === 'c') { toggleCrt(); return; }

    // Dedicated AVATAR SELECT keyboard controls
    if (state.mode === 'avatars') {
      const count = Avatars.CATALOG.length;
      if (k === 'escape') { returnToMainMenu(); return; }
      if (k === 'arrowright' || k === 'd') {
        state.avatarCursorIdx = (state.avatarCursorIdx + 1) % count;
        const av = Avatars.CATALOG[state.avatarCursorIdx];
        if (state.unlockedAvatars.has(av.id)) {
          state.selectedAvatarId = av.id;
          Avatars.saveSelectedId(av.id);
        }
        audio.playNav();
        return;
      }
      if (k === 'arrowleft' || k === 'a') {
        state.avatarCursorIdx = (state.avatarCursorIdx + count - 1) % count;
        const av = Avatars.CATALOG[state.avatarCursorIdx];
        if (state.unlockedAvatars.has(av.id)) {
          state.selectedAvatarId = av.id;
          Avatars.saveSelectedId(av.id);
        }
        audio.playNav();
        return;
      }
      if (k === 'arrowdown' || k === 's') {
        if (state.avatarCursorIdx < 4) {
          state.avatarCursorIdx = Math.min(count - 1, state.avatarCursorIdx + 4);
        } else {
          state.avatarCursorIdx = state.avatarCursorIdx - 4;
        }
        const av = Avatars.CATALOG[state.avatarCursorIdx];
        if (state.unlockedAvatars.has(av.id)) {
          state.selectedAvatarId = av.id;
          Avatars.saveSelectedId(av.id);
        }
        audio.playNav();
        return;
      }
      if (k === 'arrowup' || k === 'w') {
        if (state.avatarCursorIdx >= 4) {
          state.avatarCursorIdx = state.avatarCursorIdx - 4;
        } else {
          state.avatarCursorIdx = Math.min(count - 1, state.avatarCursorIdx + 4);
        }
        const av = Avatars.CATALOG[state.avatarCursorIdx];
        if (state.unlockedAvatars.has(av.id)) {
          state.selectedAvatarId = av.id;
          Avatars.saveSelectedId(av.id);
        }
        audio.playNav();
        return;
      }
      if (k === 'enter' || k === ' ') {
        const av = Avatars.CATALOG[state.avatarCursorIdx];
        if (state.unlockedAvatars.has(av.id)) {
          beginFromAvatarSelect();
        } else {
          state.avatarLockedFlash = 0.55;
          audio.tone(180, 120, 0.12, 'square', 0.08, 0);
        }
        return;
      }
      if (['1', '2', '3', '4', '5'].includes(k)) {
        jumpToLevelSafe(parseInt(k, 10));
      }
      return;
    }

    // Dedicated SETTINGS screen keyboard controls
    if (state.mode === 'settings') {
      if (k === 'escape' || k === 'p') { closeSettings(); return; }
      if (k === 'arrowup' || k === 'w') {
        state.settingsMenuIdx = (state.settingsMenuIdx + 4) % 5;
        audio.playNav();
        return;
      }
      if (k === 'arrowdown' || k === 's') {
        state.settingsMenuIdx = (state.settingsMenuIdx + 1) % 5;
        audio.playNav();
        return;
      }
      if (k === 'arrowleft' || k === 'a') {
        adjustSettingsRow(state.settingsMenuIdx, -1);
        return;
      }
      if (k === 'arrowright' || k === 'd') {
        adjustSettingsRow(state.settingsMenuIdx, 1);
        return;
      }
      if (k === 'enter' || k === ' ') {
        adjustSettingsRow(state.settingsMenuIdx, 0);
        return;
      }
      if (['1', '2', '3', '4', '5'].includes(k)) {
        jumpToLevelSafe(parseInt(k, 10));
      }
      return;
    }

    // Dedicated REWARDS screen keyboard controls (tabs, select/equip avatar or BG, Enter to play!)
    if (state.mode === 'rewards') {
      if (k === 'escape' || k === 'p') {
        returnToMainMenu();
        return;
      }
      if (k === 'arrowleft' || k === 'a' || k === 'arrowright' || k === 'd' || k === 'tab') {
        e.preventDefault();
        state.rewardsTab = state.rewardsTab === 'avatars' ? 'bgs' : 'avatars';
        state.avatarLockedFlash = 0;
        audio.playNav();
        return;
      }
      if (state.rewardsTab === 'bgs') {
        const bCount = Maze.BG_REWARDS.length;
        if (k === 'arrowup' || k === 'w') {
          state.bgCursorIdx = (state.bgCursorIdx + bCount - 1) % bCount;
          const bg = Maze.BG_REWARDS[state.bgCursorIdx];
          if (state.unlockedBgs.has(bg.id)) { state.selectedBgId = bg.id; saveSelectedBg(bg.id); }
          audio.playNav();
          return;
        }
        if (k === 'arrowdown' || k === 's') {
          state.bgCursorIdx = (state.bgCursorIdx + 1) % bCount;
          const bg = Maze.BG_REWARDS[state.bgCursorIdx];
          if (state.unlockedBgs.has(bg.id)) { state.selectedBgId = bg.id; saveSelectedBg(bg.id); }
          audio.playNav();
          return;
        }
        if (k === 'enter' || k === ' ') {
          const bg = Maze.BG_REWARDS[state.bgCursorIdx];
          if (bg && state.unlockedBgs.has(bg.id)) {
            state.selectedBgId = bg.id;
            saveSelectedBg(bg.id);
            startGame(state.titleStage);
          } else {
            state.avatarLockedFlash = 0.55;
            audio.tone(180, 120, 0.12, 'square', 0.08, 0);
          }
          return;
        }
      } else {
        const count = Avatars.CATALOG.length;
        if (k === 'arrowup' || k === 'w') {
          state.avatarCursorIdx = (state.avatarCursorIdx + count - 1) % count;
          const av = Avatars.CATALOG[state.avatarCursorIdx];
          if (state.unlockedAvatars.has(av.id)) {
            state.selectedAvatarId = av.id;
            Avatars.saveSelectedId(av.id);
          }
          audio.playNav();
          return;
        }
        if (k === 'arrowdown' || k === 's') {
          state.avatarCursorIdx = (state.avatarCursorIdx + 1) % count;
          const av = Avatars.CATALOG[state.avatarCursorIdx];
          if (state.unlockedAvatars.has(av.id)) {
            state.selectedAvatarId = av.id;
            Avatars.saveSelectedId(av.id);
          }
          audio.playNav();
          return;
        }
        if (k === 'enter' || k === ' ') {
          const av = Avatars.CATALOG[state.avatarCursorIdx];
          if (av && state.unlockedAvatars.has(av.id)) {
            beginFromAvatarSelect();
          } else {
            state.avatarLockedFlash = 0.55;
            audio.tone(180, 120, 0.12, 'square', 0.08, 0);
          }
          return;
        }
      }
      if (['1', '2', '3', '4', '5'].includes(k)) {
        jumpToLevelSafe(parseInt(k, 10));
      }
      return;
    }

    // Dedicated QUIT / STANDBY screen keyboard controls
    if (state.mode === 'quit') {
      if (k === 'enter' || k === ' ' || k === 'escape') {
        returnToMainMenu();
      }
      return;
    }

    // Main Menu keyboard controls
    if (state.mode === 'title') {
      if (k === 'arrowup' || k === 'w') {
        state.mainMenuIdx = (state.mainMenuIdx + 3) % 4;
        audio.playNav();
        return;
      }
      if (k === 'arrowdown' || k === 's') {
        state.mainMenuIdx = (state.mainMenuIdx + 1) % 4;
        audio.playNav();
        return;
      }
      if (k === 'enter' || k === ' ') {
        confirmMainMenu();
        return;
      }
      if (k === 'q' || k === 'arrowleft' || k === 'a') {
        state.titleStage = ((state.titleStage + 3) % 5) + 1;
        state.level = state.titleStage;
        updateLevelChips();
        audio.playBlip();
        return;
      }
      if (k === 'e' || k === 'arrowright' || k === 'd') {
        state.titleStage = (state.titleStage % 5) + 1;
        state.level = state.titleStage;
        updateLevelChips();
        audio.playBlip();
        return;
      }
      if (['1', '2', '3', '4', '5'].includes(k)) {
        jumpToLevelSafe(parseInt(k, 10));
      }
      return;
    }

    // Pause menu keyboard controls
    if (state.mode === 'paused') {
      if (k === 'p' || k === 'escape') { togglePause(); return; }
      if (k === 'arrowup' || k === 'w') {
        state.pauseMenuIdx = (state.pauseMenuIdx + 2) % 3;
        audio.playNav();
        return;
      }
      if (k === 'arrowdown' || k === 's') {
        state.pauseMenuIdx = (state.pauseMenuIdx + 1) % 3;
        audio.playNav();
        return;
      }
      if (k === 'enter' || k === ' ') {
        confirmPauseMenu();
        return;
      }
      if (['1', '2', '3', '4', '5'].includes(k)) {
        jumpToLevelSafe(parseInt(k, 10));
      }
      return;
    }

    if (k === 'p' || k === 'escape') {
      if (state.mode === 'playing' || state.mode === 'ready') {
        togglePause();
      }
      return;
    }

    if (k === 'enter' || k === ' ') {
      if (state.mode === 'gameover') {
        startGame(1);
      }
      return;
    }

    if (k === 'arrowleft' || k === 'a') setDesiredDir('left');
    else if (k === 'arrowright' || k === 'd') setDesiredDir('right');
    else if (k === 'arrowup' || k === 'w') setDesiredDir('up');
    else if (k === 'arrowdown' || k === 's') setDesiredDir('down');
  });

  btnPause.addEventListener('click', togglePause);

  function clientToCanvas(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * WIDTH,
      y: ((clientY - rect.top) / rect.height) * HEIGHT,
    };
  }

  function hitTestMenu(x, y) {
    for (let i = menuHitboxes.length - 1; i >= 0; i--) {
      const h = menuHitboxes[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) {
        return h;
      }
    }
    return null;
  }

  canvas.addEventListener('mousemove', (e) => {
    if (!['title', 'avatars', 'rewards', 'settings', 'paused', 'quit'].includes(state.mode)) {
      canvas.style.cursor = 'default';
      return;
    }
    const pt = clientToCanvas(e.clientX, e.clientY);
    const hit = hitTestMenu(pt.x, pt.y);
    canvas.style.cursor = hit ? 'pointer' : 'default';
    state.avatarHoverIdx = -1;
    if (hit && typeof hit.onHover === 'function') {
      hit.onHover();
    }
  });

  canvas.addEventListener('click', (e) => {
    audio.unlock();
    const pt = clientToCanvas(e.clientX, e.clientY);
    const hit = hitTestMenu(pt.x, pt.y);
    if (hit && typeof hit.onClick === 'function') {
      hit.onClick(pt.x, pt.y);
      return;
    }
    if (state.mode === 'gameover') {
      startGame(1);
    } else if (state.mode === 'quit') {
      returnToMainMenu();
    }
  });

  // Touch D-pad
  for (const btn of document.querySelectorAll('.dpad-btn')) {
    const dir = btn.dataset.dir;
    const handler = (ev) => {
      ev.preventDefault();
      audio.unlock();
      if (dir === 'start') {
        if (state.mode === 'title') confirmMainMenu();
        else if (state.mode === 'rewards') {
          const av = Avatars.CATALOG[state.avatarCursorIdx];
          if (av && state.unlockedAvatars.has(av.id)) beginFromAvatarSelect();
          else { state.avatarLockedFlash = 0.55; audio.tone(180, 120, 0.12, 'square', 0.08, 0); }
        }
        else if (state.mode === 'avatars') {
          const av = Avatars.CATALOG[state.avatarCursorIdx];
          if (state.unlockedAvatars.has(av.id)) beginFromAvatarSelect();
          else { state.avatarLockedFlash = 0.55; audio.tone(180, 120, 0.12, 'square', 0.08, 0); }
        }
        else if (state.mode === 'settings') adjustSettingsRow(state.settingsMenuIdx, 0);
        else if (state.mode === 'paused') confirmPauseMenu();
        else if (state.mode === 'quit') returnToMainMenu();
        else if (state.mode === 'gameover') startGame(1);
        else togglePause();
      } else if (state.mode === 'avatars') {
        const count = Avatars.CATALOG.length;
        if (dir === 'right') state.avatarCursorIdx = (state.avatarCursorIdx + 1) % count;
        else if (dir === 'left') state.avatarCursorIdx = (state.avatarCursorIdx + count - 1) % count;
        else if (dir === 'down') state.avatarCursorIdx = state.avatarCursorIdx < 4 ? Math.min(count - 1, state.avatarCursorIdx + 4) : state.avatarCursorIdx - 4;
        else if (dir === 'up') state.avatarCursorIdx = state.avatarCursorIdx >= 4 ? state.avatarCursorIdx - 4 : Math.min(count - 1, state.avatarCursorIdx + 4);
        const av = Avatars.CATALOG[state.avatarCursorIdx];
        if (state.unlockedAvatars.has(av.id)) {
          state.selectedAvatarId = av.id;
          Avatars.saveSelectedId(av.id);
        }
        audio.playNav();
      } else if (state.mode === 'title') {
        if (dir === 'up') { state.mainMenuIdx = (state.mainMenuIdx + 3) % 4; audio.playNav(); }
        else if (dir === 'down') { state.mainMenuIdx = (state.mainMenuIdx + 1) % 4; audio.playNav(); }
        else if (dir === 'left') { state.titleStage = ((state.titleStage + 3) % 5) + 1; state.level = state.titleStage; updateLevelChips(); audio.playBlip(); }
        else if (dir === 'right') { state.titleStage = (state.titleStage % 5) + 1; state.level = state.titleStage; updateLevelChips(); audio.playBlip(); }
      } else if (state.mode === 'settings') {
        if (dir === 'up') { state.settingsMenuIdx = (state.settingsMenuIdx + 4) % 5; audio.playNav(); }
        else if (dir === 'down') { state.settingsMenuIdx = (state.settingsMenuIdx + 1) % 5; audio.playNav(); }
        else if (dir === 'left') adjustSettingsRow(state.settingsMenuIdx, -1);
        else if (dir === 'right') adjustSettingsRow(state.settingsMenuIdx, 1);
      } else if (state.mode === 'paused') {
        if (dir === 'up') { state.pauseMenuIdx = (state.pauseMenuIdx + 2) % 3; audio.playNav(); }
        else if (dir === 'down') { state.pauseMenuIdx = (state.pauseMenuIdx + 1) % 3; audio.playNav(); }
      } else {
        setDesiredDir(dir);
      }
    };
    btn.addEventListener('touchstart', handler, { passive: false });
    btn.addEventListener('mousedown', handler);
  }

  // Swipe controls on canvas for mobile
  let touchStartX = 0;
  let touchStartY = 0;
  canvas.addEventListener('touchstart', (e) => {
    if (!e.touches.length) return;
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
  }, { passive: true });
  canvas.addEventListener('touchmove', (e) => {
    if (!e.touches.length) return;
    const dx = e.touches[0].clientX - touchStartX;
    const dy = e.touches[0].clientY - touchStartY;
    if (Math.hypot(dx, dy) > 22) {
      if (Math.abs(dx) > Math.abs(dy)) setDesiredDir(dx > 0 ? 'right' : 'left');
      else setDesiredDir(dy > 0 ? 'down' : 'up');
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }
  }, { passive: true });

  // Pac-Man authentic arcade movement with input buffering + smooth cornering
  function updatePacMan(dt) {
    if (state.dotPauseTimer > 0) {
      state.dotPauseTimer -= dt;
      return;
    }

    const spdBase = 104 * levelSpeedFactor(state.level);
    const speed = state.frightTimer > 0 ? spdBase * 1.07 : spdBase;
    let step = speed * dt;

    // Immediate 180 reversal always allowed!
    if (pac.nextDir === DIRS[pac.dir].opp) {
      pac.dir = pac.nextDir;
    }

    const c = pixelToCol(pac.x);
    const r = pixelToRow(pac.y);
    const cx = tileCenterX(c);
    const cy = tileCenterY(r);

    // Check buffered perpendicular turn with generous arcade corner-cut window
    if (pac.nextDir !== pac.dir) {
      const nd = DIRS[pac.nextDir];
      const targetC = c + nd.dx;
      const targetR = r + nd.dy;
      const alignErr = (nd.dx !== 0) ? Math.abs(pac.y - cy) : Math.abs(pac.x - cx);
      if (alignErr <= 6.5 && canWalkTile(targetR, targetC, false)) {
        pac.dir = pac.nextDir;
        if (nd.dx !== 0) pac.y = cy;
        else pac.x = cx;
      }
    }

    // Move along current direction, checking ahead for walls
    const d = DIRS[pac.dir];
    const nextX = pac.x + d.dx * step;
    const nextY = pac.y + d.dy * step;

    let blocked = false;
    if (d.dx !== 0) {
      const nextTileC = c + d.dx;
      const targetWall = !canWalkTile(r, nextTileC, false);
      if (targetWall) {
        if ((d.dx > 0 && nextX >= cx) || (d.dx < 0 && nextX <= cx)) {
          pac.x = cx;
          blocked = true;
        }
      }
      if (!blocked) {
        pac.x = nextX;
        // Gently pull to lane center (corner-cut glide!)
        const diffY = cy - pac.y;
        pac.y += Math.sign(diffY) * Math.min(Math.abs(diffY), step * 0.9);
      }
    } else {
      const nextTileR = r + d.dy;
      const targetWall = !canWalkTile(nextTileR, c, false);
      if (targetWall) {
        if ((d.dy > 0 && nextY >= cy) || (d.dy < 0 && nextY <= cy)) {
          pac.y = cy;
          blocked = true;
        }
      }
      if (!blocked) {
        pac.y = nextY;
        const diffX = cx - pac.x;
        pac.x += Math.sign(diffX) * Math.min(Math.abs(diffX), step * 0.9);
      }
    }

    // Horizontal tunnel wrap-around
    if (pac.x < -8) pac.x = WIDTH + 8;
    else if (pac.x > WIDTH + 8) pac.x = -8;

    pac.moving = !blocked;
    if (pac.moving) {
      pac.mouthTimer += dt;
      if (pac.mouthTimer >= 0.052) {
        pac.mouthTimer = 0;
        pac.mouthFrame = (pac.mouthFrame + 1) % 4;
      }
    } else {
      pac.mouthFrame = 2; // stop with classic open wedge silhouette
    }

    // Check pellet / power pellet collection
    const pc = pixelToCol(pac.x);
    const pr = pixelToRow(pac.y);
    if (pr >= 0 && pr < ROWS && pc >= 0 && pc < COLS) {
      const cell = state.grid[pr][pc];
      if (cell === '.' || cell === 'o') {
        state.grid[pr][pc] = ' ';
        state.dotsRemaining--;
        state.dotsEaten++;

        if (cell === '.') {
          addScore(10);
          audio.playWaka();
          state.dotPauseTimer = 0.012;
        } else {
          addScore(50);
          audio.playPowerPellet();
          state.dotPauseTimer = 0.038;
          activateFrightened();
        }

        // Spawn bonus fruit at 70 and 170 dots eaten (classic arcade!)
        if ((state.dotsEaten === 70 && state.fruitsSpawned === 0) ||
            (state.dotsEaten === 170 && state.fruitsSpawned === 1)) {
          const fk = Sprites.getFruitForLevel(state.level);
          state.fruit = {
            key: fk,
            pts: Sprites.FRUITS[fk].pts,
            x: 14 * T,
            y: tileCenterY(17),
            timer: 9.5,
          };
          state.fruitsSpawned++;
        }

        // Level clear!
        if (state.dotsRemaining <= 0) {
          state.mode = 'levelclear';
          state.levelClearTimer = 2.4;
          state.fruit = null;
          audio.playLevelClear();
        }
      }
    }

    // Check bonus fruit pickup
    if (state.fruit) {
      state.fruit.timer -= dt;
      if (Math.hypot(pac.x - state.fruit.x, pac.y - state.fruit.y) < 14) {
        addScore(state.fruit.pts);
        audio.playFruit();
        spawnPopup(state.fruit.pts, state.fruit.x, state.fruit.y - 6, '#F8AEFD', 1.3);
        state.fruit = null;
      } else if (state.fruit.timer <= 0) {
        state.fruit = null;
      }
    }
  }

  function activateFrightened() {
    state.frightTimer = state.frightDuration;
    state.ghostCombo = 0;
    for (const g of ghosts) {
      if (g.state === 'normal' || g.state === 'frightened') {
        g.state = 'frightened';
        g.dir = DIRS[g.dir].opp;
        g.lastDecisionTile = '';
      }
    }
  }

  // Authentic Namco ghost target tile selection
  function getGhostTarget(g) {
    if (g.state === 'eaten') return { c: 13.5, r: 11 };

    if (state.ghostMode === 'scatter' && g.id !== 'blinky') {
      return { c: g.scatterCol, r: g.scatterRow };
    }
    // Blinky Cruise Elroy stays chasing even during scatter when dots run low!
    if (state.ghostMode === 'scatter' && g.id === 'blinky' && state.dotsRemaining > 20) {
      return { c: g.scatterCol, r: g.scatterRow };
    }

    const pc = pixelToCol(pac.x);
    const pr = pixelToRow(pac.y);
    const pd = DIRS[pac.dir];

    if (g.id === 'blinky') {
      return { c: pc, r: pr };
    }
    if (g.id === 'pinky') {
      // Classic arcade ambush 4 tiles ahead (with subtle up-left quirk)
      return {
        c: pc + pd.dx * 4 + (pac.dir === 'up' ? -2 : 0),
        r: pr + pd.dy * 4,
      };
    }
    if (g.id === 'inky') {
      const blinky = ghosts[0];
      const pivotC = pc + pd.dx * 2;
      const pivotR = pr + pd.dy * 2;
      const bc = pixelToCol(blinky.x);
      const br = pixelToRow(blinky.y);
      return {
        c: pivotC + (pivotC - bc),
        r: pivotR + (pivotR - br),
      };
    }
    // Clyde: chases when > 8 tiles away, retreats to bottom-left corner when close
    const gc = pixelToCol(g.x);
    const gr = pixelToRow(g.y);
    const dist = Math.hypot(gc - pc, gr - pr);
    if (dist > 8) return { c: pc, r: pr };
    return { c: g.scatterCol, r: g.scatterRow };
  }

  function updateWaveAndFright(dt) {
    if (state.frightTimer > 0) {
      state.frightTimer -= dt;
      if (state.frightTimer <= 0) {
        state.frightTimer = 0;
        for (const g of ghosts) {
          if (g.state === 'frightened') g.state = 'normal';
        }
      }
      return;
    }

    const sched = getWaveSchedule(state.level);
    state.waveTimer += dt;
    if (state.waveTimer >= sched[state.waveIdx] && state.waveIdx < sched.length - 1) {
      state.waveTimer = 0;
      state.waveIdx++;
      state.ghostMode = (state.waveIdx % 2 === 0) ? 'scatter' : 'chase';
      for (const g of ghosts) {
        if (g.state === 'normal') {
          g.dir = DIRS[g.dir].opp;
          g.lastDecisionTile = '';
        }
      }
    }
  }

  function updateGhosts(dt) {
    const baseSpeed = 97 * levelSpeedFactor(state.level);
    const animFlip = Math.floor(state.globalTime * 7.5) % 2;

    for (const g of ghosts) {
      g.animFrame = animFlip;

      // 1) Inside ghost house bobbing
      if (g.state === 'house') {
        g.houseTimer += dt;
        const bobSpeed = 36;
        g.bobOffset += g.bobDir * bobSpeed * dt;
        if (Math.abs(g.bobOffset) > 5) {
          g.bobOffset = Math.sign(g.bobOffset) * 5;
          g.bobDir *= -1;
        }
        g.y = tileCenterY(14) + g.bobOffset;
        g.dir = g.bobDir < 0 ? 'up' : 'down';

        if (state.dotsEaten >= g.dotLimit || g.houseTimer >= g.timeLimit) {
          g.state = 'leaving';
        }
        continue;
      }

      // 2) Leaving ghost house cleanly through center door
      if (g.state === 'leaving') {
        const doorX = 14 * T;
        const exitY = tileCenterY(11);
        const exitSpd = 68 * levelSpeedFactor(state.level);
        if (Math.abs(g.x - doorX) > 1.5) {
          const sx = Math.sign(doorX - g.x);
          g.x += sx * Math.min(Math.abs(doorX - g.x), exitSpd * dt);
          g.dir = sx > 0 ? 'right' : 'left';
        } else {
          g.x = doorX;
          g.dir = 'up';
          g.y -= exitSpd * dt;
          if (g.y <= exitY) {
            g.y = exitY;
            g.state = (state.frightTimer > 0) ? 'frightened' : 'normal';
            g.dir = Math.random() < 0.65 ? 'left' : 'right';
            g.lastDecisionTile = '';
          }
        }
        continue;
      }

      // 3) Re-entering ghost house after being eaten
      if (g.state === 'entering') {
        const targetY = tileCenterY(14);
        const targetX = g.id === 'inky' ? 12 * T : (g.id === 'clyde' ? 16 * T : 14 * T);
        const enterSpd = 140;
        if (g.y < targetY - 1) {
          g.y = Math.min(targetY, g.y + enterSpd * dt);
          g.dir = 'down';
        } else if (Math.abs(g.x - targetX) > 2) {
          const sx = Math.sign(targetX - g.x);
          g.x += sx * Math.min(Math.abs(targetX - g.x), enterSpd * dt);
          g.dir = sx > 0 ? 'right' : 'left';
        } else {
          g.x = targetX;
          g.y = targetY;
          g.state = 'leaving';
          g.lastDecisionTile = '';
        }
        continue;
      }

      // 4) Normal / Frightened / Eaten navigation on tile grid
      const c = pixelToCol(g.x);
      const r = pixelToRow(g.y);
      const inTunnel = (r === 14) && (c <= 5 || c >= 22);

      let spd = baseSpeed;
      if (g.state === 'frightened') {
        spd = baseSpeed * 0.56;
      } else if (g.state === 'eaten') {
        spd = 215;
      } else {
        if (g.id === 'blinky' && state.dotsRemaining <= 20) spd *= 1.07;
        if (g.id === 'blinky' && state.dotsRemaining <= 10) spd *= 1.06;
        if (inTunnel) spd *= 0.54;
      }

      // Check if eaten eyes reached the door entrance
      if (g.state === 'eaten') {
        const doorX = 14 * T;
        const doorY = tileCenterY(11);
        if (Math.hypot(g.x - doorX, g.y - doorY) < 9) {
          g.x = doorX;
          g.y = doorY;
          g.state = 'entering';
          continue;
        }
      }

      const cx = tileCenterX(c);
      const cy = tileCenterY(r);
      const d = DIRS[g.dir];
      const distCenter = Math.hypot(g.x - cx, g.y - cy);
      const tileKey = r + ',' + c;

      // Make decision once upon arriving near tile center
      if (c >= 0 && c < COLS && r >= 0 && r < ROWS && distCenter <= Math.max(2.2, spd * dt + 0.5) && g.lastDecisionTile !== tileKey) {
        g.lastDecisionTile = tileKey;

        // Gather legal non-reverse directions
        const opp = DIRS[g.dir].opp;
        const options = [];
        for (const cand of DIR_LIST) {
          if (cand === opp) continue;
          const cd = DIRS[cand];
          const nc = c + cd.dx;
          const nr = r + cd.dy;
          // Classic arcade no-up-turn zones near ghost house & spawn
          if (g.state === 'normal' && cand === 'up') {
            if ((r === 11 || r === 23) && (c === 12 || c === 15)) continue;
          }
          if (canWalkTile(nr, nc, true, g.state)) {
            options.push(cand);
          }
        }

        if (options.length === 0) {
          if (canWalkTile(r + DIRS[opp].dy, c + DIRS[opp].dx, true, g.state)) {
            g.dir = opp;
          }
        } else if (options.length === 1) {
          g.dir = options[0];
        } else if (g.state === 'frightened') {
          g.dir = options[Math.floor(Math.random() * options.length)];
        } else {
          const target = getGhostTarget(g);
          let bestDir = options[0];
          let bestDist = Infinity;
          for (const cand of options) {
            const cd = DIRS[cand];
            const nc = c + cd.dx;
            const nr = r + cd.dy;
            const dist = (nc - target.c) * (nc - target.c) + (nr - target.r) * (nr - target.r);
            if (dist < bestDist) {
              bestDist = dist;
              bestDir = cand;
            }
          }
          g.dir = bestDir;
        }

        // Snap cleanly to lane center on turn
        if (DIRS[g.dir].dx !== 0) g.y = cy;
        else g.x = cx;
      }

      const md = DIRS[g.dir];
      g.x += md.dx * spd * dt;
      g.y += md.dy * spd * dt;

      // Tunnel wrap
      if (g.x < -8) {
        g.x = WIDTH + 8;
        g.lastDecisionTile = '';
      } else if (g.x > WIDTH + 8) {
        g.x = -8;
        g.lastDecisionTile = '';
      }
    }
  }

  function checkCollisions() {
    for (const g of ghosts) {
      if (g.state === 'house' || g.state === 'leaving' || g.state === 'entering' || g.state === 'eaten') {
        continue;
      }
      const dist = Math.hypot(pac.x - g.x, pac.y - g.y);
      if (dist < 13) {
        if (g.state === 'frightened') {
          // Eat the ghost!
          g.state = 'eaten';
          g.lastDecisionTile = '';
          state.ghostCombo++;
          const pts = 200 * Math.pow(2, Math.min(3, state.ghostCombo - 1));
          addScore(pts);
          audio.playEatGhost();
          state.mode = 'eatfreeze';
          state.timer = 0.52;
          state.freezePopups = [{ text: String(pts), x: g.x, y: g.y, color: '#5FFDFC', ghostId: g.id }];
          return;
        } else {
          // Pac-Man caught!
          state.mode = 'dying';
          state.deathStartWait = 0.65;
          state.deathTimer = 0;
          audio.playDeath();
          return;
        }
      }
    }
  }

  // Main update loop
  function update(dt) {
    state.globalTime += dt;
    state.flashOn = Math.floor(state.globalTime * 4) % 2 === 0;

    // Update floating score popups
    for (let i = state.scorePopups.length - 1; i >= 0; i--) {
      const p = state.scorePopups[i];
      p.timer -= dt;
      p.y -= 16 * dt;
      if (p.timer <= 0) state.scorePopups.splice(i, 1);
    }

    if (state.avatarLockedFlash > 0) state.avatarLockedFlash -= dt;
    if (state.unlockToast) {
      state.unlockToast.timer -= dt;
      if (state.unlockToast.timer <= 0) state.unlockToast = null;
    }

    if (state.mode === 'title' || state.mode === 'settings' || state.mode === 'avatars' || state.mode === 'rewards') {
      state.titleChaseX += 84 * dt;
      if (state.titleChaseX > WIDTH + 170) state.titleChaseX = -170;
      audio.updateMusic(dt, state.mode);
      return;
    }

    if (state.mode === 'quit' || state.mode === 'paused') return;

    if (state.mode === 'ready') {
      state.timer -= dt;
      if (state.timer <= 0) {
        state.mode = 'playing';
      }
      return;
    }

    if (state.mode === 'eatfreeze') {
      state.timer -= dt;
      if (state.timer <= 0) {
        state.freezePopups = [];
        state.mode = 'playing';
      }
      return;
    }

    if (state.mode === 'dying') {
      if (state.deathStartWait > 0) {
        state.deathStartWait -= dt;
      } else {
        state.deathTimer += dt;
        if (state.deathTimer >= 1.55) {
          state.lives--;
          if (state.lives <= 0) {
            state.mode = 'gameover';
          } else {
            resetEntities(true);
            state.mode = 'ready';
            state.readyIsFirst = false;
            state.timer = 1.6;
          }
        }
      }
      return;
    }

    if (state.mode === 'levelclear') {
      state.levelClearTimer -= dt;
      if (state.levelClearTimer <= 0) {
        loadLevel(state.level + 1, false);
        state.mode = 'ready';
        state.readyIsFirst = false;
        state.timer = 1.9;
      }
      return;
    }

    if (state.mode === 'gameover') return;

    // Playing state
    updateWaveAndFright(dt);
    updatePacMan(dt);
    if (state.mode === 'playing') {
      updateGhosts(dt);
      checkCollisions();
    }

    audio.updateMusic(dt, state.mode);
    audio.updateSiren(dt, {
      mode: state.mode,
      frightened: state.frightTimer > 0,
      hasEatenGhost: ghosts.some(g => g.state === 'eaten' || g.state === 'entering'),
      dotsRemaining: state.dotsRemaining,
      totalDots: state.totalDots,
    });
  }

  // Draw cover-fit crisp pixelated uploaded background image behind the maze
  function drawLevelBackground(theme, destX, destY, destW, destH, customAlpha, customScrim) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(destX, destY, destW, destH);

    const img = bgImages[theme.id];
    const preset = BG_LEVELS[state.bgPresetIdx];
    const alpha = customAlpha !== undefined ? customAlpha : preset.alpha;
    const scrim = customScrim !== undefined ? customScrim : preset.scrim;

    if (img && img.complete && img.naturalWidth > 0) {
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const imgAspect = iw / ih;
      const dstAspect = destW / destH;
      let sx = 0, sy = 0, sw = iw, sh = ih;

      if (imgAspect > dstAspect) {
        sw = ih * dstAspect;
        sx = (iw - sw) / 2;
      } else {
        sh = iw / dstAspect;
        sy = (ih - sh) / 2;
      }

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, sx, sy, sw, sh, destX, destY, destW, destH);
      ctx.restore();
    }

    // Subtle color-matched dark arcade scrim for razor-sharp pellet & sprite readability
    ctx.fillStyle = `rgba(${theme.scrimRGB}, ${scrim})`;
    ctx.fillRect(destX, destY, destW, destH);
  }

  // Soft rounded pixel drop-shadow beneath actors (keeps BG art clear instead of boxy dark squares!)
  function drawActorShadow(cx, cy, radius) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    const w = Math.round(radius * 1.45);
    const h = Math.round(radius * 0.55);
    ctx.fillRect(Math.round(cx - w / 2), Math.round(cy + radius * 0.55), w, h);
  }

  function renderHud(theme) {
    // Top bar (classic Namco arcade layout)
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, WIDTH, OY);

    const blink = Math.floor(state.globalTime * 3.5) % 2 === 0;
    if (blink || state.mode !== 'playing') {
      PixelFont.drawText(ctx, '1UP', 36, 6, '#FFFFFF', 2, 'left');
    }
    PixelFont.drawText(ctx, String(state.score).padStart(2, '0'), 112, 24, '#FFFFFF', 2, 'right');

    PixelFont.drawText(ctx, 'HIGH SCORE', WIDTH / 2, 6, '#FFFFFF', 2, 'center');
    PixelFont.drawText(ctx, String(highScore).padStart(2, '0'), WIDTH / 2 + 28, 24, '#FFFFFF', 2, 'right');

    const activeLvl = (state.mode === 'title' || state.mode === 'avatars' || state.mode === 'rewards') ? state.titleStage : state.level;
    PixelFont.drawText(ctx, 'LVL', WIDTH - 20, 6, theme.wallOuter, 2, 'right');
    PixelFont.drawText(ctx, String(activeLvl).padStart(2, '0'), WIDTH - 20, 24, '#FEFD05', 2, 'right');

    // Bottom bar (lives + fruit history + stage name badge)
    const botY = OY + ROWS * T;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, botY, WIDTH, HEIGHT - botY);

    // Extra life icons (uses currently equipped avatar!)
    const livesShown = Math.max(0, Math.min(5, state.lives - 1));
    for (let i = 0; i < livesShown; i++) {
      Avatars.drawAvatar(ctx, state.selectedAvatarId, 26 + i * 30, botY + 16, 'left', 2, state.globalTime, false, 24);
    }

    // Subtle pixelated theme label in center bottom
    if (state.mode !== 'title' && state.mode !== 'avatars' && state.mode !== 'rewards') {
      PixelFont.drawText(ctx, theme.name, WIDTH / 2 + 8, botY + 12, theme.wallHighlight, 1, 'center');
    }

    // Recent level fruit icons on bottom right
    const fStart = Math.max(1, activeLvl - 4);
    let slot = 0;
    for (let lv = fStart; lv <= activeLvl && slot < 5; lv++) {
      const fk = Sprites.getFruitForLevel(lv);
      Sprites.drawFruit(ctx, WIDTH - 20 - slot * 28, botY + 16, fk, 2);
      slot++;
    }
  }

  function drawArcadePanel(x, y, w, h, borderColor, bgAlpha) {
    ctx.fillStyle = `rgba(0, 0, 0, ${bgAlpha !== undefined ? bgAlpha : 0.84})`;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
  }

  function renderChaseStrip(stripY, animF) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
    ctx.fillRect(14, stripY - 24, WIDTH - 28, 48);
    ctx.save();
    ctx.beginPath();
    ctx.rect(14, stripY - 24, WIDTH - 28, 48);
    ctx.clip();
    for (let dx = 42; dx < WIDTH - 42; dx += 24) {
      if (dx > state.titleChaseX + 12) {
        ctx.fillStyle = '#FFF3B0';
        ctx.fillRect(dx, stripY - 2, 4, 4);
      }
    }
    const pacFrame = Math.floor(state.globalTime * 12) % 4;
    const eqAv = Avatars.getById(state.selectedAvatarId);
    Avatars.drawAvatar(ctx, state.selectedAvatarId, state.titleChaseX, stripY, 'right', pacFrame, state.globalTime, true, 28);
    const chaseGhosts = [
      { id: 'blinky', color: Sprites.COLORS.blinky, dx: -38 },
      { id: 'pinky',  color: Sprites.COLORS.pinky,  dx: -70 },
      { id: 'inky',   color: Sprites.COLORS.inky,   dx: -102 },
      { id: 'clyde',  color: Sprites.COLORS.clyde,  dx: -134 },
    ];
    for (const cg of chaseGhosts) {
      if (!(eqAv.use3DGhosts && Avatars.draw3DGhost(ctx, cg.id, state.titleChaseX + cg.dx, stripY, 'right', state.globalTime))) {
        Sprites.drawGhost(ctx, state.titleChaseX + cg.dx, stripY, cg.color, 'right', animF, 'normal', false, 2);
      }
    }
    ctx.restore();
  }

  function renderTitleScreen() {
    menuHitboxes = [];
    const theme = Maze.getActiveTheme(state.titleStage, state.selectedBgId);
    drawLevelBackground(theme, 0, OY, WIDTH, ROWS * T, 0.82, 0.20);

    // Outer neon pixel border
    ctx.strokeStyle = theme.wallOuter;
    ctx.lineWidth = 4;
    ctx.strokeRect(8, OY + 8, WIDTH - 16, ROWS * T - 16);

    // Big iconic title header with bold arcade pixel drop-shadow
    PixelFont.drawText(ctx, 'PAC-MAN', WIDTH / 2, OY + 40, '#FEFD05', 5, 'center', '#B82A00');
    PixelFont.drawText(ctx, '90S ARCADE EDITION', WIDTH / 2, OY + 92, '#5FFDFC', 2, 'center', '#000000');

    // Animated chase strip featuring uploaded Pac-Man + all 4 ghosts
    const animF = Math.floor(state.globalTime * 6) % 2;
    renderChaseStrip(OY + 148, animF);

    // MAIN MENU panel with 4 crisp arcade options: START, REWARDS, SETTINGS, QUIT
    const panelX = 76;
    const panelY = OY + 186;
    const panelW = WIDTH - 152;
    const panelH = 224;
    drawArcadePanel(panelX, panelY, panelW, panelH, theme.wallOuter, 0.86);

    PixelFont.drawText(ctx, 'MAIN MENU', WIDTH / 2, panelY + 16, theme.wallHighlight, 2, 'center', '#000000');
    ctx.fillStyle = theme.wallOuter;
    ctx.fillRect(panelX + 26, panelY + 36, panelW - 52, 2);

    const options = ['START', 'REWARDS', 'SETTINGS', 'QUIT'];
    const pacCursorFrame = Math.floor(state.globalTime * 10) % 4;
    options.forEach((label, idx) => {
      const ry = panelY + 56 + idx * 38;
      const selected = state.mainMenuIdx === idx;
      const bx = panelX + 22;
      const bw = panelW - 44;

      if (selected) {
        ctx.fillStyle = 'rgba(254, 253, 5, 0.14)';
        ctx.fillRect(bx, ry - 7, bw, 28);
        ctx.strokeStyle = '#FEFD05';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, ry - 7, bw, 28);
        Sprites.drawPacMan(ctx, bx + 20, ry + 7, 'right', pacCursorFrame, 1.5);
      }

      const color = selected ? '#FEFD05' : '#FFFFFF';
      PixelFont.drawText(ctx, label, WIDTH / 2 + 8, ry, color, 2, 'center', '#000000');

      menuHitboxes.push({
        x: bx, y: ry - 7, w: bw, h: 28,
        onHover: () => {
          if (state.mainMenuIdx !== idx) {
            state.mainMenuIdx = idx;
          }
        },
        onClick: () => {
          state.mainMenuIdx = idx;
          confirmMainMenu();
        },
      });
    });

    // Stage preview selector indicator (clickable arrows!)
    const stageY = OY + 424;
    const isCustomBg = state.selectedBgId !== 'default';
    const stageLabel = isCustomBg
      ? `< BG: ${theme.name} >`
      : `< STAGE ${state.titleStage}: ${theme.name} >`;
    PixelFont.drawText(ctx, stageLabel, WIDTH / 2, stageY, theme.wallHighlight, 2, 'center', '#000000');
    menuHitboxes.push({
      x: 16, y: stageY - 8, w: 68, h: 30,
      onClick: () => {
        if (state.selectedBgId !== 'default') { state.selectedBgId = 'default'; saveSelectedBg('default'); }
        state.titleStage = ((state.titleStage + 3) % 5) + 1;
        state.level = state.titleStage;
        updateLevelChips();
        audio.playBlip();
      },
    });
    menuHitboxes.push({
      x: WIDTH - 84, y: stageY - 8, w: 68, h: 30,
      onClick: () => {
        if (state.selectedBgId !== 'default') { state.selectedBgId = 'default'; saveSelectedBg('default'); }
        state.titleStage = (state.titleStage % 5) + 1;
        state.level = state.titleStage;
        updateLevelChips();
        audio.playBlip();
      },
    });

    PixelFont.drawText(ctx, 'UP/DN SELECT   ENTER OK', WIDTH / 2, OY + 448, '#FFFFFF', 1, 'center', '#000000');
    PixelFont.drawText(ctx, '1-5 PREVIEW STAGE BG', WIDTH / 2, OY + 464, '#F8AEFD', 1, 'center', '#000000');
  }

  function renderVolumeBar(bx, by, value, enabled, onSet) {
    const segs = 10;
    const segW = 10;
    const gap = 3;
    const barW = segs * segW + (segs - 1) * gap;
    const barH = 14;
    const activeCount = Math.round(value / 10);

    // Minus button
    const minusX = bx - 22;
    ctx.fillStyle = '#181828';
    ctx.fillRect(minusX, by - 2, 18, barH + 4);
    ctx.strokeStyle = '#5FFDFC';
    ctx.lineWidth = 2;
    ctx.strokeRect(minusX, by - 2, 18, barH + 4);
    PixelFont.drawText(ctx, '-', minusX + 9, by + 2, '#FFFFFF', 1, 'center');
    menuHitboxes.push({
      x: minusX - 2, y: by - 4, w: 22, h: barH + 8,
      onClick: () => onSet(Math.max(0, value - 10)),
    });

    // 10 crisp pixel segments
    for (let i = 0; i < segs; i++) {
      const sx = bx + i * (segW + gap);
      const lit = enabled && i < activeCount;
      ctx.fillStyle = lit ? (i >= 8 ? '#FEFD05' : '#43FF2E') : '#232336';
      ctx.fillRect(sx, by, segW, barH);
    }

    // Direct click on bar sets level proportionally
    menuHitboxes.push({
      x: bx, y: by - 4, w: barW, h: barH + 8,
      onClick: (px) => {
        const ratio = Math.max(0, Math.min(1, (px - bx) / barW));
        onSet(Math.max(10, Math.ceil(ratio * 10) * 10));
      },
    });

    // Plus button
    const plusX = bx + barW + 4;
    ctx.fillStyle = '#181828';
    ctx.fillRect(plusX, by - 2, 18, barH + 4);
    ctx.strokeStyle = '#5FFDFC';
    ctx.lineWidth = 2;
    ctx.strokeRect(plusX, by - 2, 18, barH + 4);
    PixelFont.drawText(ctx, '+', plusX + 9, by + 2, '#FFFFFF', 1, 'center');
    menuHitboxes.push({
      x: plusX - 2, y: by - 4, w: 22, h: barH + 8,
      onClick: () => onSet(Math.min(100, value + 10)),
    });

    // Numeric percentage
    const pctText = `${String(value).padStart(3, ' ')}%`;
    PixelFont.drawText(ctx, pctText, plusX + 26, by + 3, enabled ? '#FFFFFF' : '#7A7A99', 1, 'left', '#000000');
  }

  function renderSettingsScreen() {
    menuHitboxes = [];
    const activeLvl = state.settingsReturnMode === 'paused' ? state.level : state.titleStage;
    const theme = Maze.getActiveTheme(activeLvl, state.selectedBgId);

    if (state.settingsReturnMode === 'paused') {
      drawLevelBackground(theme, 0, OY, WIDTH, ROWS * T, 0.35, 0.65);
      Maze.renderMazeWalls(ctx, theme, false);
    } else {
      drawLevelBackground(theme, 0, OY, WIDTH, ROWS * T, 0.48, 0.52);
    }

    ctx.strokeStyle = theme.wallOuter;
    ctx.lineWidth = 4;
    ctx.strokeRect(8, OY + 8, WIDTH - 16, ROWS * T - 16);

    const panelX = 24;
    const panelY = OY + 56;
    const panelW = WIDTH - 48;
    const panelH = 384;
    drawArcadePanel(panelX, panelY, panelW, panelH, theme.wallOuter, 0.90);

    PixelFont.drawText(ctx, 'SETTINGS', WIDTH / 2, panelY + 24, '#FEFD05', 3, 'center', '#B82A00');
    ctx.fillStyle = theme.wallOuter;
    ctx.fillRect(panelX + 28, panelY + 58, panelW - 56, 2);

    const rowY0 = panelY + 86;
    const rowStep = 50;
    const pacCursorFrame = Math.floor(state.globalTime * 10) % 4;

    const highlightRow = (idx, ry) => {
      if (state.settingsMenuIdx === idx) {
        ctx.fillStyle = 'rgba(254, 253, 5, 0.12)';
        ctx.fillRect(panelX + 12, ry - 12, panelW - 24, 38);
        ctx.strokeStyle = '#FEFD05';
        ctx.lineWidth = 2;
        ctx.strokeRect(panelX + 12, ry - 12, panelW - 24, 38);
        Sprites.drawPacMan(ctx, panelX + 26, ry + 7, 'right', pacCursorFrame, 1.5);
      }
    };

    // Row 0: BG MUSIC ON/OFF
    {
      const ry = rowY0 + 0 * rowStep;
      highlightRow(0, ry);
      PixelFont.drawText(ctx, 'BG MUSIC', panelX + 44, ry, state.settingsMenuIdx === 0 ? '#FEFD05' : '#FFFFFF', 2, 'left', '#000000');
      const pillX = panelX + panelW - 102;
      const on = audio.musicEnabled;
      ctx.fillStyle = on ? '#0E3308' : '#360711';
      ctx.fillRect(pillX, ry - 6, 76, 26);
      ctx.strokeStyle = on ? '#43FF2E' : '#F30204';
      ctx.lineWidth = 2;
      ctx.strokeRect(pillX, ry - 6, 76, 26);
      PixelFont.drawText(ctx, on ? 'ON' : 'OFF', pillX + 38, ry, on ? '#43FF2E' : '#FF5A5A', 2, 'center');
      menuHitboxes.push({
        x: panelX + 12, y: ry - 12, w: panelW - 24, h: 38,
        onHover: () => { state.settingsMenuIdx = 0; },
        onClick: () => adjustSettingsRow(0, 0),
      });
    }

    // Row 1: MUSIC VOL
    {
      const ry = rowY0 + 1 * rowStep;
      highlightRow(1, ry);
      PixelFont.drawText(ctx, 'MUS VOL', panelX + 44, ry + 3, state.settingsMenuIdx === 1 ? '#FEFD05' : '#FFFFFF', 1, 'left', '#000000');
      menuHitboxes.push({
        x: panelX + 12, y: ry - 12, w: 120, h: 38,
        onHover: () => { state.settingsMenuIdx = 1; },
        onClick: () => { state.settingsMenuIdx = 1; },
      });
      renderVolumeBar(panelX + 166, ry, audio.musicVolume, audio.musicEnabled, (v) => {
        state.settingsMenuIdx = 1;
        audio.setMusicVolume(v);
        if (v > 0 && !audio.musicEnabled) audio.setMusicEnabled(true);
        syncAudioButtons();
        audio.playNav();
      });
    }

    // Row 2: SFX SOUND ON/OFF
    {
      const ry = rowY0 + 2 * rowStep;
      highlightRow(2, ry);
      PixelFont.drawText(ctx, 'SFX SOUND', panelX + 44, ry, state.settingsMenuIdx === 2 ? '#FEFD05' : '#FFFFFF', 2, 'left', '#000000');
      const pillX = panelX + panelW - 102;
      const on = audio.sfxEnabled;
      ctx.fillStyle = on ? '#0E3308' : '#360711';
      ctx.fillRect(pillX, ry - 6, 76, 26);
      ctx.strokeStyle = on ? '#43FF2E' : '#F30204';
      ctx.lineWidth = 2;
      ctx.strokeRect(pillX, ry - 6, 76, 26);
      PixelFont.drawText(ctx, on ? 'ON' : 'OFF', pillX + 38, ry, on ? '#43FF2E' : '#FF5A5A', 2, 'center');
      menuHitboxes.push({
        x: panelX + 12, y: ry - 12, w: panelW - 24, h: 38,
        onHover: () => { state.settingsMenuIdx = 2; },
        onClick: () => adjustSettingsRow(2, 0),
      });
    }

    // Row 3: SFX VOL
    {
      const ry = rowY0 + 3 * rowStep;
      highlightRow(3, ry);
      PixelFont.drawText(ctx, 'SFX VOL', panelX + 44, ry + 3, state.settingsMenuIdx === 3 ? '#FEFD05' : '#FFFFFF', 1, 'left', '#000000');
      menuHitboxes.push({
        x: panelX + 12, y: ry - 12, w: 120, h: 38,
        onHover: () => { state.settingsMenuIdx = 3; },
        onClick: () => { state.settingsMenuIdx = 3; },
      });
      renderVolumeBar(panelX + 166, ry, audio.sfxVolume, audio.sfxEnabled, (v) => {
        state.settingsMenuIdx = 3;
        audio.setSfxVolume(v);
        if (v > 0 && !audio.sfxEnabled) audio.setSfxEnabled(true);
        syncAudioButtons();
        audio.playBlip();
      });
    }

    // Row 4: BACK
    {
      const ry = rowY0 + 4 * rowStep + 14;
      highlightRow(4, ry);
      PixelFont.drawText(ctx, 'BACK', WIDTH / 2 + 6, ry, state.settingsMenuIdx === 4 ? '#FEFD05' : '#5FFDFC', 2, 'center', '#000000');
      menuHitboxes.push({
        x: panelX + 12, y: ry - 12, w: panelW - 24, h: 38,
        onHover: () => { state.settingsMenuIdx = 4; },
        onClick: () => closeSettings(),
      });
    }

    PixelFont.drawText(ctx, 'L/R ADJUST  ENTER TOGGLE', WIDTH / 2, panelY + panelH - 36, '#FFFFFF', 1, 'center', '#000000');
    PixelFont.drawText(ctx, 'ESC OR BACK TO RETURN', WIDTH / 2, panelY + panelH - 20, '#F8AEFD', 1, 'center', '#000000');
  }

  function renderQuitScreen() {
    menuHitboxes = [];
    ctx.fillStyle = '#040408';
    ctx.fillRect(0, OY, WIDTH, ROWS * T);

    drawArcadePanel(36, OY + 120, WIDTH - 72, 240, '#F30204', 0.94);

    PixelFont.drawText(ctx, 'GAME ENDED', WIDTH / 2, OY + 158, '#F30204', 3, 'center', '#000000');
    PixelFont.drawText(ctx, 'THANKS FOR PLAYING!', WIDTH / 2, OY + 206, '#FEFD05', 2, 'center', '#000000');
    PixelFont.drawText(ctx, 'CLOSE TAB OR RETURN', WIDTH / 2, OY + 240, '#A0A0C0', 1, 'center', '#000000');

    // Return to menu button
    const bx = WIDTH / 2 - 104;
    const by = OY + 280;
    const bw = 208;
    const bh = 40;
    ctx.fillStyle = '#181828';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = '#5FFDFC';
    ctx.lineWidth = 3;
    ctx.strokeRect(bx, by, bw, bh);
    PixelFont.drawText(ctx, 'MAIN MENU', WIDTH / 2, by + 13, '#FEFD05', 2, 'center', '#000000');

    menuHitboxes.push({
      x: bx, y: by, w: bw, h: bh,
      onClick: () => returnToMainMenu(),
    });
  }

  function renderAvatarSelectScreen() {
    menuHitboxes = [];
    const theme = Maze.getActiveTheme(state.titleStage, state.selectedBgId);
    drawLevelBackground(theme, 0, OY, WIDTH, ROWS * T, 0.50, 0.50);

    const panelX = 14;
    const panelY = OY + 14;
    const panelW = WIDTH - 28;
    const panelH = 468;
    drawArcadePanel(panelX, panelY, panelW, panelH, theme.wallOuter, 0.90);

    // Header
    PixelFont.drawText(ctx, 'SELECT AVATAR', WIDTH / 2, panelY + 18, '#FEFD05', 2, 'center', '#B82A00');
    const unlockedCount = Avatars.CATALOG.filter(a => state.unlockedAvatars.has(a.id)).length;
    PixelFont.drawText(
      ctx,
      `BEST:${highScore}   ${unlockedCount}/${Avatars.CATALOG.length} OPEN`,
      WIDTH / 2,
      panelY + 42,
      '#5FFDFC',
      1,
      'center',
      '#000000'
    );

    // Live preview pedestal: shows equipped avatar (never hijacked by brushing over other cards!)
    const equippedIdx = Math.max(0, Avatars.CATALOG.findIndex(a => a.id === state.selectedAvatarId));
    const displayIdx = state.avatarHoverIdx >= 0 ? state.avatarHoverIdx : equippedIdx;
    const focused = Avatars.CATALOG[displayIdx] || Avatars.CATALOG[0];
    const isFocusedUnlocked = state.unlockedAvatars.has(focused.id);
    const prevX = 30;
    const prevY = panelY + 58;
    const prevW = WIDTH - 60;
    const prevH = 104;
    ctx.fillStyle = 'rgba(10, 12, 24, 0.92)';
    ctx.fillRect(prevX, prevY, prevW, prevH);
    ctx.strokeStyle = isFocusedUnlocked ? '#43FF2E' : (state.avatarLockedFlash > 0 ? '#F30204' : '#555577');
    ctx.lineWidth = 2;
    ctx.strokeRect(prevX, prevY, prevW, prevH);

    // Large avatar preview
    const avCx = prevX + 64;
    const avCy = prevY + prevH / 2;
    const pacF = Math.floor(state.globalTime * 10) % 4;
    Avatars.drawAvatar(
      ctx,
      focused.id,
      avCx,
      avCy,
      'right',
      pacF,
      state.globalTime,
      true,
      focused.previewSize,
      isFocusedUnlocked ? 1 : 0.35
    );
    if (!isFocusedUnlocked) {
      Avatars.drawPadlock(ctx, avCx, avCy, 3);
    }

    // Preview info text
    const infoX = prevX + 132;
    PixelFont.drawText(ctx, focused.name, infoX, prevY + 18, isFocusedUnlocked ? '#FEFD05' : '#FF7A7A', 2, 'left', '#000000');
    PixelFont.drawText(ctx, focused.badge, infoX, prevY + 42, '#5FFDFC', 1, 'left', '#000000');

    if (isFocusedUnlocked) {
      const tag = state.selectedAvatarId === focused.id ? 'EQUIPPED!' : 'UNLOCKED!';
      PixelFont.drawText(ctx, tag, infoX, prevY + 66, '#43FF2E', 2, 'left', '#000000');
    } else {
      const needText = `HIGH SCORE ${focused.unlockScore}`;
      PixelFont.drawText(ctx, needText, infoX, prevY + 62, state.avatarLockedFlash > 0 ? '#F30204' : '#F8AB07', 1, 'left', '#000000');
      // Crisp 10-segment unlock progress bar
      const pct = Math.max(0, Math.min(1, highScore / focused.unlockScore));
      const lit = Math.floor(pct * 10);
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = i < lit ? '#FEFD05' : '#26263A';
        ctx.fillRect(infoX + i * 16, prevY + 78, 13, 10);
      }
      PixelFont.drawText(ctx, `${Math.floor(pct * 100)}%`, infoX + 168, prevY + 79, '#FFFFFF', 1, 'left');
    }

    // 7-avatar grid (Row 1: 4 cards, Row 2: 3 cards centered)
    const cw = 88;
    const ch = 82;
    const gapX = 10;
    const gapY = 10;
    const row1Y = prevY + prevH + 14;
    const row2Y = row1Y + ch + gapY;

    Avatars.CATALOG.forEach((av, idx) => {
      const inRow1 = idx < 4;
      const col = inRow1 ? idx : (idx - 4);
      const rowStartX = inRow1 ? 33 : 82;
      const x = rowStartX + col * (cw + gapX);
      const y = inRow1 ? row1Y : row2Y;
      const unlocked = state.unlockedAvatars.has(av.id);
      const equipped = state.selectedAvatarId === av.id;
      const hovered = state.avatarHoverIdx === idx && !equipped;

      ctx.fillStyle = equipped
        ? 'rgba(254, 253, 5, 0.18)'
        : (hovered ? 'rgba(95, 253, 252, 0.12)' : 'rgba(12, 14, 26, 0.88)');
      ctx.fillRect(x, y, cw, ch);
      ctx.strokeStyle = equipped ? '#FEFD05' : (hovered ? '#5FFDFC' : (unlocked ? '#2E7D32' : '#3E3E5C'));
      ctx.lineWidth = equipped ? 3 : 2;
      ctx.strokeRect(x, y, cw, ch);

      // Thumbnail
      Avatars.drawAvatar(ctx, av.id, x + cw / 2, y + 32, 'right', pacF, state.globalTime, equipped, 40, unlocked ? 1 : 0.28);
      if (!unlocked) {
        Avatars.drawPadlock(ctx, x + cw / 2, y + 32, 2);
      } else if (equipped) {
        ctx.fillStyle = '#43FF2E';
        ctx.fillRect(x + cw - 12, y + 5, 7, 7);
      }

      // Label & unlock cost
      PixelFont.drawText(ctx, av.shortLabel, x + cw / 2, y + 56, equipped ? '#FEFD05' : '#FFFFFF', 1, 'center', '#000000');
      const sub = unlocked ? (equipped ? 'READY' : 'OPEN') : Avatars.formatShortScore(av.unlockScore);
      const subCol = unlocked ? '#43FF2E' : '#F8AB07';
      PixelFont.drawText(ctx, sub, x + cw / 2, y + 68, subCol, 1, 'center', '#000000');

      menuHitboxes.push({
        x, y, w: cw, h: ch,
        onHover: () => {
          state.avatarHoverIdx = idx;
        },
        onClick: () => {
          trySelectAvatar(idx);
        },
      });
    });

    // Bottom action buttons: BACK & BEGIN
    const btnY = row2Y + ch + 18;
    const backX = 40;
    const backW = 136;
    const beginX = 196;
    const beginW = 212;
    const btnH = 42;

    // BACK
    ctx.fillStyle = '#181828';
    ctx.fillRect(backX, btnY, backW, btnH);
    ctx.strokeStyle = '#5FFDFC';
    ctx.lineWidth = 3;
    ctx.strokeRect(backX, btnY, backW, btnH);
    PixelFont.drawText(ctx, 'BACK', backX + backW / 2, btnY + 14, '#FFFFFF', 2, 'center', '#000000');
    menuHitboxes.push({
      x: backX, y: btnY, w: backW, h: btnH,
      onClick: () => returnToMainMenu(),
    });

    // BEGIN always starts with the user's equipped avatar!
    const canBegin = state.unlockedAvatars.has(state.selectedAvatarId);
    ctx.fillStyle = canBegin ? '#0E3308' : '#360711';
    ctx.fillRect(beginX, btnY, beginW, btnH);
    ctx.strokeStyle = canBegin ? '#43FF2E' : '#F30204';
    ctx.lineWidth = 3;
    ctx.strokeRect(beginX, btnY, beginW, btnH);
    PixelFont.drawText(
      ctx,
      canBegin ? 'BEGIN' : 'LOCKED',
      beginX + beginW / 2,
      btnY + 14,
      canBegin ? '#FEFD05' : '#FF7A7A',
      2,
      'center',
      '#000000'
    );
    menuHitboxes.push({
      x: beginX, y: btnY, w: beginW, h: btnH,
      onClick: () => beginFromAvatarSelect(),
    });

    PixelFont.drawText(ctx, 'ARROWS PICK   ENTER BEGIN', WIDTH / 2, panelY + panelH - 18, '#F8AEFD', 1, 'center', '#000000');
  }

  function renderRewardsScreen() {
    menuHitboxes = [];
    const theme = Maze.getActiveTheme(state.titleStage, state.selectedBgId);
    drawLevelBackground(theme, 0, OY, WIDTH, ROWS * T, 0.48, 0.52);

    const panelX = 14;
    const panelY = OY + 14;
    const panelW = WIDTH - 28;
    const panelH = 468;
    drawArcadePanel(panelX, panelY, panelW, panelH, theme.wallOuter, 0.90);

    // Header
    PixelFont.drawText(ctx, 'REWARDS', WIDTH / 2, panelY + 14, '#FEFD05', 2, 'center', '#B82A00');
    const avOpen = Avatars.CATALOG.filter(a => state.unlockedAvatars.has(a.id)).length;
    const bgOpen = Maze.BG_REWARDS.filter(b => state.unlockedBgs.has(b.id)).length;
    const summaryText = state.rewardsTab === 'avatars'
      ? `BEST:${highScore}  ${avOpen}/${Avatars.CATALOG.length} AVATARS`
      : `BEST:${highScore}  ${bgOpen}/${Maze.BG_REWARDS.length} BGS`;
    PixelFont.drawText(ctx, summaryText, WIDTH / 2, panelY + 34, '#5FFDFC', 1, 'center', '#000000');

    // Crisp tab bar: AVATARS | BG SKINS
    const tabY = panelY + 46;
    const tabH = 22;
    const tabW = 186;
    const tabGap = 12;
    const t1X = WIDTH / 2 - tabW - tabGap / 2;
    const t2X = WIDTH / 2 + tabGap / 2;

    const drawTab = (tx, label, active, onClick) => {
      ctx.fillStyle = active ? 'rgba(254, 253, 5, 0.18)' : 'rgba(18, 20, 34, 0.9)';
      ctx.fillRect(tx, tabY, tabW, tabH);
      ctx.strokeStyle = active ? '#FEFD05' : '#4A4A68';
      ctx.lineWidth = 2;
      ctx.strokeRect(tx, tabY, tabW, tabH);
      PixelFont.drawText(ctx, label, tx + tabW / 2, tabY + 7, active ? '#FEFD05' : '#B0B0D0', 1, 'center', '#000000');
      menuHitboxes.push({ x: tx, y: tabY, w: tabW, h: tabH, onClick });
    };
    drawTab(t1X, 'AVATARS', state.rewardsTab === 'avatars', () => {
      state.rewardsTab = 'avatars';
      state.avatarLockedFlash = 0;
      audio.playNav();
    });
    drawTab(t2X, 'BG SKINS', state.rewardsTab === 'bgs', () => {
      state.rewardsTab = 'bgs';
      state.avatarLockedFlash = 0;
      audio.playNav();
    });

    const rowX = panelX + 14;
    const rowW = panelW - 28;

    if (state.rewardsTab === 'avatars') {
      // 7-row unlock table showing every avatar + required score + live progress
      const rowH = 42;
      const gap = 4;
      const rowY0 = tabY + tabH + 8;
      const pacF = Math.floor(state.globalTime * 10) % 4;

      Avatars.CATALOG.forEach((av, idx) => {
        const ry = rowY0 + idx * (rowH + gap);
        const unlocked = state.unlockedAvatars.has(av.id);
        const equipped = state.selectedAvatarId === av.id;
        const hovered = state.avatarHoverIdx === idx && !equipped;
        const focused = state.avatarCursorIdx === idx && !unlocked && state.avatarLockedFlash > 0;

        ctx.fillStyle = equipped
          ? 'rgba(254, 253, 5, 0.16)'
          : (hovered ? 'rgba(95, 253, 252, 0.12)' : (unlocked ? 'rgba(18, 42, 22, 0.62)' : 'rgba(14, 16, 28, 0.86)'));
        ctx.fillRect(rowX, ry, rowW, rowH);
        ctx.strokeStyle = focused
          ? '#F30204'
          : (equipped ? '#FEFD05' : (hovered ? '#5FFDFC' : (unlocked ? '#2D7D32' : '#3A3A58')));
        ctx.lineWidth = equipped ? 3 : 2;
        ctx.strokeRect(rowX, ry, rowW, rowH);

        Avatars.drawAvatar(ctx, av.id, rowX + 24, ry + rowH / 2, 'right', pacF, state.globalTime, equipped, 28, unlocked ? 1 : 0.30);
        if (!unlocked) Avatars.drawPadlock(ctx, rowX + 24, ry + rowH / 2, 2);

        const tx = rowX + 52;
        PixelFont.drawText(ctx, av.name, tx, ry + 7, equipped ? '#FEFD05' : '#FFFFFF', 1, 'left', '#000000');

        if (unlocked) {
          PixelFont.drawText(ctx, av.badge, tx, ry + 23, '#5FFDFC', 1, 'left', '#000000');
        } else {
          const pct = Math.max(0, Math.min(1, highScore / av.unlockScore));
          const lit = Math.floor(pct * 10);
          for (let i = 0; i < 10; i++) {
            ctx.fillStyle = i < lit ? '#FEFD05' : '#26263A';
            ctx.fillRect(tx + i * 12, ry + 23, 10, 8);
          }
          PixelFont.drawText(ctx, `${Math.floor(pct * 100)}%`, tx + 126, ry + 23, '#A0A0C0', 1, 'left');
        }

        const rx = rowX + rowW - 10;
        const reqLabel = av.unlockScore === 0 ? 'DEFAULT' : `${av.unlockScore} PTS`;
        PixelFont.drawText(ctx, reqLabel, rx, ry + 7, unlocked ? '#5FFDFC' : '#F8AB07', 1, 'right', '#000000');
        const statusText = equipped ? 'EQUIPPED' : (unlocked ? 'SELECT' : 'LOCKED');
        const statusCol = equipped ? '#43FF2E' : (unlocked ? '#FEFD05' : '#FF5A5A');
        PixelFont.drawText(ctx, statusText, rx, ry + 23, statusCol, 1, 'right', '#000000');

        menuHitboxes.push({
          x: rowX, y: ry, w: rowW, h: rowH,
          onHover: () => { state.avatarHoverIdx = idx; },
          onClick: () => { trySelectAvatar(idx); },
        });
      });
    } else {
      // BG SKINS tab: showcases LEVEL CYCLE + unlockable pixelated MONA LISA!
      const cardY0 = tabY + tabH + 16;
      const cardH = 144;
      const cardGap = 16;

      Maze.BG_REWARDS.forEach((bg, idx) => {
        const ry = cardY0 + idx * (cardH + cardGap);
        const unlocked = state.unlockedBgs.has(bg.id);
        const equipped = state.selectedBgId === bg.id;
        const hovered = state.avatarHoverIdx === idx && !equipped;
        const focused = state.bgCursorIdx === idx && !unlocked && state.avatarLockedFlash > 0;

        ctx.fillStyle = equipped
          ? 'rgba(24, 52, 26, 0.88)'
          : (hovered ? 'rgba(95, 253, 252, 0.12)' : 'rgba(14, 16, 28, 0.90)');
        ctx.fillRect(rowX, ry, rowW, cardH);
        ctx.strokeStyle = focused
          ? '#F30204'
          : (equipped ? '#FEFD05' : (hovered ? '#5FFDFC' : '#3A3A58'));
        ctx.lineWidth = equipped ? 3 : 2;
        ctx.strokeRect(rowX, ry, rowW, cardH);

        // Large portrait thumbnail preview on the left
        const thumbX = rowX + 12;
        const thumbY = ry + 12;
        const thumbW = 92;
        const thumbH = cardH - 24;
        const previewTheme = bg.theme || Maze.getTheme(state.titleStage);
        ctx.fillStyle = '#000000';
        ctx.fillRect(thumbX, thumbY, thumbW, thumbH);
        const pim = bgImages[previewTheme.id];
        if (pim && pim.complete && pim.naturalWidth > 0) {
          ctx.save();
          ctx.imageSmoothingEnabled = false;
          ctx.globalAlpha = unlocked ? 1 : 0.30;
          ctx.drawImage(pim, thumbX, thumbY, thumbW, thumbH);
          ctx.restore();
        }
        ctx.strokeStyle = unlocked ? previewTheme.wallOuter : '#4A4A68';
        ctx.lineWidth = 2;
        ctx.strokeRect(thumbX, thumbY, thumbW, thumbH);
        if (!unlocked) {
          Avatars.drawPadlock(ctx, thumbX + thumbW / 2, thumbY + thumbH / 2, 3);
        }

        // Info column
        const ix = thumbX + thumbW + 18;
        PixelFont.drawText(ctx, bg.name, ix, ry + 20, unlocked ? '#FEFD05' : '#FF7A7A', 2, 'left', '#000000');
        PixelFont.drawText(ctx, bg.badge, ix, ry + 44, '#5FFDFC', 1, 'left', '#000000');

        const reqLabel = bg.unlockScore === 0 ? 'DEFAULT' : `UNLOCK: ${bg.unlockScore} PTS`;
        PixelFont.drawText(ctx, reqLabel, ix, ry + 66, unlocked ? '#A0E0FF' : '#F8AB07', 1, 'left', '#000000');

        if (unlocked) {
          const st = equipped ? 'EQUIPPED!' : 'CLICK TO EQUIP';
          PixelFont.drawText(ctx, st, ix, ry + 98, equipped ? '#43FF2E' : '#FEFD05', 1, 'left', '#000000');
        } else {
          const pct = Math.max(0, Math.min(1, highScore / bg.unlockScore));
          const lit = Math.floor(pct * 10);
          for (let i = 0; i < 10; i++) {
            ctx.fillStyle = i < lit ? '#FEFD05' : '#26263A';
            ctx.fillRect(ix + i * 18, ry + 92, 15, 12);
          }
          PixelFont.drawText(ctx, `${Math.floor(pct * 100)}%   LOCKED`, ix, ry + 114, '#FF5A5A', 1, 'left', '#000000');
        }

        menuHitboxes.push({
          x: rowX, y: ry, w: rowW, h: cardH,
          onHover: () => { state.avatarHoverIdx = idx; },
          onClick: () => { trySelectBgReward(idx); },
        });
      });
    }

    // Footer BACK & PLAY buttons
    const btnY = panelY + 408;
    const backX = 40;
    const backW = 136;
    const playX = 196;
    const playW = 212;
    const btnH = 38;

    ctx.fillStyle = '#181828';
    ctx.fillRect(backX, btnY, backW, btnH);
    ctx.strokeStyle = '#5FFDFC';
    ctx.lineWidth = 3;
    ctx.strokeRect(backX, btnY, backW, btnH);
    PixelFont.drawText(ctx, 'BACK', backX + backW / 2, btnY + 12, '#FFFFFF', 2, 'center', '#000000');
    menuHitboxes.push({
      x: backX, y: btnY, w: backW, h: btnH,
      onClick: () => returnToMainMenu(),
    });

    ctx.fillStyle = '#0E3308';
    ctx.fillRect(playX, btnY, playW, btnH);
    ctx.strokeStyle = '#43FF2E';
    ctx.lineWidth = 3;
    ctx.strokeRect(playX, btnY, playW, btnH);
    PixelFont.drawText(ctx, 'PLAY', playX + playW / 2, btnY + 12, '#FEFD05', 2, 'center', '#000000');
    menuHitboxes.push({
      x: playX, y: btnY, w: playW, h: btnH,
      onClick: () => {
        if (!state.unlockedAvatars.has(state.selectedAvatarId)) {
          state.selectedAvatarId = 'classic';
          Avatars.saveSelectedId('classic');
        }
        startGame(state.titleStage);
      },
    });

    PixelFont.drawText(ctx, 'L/R TAB   CLICK EQUIP   ENTER PLAY', WIDTH / 2, panelY + panelH - 15, '#F8AEFD', 1, 'center', '#000000');
  }

  function render() {
    const theme = Maze.getActiveTheme(
      (state.mode === 'title' || state.mode === 'avatars' || state.mode === 'rewards' || (state.mode === 'settings' && state.settingsReturnMode === 'title')) ? state.titleStage : state.level,
      state.selectedBgId
    );
    ctx.imageSmoothingEnabled = false;

    if (state.mode === 'title') {
      renderHud(theme);
      renderTitleScreen();
      return;
    }

    if (state.mode === 'rewards') {
      renderHud(theme);
      renderRewardsScreen();
      return;
    }

    if (state.mode === 'avatars') {
      renderHud(theme);
      renderAvatarSelectScreen();
      return;
    }

    if (state.mode === 'settings') {
      renderHud(theme);
      renderSettingsScreen();
      return;
    }

    if (state.mode === 'quit') {
      renderHud(theme);
      renderQuitScreen();
      return;
    }

    if (state.mode !== 'paused') {
      menuHitboxes = [];
    }

    // 1) Uploaded pixel background image filling the entire maze arena!
    drawLevelBackground(theme, 0, OY, WIDTH, ROWS * T);

    // 2) Maze walls (flashing white on level clear!)
    const flashWalls = state.mode === 'levelclear' && (Math.floor(state.levelClearTimer * 6) % 2 === 0);
    Maze.renderMazeWalls(ctx, theme, flashWalls);

    // 3) Pellets & blinking power pellets
    const powerBlink = Math.floor(state.globalTime * 6) % 2 === 0;
    Maze.renderPellets(ctx, state.grid, theme, powerBlink);

    // 4) Bonus fruit
    if (state.fruit) {
      const f = state.fruit;
      if (f.timer > 2 || Math.floor(state.globalTime * 8) % 2 === 0) {
        drawActorShadow(f.x, f.y, 10);
        Sprites.drawFruit(ctx, f.x, f.y, f.key, 2);
      }
    }

    // 5) Player Avatar (Classic Pac-Man, 3D Pac-Man, Sonic, or Robotnik variants!)
    if (state.mode === 'dying') {
      if (state.deathStartWait > 0) {
        Avatars.drawAvatar(ctx, state.selectedAvatarId, pac.x, pac.y, pac.dir, 2, state.globalTime, false);
      } else if (state.selectedAvatarId === 'classic') {
        const step = (state.deathTimer / 1.55) * 11;
        Sprites.drawPacDeath(ctx, pac.x, pac.y, step, 2);
      } else {
        const fade = Math.max(0, 1 - state.deathTimer / 1.55);
        const shrink = Math.max(6, Math.round(30 * fade));
        Avatars.drawAvatar(ctx, state.selectedAvatarId, pac.x, pac.y, pac.dir, 2, state.globalTime * 2, true, shrink, fade);
      }
    } else if (state.mode !== 'eatfreeze') {
      drawActorShadow(pac.x, pac.y, 11);
      Avatars.drawAvatar(ctx, state.selectedAvatarId, pac.x, pac.y, pac.dir, pac.mouthFrame, state.globalTime, pac.moving);
    }

    // 6) Ghosts (switches to glossy 3D ghosts automatically when using 3D Pac-Man!)
    const use3DGhosts = Avatars.getById(state.selectedAvatarId).use3DGhosts;
    const showGhosts = state.mode !== 'levelclear' && (state.mode !== 'dying' || state.deathStartWait > 0);
    if (showGhosts) {
      const eatenFreezeId = state.freezePopups.length ? state.freezePopups[0].ghostId : null;
      const frightEnding = state.frightTimer > 0 && state.frightTimer <= 2.2;
      const flashWhite = frightEnding && (Math.floor(state.globalTime * 10) % 2 === 0);

      for (const g of ghosts) {
        if (g.id === eatenFreezeId) continue;
        let renderMode = 'normal';
        if (g.state === 'frightened') renderMode = 'frightened';
        else if (g.state === 'eaten' || g.state === 'entering') renderMode = 'eaten';

        if (renderMode !== 'eaten') drawActorShadow(g.x, g.y, 12);
        if (renderMode === 'normal' && use3DGhosts && Avatars.draw3DGhost(ctx, g.id, g.x, g.y, g.dir, state.globalTime)) {
          continue;
        }
        Sprites.drawGhost(ctx, g.x, g.y, g.color, g.dir, g.animFrame, renderMode, flashWhite, 2);
      }
    }

    // 7) Freeze popup (when eating a frightened ghost)
    for (const fp of state.freezePopups) {
      PixelFont.drawText(ctx, fp.text, fp.x, fp.y - 8, fp.color, 2, 'center', '#000000');
    }

    // 8) Floating score popups
    for (const sp of state.scorePopups) {
      PixelFont.drawText(ctx, sp.text, sp.x, sp.y - 6, sp.color, 2, 'center', '#000000');
    }

    // 9) Center status banners
    if (state.mode === 'ready') {
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(WIDTH / 2 - 68, OY + 17 * T - 6, 136, 26);
      PixelFont.drawText(ctx, 'READY!', WIDTH / 2, OY + 17 * T, '#FEFD05', 2, 'center', '#000000');
    } else if (state.mode === 'gameover') {
      ctx.fillStyle = 'rgba(0,0,0,0.82)';
      ctx.fillRect(WIDTH / 2 - 96, OY + 16 * T + 4, 192, 54);
      ctx.strokeStyle = '#F30204';
      ctx.lineWidth = 3;
      ctx.strokeRect(WIDTH / 2 - 96, OY + 16 * T + 4, 192, 54);
      PixelFont.drawText(ctx, 'GAME OVER', WIDTH / 2, OY + 17 * T - 2, '#F30204', 2, 'center', '#000000');
      if (Math.floor(state.globalTime * 3) % 2 === 0) {
        PixelFont.drawText(ctx, 'ENTER TO RETRY', WIDTH / 2, OY + 18 * T + 10, '#FFFFFF', 1, 'center', '#000000');
      }
    } else if (state.mode === 'paused') {
      menuHitboxes = [];
      const px = WIDTH / 2 - 118;
      const py = OY + 12 * T;
      const pw = 236;
      const ph = 186;
      drawArcadePanel(px, py, pw, ph, '#FEFD05', 0.90);
      PixelFont.drawText(ctx, 'PAUSED', WIDTH / 2, py + 18, '#FEFD05', 2, 'center', '#000000');
      ctx.fillStyle = '#FEFD05';
      ctx.fillRect(px + 24, py + 38, pw - 48, 2);

      const pOpts = ['RESUME', 'SETTINGS', 'MAIN MENU'];
      const pf = Math.floor(state.globalTime * 10) % 4;
      pOpts.forEach((lbl, idx) => {
        const ry = py + 58 + idx * 38;
        const sel = state.pauseMenuIdx === idx;
        const bx = px + 18;
        const bw = pw - 36;
        if (sel) {
          ctx.fillStyle = 'rgba(254, 253, 5, 0.14)';
          ctx.fillRect(bx, ry - 7, bw, 28);
          ctx.strokeStyle = '#FEFD05';
          ctx.lineWidth = 2;
          ctx.strokeRect(bx, ry - 7, bw, 28);
          Sprites.drawPacMan(ctx, bx + 18, ry + 7, 'right', pf, 1.5);
        }
        PixelFont.drawText(ctx, lbl, WIDTH / 2 + 8, ry, sel ? '#FEFD05' : '#FFFFFF', 2, 'center', '#000000');
        menuHitboxes.push({
          x: bx, y: ry - 7, w: bw, h: 28,
          onHover: () => { state.pauseMenuIdx = idx; },
          onClick: () => { state.pauseMenuIdx = idx; confirmPauseMenu(); },
        });
      });
    }

    // 10) Celebratory Avatar Unlock Toast
    if (state.unlockToast) {
      const ty = OY + 10;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.90)';
      ctx.fillRect(WIDTH / 2 - 146, ty, 292, 34);
      ctx.strokeStyle = '#FEFD05';
      ctx.lineWidth = 2;
      ctx.strokeRect(WIDTH / 2 - 146, ty, 292, 34);
      PixelFont.drawText(ctx, 'UNLOCKED: ' + state.unlockToast.name + '!', WIDTH / 2, ty + 13, '#43FF2E', 1, 'center', '#000000');
    }

    // 11) HUD top & bottom
    renderHud(theme);
  }

  // Fixed-capped requestAnimationFrame loop
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Initialize!
  loadLevel(1, true);
  state.mode = 'title';
  state.titleStage = 1;
  syncAudioButtons();
  updateLevelChips();
  requestAnimationFrame(loop);
})();
