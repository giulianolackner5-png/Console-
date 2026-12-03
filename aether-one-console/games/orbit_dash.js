/**
 * JEU NATIF HD #2 : ORBIT DASH
 * Jeu d'agilité spatiale moderne en 1280x720.
 */
export class OrbitDashGame {
    constructor(sdk) {
        this.sdk = sdk;
        this.w = sdk.width;
        this.h = sdk.height;
        this.reset();
    }

    reset() {
        this.shipX = 200;
        this.shipY = this.h / 2;
        this.shipVY = 0;
        this.score = 0;
        this.obstacles = [];
        this.spawnTimer = 0;
        this.gameOver = false;
    }

    update() {
        if (this.gameOver) {
            if (this.sdk.justPressed('A')) this.reset();
            return;
        }

        // Gravité et contrôles
        const gravity = 0.35;
        const lift = -8.0;

        if (this.sdk.isDown('UP') || this.sdk.isDown('A')) {
            this.shipVY = lift;
            this.sdk.playTone(400, 0.05, 'triangle');
        }

        this.shipVY += gravity;
        this.shipY += this.shipVY;

        if (this.shipY < 60 || this.shipY > this.h - 60) {
            this.gameOver = true;
            this.sdk.playTone(150, 0.3, 'sawtooth');
        }

        // Obstacles
        this.spawnTimer++;
        if (this.spawnTimer >= 75) {
            this.spawnTimer = 0;
            const gapH = 180;
            const gapY = 120 + Math.random() * (this.h - 300);
            this.obstacles.push({
                x: this.w,
                gapY,
                gapH,
                w: 60,
                passed: false
            });
        }

        for (let i = this.obstacles.length - 1; i >= 0; i--) {
            const obs = this.obstacles[i];
            obs.x -= 5.5;

            // Collision
            if (this.shipX + 24 > obs.x && this.shipX < obs.x + obs.w) {
                if (this.shipY - 14 < obs.gapY - obs.gapH / 2 || this.shipY + 14 > obs.gapY + obs.gapH / 2) {
                    this.gameOver = true;
                    this.sdk.playTone(150, 0.3, 'sawtooth');
                }
            }

            if (!obs.passed && obs.x + obs.w < this.shipX) {
                obs.passed = true;
                this.score += 10;
                this.sdk.playTone(850, 0.08, 'sine');
            }

            if (obs.x + obs.w < 0) {
                this.obstacles.splice(i, 1);
            }
        }
    }

    draw() {
        const theme = this.sdk.getTheme();
        this.sdk.clear(theme.bgDark);

        // Vaisseau
        this.sdk.circle(this.shipX, this.shipY, 16, theme.primary);

        // Obstacles
        this.obstacles.forEach(obs => {
            this.sdk.rect(obs.x, 0, obs.w, obs.gapY - obs.gapH / 2, theme.secondary, 8);
            this.sdk.rect(obs.x, obs.gapY + obs.gapH / 2, obs.w, this.h - (obs.gapY + obs.gapH / 2), theme.secondary, 8);
        });

        // HUD
        this.sdk.text(`SCORE: ${this.score}`, 80, 60, { color: theme.text, size: 24, bold: true });

        if (this.gameOver) {
            this.sdk.rect(this.w / 2 - 200, this.h / 2 - 80, 400, 160, theme.bgCard, 20);
            this.sdk.strokeRect(this.w / 2 - 200, this.h / 2 - 80, 400, 160, theme.primary, 2, 20);
            this.sdk.text("PARTIE TERMINÉE", w / 2, h / 2 - 20, { color: theme.text, size: 24, align: 'center', bold: true });
            this.sdk.text("[A] Rejouer", w / 2, h / 2 + 30, { color: theme.primary, size: 16, align: 'center', bold: true });
        }
    }
}
