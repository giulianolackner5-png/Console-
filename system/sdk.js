import { CONSOLE_CONFIG } from '../config.js';

export class ConsoleSDK {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d', { alpha: false });
        this.ctx.imageSmoothingEnabled = true;
        this.ctx.imageSmoothingQuality = 'high';

        this.width = CONSOLE_CONFIG.screenWidth;
        this.height = CONSOLE_CONFIG.screenHeight;

        this.settings = this.loadSettings();
        this.applyThemeCSS();

        this.keys = { UP: false, DOWN: false, LEFT: false, RIGHT: false, A: false, B: false, MENU: false };
        this.prevKeys = { ...this.keys };
        this.keyboardKeys = { ...this.keys };

        this.audioCtx = null;
        this.initInputs();
    }

    loadSettings() {
        try {
            const saved = JSON.parse(localStorage.getItem('a_t_settings'));
            if (saved) return saved;
        } catch (e) {}
        return {
            volume: 0.7,
            theme: CONSOLE_CONFIG.defaultTheme
        };
    }

    saveSettings() {
        try {
            localStorage.setItem('a_t_settings', JSON.stringify(this.settings));
        } catch (e) {}
        this.applyThemeCSS();
    }

    getTheme() {
        return CONSOLE_CONFIG.themes[this.settings.theme] || CONSOLE_CONFIG.themes[CONSOLE_CONFIG.defaultTheme];
    }

    applyThemeCSS() {
        const theme = this.getTheme();
        document.documentElement.style.setProperty('--accent', theme.primary);
        document.documentElement.style.setProperty('--secondary', theme.secondary);
        document.documentElement.style.setProperty('--bg-main', theme.bgDark);
        document.documentElement.style.setProperty('--text-color', theme.text);
    }

    initAudio() {
        if (!this.audioCtx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            this.audioCtx = new AudioContext();
        }
        if (this.audioCtx.state === 'suspended') {
            this.audioCtx.resume();
        }
    }

    playTone(freq, duration = 0.15, type = 'sine', slideTo = null) {
        if (!this.audioCtx || this.settings.volume <= 0) return;

        const now = this.audioCtx.currentTime;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (slideTo) {
            osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
        }

        const vol = this.settings.volume * 0.15;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(vol, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        osc.connect(gain);
        gain.connect(this.audioCtx.destination);

        osc.start(now);
        osc.stop(now + duration);
    }

    initInputs() {
        const keyMap = {
            'ArrowUp': 'UP', 'KeyW': 'UP', 'KeyZ': 'UP',
            'ArrowDown': 'DOWN', 'KeyS': 'DOWN',
            'ArrowLeft': 'LEFT', 'KeyA': 'LEFT', 'KeyQ': 'LEFT',
            'ArrowRight': 'RIGHT', 'KeyD': 'RIGHT',
            'Enter': 'A', 'Space': 'A', 'KeyX': 'A',
            'Backspace': 'B', 'KeyC': 'B',
            'Escape': 'MENU', 'KeyM': 'MENU'
        };

        window.addEventListener('keydown', (e) => {
            if (keyMap[e.code]) {
                e.preventDefault();
                this.keyboardKeys[keyMap[e.code]] = true;
            }
        });

        window.addEventListener('keyup', (e) => {
            if (keyMap[e.code]) {
                e.preventDefault();
                this.keyboardKeys[keyMap[e.code]] = false;
            }
        });
    }

    updateInputs() {
        this.prevKeys = { ...this.keys };

        const gpKeys = { UP: false, DOWN: false, LEFT: false, RIGHT: false, A: false, B: false, MENU: false };
        if (navigator.getGamepads) {
            for (const gp of navigator.getGamepads()) {
                if (!gp) continue;
                if (gp.buttons[12]?.pressed || gp.axes[1] < -0.4) gpKeys.UP = true;
                if (gp.buttons[13]?.pressed || gp.axes[1] > 0.4) gpKeys.DOWN = true;
                if (gp.buttons[14]?.pressed || gp.axes[0] < -0.4) gpKeys.LEFT = true;
                if (gp.buttons[15]?.pressed || gp.axes[0] > 0.4) gpKeys.RIGHT = true;
                if (gp.buttons[0]?.pressed) gpKeys.A = true;
                if (gp.buttons[1]?.pressed) gpKeys.B = true;
                if (gp.buttons[9]?.pressed || gp.buttons[8]?.pressed) gpKeys.MENU = true;
            }
        }

        for (const k of Object.keys(this.keys)) {
            this.keys[k] = this.keyboardKeys[k] || gpKeys[k];
        }
    }

    isDown(btn) { return !!this.keys[btn]; }
    justPressed(btn) { return !!this.keys[btn] && !this.prevKeys[btn]; }

    clear(color) {
        this.ctx.fillStyle = color;
        this.ctx.fillRect(0, 0, this.width, this.height);
    }

    rect(x, y, w, h, color, radius = 0) {
        this.ctx.fillStyle = color;
        if (radius > 0) {
            this.ctx.beginPath();
            this.ctx.roundRect(x, y, w, h, radius);
            this.ctx.fill();
        } else {
            this.ctx.fillRect(x, y, w, h);
        }
    }

    strokeRect(x, y, w, h, color, lineWidth = 2, radius = 0) {
        this.ctx.strokeStyle = color;
        this.ctx.lineWidth = lineWidth;
        this.ctx.beginPath();
        if (radius > 0) {
            this.ctx.roundRect(x, y, w, h, radius);
        } else {
            this.ctx.rect(x, y, w, h);
        }
        this.ctx.stroke();
    }

    circle(x, y, r, color) {
        this.ctx.fillStyle = color;
        this.ctx.beginPath();
        this.ctx.arc(x, y, r, 0, Math.PI * 2);
        this.ctx.fill();
    }

    text(str, x, y, { color = '#ffffff', size = 16, align = 'left', bold = false } = {}) {
        this.ctx.fillStyle = color;
        this.ctx.font = `${bold ? '700 ' : '400 '}${size}px system-ui, sans-serif`;
        this.ctx.textAlign = align;
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText(str, x, y);
    }
}
