// Web Audio API chiptune synthesizer emulating 80s/90s Namco arcade audio
// with independent Background Music and Sound Effects gain buses + persistence.
(function (global) {
  'use strict';

  const STORAGE_KEY = 'pacman_90s_audio_v1';

  // Catchy upbeat 90s arcade chiptune loop (in Hz, 0 = rest)
  // Step duration ~0.16s (approx 94 BPM 16th-note feel -> playful arcade bounce)
  const MENU_MELODY = [
    523.25, 0, 659.25, 0, 783.99, 659.25, 0, 587.33,
    523.25, 0, 392.00, 0, 440.00, 0, 493.88, 0,
    523.25, 0, 659.25, 0, 783.99, 880.00, 0, 783.99,
    659.25, 0, 587.33, 523.25, 587.33, 0, 0, 0,
  ];
  const MENU_BASS = [
    130.81, 0, 196.00, 0, 130.81, 0, 196.00, 0,
    110.00, 0, 164.81, 0, 110.00, 0, 164.81, 0,
    174.61, 0, 220.00, 0, 174.61, 0, 220.00, 0,
    196.00, 0, 146.83, 0, 196.00, 0, 146.83, 0,
  ];

  // Energetic arcade gameplay groove
  const PLAY_MELODY = [
    523.25, 0, 523.25, 659.25, 783.99, 0, 659.25, 587.33,
    523.25, 587.33, 659.25, 0, 392.00, 0, 0, 0,
    440.00, 0, 523.25, 0, 659.25, 587.33, 523.25, 493.88,
    523.25, 0, 587.33, 0, 659.25, 0, 783.99, 0,
    880.00, 0, 783.99, 659.25, 698.46, 0, 659.25, 587.33,
    523.25, 0, 659.25, 0, 783.99, 0, 587.33, 0,
    659.25, 587.33, 523.25, 440.00, 493.88, 0, 587.33, 0,
    523.25, 0, 392.00, 0, 523.25, 0, 0, 0,
  ];
  const PLAY_BASS = [
    130.81, 0, 130.81, 0, 196.00, 0, 164.81, 0,
    130.81, 0, 130.81, 0, 98.00,  0, 123.47, 0,
    110.00, 0, 110.00, 0, 164.81, 0, 146.83, 0,
    130.81, 0, 146.83, 0, 164.81, 0, 196.00, 0,
    174.61, 0, 174.61, 0, 146.83, 0, 174.61, 0,
    130.81, 0, 164.81, 0, 196.00, 0, 146.83, 0,
    110.00, 0, 130.81, 0, 146.83, 0, 196.00, 0,
    130.81, 0, 98.00,  0, 130.81, 0, 0,      0,
  ];

  class ArcadeAudio {
    constructor() {
      this.ctx = null;
      this.musicGain = null;
      this.sfxGain = null;
      this.unlocked = false;

      // Independent audio settings (persisted)
      this.musicEnabled = true;
      this.musicVolume = 50; // 0..100
      this.sfxEnabled = true;
      this.sfxVolume = 80;   // 0..100

      this.wakaFlip = false;
      this.sirenTimer = 0;
      this.sirenPhase = 0;

      // Music sequencer state
      this.musicStepTimer = 0;
      this.musicStep = 0;
      this.musicTrack = 'menu';

      this.loadSettings();
    }

    loadSettings() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const data = JSON.parse(raw);
        if (typeof data.musicEnabled === 'boolean') this.musicEnabled = data.musicEnabled;
        if (typeof data.musicVolume === 'number') this.musicVolume = clampVol(data.musicVolume);
        if (typeof data.sfxEnabled === 'boolean') this.sfxEnabled = data.sfxEnabled;
        if (typeof data.sfxVolume === 'number') this.sfxVolume = clampVol(data.sfxVolume);
      } catch (e) {}
    }

    saveSettings() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          musicEnabled: this.musicEnabled,
          musicVolume: this.musicVolume,
          sfxEnabled: this.sfxEnabled,
          sfxVolume: this.sfxVolume,
        }));
      } catch (e) {}
    }

    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain.connect(this.ctx.destination);
        this.sfxGain.connect(this.ctx.destination);
        this.applyGains();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.unlocked = true;
    }

    applyGains() {
      if (!this.ctx || !this.musicGain || !this.sfxGain) return;
      const now = this.ctx.currentTime;
      const mVal = this.musicEnabled ? (this.musicVolume / 100) * 0.42 : 0;
      const sVal = this.sfxEnabled ? (this.sfxVolume / 100) : 0;
      this.musicGain.gain.setTargetAtTime(mVal, now, 0.015);
      this.sfxGain.gain.setTargetAtTime(sVal, now, 0.01);
    }

    // Music API
    setMusicEnabled(enabled) {
      this.musicEnabled = !!enabled;
      this.applyGains();
      this.saveSettings();
      return this.musicEnabled;
    }
    toggleMusic() {
      return this.setMusicEnabled(!this.musicEnabled);
    }
    setMusicVolume(vol) {
      this.musicVolume = clampVol(vol);
      this.applyGains();
      this.saveSettings();
      return this.musicVolume;
    }
    changeMusicVolume(delta) {
      return this.setMusicVolume(this.musicVolume + delta);
    }

    // SFX API
    setSfxEnabled(enabled) {
      this.sfxEnabled = !!enabled;
      this.applyGains();
      this.saveSettings();
      return this.sfxEnabled;
    }
    toggleSfx() {
      return this.setSfxEnabled(!this.sfxEnabled);
    }
    setSfxVolume(vol) {
      this.sfxVolume = clampVol(vol);
      this.applyGains();
      this.saveSettings();
      return this.sfxVolume;
    }
    changeSfxVolume(delta) {
      return this.setSfxVolume(this.sfxVolume + delta);
    }

    // Backward-compatible mute toggle for 'M' / bottom SFX button
    toggleMute() {
      const nextEnabled = !this.sfxEnabled;
      this.setSfxEnabled(nextEnabled);
      return !nextEnabled;
    }

    // Low-level SFX tone routed through sfxGain
    tone(freqStart, freqEnd, duration, type, vol, delay) {
      if (!this.sfxEnabled || this.sfxVolume <= 0 || !this.ctx || !this.sfxGain) return;
      const now = this.ctx.currentTime + (delay || 0);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(freqStart, now);
      if (freqEnd && freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      }
      gain.gain.setValueAtTime(vol || 0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + duration + 0.015);
    }

    // Low-level Music note routed through musicGain
    musicNote(freq, duration, type, vol) {
      if (!freq || !this.musicEnabled || this.musicVolume <= 0 || !this.ctx || !this.musicGain) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(vol || 0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    updateMusic(dt, mode) {
      if (!this.ctx || !this.unlocked || this.ctx.state !== 'running') return;
      if (!this.musicEnabled || this.musicVolume <= 0) return;
      // Pause music during silent states / death / ready intro fanfare / quit
      if (mode === 'paused' || mode === 'quit' || mode === 'dying' || mode === 'ready' || mode === 'levelclear' || mode === 'gameover') {
        return;
      }

      const desiredTrack = (mode === 'playing' || mode === 'eatfreeze') ? 'play' : 'menu';
      if (desiredTrack !== this.musicTrack) {
        this.musicTrack = desiredTrack;
        this.musicStep = 0;
        this.musicStepTimer = 0;
      }

      this.musicStepTimer -= dt;
      if (this.musicStepTimer > 0) return;

      const isPlay = this.musicTrack === 'play';
      const stepDur = isPlay ? 0.145 : 0.185;
      this.musicStepTimer = stepDur;

      const mel = isPlay ? PLAY_MELODY : MENU_MELODY;
      const bas = isPlay ? PLAY_BASS : MENU_BASS;
      const idx = this.musicStep % mel.length;
      const mFreq = mel[idx];
      const bFreq = bas[idx];

      if (mFreq > 0) {
        this.musicNote(mFreq, stepDur * 0.85, 'square', isPlay ? 0.075 : 0.065);
      }
      if (bFreq > 0) {
        this.musicNote(bFreq, stepDur * 1.15, 'triangle', isPlay ? 0.13 : 0.11);
      }

      this.musicStep = (this.musicStep + 1) % mel.length;
    }

    playCoin() {
      this.unlock();
      this.tone(987.77, 987.77, 0.07, 'square', 0.08, 0);
      this.tone(1318.51, 1318.51, 0.34, 'square', 0.08, 0.07);
    }

    playIntro() {
      this.unlock();
      const notes = [
        [493.88, 0.0, 0.11],
        [987.77, 0.13, 0.11],
        [739.99, 0.26, 0.11],
        [622.25, 0.39, 0.11],
        [987.77, 0.52, 0.09],
        [739.99, 0.62, 0.18],
        [622.25, 0.84, 0.22],

        [523.25, 1.09, 0.11],
        [1046.5, 1.22, 0.11],
        [783.99, 1.35, 0.11],
        [659.25, 1.48, 0.11],
        [1046.5, 1.61, 0.09],
        [783.99, 1.71, 0.18],
        [659.25, 1.93, 0.22],

        [493.88, 2.18, 0.11],
        [987.77, 2.31, 0.11],
        [739.99, 2.44, 0.11],
        [622.25, 2.57, 0.11],
        [987.77, 2.70, 0.09],
        [739.99, 2.80, 0.15],
        [622.25, 2.98, 0.15],
        [659.25, 3.16, 0.09],
        [698.46, 3.26, 0.09],
        [739.99, 3.36, 0.12],
        [783.99, 3.50, 0.09],
        [830.61, 3.60, 0.09],
        [880.00, 3.70, 0.12],
        [987.77, 3.84, 0.28],
      ];
      for (const [f, t, d] of notes) {
        this.tone(f, f, d, 'square', 0.06, t);
        this.tone(f * 0.5, f * 0.5, d, 'triangle', 0.045, t);
      }
      return 4.15;
    }

    playWaka() {
      this.wakaFlip = !this.wakaFlip;
      if (this.wakaFlip) {
        this.tone(240, 560, 0.075, 'triangle', 0.12, 0);
      } else {
        this.tone(560, 210, 0.075, 'triangle', 0.12, 0);
      }
    }

    playPowerPellet() {
      this.tone(200, 520, 0.12, 'square', 0.08, 0);
      this.tone(520, 320, 0.12, 'square', 0.08, 0.10);
    }

    playEatGhost() {
      this.tone(260, 1480, 0.28, 'sawtooth', 0.09, 0);
      this.tone(520, 1760, 0.22, 'square', 0.055, 0.08);
    }

    playFruit() {
      this.tone(523.25, 659.25, 0.08, 'square', 0.08, 0);
      this.tone(659.25, 783.99, 0.08, 'square', 0.08, 0.07);
      this.tone(783.99, 1046.5, 0.14, 'square', 0.085, 0.14);
    }

    playDeath() {
      const steps = 11;
      for (let i = 0; i < steps; i++) {
        const start = 580 - i * 36;
        const t = i * 0.095;
        this.tone(start, start - 95, 0.085, 'sawtooth', 0.075, t);
      }
      this.tone(180, 90, 0.12, 'square', 0.075, steps * 0.095);
      this.tone(240, 75, 0.16, 'square', 0.075, steps * 0.095 + 0.12);
    }

    playExtraLife() {
      const seq = [523, 659, 784, 1046, 784, 1046, 1318];
      seq.forEach((f, i) => {
        this.tone(f, f, 0.09, 'square', 0.075, i * 0.09);
      });
    }

    playLevelClear() {
      const seq = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5, 1318.51];
      seq.forEach((f, i) => {
        this.tone(f, f, 0.11, 'square', 0.075, i * 0.085);
      });
    }

    playBlip() {
      this.unlock();
      this.tone(660, 880, 0.055, 'square', 0.065, 0);
    }

    playNav() {
      this.unlock();
      this.tone(440, 520, 0.04, 'square', 0.05, 0);
    }

    playSelect() {
      this.unlock();
      this.tone(523.25, 783.99, 0.075, 'square', 0.07, 0);
    }

    updateSiren(dt, state) {
      if (!this.sfxEnabled || this.sfxVolume <= 0 || !this.ctx || !this.unlocked) return;
      if (state.mode !== 'playing') return;

      this.sirenTimer -= dt;
      if (this.sirenTimer > 0) return;

      if (state.hasEatenGhost) {
        this.sirenTimer = 0.16;
        this.tone(1400, 620, 0.14, 'square', 0.032, 0);
        return;
      }

      if (state.frightened) {
        this.sirenTimer = 0.15;
        this.sirenPhase = (this.sirenPhase + 1) % 2;
        if (this.sirenPhase === 0) {
          this.tone(240, 390, 0.13, 'triangle', 0.045, 0);
        } else {
          this.tone(390, 220, 0.13, 'triangle', 0.045, 0);
        }
        return;
      }

      // Subtle tension siren (softer when BG music is playing so both sound awesome together!)
      const ratio = 1 - Math.max(0, Math.min(1, state.dotsRemaining / state.totalDots));
      const base = 155 + ratio * 185;
      const dur = Math.max(0.11, 0.24 - ratio * 0.11);
      const vol = (this.musicEnabled && this.musicVolume > 0) ? 0.022 : 0.04;
      this.sirenTimer = dur;
      this.sirenPhase = (this.sirenPhase + 1) % 2;
      if (this.sirenPhase === 0) {
        this.tone(base, base * 1.32, dur * 0.92, 'triangle', vol, 0);
      } else {
        this.tone(base * 1.32, base, dur * 0.92, 'triangle', vol, 0);
      }
    }
  }

  function clampVol(v) {
    return Math.max(0, Math.min(100, Math.round(v / 10) * 10));
  }

  global.ArcadeAudio = ArcadeAudio;
})(window);
