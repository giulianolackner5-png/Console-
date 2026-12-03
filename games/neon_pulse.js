/**
 * JEU NATIF HD #1 : NEON PULSE
 * Jeu de rythme arcade fluide en 1280x720.
 */
export class NeonPulseGame {
    constructor(sdk) {
        this.sdk = sdk;
        this.w = sdk.width;
        this.h = sdk.height;
        this.reset();
    }

    reset() {
        this.score = 0;
        this.streak = 0;
        this.notes = [];
        this.spawnTimer = 0;
        this.gameOver = false;
        this.hitEffect = 0;
    }

    update() {
        if (this.gameOver) {
            if (this.sdk.justPressed('A')) this.reset();
            return;
        }

        this.spawnTimer++;
        if (this.spawnTimer >= 45) {
            this.spawnTimer = 0;
            const lane = Math.floor(Math.random() * 4);
            this.notes.push({ lane, y: 0, speed: 7.5 });
        }

        if (this.hitEffect > 0) this.hitEffect--;

        // Contrôles (Touches fléchées ou A/B)
        const laneKeys = ['LEFT', 'DOWN', 'RIGHT', 'A'];
        for (let i = 0; i < 4; i++) {
            if (this.sdk.justPressed(laneKeys[i])) {
                let hit = false;
                for (let j = this.notes.length - 1; j >= 0; j--) {
                    const n = this.notes[j];
                    if (n.lane === i && n.y >= 540 && n.y <= 660) {
                        this.notes.splice(j, 1);
                        this.score += 100 + this.streak * 10;
                        this.streak++;
                        this.hitEffect = 12;
                        this.sdk.playTone(500 + i * 120, 0.1, 'sine');
                        hit = true;
                        break;
                    }
                }
                if (!hit) {
                    this.streak = 0;
                }
            }
        }

        // Mise à jour notes
        for (let i = this.notes.length - 1; i >= 0; i--) {
            this.notes[i].y += this.notes[i].speed;
            if (this.notes[i].y > this.h) {
                this.notes.splice(i, 1);
                this.streak = 0;
            }
        }
    }

    draw() {
        const theme = this.sdk.getTheme();
        this.sdk.clear(theme.bgDark);

        // Lignes de pistes
        const laneW = 120;
        const startX = (this.w - laneW * 4) / 2;

        for (let i = 0; i < 4; i++) {
            const lx = startX + i * laneW;
            this.sdk.rect(lx, 100, laneW - 4, 520, 'rgba(255,255,255,0.03)', 8);
            this.sdk.strokeRect(lx, 100, laneW - 4, 520, 'rgba(255,255,255,0.06)', 1, 8);
            
            // Zone de frappe
            this.sdk.rect(lx, 600, laneW - 4, 16, this.hitEffect > 0 ? theme.primary : 'rgba(255,255,255,0.15)', 4);
        }

        // Dessin des notes
        this.notes.forEach(n => {
            const nx = startX + n.lane * laneW + 10;
            this.sdk.rect(nx, n.y, laneW - 24, 36, theme.primary, 10);
        });

        // HUD
        this.sdk.text(`SCORE: ${this.score}`, 80, 60, { color: theme.text, size: 24, bold: true });
        this.sdk.text(`COMBO: x${this.streak}`, this.w - 80, 60, { color: theme.secondary, size: 24, align: 'right', bold: true });

        this.sdk.text("[◀/▼/▶/A] Frapper les notes en cadence   [MENU] Pause", this.w / 2, this.h - 30, { color: theme.textMuted, size: 14, align: 'center' });
    }
}
