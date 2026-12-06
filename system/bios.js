// system/bios.js
import { CONSOLE_CONFIG } from '../config.js';
import { ConsoleSDK } from './sdk.js';
import { ConsoleOS } from './os.js';
import { initKernelTerminal } from './kernel_term.js';
import { openLumaMenu, getLumaConfig } from './luma_menu.js';

class ConsoleBIOS {
    constructor() {
        this.canvas = document.getElementById('console-screen');
        this.sdk = new ConsoleSDK(this.canvas);
        this.os = null;
        this.state = 'OFF';
        this.bootTimer = 0;
        this.bootDuration = 100;
        this.shiftHeld = false;

        try {
            initKernelTerminal();
        } catch (e) {
            console.warn('Terminal non chargé :', e);
        }

        const isCFW = localStorage.getItem('at_jailbroken') === 'true';
        const luma = getLumaConfig();
        const activeName = (isCFW && luma.customName) ? luma.customName : CONSOLE_CONFIG.consoleName;
        const titleSuffix = isCFW ? ' [LUMA CFW]' : '';

        document.title = `${activeName}${titleSuffix} - ${CONSOLE_CONFIG.consoleTagline}`;
        const nameEl = document.getElementById('power-console-name');
        if (nameEl) nameEl.textContent = `${activeName}${titleSuffix}`;

        this.logoImage = new Image();
        this.logoLoaded = false;
        this.logoError = false;
        this.logoImage.onload = () => { this.logoLoaded = true; };
        this.logoImage.onerror = () => { this.logoError = true; };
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
            if (this.state !== 'OFF') return;
            try { this.sdk.initAudio(); } catch (e) {}
            if (overlay) overlay.classList.add('hidden');

            const isCFW = localStorage.getItem('at_jailbroken') === 'true';
            if (isCFW && this.shiftHeld) {
                openLumaMenu(() => this.startBoot());
            } else {
                this.startBoot();
            }
        };

        if (btn) btn.addEventListener('click', start);

        window.addEventListener('keydown', (e) => {
            if (e.key === 'Shift') this.shiftHeld = true;
            if (this.state === 'OFF' && (e.code === 'Enter' || e.code === 'Space')) {
                e.preventDefault();
                start();
            }
        });
        window.addEventListener('keyup', (e) => {
            if (e.key === 'Shift') this.shiftHeld = false;
        });
    }

    playBootSound() {
        try {
            const isCFW = localStorage.getItem('at_jailbroken') === 'true';
            const luma = getLumaConfig();
            const notes = (isCFW && luma.customIntro) ? [220, 330, 440, 659.25, 880] : [330, 440, 554.37, 659.25, 880];
            notes.forEach((freq, i) => {
                setTimeout(() => {
                    this.sdk.playTone(freq, 0.4, (isCFW && luma.customIntro) ? 'triangle' : 'sine');
                }, i * 80);
            });
        } catch (e) {}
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
        const isCFW = localStorage.getItem('at_jailbroken') === 'true';
        const luma = getLumaConfig();
        const useCustomIntro = isCFW && luma.customIntro;
        const activeName = (isCFW && luma.customName) ? luma.customName : CONSOLE_CONFIG.consoleName;

        this.sdk.clear(useCustomIntro ? '#050a08' : '#FFFFFF');

        const progress = this.bootTimer / this.bootDuration;
        let alpha = progress < 0.25 ? progress / 0.25 : (progress > 0.75 ? (1 - progress) / 0.25 : 1);

        this.sdk.ctx.save();
        this.sdk.ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

        if (this.logoLoaded && !this.logoError) {
            const imgRatio = this.logoImage.width / this.logoImage.height;
            const screenRatio = w / h;
            let drawW, drawH;
            if (imgRatio > screenRatio) {
                drawW = w * 0.75;
                drawH = drawW / imgRatio;
            } else {
                drawH = h * 0.65;
                drawW = drawH * imgRatio;
            }
            this.sdk.ctx.drawImage(this.logoImage, (w - drawW) / 2, (h - drawH) / 2 - 20, drawW, drawH);
        }

        this.sdk.text(activeName, w / 2, h - 90, {
            color: useCustomIntro ? '#00ff66' : '#0f172a',
            size: 28,
            align: 'center',
            bold: true
        });

        if (isCFW) {
            this.sdk.text('LUMA CFW // [SHIFT] POUR CONFIGURER', w / 2, h - 55, {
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
