/**
 * A-T OS : système d’exploitation de la console virtuelle (Canvas HD 1280x720)
 *
 * Hypothèses sur l’objet `sdk` (toutes les propriétés sont optionnelles et lues de façon défensive) :
 *   - sdk.canvas / sdk.ctx          : canvas et contexte 2D (sinon le premier <canvas> de la page)
 *   - sdk.settings                  : { volume (0..1), music, theme, devMode } (créé si absent)
 *   - sdk.saveSettings()            : persistance côté SDK (optionnelle)
 *   - sdk.audio.setVolume(v)        : relais du volume système (optionnel)
 *
 * Contrat attendu des jeux / applications :
 *   new Classe(sdk, { os, onExit, ... })  puis  init() ou start(), update(dt), draw(ctx),
 *   pause(), resume(), onBack(), destroy() (toutes optionnelles). Appeler onExit() rend la main à l’OS.
 *
 * openLumaMenu(sdk, { os, onClose }) : si la fonction ne renvoie pas de Promise et n’appelle pas
 * onClose, l’OS considère le menu comme non bloquant et reprend les entrées après 300 ms.
 */

import { CONSOLE_CONFIG } from '../config.js';
import { NeonPulseGame } from '../games/neon_pulse.js';
import { OrbitDashGame } from '../games/orbit_dash.js';
import { YouTubeApp } from '../apps/youtube.js';
import { HtmlLauncherApp } from '../apps/html_launcher.js';
import { DevModeApp } from '../apps/dev_mode.js';
import { DesktopModeApp } from './desktop_mode.js';
import { openLumaMenu, getLumaConfig } from './luma_menu.js';

/* ------------------------------------------------------------------ */
/* Constantes                                                          */
/* ------------------------------------------------------------------ */

const W = 1280;
const H = 720;
const TAU = Math.PI * 2;
const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
const IDLE_LIMIT = 60; // secondes avant la mise en veille

const CARD_W = 270;
const CARD_H = 350;
const CARD_SP = 316;
const CARD_Y = 372;

const STORE = {
  cartridges: 'at_html_cartridges',
  jailbroken: 'at_jailbroken',
  themes: 'at_custom_themes',
  playtime: 'at_playtime',
  speed: 'at_speed_x2',
  settings: 'at_os_settings',
  trophies: 'at_trophies',
  version: 'at_installed_version'
};

const DEFAULT_THEME = {
  id: 'at_default',
  name: 'A-T Nuit',
  bg1: '#0a0d1c',
  bg2: '#1b1038',
  accent: '#5cf2c8',
  accent2: '#ff6b9d',
  text: '#eef2ff',
  panel: 'rgba(255,255,255,0.07)'
};

const CHORDS = [
  [57, 60, 64, 67, 71], // La mineur 9
  [53, 57, 60, 64, 67], // Fa majeur 9
  [48, 55, 59, 64, 67], // Do majeur 7
  [55, 59, 62, 64, 67]  // Sol 6
];
const PLUCK_SCALE = [69, 72, 74, 76, 79, 81];

/* ------------------------------------------------------------------ */
/* Utilitaires                                                         */
/* ------------------------------------------------------------------ */

function clamp(v, a, b) {
  return Math.min(b, Math.max(a, v));
}

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return fallback;
    const value = JSON.parse(raw);
    return value == null ? fallback : value;
  } catch (err) {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    /* stockage plein ou indisponible */
  }
}

function withAlpha(color, alpha) {
  if (typeof color !== 'string') return `rgba(255,255,255,${alpha})`;
  let c = color.trim();
  if (c[0] === '#') {
    if (c.length === 4) c = '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    if (c.length >= 7) {
      const n = parseInt(c.slice(1, 7), 16);
      return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
    }
  }
  return c;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function midiToHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function minutesLabel(seconds) {
  return `${Math.floor((seconds || 0) / 60)} min jouées`;
}

function isEditable(target) {
  if (!target || !target.tagName) return false;
  const tag = target.tagName.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable === true;
}

function normalizeThemeList(source, prefix) {
  if (!source) return [];
  const entries = Array.isArray(source)
    ? source.map((raw, i) => [raw && raw.id != null ? String(raw.id) : `${prefix}${i}`, raw])
    : Object.entries(source);
  const list = [];
  for (const [key, rawTheme] of entries) {
    if (!rawTheme || typeof rawTheme !== 'object') continue;
    const raw = rawTheme.colors && typeof rawTheme.colors === 'object' ? { ...rawTheme, ...rawTheme.colors } : rawTheme;
    let bg1 = raw.bg1 || raw.background || raw.backgroundColor || raw.bg;
    let bg2 = raw.bg2 || raw.backgroundEnd;
    if (Array.isArray(bg1)) {
      bg2 = bg2 || bg1[1];
      bg1 = bg1[0];
    }
    bg1 = bg1 || DEFAULT_THEME.bg1;
    list.push({
      id: String(raw.id != null ? raw.id : key),
      name: String(raw.name || raw.label || raw.title || key),
      bg1,
      bg2: bg2 || bg1,
      accent: raw.accent || raw.primary || raw.color || DEFAULT_THEME.accent,
      accent2: raw.accent2 || raw.secondary || raw.accent || raw.primary || DEFAULT_THEME.accent2,
      text: raw.text || raw.foreground || DEFAULT_THEME.text,
      panel: raw.panel || raw.card || DEFAULT_THEME.panel
    });
  }
  return list;
}

/* ------------------------------------------------------------------ */
/* Classe principale                                                   */
/* ------------------------------------------------------------------ */

export class ConsoleOS {
  constructor(sdk) {
    this.sdk = sdk || {};
    this.canvas = this.sdk.canvas || document.getElementById('gameCanvas') || document.querySelector('canvas');
    if (!this.canvas) throw new Error('A-T OS : aucun canvas disponible.');
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx = this.sdk.ctx || this.canvas.getContext('2d');

    // État général
    this.state = 'home';
    this.sleepFrom = 'home';
    this.running = false;
    this.raf = 0;
    this.last = 0;
    this.time = 0;
    this.idle = 0;
    this.slowTimer = 0;
    this.saveTimer = 0;
    this.lastDevice = 'keyboard';
    this.externalOpen = false;
    this.toastObj = null;
    this.wheelLock = 0;

    // Carrousel
    this.cards = [];
    this.cardsSig = '';
    this.index = 0;
    this.scrollX = 0;
    this.menuIndex = 0;

    // Jeu / application en cours
    this.game = null;
    this.app = null;
    this.current = null; // { kind, entry, playId }
    this.playtime = readJSON(STORE.playtime, {});

    // Mise à jour OTA
    this.updating = false;
    this.updateStatus = 'Vérifier';
    this.confirmReset = 0;

    // Vitesse x2 (LumaCFW)
    this.speed = localStorage.getItem(STORE.speed) === 'true' ? 2 : 1;
    this.sdk.timeScale = this.speed;

    // Batterie
    this.battery = { supported: false, level: 1, charging: false };

    // Manette
    this.padHeld = {};
    this.gamepadConnected = false;

    // Audio
    this.audio = null;
    this.musicTimer = null;
    this.chordIndex = 0;

    // Réglages, thèmes, Luma
    this.loadSettings();
    this.luma = this.readLuma();
    this.themes = this.loadThemes();

    // Images
    this.images = {
      logo: this.loadImage(CONSOLE_CONFIG.logo || 'logo.png'),
      settings: this.loadImage(CONSOLE_CONFIG.settingsIcon || 'settings.png')
    };

    this.initBattery();
    this.rebuildCards();
    this.scrollX = this.index * CARD_SP;

    this.bindEvents();
    this.start();
  }

  /* -------------------------------------------------------------- */
  /* Cycle de vie                                                    */
  /* -------------------------------------------------------------- */

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  destroy() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.closeCurrent();
    this.savePlaytime();
    this.stopMusic();
    this.unbindEvents();
    if (this.audio && this.audio.ctx && this.audio.ctx.close) {
      this.audio.ctx.close().catch(() => {});
    }
    this.audio = null;
  }

  frame(now) {
    if (!this.running) return;
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    try {
      this.update(dt);
      this.draw();
    } catch (err) {
      console.error('[A-T OS] Erreur dans la boucle principale :', err);
      if (this.state === 'game' || this.state === 'app' || this.state === 'pause') {
        this.toast('Une erreur est survenue : retour à l’accueil');
        this.exitToHome();
      }
    }
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  /* -------------------------------------------------------------- */
  /* Réglages et thèmes                                              */
  /* -------------------------------------------------------------- */

  loadSettings() {
    this.sdk.settings = this.sdk.settings || {};
    const s = this.sdk.settings;
    const saved = readJSON(STORE.settings, {});
    const defaults = { volume: 0.7, music: true, theme: DEFAULT_THEME.id, devMode: false };
    for (const key of Object.keys(defaults)) {
      if (s[key] === undefined) s[key] = saved[key] !== undefined ? saved[key] : defaults[key];
    }
    s.volume = Number(s.volume);
    if (!Number.isFinite(s.volume)) s.volume = defaults.volume;
    if (s.volume > 1) s.volume = s.volume / 100;
    s.volume = clamp(s.volume, 0, 1);
  }

  saveSettings() {
    const s = this.sdk.settings;
    writeJSON(STORE.settings, { volume: s.volume, music: s.music, theme: s.theme, devMode: s.devMode });
    try {
      if (typeof this.sdk.saveSettings === 'function') this.sdk.saveSettings();
      else if (s && typeof s.save === 'function') s.save();
    } catch (err) {
      console.warn('[A-T OS] Sauvegarde SDK impossible :', err);
    }
  }

  loadThemes() {
    const base = normalizeThemeList(CONSOLE_CONFIG.themes, 'base');
    const custom = normalizeThemeList(readJSON(STORE.themes, null), 'custom');
    const merged = [];
    const seen = new Set();
    for (const theme of [...base, ...custom]) {
      let id = theme.id;
      if (seen.has(id)) id = `custom:${id}`;
      seen.add(id);
      merged.push({ ...theme, id });
    }
    return merged.length ? merged : [DEFAULT_THEME];
  }

  get theme() {
    return this.themes.find((t) => t.id === this.sdk.settings.theme) || this.themes[0] || DEFAULT_THEME;
  }

  cycleTheme(dir) {
    const i = Math.max(0, this.themes.findIndex((t) => t.id === this.sdk.settings.theme));
    const next = this.themes[(i + dir + this.themes.length) % this.themes.length];
    this.sdk.settings.theme = next.id;
    this.saveSettings();
    this.sfx('move');
  }

  readLuma() {
    try {
      const cfg = getLumaConfig();
      return cfg && typeof cfg === 'object' ? cfg : {};
    } catch (err) {
      return {};
    }
  }

  get consoleName() {
    const custom = this.luma && typeof this.luma.customName === 'string' ? this.luma.customName.trim() : '';
    return custom || CONSOLE_CONFIG.name || 'A-T OS';
  }

  get volume() {
    return this.sdk.settings.volume;
  }

  setVolume(value) {
    const v = clamp(Math.round(value * 10) / 10, 0, 1);
    this.sdk.settings.volume = v;
    if (this.audio) this.audio.master.gain.setTargetAtTime(v, this.audio.ctx.currentTime, 0.05);
    try {
      if (this.sdk.audio && typeof this.sdk.audio.setVolume === 'function') this.sdk.audio.setVolume(v);
    } catch (err) {
      /* ignoré */
    }
    this.saveSettings();
  }

  setMusic(enabled) {
    this.sdk.settings.music = !!enabled;
    this.saveSettings();
    if (enabled) this.startMusic();
    else this.stopMusic();
  }

  setDevMode(enabled) {
    this.sdk.settings.devMode = !!enabled;
    this.saveSettings();
    this.rebuildCards();
  }

  setSpeed(fast) {
    this.speed = fast ? 2 : 1;
    this.sdk.timeScale = this.speed;
    if (this.sdk.settings) this.sdk.settings.speed = this.speed;
    try {
      if (fast) localStorage.setItem(STORE.speed, 'true');
      else localStorage.removeItem(STORE.speed);
    } catch (err) {
      /* ignoré */
    }
  }

  /* -------------------------------------------------------------- */
  /* Ressources                                                      */
  /* -------------------------------------------------------------- */

  loadImage(src) {
    const img = new Image();
    img.ready = false;
    img.onload = () => {
      img.ready = true;
    };
    img.onerror = () => {
      img.ready = false;
    };
    img.src = src;
    return img;
  }

  initBattery() {
    if (typeof navigator.getBattery !== 'function') return;
    navigator
      .getBattery()
      .then((b) => {
        const sync = () => {
          this.battery = { supported: true, level: b.level, charging: b.charging };
        };
        sync();
        b.addEventListener('levelchange', sync);
        b.addEventListener('chargingchange', sync);
      })
      .catch(() => {});
  }

  /* -------------------------------------------------------------- */
  /* Entrées                                                         */
  /* -------------------------------------------------------------- */

  bindEvents() {
    this._onKeyDown = (e) => this.onKeyDown(e);
    this._onPointerDown = (e) => this.onPointerDown(e);
    this._onWheel = (e) => this.onWheel(e);
    this._onBeforeUnload = () => this.savePlaytime();
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('beforeunload', this._onBeforeUnload);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: true });
  }

  unbindEvents() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('beforeunload', this._onBeforeUnload);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('wheel', this._onWheel);
  }

  mapKey(e) {
    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        return 'left';
      case 'ArrowRight':
      case 'KeyD':
        return 'right';
      case 'ArrowUp':
      case 'KeyW':
        return 'up';
      case 'ArrowDown':
      case 'KeyS':
        return 'down';
      case 'Enter':
      case 'NumpadEnter':
      case 'Space':
        return 'confirm';
      case 'Escape':
      case 'ContextMenu':
        return 'menu';
      case 'Backspace':
        return 'back';
      default:
        return null;
    }
  }

  onKeyDown(e) {
    if (this.externalOpen) return;
    this.unlockAudio();
    if (isEditable(e.target)) {
      this.idle = 0;
      return;
    }
    this.lastDevice = 'keyboard';
    if (this.state === 'sleep') {
      this.wake();
      e.preventDefault();
      return;
    }
    const action = this.mapKey(e);
    if (!action) {
      this.idle = 0;
      return;
    }
    if ((this.state === 'game' || this.state === 'app') && action !== 'menu' && !(this.state === 'app' && action === 'back')) {
      return; // le jeu ou l’application gère ses propres touches
    }
    e.preventDefault();
    this.dispatch(action);
  }

  onPointerDown(e) {
    this.unlockAudio();
    if (this.externalOpen) return;
    if (this.state === 'sleep') {
      this.wake();
      return;
    }
    this.idle = 0;
    if (this.state !== 'home') return;
    const rect = this.canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) * W) / rect.width;
    const my = ((e.clientY - rect.top) * H) / rect.height;
    for (let i = 0; i < this.cards.length; i++) {
      const lay = this.layout(i);
      const hw = (CARD_W * lay.s) / 2;
      const hh = (CARD_H * lay.s) / 2;
      if (Math.abs(mx - lay.x) <= hw && Math.abs(my - lay.y) <= hh) {
        if (i === this.index) this.activateCard(this.cards[i]);
        else this.selectIndex(i);
        return;
      }
    }
  }

  onWheel(e) {
    if (this.state !== 'home' || this.externalOpen) return;
    const now = performance.now();
    if (now - this.wheelLock < 140) return;
    this.wheelLock = now;
    this.idle = 0;
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (delta !== 0) this.moveSelection(delta > 0 ? 1 : -1);
  }

  pollGamepad(dt) {
    const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    let gp = null;
    for (const p of pads) {
      if (p && p.connected) {
        gp = p;
        break;
      }
    }
    this.gamepadConnected = !!gp;
    if (!gp) {
      this.padHeld = {};
      return;
    }
    const btn = (i) => !!(gp.buttons[i] && gp.buttons[i].pressed);
    const ax = (i) => gp.axes[i] || 0;
    const now = {
      left: btn(14) || ax(0) < -0.6,
      right: btn(15) || ax(0) > 0.6,
      up: btn(12) || ax(1) < -0.6,
      down: btn(13) || ax(1) > 0.6,
      confirm: btn(0),
      back: btn(1),
      menu: btn(9) || btn(8)
    };
    const directional = { left: true, right: true, up: true, down: true };
    for (const key of Object.keys(now)) {
      const held = this.padHeld[key];
      if (now[key]) {
        if (!held) {
          this.padHeld[key] = { wait: 0.35 };
          this.padFire(key);
        } else {
          held.wait -= dt;
          if (held.wait <= 0 && directional[key]) {
            held.wait = 0.12;
            this.padFire(key);
          }
        }
      } else if (held) {
        delete this.padHeld[key];
      }
    }
  }

  padFire(action) {
    if (this.externalOpen) return;
    this.lastDevice = 'gamepad';
    if (this.state === 'sleep') {
      this.wake();
      return;
    }
    if ((this.state === 'game' || this.state === 'app') && action !== 'menu') return;
    this.dispatch(action);
  }

  dispatch(action) {
    this.idle = 0;
    switch (this.state) {
      case 'home':
        this.homeInput(action);
        break;
      case 'settings':
      case 'luma':
      case 'pause':
        this.menuInput(action);
        break;
      case 'trophies':
      case 'about':
        if (action === 'back' || action === 'confirm' || action === 'menu') {
          this.sfx('back');
          this.goHome();
        }
        break;
      case 'game':
        if (action === 'menu') this.openPause();
        break;
      case 'app':
        if (action === 'back' || action === 'menu') this.appBack();
        break;
      default:
        break;
    }
  }

  homeInput(action) {
    switch (action) {
      case 'left':
        this.moveSelection(-1);
        break;
      case 'right':
        this.moveSelection(1);
        break;
      case 'confirm':
        if (this.cards[this.index]) this.activateCard(this.cards[this.index]);
        break;
      case 'menu':
        this.sfx('ok');
        this.openScreen('settings');
        break;
      default:
        break;
    }
  }

  menuInput(action) {
    const rows = this.getMenuRows();
    const n = rows.length;
    if (!n) return;
    this.menuIndex = clamp(this.menuIndex, 0, n - 1);
    const row = rows[this.menuIndex];
    switch (action) {
      case 'up':
        this.menuIndex = (this.menuIndex - 1 + n) % n;
        this.confirmReset = 0;
        this.sfx('move');
        break;
      case 'down':
        this.menuIndex = (this.menuIndex + 1) % n;
        this.confirmReset = 0;
        this.sfx('move');
        break;
      case 'left':
        if (row.left) row.left();
        break;
      case 'right':
        if (row.right) row.right();
        break;
      case 'confirm':
        if (row.enter) row.enter();
        break;
      case 'back':
      case 'menu':
        this.sfx('back');
        this.menuBack();
        break;
      default:
        break;
    }
  }

  menuBack() {
    if (this.state === 'pause') this.resumeGame();
    else this.goHome();
  }

  /* -------------------------------------------------------------- */
  /* Navigation entre les états                                      */
  /* -------------------------------------------------------------- */

  openScreen(state) {
    this.state = state;
    this.menuIndex = 0;
    this.confirmReset = 0;
    this.idle = 0;
    this.themes = this.loadThemes();
    this.luma = this.readLuma();
  }

  goHome() {
    this.state = 'home';
    this.menuIndex = 0;
    this.confirmReset = 0;
    this.idle = 0;
    this.luma = this.readLuma();
    this.themes = this.loadThemes();
    this.rebuildCards();
    this.startMusic();
  }

  exitToHome() {
    if (this.state === 'home') return;
    this.closeCurrent();
    this.goHome();
  }

  moveSelection(dir) {
    const target = clamp(this.index + dir, 0, this.cards.length - 1);
    if (target !== this.index) this.selectIndex(target);
  }

  selectIndex(i) {
    this.index = clamp(i, 0, this.cards.length - 1);
    this.sfx('move');
  }

  activateCard(card) {
    this.sfx('ok');
    if (card && typeof card.action === 'function') card.action();
  }

  /* -------------------------------------------------------------- */
  /* Cartes du carrousel                                             */
  /* -------------------------------------------------------------- */

  getNativeGames() {
    return [
      {
        id: 'neon_pulse',
        title: 'Neon Pulse',
        desc: 'Rythme et réflexes dans un tunnel de néons.',
        icon: 'pulse',
        tint: '#ff4d8d',
        cls: NeonPulseGame
      },
      {
        id: 'orbit_dash',
        title: 'Orbit Dash',
        desc: 'Saute d’orbite en orbite sans quitter la trajectoire.',
        icon: 'orbit',
        tint: '#4da6ff',
        cls: OrbitDashGame
      }
    ];
  }

  getCartridges() {
    const list = readJSON(STORE.cartridges, []);
    return Array.isArray(list) ? list.filter((c) => c && typeof c === 'object') : [];
  }

  isJailbroken() {
    try {
      return localStorage.getItem(STORE.jailbroken) === 'true';
    } catch (err) {
      return false;
    }
  }

  computeSignature() {
    let carts = '';
    try {
      carts = localStorage.getItem(STORE.cartridges) || '';
    } catch (err) {
      carts = '';
    }
    return [carts, this.isJailbroken(), !!this.sdk.settings.devMode].join('|');
  }

  buildCards() {
    const cards = [];

    for (const game of this.getNativeGames()) {
      cards.push({
        id: game.id,
        title: game.title,
        subtitle: minutesLabel(this.playtime[game.id]),
        desc: game.desc,
        icon: game.icon,
        tint: game.tint,
        action: () => this.launchGame(game)
      });
    }

    this.getCartridges().forEach((cart, i) => {
      const key = cart.id != null ? cart.id : cart.name != null ? cart.name : i;
      const playId = `cart:${key}`;
      const title = String(cart.name || cart.title || `Cartouche ${i + 1}`);
      cards.push({
        id: playId,
        title,
        subtitle: minutesLabel(this.playtime[playId]),
        desc: 'Cartouche HTML personnalisée.',
        icon: 'cartridge',
        tint: '#ffb347',
        action: () => this.launchApp(HtmlLauncherApp, { cartridge: cart }, playId)
      });
    });

    cards.push({
      id: 'sys_html',
      title: 'Cartouche HTML',
      subtitle: 'Ajouter un jeu',
      desc: 'Charge un jeu HTML et enregistre-le comme cartouche.',
      icon: 'cartridge',
      tint: '#ff9f5a',
      action: () => this.launchApp(HtmlLauncherApp, {})
    });

    const trophies = this.getTrophies();
    cards.push({
      id: 'sys_trophies',
      title: 'Trophées',
      subtitle: `${trophies.filter((t) => t.unlocked).length} / ${trophies.length} débloqués`,
      desc: 'Consulte ta progression et tes succès.',
      icon: 'trophy',
      tint: '#ffd24d',
      action: () => this.openScreen('trophies')
    });

    cards.push({
      id: 'sys_youtube',
      title: 'YouTube TV',
      subtitle: 'Vidéos plein écran',
      desc: 'Regarde tes vidéos sur grand écran.',
      icon: 'youtube',
      tint: '#ff4040',
      action: () => this.launchApp(YouTubeApp, {})
    });

    cards.push({
      id: 'sys_desktop',
      title: 'Mode PC / Bureau',
      subtitle: 'Interface bureau',
      desc: 'Passe la console en mode bureau.',
      icon: 'desktop',
      tint: '#6c8cff',
      action: () => this.launchApp(DesktopModeApp, {})
    });

    if (this.sdk.settings.devMode) {
      cards.push({
        id: 'sys_devkit',
        title: 'A-T Dev Kit',
        subtitle: 'Outils développeur',
        desc: 'Teste et débogue tes jeux sur la console.',
        icon: 'dev',
        tint: '#7dff7a',
        action: () => this.launchApp(DevModeApp, {})
      });
    }

    if (this.isJailbroken()) {
      cards.push({
        id: 'sys_luma',
        title: 'LumaCFW & Options',
        subtitle: this.speed === 2 ? 'Vitesse x2 active' : 'Réglages avancés',
        desc: 'Menu Luma, vitesse x2 et réinitialisation avancée.',
        icon: 'luma',
        tint: '#c77dff',
        action: () => this.openScreen('luma')
      });
    }

    cards.push({
      id: 'sys_settings',
      title: 'Configuration',
      subtitle: 'Son, thème, mises à jour',
      desc: 'Règle le volume, la musique, le thème et les mises à jour.',
      icon: 'gear',
      tint: '#8aa0b8',
      action: () => this.openScreen('settings')
    });

    cards.push({
      id: 'sys_about',
      title: 'À propos',
      subtitle: `Version ${CONSOLE_CONFIG.version || '1.0'}`,
      desc: 'Informations sur la console et le système.',
      icon: 'info',
      tint: '#4dd0e1',
      action: () => this.openScreen('about')
    });

    return cards;
  }

  rebuildCards() {
    const currentId = this.cards[this.index] ? this.cards[this.index].id : null;
    this.cards = this.buildCards();
    this.cardsSig = this.computeSignature();
    const found = currentId ? this.cards.findIndex((c) => c.id === currentId) : -1;
    this.index = found >= 0 ? found : clamp(this.index, 0, this.cards.length - 1);
  }

  /* -------------------------------------------------------------- */
  /* Trophées                                                        */
  /* -------------------------------------------------------------- */

  totalPlaySeconds() {
    return Object.values(this.playtime).reduce((sum, v) => sum + (Number(v) || 0), 0);
  }

  getTrophies() {
    const total = this.totalPlaySeconds();
    const customThemes = normalizeThemeList(readJSON(STORE.themes, null), 'custom').length;
    const list = [
      { id: 'first', name: 'Premier contact', desc: 'Lancer un jeu.', unlocked: total > 0 },
      { id: 'regular', name: 'Joueur régulier', desc: 'Cumuler 30 minutes de jeu.', unlocked: total >= 1800 },
      { id: 'marathon', name: 'Marathonien', desc: 'Cumuler 2 heures de jeu.', unlocked: total >= 7200 },
      { id: 'collector', name: 'Collectionneur', desc: 'Installer une cartouche HTML.', unlocked: this.getCartridges().length > 0 },
      { id: 'tech', name: 'Technicien', desc: 'Activer le mode développeur.', unlocked: !!this.sdk.settings.devMode },
      { id: 'free', name: 'Libéré', desc: 'Activer LumaCFW.', unlocked: this.isJailbroken() },
      {
        id: 'custom',
        name: 'Sur mesure',
        desc: 'Ajouter un thème ou renommer la console.',
        unlocked: customThemes > 0 || !!(this.luma && this.luma.customName)
      }
    ];
    const extra = readJSON(STORE.trophies, []);
    if (Array.isArray(extra)) {
      for (const t of extra) {
        if (t && t.name && !list.some((l) => l.id === t.id)) {
          list.push({ id: t.id, name: String(t.name), desc: String(t.desc || ''), unlocked: !!t.unlocked });
        }
      }
    }
    return list;
  }

  /* -------------------------------------------------------------- */
  /* Lancement des jeux et applications                              */
  /* -------------------------------------------------------------- */

  bootInstance(instance) {
    const boot = typeof instance.init === 'function' ? 'init' : typeof instance.start === 'function' ? 'start' : null;
    if (!boot) return Promise.resolve();
    try {
      return Promise.resolve(instance[boot]());
    } catch (err) {
      return Promise.reject(err);
    }
  }

  launchGame(entry) {
    this.closeCurrent();
    this.stopMusic();
    this.savePlaytime();
    const onExit = () => this.exitToHome();
    let instance;
    try {
      instance = new entry.cls(this.sdk, { os: this, onExit });
    } catch (err) {
      console.error(`[A-T OS] Impossible de créer ${entry.title} :`, err);
      this.toast(`Impossible de lancer ${entry.title}`);
      this.startMusic();
      return;
    }
    instance.onExit = onExit;
    this.game = instance;
    this.current = { kind: 'game', entry, playId: entry.id };
    this.state = 'game';
    this.idle = 0;
    this.bootInstance(instance).catch((err) => {
      console.error(`[A-T OS] Échec du démarrage de ${entry.title} :`, err);
      this.toast(`Impossible de lancer ${entry.title}`);
      this.exitToHome();
    });
  }

  launchApp(AppClass, options = {}, playId = null) {
    this.closeCurrent();
    this.stopMusic();
    this.savePlaytime();
    const onExit = () => this.exitToHome();
    let instance;
    try {
      instance = new AppClass(this.sdk, { ...options, os: this, onExit });
    } catch (err) {
      console.error('[A-T OS] Impossible de lancer l’application :', err);
      this.toast('Impossible de lancer l’application');
      this.startMusic();
      return;
    }
    instance.onExit = onExit;
    this.app = instance;
    this.current = { kind: 'app', entry: { cls: AppClass, options }, playId };
    this.state = 'app';
    this.idle = 0;
    this.bootInstance(instance).catch((err) => {
      console.error('[A-T OS] Échec du démarrage de l’application :', err);
      this.toast('Impossible de lancer l’application');
      this.exitToHome();
    });
  }

  closeCurrent() {
    const target = this.game || this.app;
    if (target) {
      for (const method of ['destroy', 'dispose', 'stop', 'close']) {
        if (typeof target[method] === 'function') {
          try {
            target[method]();
          } catch (err) {
            console.warn('[A-T OS] Erreur à la fermeture :', err);
          }
          break;
        }
      }
    }
    this.game = null;
    this.app = null;
    this.current = null;
    this.savePlaytime();
  }

  appBack() {
    if (this.app && typeof this.app.onBack === 'function') {
      try {
        this.app.onBack();
      } catch (err) {
        console.warn('[A-T OS] onBack a échoué :', err);
        this.exitToHome();
      }
    } else {
      this.exitToHome();
    }
  }

  /* -------------------------------------------------------------- */
  /* Pause en jeu                                                    */
  /* -------------------------------------------------------------- */

  openPause() {
    if (!this.game) return;
    this.state = 'pause';
    this.menuIndex = 0;
    if (typeof this.game.pause === 'function') {
      try {
        this.game.pause();
      } catch (err) {
        console.warn('[A-T OS] pause() a échoué :', err);
      }
    }
    this.sfx('ok');
  }

  resumeGame() {
    if (!this.game) {
      this.exitToHome();
      return;
    }
    this.state = 'game';
    if (typeof this.game.resume === 'function') {
      try {
        this.game.resume();
      } catch (err) {
        console.warn('[A-T OS] resume() a échoué :', err);
      }
    }
  }

  restartGame() {
    const entry = this.current && this.current.kind === 'game' ? this.current.entry : null;
    if (!entry) {
      this.exitToHome();
      return;
    }
    this.launchGame(entry);
  }

  /* -------------------------------------------------------------- */
  /* Temps de jeu                                                    */
  /* -------------------------------------------------------------- */

  savePlaytime() {
    writeJSON(STORE.playtime, this.playtime);
  }

  /* -------------------------------------------------------------- */
  /* Veille                                                          */
  /* -------------------------------------------------------------- */

  enterSleep() {
    this.sleepFrom = this.state;
    this.state = 'sleep';
    this.stopMusic();
  }

  wake() {
    this.state = this.sleepFrom || 'home';
    this.idle = 0;
    this.startMusic();
  }

  /* -------------------------------------------------------------- */
  /* Mises à jour OTA                                                */
  /* -------------------------------------------------------------- */

  async clearCachesAndWorkers() {
    if (typeof caches !== 'undefined' && caches.keys) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
  }

  async checkForUpdates() {
    if (this.updating) return;
    if (this.luma && this.luma.blockUpdates) {
      this.updateStatus = 'Bloquées par LumaCFW';
      this.toast('Les mises à jour sont bloquées par LumaCFW');
      return;
    }
    this.updating = true;
    this.updateStatus = 'Recherche…';
    let reloading = false;
    try {
      const res = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const remote = data && data.version != null ? String(data.version) : '';
      let local = CONSOLE_CONFIG.version != null ? String(CONSOLE_CONFIG.version) : localStorage.getItem(STORE.version);
      if (!remote) throw new Error('version.json invalide');
      if (local == null) {
        localStorage.setItem(STORE.version, remote);
        local = remote;
      }
      if (remote !== local) {
        this.updateStatus = `Installation de la v${remote}…`;
        await this.clearCachesAndWorkers();
        try {
          localStorage.setItem(STORE.version, remote);
        } catch (err) {
          /* ignoré */
        }
        this.updateStatus = 'Redémarrage…';
        this.toast(`Mise à jour v${remote} installée`);
        reloading = true;
        setTimeout(() => location.reload(), 1000);
      } else {
        this.updateStatus = `À jour (v${local})`;
        this.toast('La console est à jour');
      }
    } catch (err) {
      console.error('[A-T OS] Vérification de mise à jour impossible :', err);
      this.updateStatus = 'Échec de la vérification';
      this.toast('Impossible de vérifier les mises à jour');
    } finally {
      if (!reloading) this.updating = false;
    }
  }

  /* -------------------------------------------------------------- */
  /* LumaCFW                                                         */
  /* -------------------------------------------------------------- */

  openLuma() {
    this.externalOpen = true;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      this.externalOpen = false;
      this.idle = 0;
      this.luma = this.readLuma();
      this.themes = this.loadThemes();
      this.rebuildCards();
    };
    try {
      const result = openLumaMenu(this.sdk, { os: this, onClose: release });
      if (result && typeof result.then === 'function') {
        result.then(release, release);
      } else {
        setTimeout(release, 300);
      }
    } catch (err) {
      console.error('[A-T OS] Menu Luma indisponible :', err);
      this.toast('Menu LumaCFW indisponible');
      release();
    }
  }

  resetAdvancedSettings() {
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.startsWith('at_luma') || key === STORE.speed)) keys.push(key);
      }
      keys.forEach((k) => localStorage.removeItem(k));
    } catch (err) {
      /* ignoré */
    }
    this.setSpeed(false);
    this.luma = this.readLuma();
    this.rebuildCards();
    this.toast('Réglages avancés réinitialisés');
  }

  /* -------------------------------------------------------------- */
  /* Lignes des menus                                                */
  /* -------------------------------------------------------------- */

  getMenuRows() {
    const s = this.sdk.settings;
    if (this.state === 'settings') {
      const th = this.theme;
      const toggle = (get, set) => ({
        left: () => {
          set(!get());
          this.sfx('move');
        },
        right: () => {
          set(!get());
          this.sfx('move');
        },
        enter: () => {
          set(!get());
          this.sfx('ok');
        }
      });
      return [
        {
          label: 'Volume système',
          kind: 'slider',
          ratio: s.volume,
          value: `${Math.round(s.volume * 100)} %`,
          left: () => {
            this.setVolume(s.volume - 0.1);
            this.sfx('move');
          },
          right: () => {
            this.setVolume(s.volume + 0.1);
            this.sfx('move');
          }
        },
        {
          label: 'Musique d’ambiance',
          kind: 'choice',
          value: s.music ? 'Activée' : 'Désactivée',
          ...toggle(() => s.music, (v) => this.setMusic(v))
        },
        {
          label: 'Thème graphique',
          kind: 'choice',
          value: th.name,
          swatch: [th.accent, th.accent2],
          left: () => this.cycleTheme(-1),
          right: () => this.cycleTheme(1),
          enter: () => this.cycleTheme(1)
        },
        {
          label: 'Mode développeur',
          kind: 'choice',
          value: s.devMode ? 'Activé' : 'Désactivé',
          ...toggle(() => !!s.devMode, (v) => this.setDevMode(v))
        },
        {
          label: 'Mettre à jour la console',
          kind: 'action',
          value: this.luma && this.luma.blockUpdates ? 'Bloquées par LumaCFW' : this.updateStatus,
          enter: () => this.checkForUpdates()
        },
        {
          label: 'Retour à l’accueil',
          kind: 'action',
          value: '',
          enter: () => {
            this.sfx('back');
            this.goHome();
          }
        }
      ];
    }

    if (this.state === 'luma') {
      const fast = this.speed === 2;
      const flipSpeed = () => {
        this.setSpeed(!fast);
        this.sfx('ok');
        this.rebuildCards();
      };
      return [
        {
          label: 'Ouvrir le menu LumaCFW',
          kind: 'action',
          value: '',
          enter: () => this.openLuma()
        },
        {
          label: 'Vitesse x2',
          kind: 'choice',
          value: fast ? 'Activée' : 'Désactivée',
          left: flipSpeed,
          right: flipSpeed,
          enter: flipSpeed
        },
        {
          label: 'Réinitialiser les réglages avancés',
          kind: 'action',
          value: this.confirmReset > 0 ? 'Appuie à nouveau pour confirmer' : '',
          enter: () => {
            if (this.confirmReset > 0) {
              this.confirmReset = 0;
              this.resetAdvancedSettings();
            } else {
              this.confirmReset = 4;
              this.sfx('move');
            }
          }
        },
        {
          label: 'Retour à l’accueil',
          kind: 'action',
          value: '',
          enter: () => {
            this.sfx('back');
            this.goHome();
          }
        }
      ];
    }

    // Menu rapide en jeu
    return [
      { label: 'Reprendre', kind: 'action', value: '', enter: () => this.resumeGame() },
      {
        label: 'Volume',
        kind: 'slider',
        ratio: s.volume,
        value: `${Math.round(s.volume * 100)} %`,
        left: () => {
          this.setVolume(s.volume - 0.1);
          this.sfx('move');
        },
        right: () => {
          this.setVolume(s.volume + 0.1);
          this.sfx('move');
        }
      },
      { label: 'Redémarrer', kind: 'action', value: '', enter: () => this.restartGame() },
      { label: 'Quitter vers l’accueil', kind: 'action', value: '', enter: () => this.exitToHome() }
    ];
  }

  /* -------------------------------------------------------------- */
  /* Audio : effets et musique d’ambiance synthétisée                */
  /* -------------------------------------------------------------- */

  ensureAudio() {
    if (this.audio) return this.audio;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      const ctx = new AC();
      const master = ctx.createGain();
      master.gain.value = this.volume;
      master.connect(ctx.destination);
      const music = ctx.createGain();
      music.gain.value = 0;
      music.connect(master);
      const sfx = ctx.createGain();
      sfx.gain.value = 0.5;
      sfx.connect(master);
      this.audio = { ctx, master, music, sfx };
    } catch (err) {
      console.warn('[A-T OS] Web Audio indisponible :', err);
      this.audio = null;
    }
    return this.audio;
  }

  unlockAudio() {
    const a = this.ensureAudio();
    if (!a) return;
    if (a.ctx.state === 'suspended') a.ctx.resume().catch(() => {});
    if (!this.musicTimer && this.state === 'home') this.startMusic();
  }

  startMusic() {
    if (!this.sdk.settings.music || this.musicTimer) return;
    if (this.state === 'game' || this.state === 'app' || this.state === 'pause' || this.state === 'sleep') return;
    const a = this.audio;
    if (!a) return; // sera lancé au premier geste de l’utilisateur
    if (a.ctx.state === 'suspended') a.ctx.resume().catch(() => {});
    const now = a.ctx.currentTime;
    a.music.gain.cancelScheduledValues(now);
    a.music.gain.setTargetAtTime(0.5, now, 1.2);
    this.chordIndex = 0;
    this.playChord();
    this.musicTimer = setInterval(() => this.playChord(), 5000);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.audio) {
      const now = this.audio.ctx.currentTime;
      this.audio.music.gain.cancelScheduledValues(now);
      this.audio.music.gain.setTargetAtTime(0, now, 0.3);
    }
  }

  playChord() {
    const a = this.audio;
    if (!a) return;
    const ctx = a.ctx;
    const t0 = ctx.currentTime + 0.05;
    const dur = 5.4;
    const chord = CHORDS[this.chordIndex % CHORDS.length];
    this.chordIndex++;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 950;
    filter.Q.value = 0.7;
    filter.connect(a.music);

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.18;
    lfoGain.gain.value = 320;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(t0);
    lfo.stop(t0 + dur + 0.2);

    chord.forEach((midi, i) => {
      [
        ['sine', 0.09, 0],
        ['triangle', 0.035, 7]
      ].forEach(([type, level, detune]) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.value = midiToHz(midi);
        osc.detune.value = i % 2 ? detune : -detune;
        gain.gain.setValueAtTime(0, t0);
        gain.gain.linearRampToValueAtTime(level, t0 + 1.7);
        gain.gain.linearRampToValueAtTime(0, t0 + dur);
        osc.connect(gain);
        gain.connect(filter);
        osc.start(t0);
        osc.stop(t0 + dur + 0.1);
      });
    });

    // Basse profonde
    const bass = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bass.type = 'sine';
    bass.frequency.value = midiToHz(chord[0] - 12);
    bassGain.gain.setValueAtTime(0, t0);
    bassGain.gain.linearRampToValueAtTime(0.12, t0 + 1.2);
    bassGain.gain.linearRampToValueAtTime(0, t0 + dur);
    bass.connect(bassGain);
    bassGain.connect(a.music);
    bass.start(t0);
    bass.stop(t0 + dur + 0.1);

    // Notes pincées
    [0.8, 2.2, 3.5].forEach((offset) => {
      const midi = PLUCK_SCALE[Math.floor(Math.random() * PLUCK_SCALE.length)];
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = midiToHz(midi);
      gain.gain.setValueAtTime(0, t0 + offset);
      gain.gain.linearRampToValueAtTime(0.07, t0 + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + offset + 1.6);
      osc.connect(gain);
      gain.connect(a.music);
      osc.start(t0 + offset);
      osc.stop(t0 + offset + 1.7);
    });
  }

  sfx(kind) {
    const a = this.audio;
    if (!a || this.volume <= 0) return;
    const notes = { move: [660], ok: [660, 990], back: [440, 330], error: [220] }[kind] || [660];
    const ctx = a.ctx;
    notes.forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.06;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(gain);
      gain.connect(a.sfx);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }

  /* -------------------------------------------------------------- */
  /* Mise à jour (logique)                                           */
  /* -------------------------------------------------------------- */

  toast(text, seconds = 2.6) {
    this.toastObj = { text, t: seconds };
  }

  update(dt) {
    this.time += dt;
    this.pollGamepad(dt);

    // Défilement fluide du carrousel
    const target = this.index * CARD_SP;
    this.scrollX += (target - this.scrollX) * (1 - Math.exp(-10 * dt));
    if (Math.abs(target - this.scrollX) < 0.05) this.scrollX = target;

    // Toast et confirmation
    if (this.toastObj) {
      this.toastObj.t -= dt;
      if (this.toastObj.t <= 0) this.toastObj = null;
    }
    if (this.confirmReset > 0) this.confirmReset = Math.max(0, this.confirmReset - dt);

    // Données externes (Luma, thèmes, cartouches) rafraîchies chaque seconde
    this.slowTimer += dt;
    if (this.slowTimer >= 1) {
      this.slowTimer = 0;
      this.luma = this.readLuma();
      if (this.state === 'home' || this.state === 'settings' || this.state === 'luma') {
        this.themes = this.loadThemes();
      }
      if (this.state === 'home' && this.computeSignature() !== this.cardsSig) this.rebuildCards();
    }

    // Veille automatique
    const sleepable = ['home', 'settings', 'luma', 'trophies', 'about'].includes(this.state);
    if (sleepable && !this.externalOpen) {
      this.idle += dt;
      if (this.idle >= IDLE_LIMIT) this.enterSleep();
    }

    // Temps de jeu
    if (this.current && this.current.playId && (this.state === 'game' || this.state === 'app')) {
      const id = this.current.playId;
      this.playtime[id] = (this.playtime[id] || 0) + dt;
      this.saveTimer += dt;
      if (this.saveTimer >= 10) {
        this.saveTimer = 0;
        this.savePlaytime();
      }
    }

    // Jeu et application
    if (this.state === 'game' && this.game && typeof this.game.update === 'function') {
      this.game.update(dt * this.speed);
    }
    if (this.state === 'app' && this.app && typeof this.app.update === 'function') {
      this.app.update(dt);
    }
  }

  /* -------------------------------------------------------------- */
  /* Rendu                                                           */
  /* -------------------------------------------------------------- */

  resetCtx() {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 1;
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';
    ctx.setLineDash([]);
  }

  text(str, x, y, { size = 20, weight = 400, color = '#fff', align = 'left', baseline = 'alphabetic' } = {}) {
    const ctx = this.ctx;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(str, x, y);
  }

  fitText(str, maxWidth, size, weight) {
    const ctx = this.ctx;
    let s = size;
    ctx.font = `${weight} ${s}px ${FONT}`;
    while (ctx.measureText(str).width > maxWidth && s > 13) {
      s -= 1;
      ctx.font = `${weight} ${s}px ${FONT}`;
    }
    return s;
  }

  draw() {
    this.resetCtx();
    switch (this.state) {
      case 'game':
        this.drawGameLayer();
        break;
      case 'pause':
        this.drawGameLayer();
        this.resetCtx();
        this.drawPauseOverlay();
        break;
      case 'app':
        this.drawAppLayer();
        break;
      case 'sleep':
        this.drawSleep();
        break;
      case 'trophies':
        this.drawBackground();
        this.drawTrophies();
        break;
      case 'about':
        this.drawBackground();
        this.drawAbout();
        break;
      case 'settings':
        this.drawBackground();
        this.drawMenu('Configuration', this.getMenuRows(), { width: 780 });
        break;
      case 'luma':
        this.drawBackground();
        this.drawMenu('LumaCFW & Options', this.getMenuRows(), { width: 780 });
        break;
      default:
        this.drawBackground();
        this.drawTopBar();
        this.drawCarousel();
        this.drawHomeFooter();
        break;
    }
    this.resetCtx();
    this.drawToast();
  }

  drawGameLayer() {
    const ctx = this.ctx;
    if (this.game && typeof this.game.draw === 'function') {
      this.game.draw(ctx);
    } else {
      this.drawBackground();
    }
  }

  drawAppLayer() {
    const ctx = this.ctx;
    if (this.app && typeof this.app.draw === 'function') {
      this.app.draw(ctx);
    } else {
      this.drawBackground();
    }
  }

  drawBackground() {
    const ctx = this.ctx;
    const th = this.theme;
    const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
    g.addColorStop(0, th.bg1);
    g.addColorStop(1, th.bg2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Halos lents
    const orbs = [
      { cx: 0.2, cy: 0.3, r: 420, color: th.accent, speed: 0.11, phase: 0 },
      { cx: 0.8, cy: 0.75, r: 460, color: th.accent2, speed: 0.08, phase: 2 },
      { cx: 0.55, cy: 0.1, r: 320, color: th.accent, speed: 0.06, phase: 4 }
    ];
    for (const o of orbs) {
      const x = W * o.cx + Math.sin(this.time * o.speed + o.phase) * 90;
      const y = H * o.cy + Math.cos(this.time * o.speed * 1.3 + o.phase) * 60;
      const rg = ctx.createRadialGradient(x, y, 0, x, y, o.r);
      rg.addColorStop(0, withAlpha(o.color, 0.16));
      rg.addColorStop(1, withAlpha(o.color, 0));
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, H);
    }

    // Vignette
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  /* ---- Barre supérieure ---- */

  drawTopBar() {
    const ctx = this.ctx;
    const th = this.theme;

    // Logo
    const logo = this.images.logo;
    if (logo && logo.ready) {
      const scale = 48 / Math.max(logo.naturalWidth, logo.naturalHeight);
      const lw = logo.naturalWidth * scale;
      const lh = logo.naturalHeight * scale;
      ctx.drawImage(logo, 40, 18 + (48 - lh) / 2, lw, lh);
    } else {
      roundRectPath(ctx, 40, 18, 48, 48, 14);
      ctx.fillStyle = withAlpha(th.accent, 0.2);
      ctx.fill();
      this.text('A', 64, 52, { size: 28, weight: 800, color: th.accent, align: 'center' });
    }

    // Nom de la console
    const nameX = 104;
    const name = this.consoleName;
    const size = this.fitText(name, 420, 28, 700);
    this.text(name, nameX, 50, { size, weight: 700, color: th.text });
    this.text(`Système v${CONSOLE_CONFIG.version || '1.0'}`, nameX, 70, { size: 13, color: withAlpha(th.text, 0.5) });

    // Droite : icône d’entrée, batterie, heure
    let x = W - 40;
    this.drawInputIcon(x - 40, 42, th.text);
    x -= 40 + 28;

    // Batterie
    const bat = this.battery;
    const pct = Math.round(bat.level * 100);
    const label = bat.supported ? `${pct}%` : 'Secteur';
    this.text(label, x, 49, { size: 18, weight: 600, color: th.text, align: 'right' });
    ctx.font = `600 18px ${FONT}`;
    const lw = ctx.measureText(label).width;
    const bx = x - lw - 12 - 40;
    this.drawBattery(bx, 32, 40, 20, bat);
    x = bx - 30;

    // Heure
    const time = new Date().toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' });
    this.text(time, x, 52, { size: 30, weight: 300, color: th.text, align: 'right' });

    // Filet de séparation
    const lg = ctx.createLinearGradient(40, 0, W - 40, 0);
    lg.addColorStop(0, withAlpha(th.accent, 0.5));
    lg.addColorStop(0.5, withAlpha(th.text, 0.08));
    lg.addColorStop(1, withAlpha(th.accent2, 0.5));
    ctx.fillStyle = lg;
    ctx.fillRect(40, 84, W - 80, 1.5);
  }

  drawBattery(x, y, w, h, bat) {
    const ctx = this.ctx;
    const th = this.theme;
    ctx.save();
    ctx.lineWidth = 2;
    ctx.strokeStyle = withAlpha(th.text, 0.85);
    roundRectPath(ctx, x, y, w, h, 5);
    ctx.stroke();
    ctx.fillStyle = withAlpha(th.text, 0.85);
    ctx.fillRect(x + w + 2, y + h * 0.3, 3, h * 0.4);
    const level = bat.supported ? bat.level : 1;
    const low = bat.supported && level <= 0.2 && !bat.charging;
    ctx.fillStyle = low ? '#ff5b5b' : bat.charging ? th.accent : th.text;
    roundRectPath(ctx, x + 3, y + 3, Math.max(2, (w - 6) * level), h - 6, 3);
    ctx.fill();
    if (bat.charging) {
      ctx.fillStyle = th.bg1;
      ctx.beginPath();
      ctx.moveTo(x + w / 2 + 3, y + 3);
      ctx.lineTo(x + w / 2 - 5, y + h / 2 + 1);
      ctx.lineTo(x + w / 2, y + h / 2 + 1);
      ctx.lineTo(x + w / 2 - 3, y + h - 3);
      ctx.lineTo(x + w / 2 + 5, y + h / 2 - 1);
      ctx.lineTo(x + w / 2, y + h / 2 - 1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  drawInputIcon(cx, cy, color) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = withAlpha(color, 0.85);
    ctx.fillStyle = withAlpha(color, 0.85);
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (this.lastDevice === 'gamepad' || this.gamepadConnected) {
      // Manette
      ctx.beginPath();
      ctx.moveTo(-18, -6);
      ctx.quadraticCurveTo(-18, -12, -10, -12);
      ctx.lineTo(10, -12);
      ctx.quadraticCurveTo(18, -12, 18, -6);
      ctx.lineTo(22, 8);
      ctx.quadraticCurveTo(23, 14, 17, 14);
      ctx.quadraticCurveTo(12, 14, 9, 8);
      ctx.lineTo(-9, 8);
      ctx.quadraticCurveTo(-12, 14, -17, 14);
      ctx.quadraticCurveTo(-23, 14, -22, 8);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-12, -4);
      ctx.lineTo(-12, 2);
      ctx.moveTo(-15, -1);
      ctx.lineTo(-9, -1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(11, -3, 1.6, 0, TAU);
      ctx.arc(14, 1, 1.6, 0, TAU);
      ctx.fill();
    } else {
      // Clavier
      roundRectPath(ctx, -20, -11, 40, 22, 5);
      ctx.stroke();
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 5; c++) {
          ctx.fillRect(-15 + c * 7, -6 + r * 6, 4, 3);
        }
      }
      ctx.fillRect(-9, 5, 18, 2.5);
    }
    ctx.restore();
  }

  /* ---- Carrousel ---- */

  layout(i) {
    const dx = i * CARD_SP - this.scrollX;
    const prox = clamp(1 - Math.abs(dx) / CARD_SP, 0, 1);
    return {
      x: W / 2 + dx,
      y: CARD_Y,
      s: 0.86 + 0.24 * prox,
      alpha: 0.55 + 0.45 * Math.max(prox, clamp(1 - Math.abs(dx) / (CARD_SP * 2.4), 0, 1)),
      prox
    };
  }

  drawCarousel() {
    const order = this.cards
      .map((card, i) => ({ card, i, d: Math.abs(i * CARD_SP - this.scrollX) }))
      .sort((a, b) => b.d - a.d);
    for (const { card, i } of order) {
      const lay = this.layout(i);
      if (lay.x < -CARD_W || lay.x > W + CARD_W) continue;
      this.drawCard(card, lay, i === this.index);
    }

    const sel = this.cards[this.index];
    if (sel) {
      const th = this.theme;
      const size = this.fitText(sel.desc, 900, 20, 400);
      this.text(sel.desc, W / 2, 606, { size, color: withAlpha(th.text, 0.72), align: 'center' });
    }
  }

  drawCard(card, lay, selected) {
    const ctx = this.ctx;
    const th = this.theme;
    ctx.save();
    ctx.translate(lay.x, lay.y);
    ctx.scale(lay.s, lay.s);
    ctx.globalAlpha = lay.alpha;

    const x = -CARD_W / 2;
    const y = -CARD_H / 2;

    // Halo de sélection
    if (selected) {
      ctx.shadowColor = withAlpha(card.tint, 0.6);
      ctx.shadowBlur = 44;
    } else {
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 10;
    }
    roundRectPath(ctx, x, y, CARD_W, CARD_H, 28);
    ctx.fillStyle = withAlpha(th.bg1, 0.92);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.shadowColor = 'transparent';

    // Teinte de la carte
    const g = ctx.createLinearGradient(0, y, 0, y + CARD_H);
    g.addColorStop(0, withAlpha(card.tint, selected ? 0.5 : 0.32));
    g.addColorStop(0.62, withAlpha(card.tint, 0.06));
    g.addColorStop(1, th.panel);
    roundRectPath(ctx, x, y, CARD_W, CARD_H, 28);
    ctx.fillStyle = g;
    ctx.fill();

    // Contour
    ctx.lineWidth = selected ? 3 : 1.5;
    ctx.strokeStyle = selected ? card.tint : withAlpha(th.text, 0.16);
    roundRectPath(ctx, x, y, CARD_W, CARD_H, 28);
    ctx.stroke();

    // Pastille d’icône
    ctx.beginPath();
    ctx.arc(0, -48, 84, 0, TAU);
    ctx.fillStyle = withAlpha(card.tint, 0.14);
    ctx.fill();

    this.drawIcon(card.icon, 0, -48, 118, card.tint === '#8aa0b8' ? th.text : '#ffffff', selected ? this.time : 0, card.tint);

    // Titre et sous-titre
    const titleSize = this.fitText(card.title, CARD_W - 40, 26, 700);
    this.text(card.title, 0, CARD_H / 2 - 82, { size: titleSize, weight: 700, color: th.text, align: 'center' });
    const subSize = this.fitText(card.subtitle, CARD_W - 40, 16, 400);
    this.text(card.subtitle, 0, CARD_H / 2 - 50, {
      size: subSize,
      color: withAlpha(th.text, 0.68),
      align: 'center'
    });

    ctx.restore();
  }

  drawIcon(kind, cx, cy, size, color, anim, tint) {
    const ctx = this.ctx;
    const r = size / 2;
    const base = ctx.globalAlpha;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(3, r * 0.09);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    switch (kind) {
      case 'pulse': {
        for (let i = 0; i < 3; i++) {
          const p = (anim * 0.5 + i / 3) % 1;
          ctx.globalAlpha = base * (1 - p) * 0.9;
          ctx.beginPath();
          ctx.arc(0, 0, r * (0.3 + p * 0.7), 0, TAU);
          ctx.stroke();
        }
        ctx.globalAlpha = base;
        ctx.beginPath();
        ctx.moveTo(-r * 0.6, 0);
        ctx.lineTo(-r * 0.25, 0);
        ctx.lineTo(-r * 0.1, -r * 0.38);
        ctx.lineTo(r * 0.1, r * 0.38);
        ctx.lineTo(r * 0.25, 0);
        ctx.lineTo(r * 0.6, 0);
        ctx.stroke();
        break;
      }
      case 'orbit': {
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.95, r * 0.42, -0.5, 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.26, 0, TAU);
        ctx.fill();
        const a = anim * 1.6;
        const px = Math.cos(a) * r * 0.95;
        const py = Math.sin(a) * r * 0.42;
        const cs = Math.cos(-0.5);
        const sn = Math.sin(-0.5);
        ctx.beginPath();
        ctx.arc(px * cs - py * sn, px * sn + py * cs, r * 0.12, 0, TAU);
        ctx.fill();
        break;
      }
      case 'cartridge': {
        roundRectPath(ctx, -r * 0.62, -r * 0.85, r * 1.24, r * 1.7, r * 0.14);
        ctx.stroke();
        roundRectPath(ctx, -r * 0.42, -r * 0.62, r * 0.84, r * 0.66, r * 0.08);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-r * 0.1, -r * 0.46);
        ctx.lineTo(r * 0.16, -r * 0.29);
        ctx.lineTo(-r * 0.1, -r * 0.12);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
          const px = -r * 0.36 + i * r * 0.18;
          ctx.moveTo(px, r * 0.36);
          ctx.lineTo(px, r * 0.68);
        }
        ctx.stroke();
        break;
      }
      case 'trophy': {
        ctx.beginPath();
        ctx.moveTo(-r * 0.5, -r * 0.7);
        ctx.lineTo(r * 0.5, -r * 0.7);
        ctx.lineTo(r * 0.4, -r * 0.1);
        ctx.quadraticCurveTo(0, r * 0.35, -r * 0.4, -r * 0.1);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-r * 0.55, -r * 0.4, r * 0.22, Math.PI * 0.5, Math.PI * 1.5);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r * 0.55, -r * 0.4, r * 0.22, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, r * 0.28);
        ctx.lineTo(0, r * 0.62);
        ctx.moveTo(-r * 0.36, r * 0.78);
        ctx.lineTo(r * 0.36, r * 0.78);
        ctx.moveTo(-r * 0.22, r * 0.62);
        ctx.lineTo(r * 0.22, r * 0.62);
        ctx.stroke();
        break;
      }
      case 'youtube': {
        roundRectPath(ctx, -r * 0.95, -r * 0.62, r * 1.9, r * 1.24, r * 0.34);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-r * 0.2, -r * 0.3);
        ctx.lineTo(r * 0.38, 0);
        ctx.lineTo(-r * 0.2, r * 0.3);
        ctx.closePath();
        ctx.fill();
        break;
      }
      case 'desktop': {
        roundRectPath(ctx, -r * 0.9, -r * 0.72, r * 1.8, r * 1.15, r * 0.1);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, r * 0.43);
        ctx.lineTo(0, r * 0.72);
        ctx.moveTo(-r * 0.4, r * 0.78);
        ctx.lineTo(r * 0.4, r * 0.78);
        ctx.stroke();
        break;
      }
      case 'dev': {
        ctx.beginPath();
        ctx.moveTo(-r * 0.25, -r * 0.45);
        ctx.lineTo(-r * 0.75, 0);
        ctx.lineTo(-r * 0.25, r * 0.45);
        ctx.moveTo(r * 0.25, -r * 0.45);
        ctx.lineTo(r * 0.75, 0);
        ctx.lineTo(r * 0.25, r * 0.45);
        ctx.moveTo(r * 0.12, -r * 0.55);
        ctx.lineTo(-r * 0.12, r * 0.55);
        ctx.stroke();
        break;
      }
      case 'luma': {
        const star = (sx, sy, s) => {
          ctx.beginPath();
          ctx.moveTo(sx, sy - s);
          ctx.quadraticCurveTo(sx, sy, sx + s, sy);
          ctx.quadraticCurveTo(sx, sy, sx, sy + s);
          ctx.quadraticCurveTo(sx, sy, sx - s, sy);
          ctx.quadraticCurveTo(sx, sy, sx, sy - s);
          ctx.closePath();
          ctx.fill();
        };
        star(-r * 0.1, r * 0.1, r * 0.8);
        ctx.globalAlpha = base * (0.6 + 0.4 * Math.sin(anim * 3));
        star(r * 0.6, -r * 0.6, r * 0.3);
        star(r * 0.55, r * 0.6, r * 0.18);
        break;
      }
      case 'gear': {
        const img = this.images.settings;
        if (img && img.ready) {
          const scale = (r * 2) / Math.max(img.naturalWidth, img.naturalHeight);
          ctx.rotate(anim * 0.4);
          ctx.drawImage(
            img,
            (-img.naturalWidth * scale) / 2,
            (-img.naturalHeight * scale) / 2,
            img.naturalWidth * scale,
            img.naturalHeight * scale
          );
        } else {
          ctx.rotate(anim * 0.4);
          ctx.beginPath();
          for (let i = 0; i < 16; i++) {
            const ang = (i * TAU) / 16;
            const rad = i % 2 === 0 ? r * 0.92 : r * 0.68;
            const px = Math.cos(ang) * rad;
            const py = Math.sin(ang) * rad;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.3, 0, TAU);
          ctx.stroke();
        }
        break;
      }
      case 'info': {
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.85, 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -r * 0.4, r * 0.07, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.1);
        ctx.lineTo(0, r * 0.45);
        ctx.stroke();
        break;
      }
      default: {
        ctx.fillStyle = tint || color;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.5, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawHomeFooter() {
    const th = this.theme;
    const pad = this.lastDevice === 'gamepad';
    const hint = pad
      ? '◀ ▶  Naviguer      A  Lancer      Start  Configuration'
      : '← →  Naviguer      Entrée  Lancer      Échap  Configuration';
    this.text(hint, 40, 684, { size: 16, color: withAlpha(th.text, 0.55) });
    this.text(`${this.index + 1} / ${this.cards.length}`, W - 40, 684, {
      size: 16,
      weight: 600,
      color: withAlpha(th.text, 0.7),
      align: 'right'
    });
  }

  /* ---- Menus (réglages, Luma, pause) ---- */

  drawMenu(title, rows, { width = 700, overlay = false } = {}) {
    const ctx = this.ctx;
    const th = this.theme;
    const rowH = 66;
    const headH = 96;
    const footH = 56;
    const h = headH + rows.length * rowH + footH;
    const x = (W - width) / 2;
    const y = Math.max(30, (H - h) / 2);

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 40;
    roundRectPath(ctx, x, y, width, h, 30);
    ctx.fillStyle = withAlpha(th.bg1, overlay ? 0.96 : 0.9);
    ctx.fill();
    ctx.restore();
    ctx.lineWidth = 2;
    ctx.strokeStyle = withAlpha(th.accent, 0.4);
    roundRectPath(ctx, x, y, width, h, 30);
    ctx.stroke();

    this.text(title, x + 40, y + 62, { size: 34, weight: 700, color: th.text });

    const selIndex = clamp(this.menuIndex, 0, rows.length - 1);
    rows.forEach((row, i) => {
      const ry = y + headH + i * rowH;
      const selected = i === selIndex;
      if (selected) {
        roundRectPath(ctx, x + 20, ry, width - 40, rowH - 8, 18);
        ctx.fillStyle = withAlpha(th.accent, 0.16);
        ctx.fill();
        roundRectPath(ctx, x + 20, ry + 12, 5, rowH - 32, 3);
        ctx.fillStyle = th.accent;
        ctx.fill();
      }
      const midY = ry + (rowH - 8) / 2 + 8;
      this.text(row.label, x + 46, midY, {
        size: 24,
        weight: selected ? 700 : 500,
        color: selected ? th.text : withAlpha(th.text, 0.78)
      });

      const right = x + width - 46;
      const valueColor = selected ? th.accent : withAlpha(th.text, 0.62);

      if (row.kind === 'slider') {
        this.text(row.value, right, midY, { size: 22, weight: 600, color: valueColor, align: 'right' });
        const barW = 230;
        const barX = right - 80 - barW;
        const barY = midY - 14;
        roundRectPath(ctx, barX, barY, barW, 10, 5);
        ctx.fillStyle = withAlpha(th.text, 0.16);
        ctx.fill();
        if (row.ratio > 0) {
          roundRectPath(ctx, barX, barY, Math.max(10, barW * row.ratio), 10, 5);
          ctx.fillStyle = selected ? th.accent : withAlpha(th.accent, 0.7);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(barX + barW * row.ratio, barY + 5, selected ? 10 : 7, 0, TAU);
        ctx.fillStyle = th.text;
        ctx.fill();
      } else if (row.value) {
        const display = selected && row.kind === 'choice' ? `◀  ${row.value}  ▶` : row.value;
        const fs = this.fitText(display, width - 380, 22, 600);
        this.text(display, right, midY, { size: fs, weight: 600, color: valueColor, align: 'right' });
        if (row.swatch) {
          ctx.font = `600 ${fs}px ${FONT}`;
          const tw = ctx.measureText(display).width;
          row.swatch.forEach((c, k) => {
            ctx.beginPath();
            ctx.arc(right - tw - 24 - k * 26, midY - 8, 10, 0, TAU);
            ctx.fillStyle = c;
            ctx.fill();
            ctx.lineWidth = 2;
            ctx.strokeStyle = withAlpha(th.text, 0.5);
            ctx.stroke();
          });
        }
      }
    });

    const pad = this.lastDevice === 'gamepad';
    const hint = pad
      ? '▲ ▼  Choisir      ◀ ▶  Régler      A  Valider      B  Retour'
      : '↑ ↓  Choisir      ← →  Régler      Entrée  Valider      Échap  Retour';
    this.text(hint, x + width / 2, y + h - 22, {
      size: 15,
      color: withAlpha(th.text, 0.5),
      align: 'center'
    });
  }

  drawPauseOverlay() {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(4,6,16,0.66)';
    ctx.fillRect(0, 0, W, H);
    const name = this.current && this.current.entry && this.current.entry.title ? this.current.entry.title : 'Pause';
    this.drawMenu(`Pause · ${name}`, this.getMenuRows(), { width: 600, overlay: true });
  }

  /* ---- Écrans secondaires ---- */

  drawTrophies() {
    const ctx = this.ctx;
    const th = this.theme;
    const list = this.getTrophies();
    const unlocked = list.filter((t) => t.unlocked).length;

    this.text('Trophées', 60, 90, { size: 42, weight: 700, color: th.text });
    this.text(`${unlocked} sur ${list.length} débloqués`, 60, 124, { size: 20, color: withAlpha(th.text, 0.65) });

    // Barre de progression
    const barX = W - 60 - 320;
    roundRectPath(ctx, barX, 98, 320, 12, 6);
    ctx.fillStyle = withAlpha(th.text, 0.16);
    ctx.fill();
    if (unlocked > 0) {
      roundRectPath(ctx, barX, 98, Math.max(12, (320 * unlocked) / list.length), 12, 6);
      ctx.fillStyle = th.accent;
      ctx.fill();
    }

    const cols = 2;
    const cw = 560;
    const ch = 96;
    const gap = 24;
    const startX = (W - (cols * cw + (cols - 1) * gap)) / 2;
    const startY = 160;
    const maxItems = 10;
    list.slice(0, maxItems).forEach((t, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = startX + col * (cw + gap);
      const y = startY + row * (ch + 16);
      roundRectPath(ctx, x, y, cw, ch, 22);
      ctx.fillStyle = t.unlocked ? withAlpha(th.accent, 0.14) : th.panel;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = t.unlocked ? withAlpha(th.accent, 0.7) : withAlpha(th.text, 0.14);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x + 48, y + ch / 2, 28, 0, TAU);
      ctx.fillStyle = t.unlocked ? withAlpha('#ffd24d', 0.25) : withAlpha(th.text, 0.08);
      ctx.fill();
      this.drawIcon('trophy', x + 48, y + ch / 2, 38, t.unlocked ? '#ffd24d' : withAlpha(th.text, 0.35), 0, '#ffd24d');

      this.text(t.name, x + 96, y + 40, {
        size: 24,
        weight: 700,
        color: t.unlocked ? th.text : withAlpha(th.text, 0.6)
      });
      const ds = this.fitText(t.desc, cw - 130, 17, 400);
      this.text(t.desc, x + 96, y + 70, { size: ds, color: withAlpha(th.text, 0.6) });
    });

    this.text(
      this.lastDevice === 'gamepad' ? 'B  Retour' : 'Échap  Retour',
      W / 2,
      H - 36,
      { size: 16, color: withAlpha(th.text, 0.5), align: 'center' }
    );
  }

  drawAbout() {
    const ctx = this.ctx;
    const th = this.theme;
    const width = 760;
    const x = (W - width) / 2;
    const y = 90;
    const h = 520;

    roundRectPath(ctx, x, y, width, h, 30);
    ctx.fillStyle = withAlpha(th.bg1, 0.9);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = withAlpha(th.accent, 0.4);
    ctx.stroke();

    const logo = this.images.logo;
    if (logo && logo.ready) {
      const scale = 96 / Math.max(logo.naturalWidth, logo.naturalHeight);
      ctx.drawImage(
        logo,
        W / 2 - (logo.naturalWidth * scale) / 2,
        y + 40 + (96 - logo.naturalHeight * scale) / 2,
        logo.naturalWidth * scale,
        logo.naturalHeight * scale
      );
    } else {
      this.drawIcon('info', W / 2, y + 88, 96, th.accent, this.time, th.accent);
    }

    this.text(this.consoleName, W / 2, y + 190, { size: 40, weight: 700, color: th.text, align: 'center' });
    this.text(`A-T OS · version ${CONSOLE_CONFIG.version || '1.0'}`, W / 2, y + 226, {
      size: 20,
      color: withAlpha(th.text, 0.7),
      align: 'center'
    });

    const total = Math.floor(this.totalPlaySeconds() / 60);
    const lines = [
      ['Affichage', `${W} × ${H} (HD)`],
      ['Thème', this.theme.name],
      ['Temps de jeu total', `${total} min`],
      ['Cartouches HTML', String(this.getCartridges().length)],
      ['Mode développeur', this.sdk.settings.devMode ? 'Activé' : 'Désactivé'],
      ['LumaCFW', this.isJailbroken() ? 'Actif' : 'Inactif']
    ];
    lines.forEach(([label, value], i) => {
      const ly = y + 290 + i * 44;
      this.text(label, x + 80, ly, { size: 20, color: withAlpha(th.text, 0.6) });
      this.text(value, x + width - 80, ly, { size: 20, weight: 600, color: th.text, align: 'right' });
      ctx.fillStyle = withAlpha(th.text, 0.08);
      ctx.fillRect(x + 80, ly + 14, width - 160, 1);
    });

    this.text(
      this.lastDevice === 'gamepad' ? 'A  Retour' : 'Entrée ou Échap  Retour',
      W / 2,
      y + h - 24,
      { size: 15, color: withAlpha(th.text, 0.5), align: 'center' }
    );
  }

  drawSleep() {
    const ctx = this.ctx;
    ctx.fillStyle = '#020309';
    ctx.fillRect(0, 0, W, H);
    // Légère dérive pour éviter la rémanence à l’écran
    const x = W / 2 + Math.sin(this.time * 0.05) * 220;
    const y = H / 2 + Math.cos(this.time * 0.037) * 110;
    const now = new Date();
    const time = now.toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' });
    const date = now.toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' });
    this.text(time, x, y, { size: 96, weight: 200, color: 'rgba(238,242,255,0.38)', align: 'center' });
    this.text(date, x, y + 40, { size: 22, color: 'rgba(238,242,255,0.26)', align: 'center' });
    this.text('Appuie sur une touche pour réveiller la console', x, y + 86, {
      size: 16,
      color: 'rgba(238,242,255,0.2)',
      align: 'center'
    });
  }

  drawToast() {
    if (!this.toastObj) return;
    const ctx = this.ctx;
    const th = this.theme;
    const alpha = clamp(this.toastObj.t * 3, 0, 1);
    const size = 20;
    ctx.font = `600 ${size}px ${FONT}`;
    const tw = ctx.measureText(this.toastObj.text).width;
    const w = Math.min(W - 80, tw + 56);
    const x = (W - w) / 2;
    const y = H - 110;
    ctx.save();
    ctx.globalAlpha = alpha;
    roundRectPath(ctx, x, y, w, 50, 25);
    ctx.fillStyle = withAlpha(th.bg1, 0.96);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = withAlpha(th.accent, 0.7);
    ctx.stroke();
    this.text(this.toastObj.text, W / 2, y + 32, { size, weight: 600, color: th.text, align: 'center' });
    ctx.restore();
  }
}
