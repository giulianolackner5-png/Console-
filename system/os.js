import { CONSOLE_CONFIG } from '../config.js';
import { NeonPulseGame } from '../games/neon_pulse.js';
import { OrbitDashGame } from '../games/orbit_dash.js';

export class ConsoleOS {
    constructor(sdk) {
        this.sdk = sdk;
        this.mode = 'HOME';
        this.selectedIndex = 0;
        this.settingIndex = 0;
        this.activeGame = null;
        this.pauseMenuOpen = false;
        this.pauseIndex = 0;
        this.scrollX = 0;

        // Animations fluides & Particules d'arrière-plan
        this.animTimer = 0;
        this.particles = Array.from({ length: 25 }, () => ({
            x: Math.random() * sdk.width,
            y: Math.random() * sdk.height,
            size: 1 + Math.random() * 2.5,
            speed: 0.2 + Math.random() * 0.6,
            alpha: 0.1 + Math.random() * 0.4
        }));

        // Gestion Batterie API
        this.batteryLevel = 100;
        this.isCharging = false;
        if (navigator.getBattery) {
            navigator.getBattery().then(bat => {
                this.updateBattery(bat);
                bat.addEventListener('levelchange', () => this.updateBattery(bat));
                bat.addEventListener('chargingchange', () => this.updateBattery(bat));
            });
        }

        // Chargement du logo de démarrage miniature et de l'icône Paramètres
        this.miniLogo = new Image();
        this.miniLogoLoaded = false;
        this.miniLogo.onload = () => { this.miniLogoLoaded = true; };
        this.miniLogo.src = './logo.png';

        this.settingsIcon = new Image();
        this.settingsIconLoaded = false;
        this.settingsIcon.onload = () => { this.settingsIconLoaded = true; };
        this.settingsIcon.src = './settings.png';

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

        this.totalHomeItems = this.games.length + 2;
    }

    updateBattery(bat) {
        this.batteryLevel = Math.round(bat.level * 100);
        this.isCharging = bat.charging;
    }

    update() {
        this.animTimer += 0.02;

        // Mise à jour des particules d'arrière-plan
        for (const p of this.particles) {
            p.y -= p.speed;
            if (p.y < 0) {
                p.y = this.sdk.height;
                p.x = Math.random() * this.sdk.width;
            }
        }

        if (this.mode === 'GAME' && this.activeGame) {
            this.updateInGame();
            return;
        }

        if (this.mode === 'HOME') this.updateHome();
        else if (this.mode === 'SETTINGS') this.updateSettings();
        else if (this.mode === 'LEGAL') this.updateLegal();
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
            if (this.selectedIndex < this.games.length) {
                this.activeGame = this.games[this.selectedIndex].create(this.sdk);
                this.pauseMenuOpen = false;
                this.mode = 'GAME';
            } else if (this.selectedIndex === this.games.length) {
                this.settingIndex = 0;
                this.mode = 'SETTINGS';
            } else {
                this.mode = 'LEGAL';
            }
        }
    }

    updateSettings() {
        const themeKeys = Object.keys(CONSOLE_CONFIG.themes);

        if (this.sdk.justPressed('DOWN')) {
            this.settingIndex = (this.settingIndex + 1) % 2;
            this.sdk.playTone(480, 0.05, 'sine');
        }
        if (this.sdk.justPressed('UP')) {
            this.settingIndex = (this.settingIndex - 1 + 2) % 2;
            this.sdk.playTone(480, 0.05, 'sine');
        }

        const change = this.sdk.justPressed('RIGHT') || this.sdk.justPressed('A') ? 1 : (this.sdk.justPressed('LEFT') ? -1 : 0);
        if (change !== 0) {
            if (this.settingIndex === 0) {
                this.sdk.settings.volume = Math.max(0, Math.min(1, Math.round((this.sdk.settings.volume + change * 0.1) * 10) / 10));
            } else if (this.settingIndex === 1) {
                const idx = (themeKeys.indexOf(this.sdk.settings.theme) + change + themeKeys.length) % themeKeys.length;
                this.sdk.settings.theme = themeKeys[idx];
            }
            this.sdk.saveSettings();
            this.sdk.playTone(600, 0.06, 'sine');
        }

        if (this.sdk.justPressed('B') || this.sdk.justPressed('MENU')) {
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
                this.pauseIndex = this.pauseIndex === 0 ? 1 : 0;
                this.sdk.playTone(450, 0.05, 'sine');
            }
            if (this.sdk.justPressed('A')) {
                if (this.pauseIndex === 0) {
                    this.pauseMenuOpen = false;
                } else {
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

        // Particules flottantes d'arrière-plan style Next-Gen
        for (const p of this.particles) {
            this.sdk.circle(p.x, p.y, p.size, `rgba(255, 255, 255, ${p.alpha})`);
        }
    }

    drawTopBar(theme) {
        const w = this.sdk.width;
        this.sdk.rect(0, 0, w, 70, theme.bgCard);

        // Mini Logo + Nom de la console
        if (this.miniLogoLoaded) {
            this.sdk.ctx.drawImage(this.miniLogo, 35, 18, 34, 34);
        }
        this.sdk.text(CONSOLE_CONFIG.consoleName, 80, 35, { color: theme.text, size: 20, bold: true });

        // Indicateurs droite : Heure, Batterie et Contrôles actifs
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

    drawHome() {
        const theme = this.sdk.getTheme();
        const w = this.sdk.width;
        const h = this.sdk.height;

        this.drawBackground(theme);
        this.drawTopBar(theme);

        this.sdk.text("BIBLIOTHÈQUE & SYSTÈME", 50, 135, { color: theme.textMuted, size: 14, bold: true });

        this.sdk.ctx.save();
        this.sdk.ctx.translate(-Math.round(this.scrollX), 0);

        const cardW = 340;
        const cardH = 380;
        const gap = 40;
        const startX = 50;
        const startY = 170;

        for (let i = 0; i < this.totalHomeItems; i++) {
            const x = startX + i * (cardW + gap);
            const y = startY;
            const isSelected = i === this.selectedIndex;

            // Effet de zoom fluide (scale) et lueur (glow) pour la carte active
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

            if (i < this.games.length) {
                const game = this.games[i];
                this.sdk.rect(x + 20, y + 20, cardW - 40, 180, game.color, 14);
                this.sdk.text(game.title, x + 35, y + 110, { color: '#ffffff', size: 24, bold: true });
                this.sdk.text(game.genre, x + 35, y + 145, { color: 'rgba(255,255,255,0.8)', size: 12 });

                this.sdk.text(game.title, x + 30, y + 235, { color: theme.text, size: 22, bold: true });
                this.wrapText(game.desc, x + 30, y + 270, cardW - 60, 20, 14, theme.textMuted);
            } else if (i === this.games.length) {
                // Carte Paramètres avec settings.png proportionné et centré proprement
                this.sdk.rect(x + 20, y + 20, cardW - 40, 180, 'rgba(99, 102, 241, 0.15)', 14);
                
                if (this.settingsIconLoaded) {
                    const iconSize = 92;
                    const iconX = x + (cardW - iconSize) / 2;
                    const iconY = y + 20 + (180 - iconSize) / 2;
                    this.sdk.ctx.drawImage(this.settingsIcon, iconX, iconY, iconSize, iconSize);
                } else {
                    this.sdk.text('⚙', x + cardW / 2, y + 110, { color: theme.primary, size: 50, align: 'center', bold: true });
                }

                this.sdk.text("Configuration", x + 30, y + 235, { color: theme.text, size: 22, bold: true });
                this.wrapText("Gérez le volume et les thèmes graphiques du système.", x + 30, y + 270, cardW - 60, 20, 14, theme.textMuted);
            } else {
                this.sdk.rect(x + 20, y + 20, cardW - 40, 180, 'rgba(168, 85, 247, 0.15)', 14);
                this.sdk.text('§ MENTIONS', x + 35, y + 110, { color: theme.secondary, size: 26, bold: true });
                this.sdk.text('LICENCE & CRÉDITS', x + 35, y + 145, { color: theme.textMuted, size: 12 });

                this.sdk.text("À propos", x + 30, y + 235, { color: theme.text, size: 22, bold: true });
                this.wrapText(`Informations légales et de licence sur ${CONSOLE_CONFIG.consoleName}.`, x + 30, y + 270, cardW - 60, 20, 14, theme.textMuted);
            }

            this.sdk.ctx.restore();
        }

        this.sdk.ctx.restore();

        // Barre d'aide discrète et adaptative en bas
        this.sdk.text("[[Entrée / Tap]] Ouvrir   [[Flèches]] Naviguer", w / 2, h - 35, { color: theme.textMuted, size: 14, align: 'center' });
    }

    drawSettings() {
        const theme = this.sdk.getTheme();
        const w = this.sdk.width;

        this.drawBackground(theme);
        this.drawTopBar(theme);

        this.sdk.text("PARAMÈTRES DU SYSTÈME", 50, 135, { color: theme.text, size: 22, bold: true });

        const items = [
            { label: 'Volume Système', value: `${Math.round(this.sdk.settings.volume * 100)}%` },
            { label: 'Thème Graphique', value: theme.name }
        ];

        items.forEach((item, idx) => {
            const y = 200 + idx * 90;
            const selected = idx === this.settingIndex;

            this.sdk.rect(50, y, w - 100, 72, theme.bgCard, 14);
            if (selected) this.sdk.strokeRect(47, y - 3, w - 94, 78, theme.primary, 2, 16);

            this.sdk.text(item.label, 80, y + 36, { color: selected ? theme.primary : theme.text, size: 18, bold: true });
            this.sdk.text(`< ${item.value} >`, w - 80, y + 36, { color: theme.text, size: 18, align: 'right', bold: selected });
        });

        this.sdk.text("[[▲/▼]] Changer de ligne   [[◀/▶]] Modifier   [[Échap / B]] Retour", w / 2, this.sdk.height - 35, { color: theme.textMuted, size: 14, align: 'center' });
    }

    drawLegal() {
        const theme = this.sdk.getTheme();
        const w = this.sdk.width;

        this.drawBackground(theme);
        this.drawTopBar(theme);

        this.sdk.text(`À PROPOS — ${CONSOLE_CONFIG.consoleName}`, 50, 135, { color: theme.text, size: 22, bold: true });

        const lines = [
            `Console Virtuelle : ${CONSOLE_CONFIG.consoleName}`,
            `Version OS : ${CONSOLE_CONFIG.osVersion}`,
            `Créateur / Studio : ${CONSOLE_CONFIG.studioName}`,
            `Plateforme de publication : ${CONSOLE_CONFIG.targetStore}`,
            `Confidentialité : Fonctionnement 100% local, aucune donnée collectée.`,
            `Licence : Propriétaire - Tous droits réservés © ${CONSOLE_CONFIG.releaseYear} ${CONSOLE_CONFIG.studioName}.`
        ];

        lines.forEach((l, i) => {
            this.sdk.text(l, 50, 205 + i * 42, { color: i === 2 ? theme.primary : theme.textMuted, size: 16 });
        });

        this.sdk.text("[[Échap / B]] Retour au menu principal", w / 2, this.sdk.height - 35, { color: theme.textMuted, size: 14, align: 'center' });
    }

    draw() {
        if (this.mode === 'GAME' && this.activeGame) {
            this.activeGame.draw();

            if (this.pauseMenuOpen) {
                const theme = this.sdk.getTheme();
                const w = this.sdk.width;
                const h = this.sdk.height;

                this.sdk.ctx.fillStyle = 'rgba(3, 7, 18, 0.85)';
                this.sdk.ctx.fillRect(0, 0, w, h);

                this.sdk.rect(w / 2 - 200, h / 2 - 140, 400, 280, theme.bgCard, 20);
                this.sdk.strokeRect(w / 2 - 200, h / 2 - 140, 400, 280, theme.primary, 2, 20);

                this.sdk.text("PAUSE", w / 2, h / 2 - 90, { color: theme.text, size: 26, align: 'center', bold: true });

                const opts = ["Reprendre", "Quitter vers l'OS"];
                opts.forEach((o, i) => {
                    const sel = i === this.pauseIndex;
                    this.sdk.text((sel ? '▶ ' : '   ') + o, w / 2, h / 2 - 10 + i * 50, {
                        color: sel ? theme.primary : theme.textMuted,
                        size: 20,
                        align: 'center',
                        bold: sel
                    });
                });
            }
            return;
        }

        if (this.mode === 'HOME') this.drawHome();
        else if (this.mode === 'SETTINGS') this.drawSettings();
        else if (this.mode === 'LEGAL') this.drawLegal();
    }
}
