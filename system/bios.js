import { CONSOLE_CONFIG } from '../config.js';
import { ConsoleSDK } from './sdk.js';
import { ConsoleOS } from './os.js';

/**
 * BIOS & SÉQUENCE DE DÉMARRAGE (COLD BOOT MODERNE)
 */
class ConsoleBIOS {
    constructor() {
        this.canvas = document.getElementById('console-screen');
        this.sdk = new ConsoleSDK(this.canvas);
        this.os = null;
        this.state = 'OFF';
        this.bootTimer = 0;
        this.bootDuration = 120; // 2 secondes à 60 FPS

        // Mise à jour des titres HTML
        document.title = `${CONSOLE_CONFIG.consoleName} - ${CONSOLE_CONFIG.consoleTagline}`;
        const nameEl = document.getElementById('power-console-name');
        if (nameEl) nameEl.textContent = CONSOLE_CONFIG.consoleName;

        this.registerServiceWorker();
        this.bindPowerButton();
    }

    registerServiceWorker() {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('./sw.js').catch(() => {});
        }
    }

    bindPowerButton() {
        const btn = document.getElementById('btn-power-on');
        const overlay = document.getElementById('power-overlay');

        const start = () => {
            this.sdk.initAudio();
            overlay.classList.add('hidden');
            this.startBoot();
        };

        btn.addEventListener('click', start);
        window.addEventListener('keydown', (e) => {
            if (this.state === 'OFF' && (e.code === 'Enter' || e.code === 'Space')) start();
        });
    }

    playBootSound() {
        const notes = [330, 440, 554.37, 659.25, 880];
        notes.forEach((freq, i) => {
            setTimeout(() => {
                this.sdk.playTone(freq, 0.4, 'sine');
            }, i * 80);
        });
    }

    startBoot() {
        this.state = 'BOOTING';
        this.bootTimer = 0;
        this.playBootSound();
        this.loop();
    }

    updateAndDrawBoot() {
        const theme = this.sdk.getTheme();
        const w = this.sdk.width;
        const h = this.sdk.height;

        this.sdk.clear(theme.bgDark);

        const progress = Math.min(1, this.bootTimer / 70);
        const alpha = Math.min(1, this.bootTimer / 30);

        // Cercle lumineux central expansif
        const radius = 40 + progress * 120;
        this.sdk.ctx.save();
        this.sdk.ctx.globalAlpha = 0.2 * (1 - progress * 0.5);
        this.sdk.circle(w / 2, h / 2, radius, theme.primary);
        this.sdk.ctx.restore();

        // Logo géométrique et texte
        this.sdk.ctx.globalAlpha = alpha;
        this.sdk.circle(w / 2, h / 2 - 40, 36, theme.primary);

        this.sdk.text(CONSOLE_CONFIG.consoleName, w / 2, h / 2 + 25, {
            color: theme.text,
            size: 36,
            align: 'center',
            bold: true
        });

        this.sdk.text(CONSOLE_CONFIG.consoleTagline, w / 2, h / 2 + 65, {
            color: theme.primary,
            size: 14,
            align: 'center'
        });

        this.sdk.text(`${CONSOLE_CONFIG.osVersion} // ${CONSOLE_CONFIG.targetStore.toUpperCase()}`, w / 2, h - 50, {
            color: theme.textMuted,
            size: 12,
            align: 'center'
        });
        this.sdk.ctx.globalAlpha = 1;

        this.bootTimer++;
        if (this.bootTimer >= this.bootDuration) {
            this.os = new ConsoleOS(this.sdk);
            this.state = 'OS';
        }
    }

    loop() {
        this.sdk.updateInputs();

        if (this.state === 'BOOTING') {
            this.updateAndDrawBoot();
        } else if (this.state === 'OS' && this.os) {
            this.os.update();
            this.os.draw();
        }

        requestAnimationFrame(() => this.loop());
    }
}

window.addEventListener('DOMContentLoaded', () => {
    new ConsoleBIOS();
});
