import { CONSOLE_CONFIG } from '../config.js';
import { ConsoleSDK } from './sdk.js';
import { ConsoleOS } from './os.js';
import { initKernelTerminal } from './kernel_term.js';

class ConsoleBIOS {
    constructor() {
        this.canvas = document.getElementById('console-screen');
        this.sdk = new ConsoleSDK(this.canvas);
        this.os = null;
        this.state = 'OFF';
        this.bootTimer = 0;
        this.bootDuration = 120; // 2 secondes à 60 FPS

        // Active le Terminal Kernel (Alt+T / Ctrl+T / Triple-tap coin haut droit)
        initKernelTerminal();

        const isCFW = localStorage.getItem('at_jailbroken') === 'true';
        const titleSuffix = isCFW ? ' [CFW]' : '';

        document.title = `${CONSOLE_CONFIG.consoleName}${titleSuffix} - ${CONSOLE_CONFIG.consoleTagline}`;
        const nameEl = document.getElementById('power-console-name');
        if (nameEl) nameEl.textContent = `${CONSOLE_CONFIG.consoleName}${titleSuffix}`;

        this.logoImage = new Image();
        this.logoLoaded = false;
        this.logoImage.onload = () => { this.logoLoaded = true; };
        this.logoImage.src = './logo.png';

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
        const isCFW = localStorage.getItem('at_jailbroken') === 'true';
        const notes = isCFW ? [220, 330, 440, 659.25, 880] : [330, 440, 554.37, 659.25, 880];
        notes.forEach((freq, i) => {
            setTimeout(() => {
                this.sdk.playTone(freq, 0.4, isCFW ? 'triangle' : 'sine');
            }, i * 80);
        });
    }

    startBoot() {
        if (!this.logoLoaded) {
            setTimeout(() => this.startBoot(), 50);
            return;
        }

        this.state = 'BOOTING';
        this.bootTimer = 0;
        this.playBootSound();
        this.loop();
    }

    updateAndDrawBoot() {
        const w = this.sdk.width;
        const h = this.sdk.height;
        const isCFW = localStorage.getItem('at_jailbroken') === 'true';

        // Fond noir cyber si jailbreaké, sinon fond blanc pur d'origine
        this.sdk.clear(isCFW ? '#050a08' : '#FFFFFF');

        const progress = this.bootTimer / this.bootDuration;
        let alpha = 0;
        if (progress < 0.25) {
            alpha = progress / 0.25;
        } else if (progress > 0.75) {
            alpha = (1 - progress) / 0.25;
        } else {
            alpha = 1;
        }

        this.sdk.ctx.save();
        this.sdk.ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

        if (this.logoLoaded) {
            const imgRatio = this.logoImage.width / this.logoImage.height;
            const screenRatio = w / h;
            let drawW, drawH, drawX, drawY;

            if (imgRatio > screenRatio) {
                drawW = w * 0.75;
                drawH = drawW / imgRatio;
            } else {
                drawH = h * 0.65;
                drawW = drawH * imgRatio;
            }
            drawX = (w - drawW) / 2;
            drawY = (h - drawH) / 2 - 20;

            this.sdk.ctx.drawImage(this.logoImage, drawX, drawY, drawW, drawH);
        }

        this.sdk.text(CONSOLE_CONFIG.consoleName, w / 2, h - 90, {
            color: isCFW ? '#00ff66' : '#0f172a',
            size: 28,
            align: 'center',
            bold: true
        });

        if (isCFW) {
            this.sdk.text('CUSTOM FIRMWARE UNLOCKED // ROOT ACCESS', w / 2, h - 55, {
                color: '#00ccff',
                size: 14,
                align: 'center',
                bold: true
            });
        }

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
