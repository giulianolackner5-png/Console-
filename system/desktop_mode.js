/**
 * MODE PC / BUREAU (DESKTOP MODE - v2.3)
 * Environnement de bureau complet avec gestionnaire de fenêtres, icônes et barre des tâches.
 */
export class DesktopMode {
    constructor(osInstance) {
        this.os = osInstance;
        this.sdk = osInstance.sdk;
        this.container = null;
        this.windows = [];
        this.zIndexCounter = 10;

        this.initDOM();
    }

    initDOM() {
        this.container = document.createElement('div');
        this.container.id = 'desktop-mode-overlay';
        this.container.innerHTML = `
            <div class="desktop-workspace" id="desktop-workspace">
                <!-- Raccourcis Bureau -->
                <div class="desktop-icon" data-app="console">
                    <div class="desktop-icon-badge" style="background: linear-gradient(135deg, #10b981, #06b6d4);">🎮</div>
                    <span>Mode Console</span>
                </div>
                <div class="desktop-icon" data-app="games">
                    <div class="desktop-icon-badge" style="background: linear-gradient(135deg, #6366f1, #a855f7);">🕹️</div>
                    <span>Mes Jeux</span>
                </div>
                <div class="desktop-icon" data-app="youtube">
                    <div class="desktop-icon-badge" style="background: #ff0000;">▶</div>
                    <span>YouTube TV</span>
                </div>
                <div class="desktop-icon" data-app="html">
                    <div class="desktop-icon-badge" style="background: linear-gradient(135deg, #06b6d4, #3b82f6);">📦</div>
                    <span>Cartouche HTML</span>
                </div>
                <div class="desktop-icon" data-app="explorer">
                    <div class="desktop-icon-badge" style="background: #f59e0b;">📁</div>
                    <span>Fichiers</span>
                </div>
                <div class="desktop-icon" data-app="terminal">
                    <div class="desktop-icon-badge" style="background: #020617; border: 1px solid #38bdf8; color: #38bdf8;">⌨</div>
                    <span>Terminal</span>
                </div>
            </div>

            <!-- Barre des tâches -->
            <div class="desktop-taskbar">
                <div class="taskbar-left">
                    <button class="taskbar-start-btn" id="taskbar-start">
                        <span>A-T Start</span>
                    </button>
                </div>
                <div class="taskbar-right">
                    <div class="taskbar-tray-item" id="tray-network">🌐 Connecté</div>
                    <div class="taskbar-tray-item" id="tray-battery">⚡ 100%</div>
                    <div class="taskbar-tray-item" id="tray-clock">00:00</div>
                </div>
            </div>
        `;

        document.getElementById('console-shell').appendChild(this.container);

        // Événements des icônes du bureau
        this.container.querySelectorAll('.desktop-icon').forEach(icon => {
            icon.addEventListener('click', () => {
                const app = icon.getAttribute('data-app');
                this.launchApp(app);
            });
        });

        // Horloge temps réel dans la taskbar
        this.clockInterval = setInterval(() => {
            const now = new Date();
            const clockEl = document.getElementById('tray-clock');
            if (clockEl) {
                clockEl.textContent = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
            }
        }, 1000);

        // Bouton Start / Retour Console
        document.getElementById('taskbar-start').addEventListener('click', () => {
            this.close();
        });

        // Écouteur touche Échap globale pour quitter le mode bureau
        this.escListener = (e) => {
            if (e.code === 'Escape' || e.code === 'KeyM') {
                e.preventDefault();
                this.close();
            }
        };
        window.addEventListener('keydown', this.escListener);
    }

    launchApp(appId) {
        if (appId === 'console') {
            this.close();
            return;
        }

        if (appId === 'youtube') {
            this.close();
            this.os.activeApp = new (window.YouTubeApp || class {})(this.os);
            return;
        }

        if (appId === 'html') {
            this.close();
            this.os.activeApp = new (window.HtmlLauncherApp || class {})(this.os);
            return;
        }

        // Ouverture d'une fenêtre de bureau interactive
        let title = "Application";
        let content = "<p>Contenu de l'application.</p>";

        if (appId === 'games') {
            title = "Bibliothèque de Jeux A-T";
            content = `
                <h3>Jeux Installés</h3>
                <p>• Neon Pulse (Rythme / Arcade)</p>
                <p>• Orbit Dash (Agilité / Espace)</p>
                <br><button class="at-btn" onclick="document.getElementById('desktop-mode-overlay').remove()">Lancer depuis l'OS</button>
            `;
        } else if (appId === 'explorer') {
            title = "Explorateur de Fichiers A-T";
            content = `
                <h3>📁 Stockage Local</h3>
                <p>📂 /system/os.js</p>
                <p>📂 /system/sdk.js</p>
                <p>📂 /storage/local_saves.json</p>
                <p>📂 /cartridges/html_games/</p>
            `;
        } else if (appId === 'terminal') {
            title = "Terminal Système A-T";
            content = `
                <div style="font-family:monospace;color:#38bdf8;">
                    <p>A-T Virtual Console OS [Version 2.3.0]</p>
                    <p>(c) 2026 Atelier Horizon. Tous droits réservés.</p><br>
                    <p>> system_status --ok</p>
                    <p>> memory_usage: 42MB / 512MB</p>
                    <p>> type 'help' for commands...</p>
                </div>
            `;
        }

        this.createWindow(title, content);
    }

    createWindow(title, htmlContent) {
        const win = document.createElement('div');
        win.className = 'desktop-window';
        win.style.top = `${60 + (this.windows.length * 30)}px`;
        win.style.left = `${100 + (this.windows.length * 40)}px`;
        win.style.zIndex = ++this.zIndexCounter;

        win.innerHTML = `
            <div class="window-header">
                <div class="window-title"><span>🪟</span> ${title}</div>
                <div class="window-controls">
                    <button class="win-btn win-min">−</button>
                    <button class="win-btn win-max">🗖</button>
                    <button class="win-btn win-close">✕</button>
                </div>
            </div>
            <div class="window-body">${htmlContent}</div>
        `;

        // Gestionnaire de déplacement de fenêtre (Drag & Drop)
        const header = win.querySelector('.window-header');
        let isDragging = false;
        let startX, startY;

        header.addEventListener('mousedown', (e) => {
            isDragging = true;
            startX = e.clientX - win.offsetLeft;
            startY = e.clientY - win.offsetTop;
            win.style.zIndex = ++this.zIndexCounter;
        });

        window.addEventListener('mousemove', (e) => {
            if (!isDragging) return;
            win.style.left = `${e.clientX - startX}px`;
            win.style.top = `${e.clientY - startY}px`;
        });

        window.addEventListener('mouseup', () => { isDragging = false; });

        // Contrôles de la fenêtre
        win.querySelector('.win-close').addEventListener('click', () => {
            win.remove();
            this.windows = this.windows.filter(w => w !== win);
        });

        win.querySelector('.win-max').addEventListener('click', () => {
            win.classList.toggle('maximized');
        });

        win.querySelector('.win-min').addEventListener('click', () => {
            win.style.display = 'none';
        });

        document.getElementById('desktop-workspace').appendChild(win);
        this.windows.push(win);
    }

    close() {
        if (this.clockInterval) clearInterval(this.clockInterval);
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
