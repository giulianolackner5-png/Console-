import { CONSOLE_CONFIG } from '../config.js';
import { NeonPulseGame } from '../games/neon_pulse.js';
import { OrbitDashGame } from '../games/orbit_dash.js';
import { YouTubeApp } from '../apps/youtube.js';
import { HtmlLauncherApp } from '../apps/html_launcher.js';
import { DevModeApp } from '../apps/dev_mode.js';

export class ConsoleOS {
    constructor(sdk) {
        this.sdk = sdk;
        this.mode = 'HOME'; // HOME, SETTINGS, LEGAL, CATALOG, TROPHIES, GAME, UPDATING
        this.selectedIndex = 0;
        this.settingIndex = 0;
        this.activeGame = null;
        this.activeApp = null;
        this.pauseMenuOpen = false;
        this.pauseIndex = 0;
        this.scrollX = 0;

        this.animTimer = 0;
        this.particles = Array.from({ length: 25 }, () => ({
            x: Math.random() * sdk.width,
            y: Math.random() * sdk.height,
            size: 1 + Math.random() * 2.5,
            speed: 0.2 + Math.random() * 0.6,
            alpha: 0.1 + Math.random() * 0.4
        }));

        this.batteryLevel = 100;
        this.isCharging = false;
        if (navigator.getBattery) {
            navigator.getBattery().then(bat => {
                this.updateBattery(bat);
                bat.addEventListener('levelchange', () => this.updateBattery(bat));
                bat.addEventListener('chargingchange', () => this.updateBattery(bat));
            });
        }

        this.miniLogo = new Image();
        this.miniLogoLoaded = false;
        this.miniLogo.onload = () => { this.miniLogoLoaded = true; };
        this.miniLogo.src = './logo.png';

        this.settingsIcon = new Image();
        this.settingsIconLoaded = false;
        this.settingsIcon.onload = () => { this.settingsIconLoaded = true; };
        this.settingsIcon.src = './settings.png';

        this.loadUserData();
        this.checkTrophy('first_boot');

        this.ambientOsc1 = null;
        this.ambientOsc2 = null;
        this.ambientGain = null;
        this.ambientPlaying = false;

        // Jeux natifs
        this.games = [
            {
                id: 'neon_pulse',
                title: 'NEON PULSE',
                genre: 'RYTHME / ARCADE',
                color: '#6366f1',
                desc: 'Surfez sur les ondes sonores et détruisez les flux néons en rythme.',
                create: (sdk) => new NeonPulseGame(sdk)
            },
            {
                id: 'orbit_dash',
                title: 'ORBIT DASH',
                genre: 'AGILITÉ / ESPACE',
                color: '#10b981',
                desc: 'Naviguez habilement entre les orbites gravitationnelles en HD.',
                create: (sdk) => new OrbitDashGame(sdk)
            }
        ];

        // Cartouches HTML personnalisées chargées depuis localStorage
        this.loadCustomCartridges();
        this.updateTotalItems();

        this.gameStartTime = 0;
        this.notification = null;
        this.notifTimer = 0;

        // Variables du Système OTA & Mode Développeur
        this.updateProgress = 0;
        this.updateStatusText = '';
        this.remoteVersionInfo = null;
        this.versionClicks = 0; // Pour activer le mode dev en cliquant 5 fois sur la version

        this.checkForUpdates(true);
    }

    loadCustomCartridges() {
        try {
            const saved = JSON.parse(localStorage.getItem('at_html_cartridges'));
            if (Array.isArray(saved)) {
                this.customCartridges = saved;
            } else {
                this.customCartridges = [];
            }
        } catch (e) {
            this.customCartridges = [];
        }
    }

    refreshCustomCartridges() {
        this.loadCustomCartridges();
        this.updateTotalItems();
        if (this.selectedIndex >= this.totalHomeItems) {
            this.selectedIndex = this.totalHomeItems - 1;
        }
    }

    updateTotalItems() {
        // Jeux natifs + Cartouches HTML + Catalogue + Trophées + YouTube + (Dev Kit si activé) + Paramètres + À propos
        let count = this.games.length + this.customCartridges.length + 4; // Catalogue, Trophées, YouTube, Paramètres, À propos
        if (this.sdk.settings.devMode) count += 1;
        this.totalHomeItems = count;
    }

    async checkForUpdates(silent = false) {
        if (!silent) {
            this.showNotification('🔍 Recherche de mises à jour en ligne...');
        }

        try {
            const response = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
            if (!response.ok) throw new Error('Erreur réseau');
            const data = await response.json();

            const installedVersion = localStorage.getItem('at_installed_version') || CONSOLE_CONFIG.osVersion;

            if (data.version && data.version !== installedVersion) {
                this.remoteVersionInfo = data;
                this.installUpdate(data);
            } else if (!silent) {
                this.showNotification(`✅ Système à jour (v${installedVersion})`);
            }
        } catch (err) {
            if (!silent) {
                this.showNotification('⚠️ Impossible de vérifier (Mode Hors-Ligne)');
            }
        }
    }

    async installUpdate(versionData) {
        this.mode = 'UPDATING';
        this.updateProgress = 15;
        this.updateStatusText = `Nouvelle version ${versionData.version} détectée...`;
        this.sdk.playTone(660, 0.15, 'sine');

        await new Promise(r => setTimeout(r, 700));
        this.updateProgress = 45;
        this.updateStatusText = 'Nettoyage des anciens fichiers en cache...';

        if ('caches' in window) {
            try {
                const keys = await caches.keys();
                await Promise.all(keys.map(key => caches.delete(key)));
            } catch (e) {}
        }

        await new Promise(r => setTimeout(r, 700));
        this.updateProgress = 75;
        this.updateStatusText = 'Mise à jour du Service Worker Xstore...';

        if ('serviceWorker' in navigator) {
            try {
                const registrations = await navigator.serviceWorker.getRegistrations();
                await Promise.all(registrations.map(reg => reg.unregister()));
            } catch (e) {}
        }

        await new Promise(r => setTimeout(r, 700));
        this.updateProgress = 100;
        this.updateStatusText = 'Installation terminée ! Redémarrage de la console...';
        this.sdk.playTone(880, 0.25, 'sine');

        localStorage.setItem('at_installed_version', versionData.version);

        await new Promise(r => setTimeout(r, 900));
        window.location.reload(true);
    }

    loadUserData() {
        try {
            const data = JSON.parse(localStorage.getItem('at_user_data'));
            if (data) {
                this.playtime = data.playtime || {};
                this.trophies = data.trophies || {};
            } else {
                this.playtime = {};
                this.trophies = {};
            }
        } catch (e) {
            this.playtime = {};
            this.trophies = {};
        }
    }

    saveUserData() {
        try {
            localStorage.setItem('at_user_data', JSON.stringify({
                playtime: this.playtime,
                trophies: this.trophies
            }));
        } catch (e) {}
    }

    unlockTrophy(id, title) {
        if (!this.trophies[id]) {
            this.trophies[id] = true;
            this.saveUserData();
            this.showNotification(`🏆 Trophée Débloqué : ${title}`);
            this.sdk.playTone(880, 0.2, 'sine');
            setTimeout(() => this.sdk.playTone(1174.66, 0.3, 'sine'), 150);
        }
    }

    checkTrophy(context) {
        if (context === 'first_boot') {
            this.unlockTrophy('first_boot', 'Premier Démarrage');
        } else if (context === 'game_played') {
            this.unlockTrophy('gamer', 'Pilote Virtuel');
        }
    }

    showNotification(msg) {
        this.notification = msg;
        this.notifTimer = 260;
    }

    startAmbientMusic() {
        if (this.ambientPlaying || !this.sdk.settings.ambientMusic || !this.sdk.audioCtx || this.activeApp) return;
        try {
            const ctx = this.sdk.audioCtx;
            this.ambientGain = ctx.createGain();
            this.ambientGain.gain.setValueAtTime(0.01, ctx.currentTime);
            this.ambientGain.gain.exponentialRampToValueAtTime(0.04 * this.sdk.settings.volume, ctx.currentTime + 3);

            this.ambientOsc1 = ctx.createOscillator();
            this.ambientOsc1.type = 'sine';
            this.ambientOsc1.frequency.setValueAtTime(130.81, ctx.currentTime);

            this.ambientOsc2 = ctx.createOscillator();
            this.ambientOsc2.type = 'triangle';
            this.ambientOsc2.frequency.setValueAtTime(196.00, ctx.currentTime);

            this.ambientOsc1.connect(this.ambientGain);
            this.ambientOsc2.connect(this.ambientGain);
            this.ambientGain.connect(ctx.destination);

            this.ambientOsc1.start();
            this.ambientOsc2.start();
            this.ambientPlaying = true;
        } catch (e) {}
    }

    stopAmbientMusic() {
        if (!this.ambientPlaying || !this.sdk.audioCtx) return;
        try {
            const ctx = this.sdk.audioCtx;
            if (this.ambientGain) {
                this.ambientGain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.5);
            }
            setTimeout(() => {
                if (this.ambientOsc1) { this.ambientOsc1.stop(); this.ambientOsc1.disconnect(); }
                if (this.ambientOsc2) { this.ambientOsc2.stop(); this.ambientOsc2.disconnect(); }
                this.ambientPlaying = false;
            }, 1500);
        } catch (e) {
            this.ambientPlaying = false;
        }
    }

    updateBattery(bat) {
        this.batteryLevel = Math.round(bat.level * 100);
        this.isCharging = bat.charging;
    }

    update() {
        if (this.activeApp || this.mode === 'UPDATING') return;

        this.animTimer += 0.02;

        for (const p of this.particles) {
            p.y -= p.speed;
            if (p.y < 0) {
                p.y = this.sdk.height;
                p.x = Math.random() * this.sdk.width;
            }
        }

        if (this.notifTimer > 0) this.notifTimer--;

        if (this.mode === 'HOME' && this.sdk.settings.ambientMusic) {
            if (!this.ambientPlaying) this.startAmbientMusic();
        } else {
            if (this.ambientPlaying) this.stopAmbientMusic();
        }

        if (this.mode === 'GAME' && this.activeGame) {
            this.updateInGame();
            return;
        }

        if (this.mode === 'HOME') this.updateHome();
        else if (this.mode === 'SETTINGS') this.updateSettings();
        else if (this.mode === 'LEGAL') this.updateLegal();
        else if (this.mode === 'CATALOG') this.updateCatalog();
        else if (this.mode === 'TROPHIES') this.updateTrophies();
    }

    updateHome() {
        if (this.sdk.justPressed('RIGHT')) {
            this.selectedIndex = (this.selectedIndex + 1) % this.totalHomeItems;
            this.sdk.playTone(520, 0.05, 'sine');
        }
        if (this.sdk.justPressed('LEFT')) {
            this.selectedIndex = (this.selectedIndex - 1 + this.totalHomeItems) % this.totalHomeItems;
            this.sdk.playTone(520, 0.05, 'sine');
        }

        const cardW = 340;
        const gap = 40;
        const startX = 50;
        const targetCardX = startX + this.selectedIndex * (cardW + gap);
        
        const screenW = this.sdk.width;
        let targetScrollX = targetCardX - 50;
        const maxScroll = Math.max(0, (this.totalHomeItems * (cardW + gap) + startX * 2) - screenW);
        targetScrollX = Math.max(0, Math.min(targetScrollX, maxScroll));

        this.scrollX += (targetScrollX - this.scrollX) * 0.2;

        if (this.sdk.justPressed('A')) {
            this.sdk.playTone(740, 0.08, 'sine');

            const numGames = this.games.length;
            const numCustom = this.customCartridges.length;

            if (this.selectedIndex < numGames) {
                // Jeu natif
                const gameMeta = this.games[this.selectedIndex];
                this.activeGame = gameMeta.create(this.sdk);
                this.currentGameId = gameMeta.id;
                this.gameStartTime = Date.now();
                this.pauseMenuOpen = false;
                this.mode = 'GAME';
                this.checkTrophy('game_played');
            } else if (this.selectedIndex < numGames + numCustom) {
                // Cartouche HTML personnalisée
                const customCart = this.customCartridges[this.selectedIndex - numGames];
                this.stopAmbientMusic();
                const htmlApp = new HtmlLauncherApp(this);
                htmlApp.launchCartridge(customCart);
            } else {
                const sysIndex = this.selectedIndex - (numGames + numCustom);
                if (sysIndex === 0) {
                    // Catalogue & Launcher HTML Manager
                    this.stopAmbientMusic();
                    this.activeApp = new HtmlLauncherApp(this);
                } else if (sysIndex === 1) {
                    this.mode = 'TROPHIES';
                } else if (sysIndex === 2) {
                    this.stopAmbientMusic();
                    this.activeApp = new YouTubeApp(this);
                } else if (this.sdk.settings.devMode && sysIndex === 3) {
                    // A-T Dev Kit
                    this.stopAmbientMusic();
                    this.activeApp = new DevModeApp(this);
                } else {
                    const settingsOffset = this.sdk.settings.devMode ? 4 : 3;
                    if (sysIndex === settingsOffset) {
                        this.settingIndex = 0;
                        this.mode = 'SETTINGS';
                    } else {
                        this.mode = 'LEGAL';
                    }
                }
            }
        }
    }

    updateSettings() {
        const themeKeys = Object.keys(CONSOLE_CONFIG.themes);
        const totalSettings = 5; // Volume, Musique, Thème, Mode Développeur, Mise à jour OTA

        if (this.sdk.justPressed('DOWN')) {
            this.settingIndex = (this.settingIndex + 1) % totalSettings;
            this.sdk.playTone(480, 0.05, 'sine');
        }
        if (this.sdk.justPressed('UP')) {
            this.settingIndex = (this.settingIndex - 1 + totalSettings) % totalSettings;
            this.sdk.playTone(480, 0.05, 'sine');
        }

        const change = this.sdk.justPressed('RIGHT') || this.sdk.justPressed('A') ? 1 : (this.sdk.justPressed('LEFT') ? -1 : 0);
        if (change !== 0) {
            if (this.settingIndex === 0) {
                this.sdk.settings.volume = Math.max(0, Math.min(1, Math.round((this.sdk.settings.volume + change * 0.1) * 10) / 10));
                this.sdk.saveSettings();
                this.sdk.playTone(600, 0.06, 'sine');
            } else if (this.settingIndex === 1) {
                this.sdk.settings.ambientMusic = !this.sdk.settings.ambientMusic;
                this.sdk.saveSettings();
                this.sdk.playTone(600, 0.06, 'sine');
            } else if (this.settingIndex === 2) {
                const idx = (themeKeys.indexOf(this.sdk.settings.theme) + change + themeKeys.length) % themeKeys.length;
                this.sdk.settings.theme = themeKeys[idx];
                this.sdk.saveSettings();
                this.sdk.playTone(600, 0.06, 'sine');
            } else if (this.settingIndex === 3) {
                this.sdk.settings.devMode = !this.sdk.settings.devMode;
                this.sdk.saveSettings();
                this.updateTotalItems();
                this.sdk.playTone(700, 0.06, 'sine');
            } else if (this.settingIndex === 4 && this.sdk.justPressed('A')) {
                this.checkForUpdates(false);
            }
        }

        if (this.sdk.justPressed('B') || this.sdk.justPressed('MENU')) {
            this.sdk.playTone(400, 0.06, 'sine');
            this.mode = 'HOME';
        }
    }

    updateCatalog() {
        if (this.sdk.justPressed('B') || this.sdk.justPressed('MENU') || this.sdk.justPressed('A')) {
            this.sdk.playTone(400, 0.06, 'sine');
            this.mode = 'HOME';
        }
    }

    updateTrophies() {
        if (this.sdk.justPressed('B') || this.sdk.justPressed('MENU') || this.sdk.justPressed('A')) {
            this.sdk.playTone(400, 0.06, 'sine');
            this.mode = 'HOME';
        }
    }

    updateLegal() {
        if (this.sdk.justPressed('B') || this.sdk.justPressed('MENU') || this.sdk.justPressed('A')) {
            this.sdk.playTone(400, 0.06, 'sine');
            this.mode = 'HOME';
        }
    }

    updateInGame() {
        if (this.sdk.justPressed('MENU')) {
            this.pauseMenuOpen = !this.pauseMenuOpen;
            this.pauseIndex = 0;
            this.sdk.playTone(500, 0.06, 'sine');
            return;
        }

        if (this.pauseMenuOpen) {
            if (this.sdk.justPressed('UP') || this.sdk.justPressed('DOWN')) {
                this.pauseIndex = (this.pauseIndex + 1) % 4;
                this.sdk.playTone(450, 0.05, 'sine');
            }
            const change = this.sdk.justPressed('RIGHT') ? 1 : (this.sdk.justPressed('LEFT') ? -1 : 0);
            if (this.pauseIndex === 1 && change !== 0) {
                this.sdk.settings.volume = Math.max(0, Math.min(1, Math.round((this.sdk.settings.volume + change * 0.1) * 10) / 10));
                this.sdk.saveSettings();
                this.sdk.playTone(550, 0.05, 'sine');
            }

            if (this.sdk.justPressed('A')) {
                if (this.pauseIndex === 0) {
                    this.pauseMenuOpen = false;
                } else if (this.pauseIndex === 2) {
                    const gameMeta = this.games.find(g => g.id === this.currentGameId);
                    if (gameMeta) this.activeGame = gameMeta.create(this.sdk);
                    this.pauseMenuOpen = false;
                } else if (this.pauseIndex === 3) {
                    const elapsed = Math.floor((Date.now() - this.gameStartTime) / 1000);
                    this.playtime[this.currentGameId] = (this.playtime[this.currentGameId] || 0) + elapsed;
                    this.saveUserData();

                    this.activeGame = null;
                    this.pauseMenuOpen = false;
                    this.mode = 'HOME';
                    this.sdk.playTone(350, 0.08, 'sine');
                }
            }
            if (this.sdk.justPressed('B')) this.pauseMenuOpen = false;
            return;
        }

        this.activeGame.update();
    }

    wrapText(text, x, y, maxWidth, lineHeight, size, color) {
        const words = text.split(' ');
        let line = '';
        let currentY = y;

        this.sdk.ctx.fillStyle = color;
        this.sdk.ctx.font = `400 ${size}px system-ui, sans-serif`;

        for (let i = 0; i < words.length; i++) {
            const testLine = line + words[i] + ' ';
            const metrics = this.sdk.ctx.measureText(testLine);
            if (metrics.width > maxWidth && i > 0) {
                this.sdk.ctx.fillText(line, x, currentY);
                line = words[i] + ' ';
                currentY += lineHeight;
            } else {
                line = testLine;
            }
        }
        this.sdk.ctx.fillText(line, x, currentY);
    }

    drawBackground(theme) {
        this.sdk.clear(theme.bgDark);
        for (const p of this.particles) {
            this.sdk.circle(p.x, p.y, p.size, `rgba(255, 255, 255, ${p.alpha})`);
        }
    }

    drawTopBar(theme) {
        const w = this.sdk.width;
        this.sdk.rect(0, 0, w, 70, theme.bgCard);

        if (this.miniLogoLoaded) {
            this.sdk.ctx.drawImage(this.miniLogo, 35, 18, 34, 34);
        }
        this.sdk.text(`${CONSOLE_CONFIG.consoleName} — Profil: ${this.sdk.settings.playerName}`, 80, 35, { color: theme.text, size: 18, bold: true });

        const now = new Date();
        const timeStr = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
        const padConnected = navigator.getGamepads && Array.from(navigator.getGamepads()).some(gp => gp !== null);
        const controllerIcon = padConnected ? '🎮 Manette' : '⌨ Clavier';

        const infoStr = `${controllerIcon}  |  ⚡ ${this.batteryLevel}%${this.isCharging ? ' 🔌' : ''}  |  ${CONSOLE_CONFIG.targetStore.toUpperCase()}  |  ${timeStr}`;

        this.sdk.text(infoStr, w - 50, 35, {
            color: theme.textMuted,
            size: 14,
            align: 'right'
        });
    }

    drawNotification(theme) {
        if (this.notifTimer <= 0 || !this.notification) return;
        const w = this.sdk.width;
        this.sdk.rect(w / 2 - 250, 85, 500, 44, theme.bgCard, 10);
        this.sdk.strokeRect(w / 2 - 250, 85, 500, 44, theme.primary, 2, 10);
        this.sdk.text(this.notification, w / 2, 107, { color: theme.text, size: 15, align: 'center', bold: true });
    }

    drawUpdatingScreen() {
        const theme = this.sdk.getTheme();
        const w = this.sdk.width;
        const h = this.sdk.height;

        this.sdk.clear('#050811');

        if (this.miniLogoLoaded) {
            this.sdk.ctx.drawImage(this.miniLogo, (w - 90) / 2, h / 2 - 140, 90, 90);
        }

        this.sdk.text(`MISE À JOUR SYSTÈME ${CONSOLE_CONFIG.consoleName}`, w / 2, h / 2 - 20, {
            color: '#ffffff',
            size: 26,
            align: 'center',
            bold: true
        });

        this.sdk.text(this.updateStatusText, w / 2, h / 2 + 20, {
            color: theme.primary,
            size: 16,
            align: 'center'
        });

        const barW = 460;
        const barH = 14;
        const barX = (w - barW) / 2;
        const barY = h / 2 + 60;

        this.sdk.rect(barX, barY, barW, barH, 'rgba(255, 255, 255, 0.12)', 7);
        this.sdk.rect(barX, barY, Math.round((barW * this.updateProgress) / 100), barH, theme.primary, 7);

        if (this.remoteVersionInfo && this.remoteVersionInfo.notes) {
            this.sdk.text(`Nouveautés : ${this.remoteVersionInfo.notes}`, w / 2, h / 2 + 110, {
                color: '#94a3b8',
                size: 14,
                align: 'center'
            });
        }
    }

    drawHome() {
        const theme = this.sdk.getTheme();
        const w = this.sdk.width;
        const h = this.sdk.height;

        this.drawBackground(theme);
        this.drawTopBar(theme);
        this.drawNotification(theme);

        this.sdk.text("BIBLIOTHÈQUE, CARTOUCHES HTML & SYSTÈME", 50, 145, { color: theme.textMuted, size: 14, bold: true });

        this.sdk.ctx.save();
        this.sdk.ctx.translate(-Math.round(this.scrollX), 0);

        const cardW = 340;
        const cardH = 380;
        const gap = 40;
        const startX = 50;
        const startY = 175;

        const numGames = this.games.length;
        const numCustom = this.customCartridges.length;

        for (let i = 0; i < this.totalHomeItems; i++) {
            const x = startX + i * (cardW + gap);
            const y = startY;
            const isSelected = i === this.selectedIndex;

            this.sdk.ctx.save();
            if (isSelected) {
                this.sdk.ctx.shadowColor = theme.primary;
                this.sdk.ctx.shadowBlur = 25;
                this.sdk.ctx.translate(x + cardW / 2, y + cardH / 2);
                this.sdk.ctx.scale(1.03, 1.03);
                this.sdk.ctx.translate(-(x + cardW / 2), -(y + cardH / 2));
            }

            this.sdk.rect(x, y, cardW, cardH, theme.bgCard, 20);
            if (isSelected) {
                this.sdk.strokeRect(x - 3, y - 3, cardW + 6, cardH + 6, theme.primary, 3, 22);
            } else {
                this.sdk.strokeRect(x, y, cardW, cardH, theme.borderCard, 1, 20);
            }

            if (i < numGames) {
                // Jeux natifs
                const game = this.games[i];
                const pt = Math.floor((this.playtime[game.id] || 0) / 60);
                this.sdk.rect(x + 20, y + 20, cardW - 40, 180, game.color, 14);
                this.sdk.text(game.title, x + 35, y + 110, { color: '#ffffff', size: 24, bold: true });
                this.sdk.text(`${game.genre} | ${pt} min jouées`, x + 35, y + 145, { color: 'rgba(255,255,255,0.8)', size: 11 });

                this.sdk.text(game.title, x + 30, y + 235, { color: theme.text, size: 22, bold: true });
                this.wrapText(game.desc, x + 30, y + 270, cardW - 60, 20, 14, theme.textMuted);
            } else if (i < numGames + numCustom) {
                // Cartouches HTML personnalisées
                const cart = this.customCartridges[i - numGames];
                this.sdk.rect(x + 20, y + 20, cardW - 40, 180, cart.color || '#6366f1', 14);
                this.sdk.text('🌐 CARTOUCHE HTML', x + 35, y + 110, { color: '#ffffff', size: 22, bold: true });
                this.sdk.text('APP WEB / JEU PERSO', x + 35, y + 145, { color: 'rgba(255,255,255,0.8)', size: 11 });

                this.sdk.text(cart.title, x + 30, y + 235, { color: theme.text, size: 22, bold: true });
                this.wrapText(cart.desc, x + 30, y + 270, cardW - 60, 20, 14, theme.textMuted);
            } else {
                const sysIndex = i - (numGames + numCustom);
                if (sysIndex === 0) {
                    // Catalogue HTML Launcher
                    this.sdk.rect(x + 20, y + 20, cardW - 40, 180, 'rgba(6, 182, 212, 0.18)', 14);
                    this.sdk.text('📦 CATALOGUE HTML', x + 35, y + 110, { color: '#06b6d4', size: 24, bold: true });
                    this.sdk.text('IMPORTATION DE JEUX', x + 35, y + 145, { color: theme.textMuted, size: 12 });

                    this.sdk.text("Cartouche HTML", x + 30, y + 235, { color: theme.text, size: 22, bold: true });
                    this.wrapText("Importez ou installez n'importe quel fichier HTML/jeu dans la console.", x + 30, y + 270, cardW - 60, 20, 14, theme.textMuted);
                } else if (sysIndex === 1) {
                    // Trophées
                    this.sdk.rect(x + 20, y + 20, cardW - 40, 180, 'rgba(234, 179, 8, 0.15)', 14);
                    this.sdk.text('🏆 TROPHÉES', x + 35, y + 110, { color: '#eab308', size: 26, bold: true });
                    this.sdk.text('SUCCÈS & EXPLOITS', x + 35, y + 145, { color: theme.textMuted, size: 12 });

                    this.sdk.text("Vos Succès", x + 30, y + 235, { color: theme.text, size: 22, bold: true });
                    this.wrapText("Consultez vos trophées débloqués sur la console.", x + 30, y + 270, cardW - 60, 20, 14, theme.textMuted);
                } else if (sysIndex === 2) {
                    // YouTube
                    this.sdk.rect(x + 20, y + 20, cardW - 40, 180, 'rgba(255, 0, 0, 0.18)', 14);
                    this.sdk.text('▶ YOUTUBE TV', x + 35, y + 110, { color: '#ff0000', size: 26, bold: true });
                    this.sdk.text('STREAMING & LO-FI', x + 35, y + 145, { color: theme.textMuted, size: 12 });

                    this.sdk.text("Application YouTube", x + 30, y + 235, { color: theme.text, size: 22, bold: true });
                    this.wrapText("Regardez vos vidéos et musiques en streaming.", x + 30, y + 270, cardW - 60, 20, 14, theme.textMuted);
                } else if (this.sdk.settings.devMode && sysIndex === 3) {
                    // Mode Développeur (A-T Dev Kit)
                    this.sdk.rect(x + 20, y + 20, cardW - 40, 180, 'rgba(245, 158, 11, 0.18)', 14);
                    this.sdk.text('🛠 DEV KIT', x + 35, y + 110, { color: '#f59e0b', size: 26, bold: true });
                    this.sdk.text('OUTILS & LOGS', x + 35, y + 145, { color: theme.textMuted, size: 12 });

                    this.sdk.text("A-T Dev Kit", x + 30, y + 235, { color: theme.text, size: 22, bold: true });
                    this.wrapText("Moniteur HUD, console de logs et éditeur de code en direct.", x + 30, y + 270, cardW - 60, 20, 14, theme.textMuted);
                } else {
                    const settingsOffset = this.sdk.settings.devMode ? 4 : 3;
                    if (sysIndex === settingsOffset) {
                        // Paramètres
                        this.sdk.rect(x + 20, y + 20, cardW - 40, 180, 'rgba(99, 102, 241, 0.15)', 14);
                        if (this.settingsIconLoaded) {
                            this.sdk.ctx.drawImage(this.settingsIcon, x + (cardW - 92) / 2, y + 20 + (180 - 92) / 2, 92, 92);
                        } else {
                            this.sdk.text('⚙', x + cardW / 2, y + 110, { color: theme.primary, size: 50, align: 'center', bold: true });
                        }
                        this.sdk.text("Configuration", x + 30, y + 235, { color: theme.text, size: 22, bold: true });
                        this.wrapText("Gérez le volume, le mode dev et les mises à jour OTA.", x + 30, y + 270, cardW - 60, 20, 14, theme.textMuted);
                    } else {
                        // À propos
                        this.sdk.rect(x + 20, y + 20, cardW - 40, 180, 'rgba(168, 85, 247, 0.15)', 14);
                        this.sdk.text('§ MENTIONS', x + 35, y + 110, { color: theme.secondary, size: 26, bold: true });
                        this.sdk.text('LICENCE & CRÉDITS', x + 35, y + 145, { color: theme.textMuted, size: 12 });

                        this.sdk.text("À propos", x + 30, y + 235, { color: theme.text, size: 22, bold: true });
                        this.wrapText(`Informations sur ${CONSOLE_CONFIG.consoleName} v${CONSOLE_CONFIG.osVersion}.`, x + 30, y + 270, cardW - 60, 20, 14, theme.textMuted);
                    }
                }
            }

            this.sdk.ctx.restore();
        }

        this.sdk.ctx.restore();
        this.sdk.text("[[Entrée / Tap]] Ouvrir   [[Flèches]] Naviguer", w / 2, h - 35, { color: theme.textMuted, size: 14, align: 'center' });
    }

    drawSettings() {
        const theme = this.sdk.getTheme();
        const w = this.sdk.width;

        this.drawBackground(theme);
        this.drawTopBar(theme);
        this.drawNotification(theme);

        this.sdk.text("PARAMÈTRES DU SYSTÈME & MODE DÉVELOPPEUR", 50, 135, { color: theme.text, size: 22, bold: true });

        const currentVer = localStorage.getItem('at_installed_version') || CONSOLE_CONFIG.osVersion;
        const items = [
            { label: 'Volume Système', value: `${Math.round(this.sdk.settings.volume * 100)}%` },
            { label: 'Musique Ambiance OS', value: this.sdk.settings.ambientMusic ? 'ACTIVÉE' : 'DÉSACTIVÉE' },
            { label: 'Thème Graphique', value: theme.name },
            { label: 'Mode Développeur', value: this.sdk.settings.devMode ? 'ACTIVÉ' : 'DÉSACTIVÉ' },
            { label: 'Mise à jour du Système (OTA)', value: `Rechercher (v${currentVer}) ↻` }
        ];

        items.forEach((item, idx) => {
            const y = 175 + idx * 72;
            const selected = idx === this.settingIndex;

            this.sdk.rect(50, y, w - 100, 60, theme.bgCard, 12);
            if (selected) this.sdk.strokeRect(47, y - 3, w - 94, 66, theme.primary, 2, 14);

            this.sdk.text(item.label, 80, y + 30, { color: selected ? theme.primary : theme.text, size: 18, bold: true });
            
            const displayVal = idx === 4 ? `[ ${item.value} ]` : `< ${item.value} >`;
            this.sdk.text(displayVal, w - 80, y + 30, { color: idx === 4 && selected ? theme.primary : theme.text, size: 17, align: 'right', bold: selected });
        });

        this.sdk.text("[[▲/▼]] Choisir   [[◀/▶ / Entrée]] Modifier   [[Échap / B]] Retour", w / 2, this.sdk.height - 35, { color: theme.textMuted, size: 14, align: 'center' });
    }

    drawCatalog() {
        const theme = this.sdk.getTheme();
        const w = this.sdk.width;

        this.drawBackground(theme);
        this.drawTopBar(theme);

        this.sdk.text("CATALOGUE ET GESTION DES CARTOUCHES HTML", 50, 135, { color: theme.text, size: 22, bold: true });

        this.sdk.rect(50, 200, w - 100, 100, theme.bgCard, 14);
        this.sdk.strokeRect(50, 200, w - 100, 100, theme.primary, 2, 14);
        this.sdk.text(`📦 LAUNCHER HTML v${CONSOLE_CONFIG.osVersion}`, 80, 235, { color: theme.primary, size: 20, bold: true });
        this.sdk.text("Installez vos fichiers HTML et jeux directement dans le carrousel principal de la console.", 80, 265, { color: theme.textMuted, size: 15 });

        this.sdk.text("[[Échap / B]] Retour au menu principal", w / 2, this.sdk.height - 35, { color: theme.textMuted, size: 14, align: 'center' });
    }

    drawTrophies() {
        const theme = this.sdk.getTheme();
        const w = this.sdk.width;

        this.drawBackground(theme);
        this.drawTopBar(theme);

        this.sdk.text("SALLE DES TROPHÉES ET SUCCÈS", 50, 135, { color: theme.text, size: 22, bold: true });

        const list = [
            { id: 'first_boot', title: '🏆 Premier Démarrage', desc: 'Allumer la console A-T pour la première fois.' },
            { id: 'gamer', title: '🎮 Pilote Virtuel', desc: 'Lancer et jouer à un jeu de la bibliothèque.' },
            { id: 'dev_master', title: '🛠 Développeur Prodige', desc: 'Explorer le Mode Développeur / A-T Dev Kit.' }
        ];

        list.forEach((t, idx) => {
            const y = 185 + idx * 75;
            const unlocked = !!this.trophies[t.id];

            this.sdk.rect(50, y, w - 100, 64, theme.bgCard, 12);
            this.sdk.strokeRect(50, y, w - 100, 64, unlocked ? '#eab308' : theme.borderCard, unlocked ? 2 : 1, 12);

            this.sdk.text(t.title, 80, y + 22, { color: unlocked ? '#eab308' : theme.textMuted, size: 17, bold: true });
            this.sdk.text(t.desc, 80, y + 45, { color: theme.textMuted, size: 13 });
            this.sdk.text(unlocked ? 'DÉBLOQUÉ' : 'VERROUILLÉ', w - 80, y + 32, { color: unlocked ? '#eab308' : theme.textMuted, size: 14, align: 'right', bold: true });
        });

        this.sdk.text("[[Échap / B]] Retour au menu principal", w / 2, this.sdk.height - 35, { color: theme.textMuted, size: 14, align: 'center' });
    }

    drawLegal() {
        const theme = this.sdk.getTheme();
        const w = this.sdk.width;

        this.drawBackground(theme);
        this.drawTopBar(theme);

        this.sdk.text(`À PROPOS — ${CONSOLE_CONFIG.consoleName} v${CONSOLE_CONFIG.osVersion}`, 50, 135, { color: theme.text, size: 22, bold: true });

        const lines = [
            `Console Virtuelle : ${CONSOLE_CONFIG.consoleName} (HTML Launcher & Dev Mode Edition)`,
            `Version OS installée : v${localStorage.getItem('at_installed_version') || CONSOLE_CONFIG.osVersion}`,
            `Créateur / Studio : ${CONSOLE_CONFIG.studioName}`,
            `Plateforme de publication : ${CONSOLE_CONFIG.targetStore}`,
            `Confidentialité : Fonctionnement local, aucune donnée collectée.`,
            `Licence : Propriétaire - Tous droits réservés © ${CONSOLE_CONFIG.releaseYear} ${CONSOLE_CONFIG.studioName}.`
        ];

        lines.forEach((l, i) => {
            this.sdk.text(l, 50, 205 + i * 42, { color: i === 2 ? theme.primary : theme.textMuted, size: 16 });
        });

        this.sdk.text("[[Échap / B]] Retour au menu principal", w / 2, this.sdk.height - 35, { color: theme.textMuted, size: 14, align: 'center' });
    }

    drawStandby() {
        const w = this.sdk.width;
        const h = this.sdk.height;
        this.sdk.clear('#030712');

        if (this.miniLogoLoaded) {
            const logoSize = 120;
            const bounce = Math.sin(Date.now() / 800) * 15;
            this.sdk.ctx.drawImage(this.miniLogo, (w - logoSize) / 2, (h - logoSize) / 2 - 30 + bounce, logoSize, logoSize);
        }

        const now = new Date();
        const timeStr = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
        this.sdk.text(timeStr, w / 2, h / 2 + 60, { color: '#94a3b8', size: 36, align: 'center', bold: true });
        this.sdk.text("MODE VEILLE — Appuyez sur une touche", w / 2, h - 50, { color: '#475569', size: 14, align: 'center' });
    }

    draw() {
        if (this.mode === 'UPDATING') {
            this.drawUpdatingScreen();
            return;
        }

        if (this.mode === 'HOME' && this.sdk.getIdleTime() > 60) {
            this.drawStandby();
            return;
        }

        if (this.mode === 'GAME' && this.activeGame) {
            this.activeGame.draw();

            if (this.pauseMenuOpen) {
                const theme = this.sdk.getTheme();
                const w = this.sdk.width;
                const h = this.sdk.height;

                this.sdk.ctx.fillStyle = 'rgba(3, 7, 18, 0.85)';
                this.sdk.ctx.fillRect(0, 0, w, h);

                this.sdk.rect(w / 2 - 220, h / 2 - 160, 440, 320, theme.bgCard, 20);
                this.sdk.strokeRect(w / 2 - 220, h / 2 - 160, 440, 320, theme.primary, 2, 20);

                this.sdk.text("MENU RAPIDE", w / 2, h / 2 - 115, { color: theme.text, size: 26, align: 'center', bold: true });

                const opts = [
                    "Reprendre la partie",
                    `Volume Système : ${Math.round(this.sdk.settings.volume * 100)}%`,
                    "Redémarrer le jeu",
                    "Quitter vers le menu"
                ];

                opts.forEach((o, i) => {
                    const sel = i === this.pauseIndex;
                    this.sdk.text((sel ? '▶ ' : '   ') + o, w / 2, h / 2 - 45 + i * 55, {
                        color: sel ? theme.primary : theme.textMuted,
                        size: 18,
                        align: 'center',
                        bold: sel
                    });
                });
            }
            return;
        }

        if (this.mode === 'HOME') this.drawHome();
        else if (this.mode === 'SETTINGS') this.drawSettings();
        else if (this.mode === 'CATALOG') this.drawCatalog();
        else if (this.mode === 'TROPHIES') this.drawTrophies();
        else if (this.mode === 'LEGAL') this.drawLegal();
    }
}
