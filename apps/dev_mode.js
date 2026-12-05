/**
 * MODE DÉVELOPPEUR COMPLET (v2.2)
 * Fournit un Moniteur HUD en direct, une console de logs intégrée,
 * un éditeur de code sandbox interactif et des outils de débogage rapide.
 */
export class DevModeApp {
    constructor(osInstance) {
        this.os = osInstance;
        this.sdk = osInstance.sdk;
        this.container = null;
        this.logs = [];

        // Interception des console.log / errors pour l'affichage in-app
        this.interceptConsole();
        this.initDOM();
    }

    interceptConsole() {
        const origLog = console.log;
        const origErr = console.error;

        console.log = (...args) => {
            origLog.apply(console, args);
            this.pushLog(args.join(' '), false);
        };

        console.error = (...args) => {
            origErr.apply(console, args);
            this.pushLog(args.join(' '), true);
        };
    }

    pushLog(msg, isError = false) {
        this.logs.push({ text: `[${new Date().toLocaleTimeString()}] ${msg}`, error: isError });
        if (this.logs.length > 50) this.logs.shift();
        const logsBox = document.getElementById('dev-logs-box');
        if (logsBox) {
            logsBox.innerHTML = this.logs.map(l => `<div class="dev-console-log-item ${l.error ? 'error' : ''}">${l.text}</div>`).join('');
            logsBox.scrollTop = logsBox.scrollHeight;
        }
    }

    initDOM() {
        this.container = document.createElement('div');
        this.container.className = 'at-app-overlay';
        this.container.id = 'dev-mode-overlay';
        this.container.innerHTML = `
            <div class="at-app-header">
                <div class="at-app-title">
                    <span class="at-app-badge" style="background:#f59e0b;">🛠</span>
                    <span>A-T Dev Kit (Mode Développeur)</span>
                </div>
                <button id="dev-close-btn" class="at-btn at-btn-secondary">Fermer le Dev Kit (Échap)</button>
            </div>
            <div class="dev-mode-body">
                <!-- Panneau 1 : Moniteur Système -->
                <div class="dev-panel">
                    <h3>📊 Moniteur Système & HUD</h3>
                    <div class="dev-hud-grid">
                        <div class="dev-hud-item">
                            <span class="dev-hud-label">FPS (Est.)</span>
                            <span class="dev-hud-value" id="dev-fps">60 FPS</span>
                        </div>
                        <div class="dev-hud-item">
                            <span class="dev-hud-label">Résolution Active</span>
                            <span class="dev-hud-value">${this.sdk.width}x${this.sdk.height}</span>
                        </div>
                        <div class="dev-hud-item">
                            <span class="dev-hud-label">Gamepad Connecté</span>
                            <span class="dev-hud-value" id="dev-pad">Non</span>
                        </div>
                        <div class="dev-hud-item">
                            <span class="dev-hud-label">Stockage Local</span>
                            <span class="dev-hud-value" id="dev-storage">0 Ko</span>
                        </div>
                    </div>
                    <div style="margin-top:auto;display:flex;gap:8px;">
                        <button id="dev-btn-trophy" class="at-btn" style="flex:1;background:#f59e0b;">🏆 Simuler Trophée</button>
                        <button id="dev-btn-reset" class="at-btn at-btn-secondary" style="background:rgba(239,68,68,0.2);color:#fca5a5;">🗑 Reset Données</button>
                    </div>
                </div>

                <!-- Panneau 2 : Console de Logs -->
                <div class="dev-panel">
                    <h3>💻 Console de Logs Intégrée</h3>
                    <div class="dev-console-logs" id="dev-logs-box">
                        <div class="dev-console-log-item">Console A-T initialisée en Mode Développeur.</div>
                    </div>
                    <button id="dev-btn-clear-logs" class="at-btn at-btn-secondary" style="padding:6px;font-size:12px;">Effacer les logs</button>
                </div>

                <!-- Panneau 3 : Éditeur de Code Sandbox -->
                <div class="dev-panel" style="grid-column: span 2;">
                    <h3>⚡ Éditeur & Testeur de Code Rapide (Sandbox)</h3>
                    <textarea id="dev-code-sandbox" class="dev-code-editor">// Testez un extrait de code JavaScript en direct sur la console :
console.log("Bonjour depuis le Dev Kit de la console A-T !");
alert("Script exécuté avec succès !");</textarea>
                    <div style="display:flex;justify-content:flex-end;gap:10px;">
                        <button id="dev-btn-run-code" class="at-btn" style="background:#10b981;">▶ Exécuter le Code</button>
                    </div>
                </div>
            </div>
        `;

        document.getElementById('console-shell').appendChild(this.container);

        document.getElementById('dev-close-btn').addEventListener('click', () => this.close());

        document.getElementById('dev-btn-clear-logs').addEventListener('click', () => {
            this.logs = [];
            document.getElementById('dev-logs-box').innerHTML = '';
        });

        document.getElementById('dev-btn-trophy').addEventListener('click', () => {
            this.os.unlockTrophy('dev_master', 'Développeur Prodige');
        });

        document.getElementById('dev-btn-reset').addEventListener('click', () => {
            if (confirm('Voulez-vous réinitialiser toutes les données (sauvegardes, trophées, cartouches HTML) ?')) {
                localStorage.clear();
                window.location.reload();
            }
        });

        document.getElementById('dev-btn-run-code').addEventListener('click', () => {
            const code = document.getElementById('dev-code-sandbox').value;
            try {
                const result = eval(code);
                console.log(`Résultat d'exécution : ${result !== undefined ? result : 'Succès'}`);
            } catch (err) {
                console.error(`Erreur d'exécution : ${err.message}`);
            }
        });

        // Mise à jour en direct des stats HUD
        this.hudInterval = setInterval(() => {
            const padConnected = navigator.getGamepads && Array.from(navigator.getGamepads()).some(gp => gp !== null);
            const padEl = document.getElementById('dev-pad');
            if (padEl) padEl.textContent = padConnected ? 'Oui' : 'Non';

            const storageEl = document.getElementById('dev-storage');
            if (storageEl) {
                let totalSize = 0;
                for (let key in localStorage) {
                    if (localStorage.hasOwnProperty(key)) {
                        totalSize += localStorage[key].length * 2;
                    }
                }
                storageEl.textContent = `${Math.round(totalSize / 1024)} Ko`;
            }
        }, 1000);

        this.escListener = (e) => {
            if (e.code === 'Escape' || e.code === 'KeyM') {
                e.preventDefault();
                this.close();
            }
        };
        window.addEventListener('keydown', this.escListener);
    }

    close() {
        if (this.hudInterval) clearInterval(this.hudInterval);
        window.removeEventListener('keydown', this.escListener);
        if (this.container && this.container.parentNode) {
            this.container.parentNode.removeChild(this.container);
        }
        this.os.activeApp = null;
        if (this.os.sdk.settings.ambientMusic) {
            this.os.startAmbientMusic();
        }
    }
}
