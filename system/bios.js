import { CONSOLE_CONFIG } from '../config.js';
import { ConsoleSDK } from './sdk.js';
import { ConsoleOS } from './os.js';

class ConsoleBIOS {
    constructor() {
        this.canvas = document.getElementById('console-screen');
        this.sdk = new ConsoleSDK(this.canvas);
        this.os = null;
        this.state = 'OFF';
        this.bootTimer = 0;
        this.bootDuration = 120; // 2 secondes à 60 FPS

        document.title = `${CONSOLE_CONFIG.consoleName} - ${CONSOLE_CONFIG.consoleTagline}`;
        const nameEl = document.getElementById('power-console-name');
        if (nameEl) nameEl.textContent = CONSOLE_CONFIG.consoleName;

        this.logoImage = new Image();
        this.logoImage.src = './logo.png';
        this.logoLoaded = false;
        this.logoImage.onload = () => { this.logoLoaded = true; };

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
        const w = this.sdk.width;
        const h = this.sdk.height;

        // Fond blanc pur exigé
        this.sdk.clear('#FFFFFF');

        // Animation d'apparition / disparition en fondu (globalAlpha) synchronisée
        const progress = this.bootTimer / this.bootDuration;
        let alpha = 0;
        if (progress < 0.25) {
            alpha = progress / 0.25; // Fade in
        } else if (progress > 0.75) {
            alpha = (1 - progress) / 0.25; // Fade out
        } else {
            alpha = 1;
        }

        this.sdk.ctx.save();
        this.sdk.ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

        if (this.logoLoaded) {
            const logoSize = 180;
            this.sdk.ctx.drawImage(this.logoImage, (w - logoSize) / 2, (h - logoSize) / 2 - 20, logoSize, logoSize);
        }

        this.sdk.text(CONSOLE_CONFIG.consoleName, w / 2, h / 2 + 110, {
            color: '#0f172a',
            size: 32,
            align: 'center',
            bold: true
        });

        this.sdk.ctx.restore();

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
