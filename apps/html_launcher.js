/**
 * APPLICATION CARTOUCHE HTML / WEB LAUNCHER (v2.2)
 * Permet d'importer, coller, installer et lancer des fichiers HTML, jeux ou apps
 * directement dans la console A-T avec persistance localStorage.
 */
export class HtmlLauncherApp {
    constructor(osInstance) {
        this.os = osInstance;
        this.sdk = osInstance.sdk;
        this.container = null;
        this.cartridges = this.loadCartridges();

        this.initDOM();
    }

    loadCartridges() {
        try {
            const saved = JSON.parse(localStorage.getItem('at_html_cartridges'));
            if (Array.isArray(saved)) return saved;
        } catch (e) {}
        return [
            {
                id: 'demo_canvas',
                title: 'Bouncing Ball (Demo)',
                desc: 'Mini jeu HTML5 autonome intégré par défaut.',
                color: '#6366f1',
                code: '<<!DOCTYPE html><html><body style="background:#0f172a;color:white;display:flex;align-items:center;justify-content:center;height:100vh;font-family:sans-serif;"><h1>🚀 Mon Jeu HTML5 fonctionne !</h1></body></html>'
            }
        ];
    }

    saveCartridges() {
        try {
            localStorage.setItem('at_html_cartridges', JSON.stringify(this.cartridges));
        } catch (e) {}
    }

    initDOM() {
        this.container = document.createElement('div');
        this.container.className = 'at-app-overlay';
        this.container.id = 'html-launcher-overlay';
        this.container.innerHTML = `
            <div class="at-app-header">
                <div class="at-app-title">
                    <span class="at-app-badge">📦</span>
                    <span>Cartouche HTML / Web Launcher</span>
                </div>
                <button id="html-close-btn" class="at-btn at-btn-secondary">Retour à l'OS (Échap)</button>
            </div>
            <div class="html-launcher-body">
                <div class="html-form-panel">
                    <h3>Installer une Cartouche</h3>
                    <div class="html-form-group">
                        <label>Nom du Jeu / Application</label>
                        <input type="text" id="html-input-title" class="html-input" placeholder="Ex: Mon Super Jeu" />
                    </div>
                    <div class="html-form-group">
                        <label>Description courte</label>
                        <input type="text" id="html-input-desc" class="html-input" placeholder="Ex: Jeu d'arcade en HTML5" />
                    </div>
                    <div class="html-form-group">
                        <label>Couleur de la carte</label>
                        <select id="html-input-color" class="html-select html-input">
                            <option value="#6366f1">Indigo Cyber</option>
                            <option value="#10b981">Emeraude Arcade</option>
                            <option value="#f59e0b">Ambre Rétro</option>
                            <option value="#ec4899">Rose Néon</option>
                        </select>
                    </div>
                    <div class="html-form-group">
                        <label>Importer un fichier .html ou coller le code source :</label>
                        <input type="file" id="html-file-picker" accept=".html,.htm" class="html-input" style="padding:6px;" />
                    </div>
                    <div class="html-form-group" style="flex:1;">
                        <textarea id="html-input-code" class="html-textarea" placeholder="<html>... ou collez votre code HTML / JS ici ...</html>"></textarea>
                    </div>
                    <button id="html-install-btn" class="at-btn">💾 Installer dans la console</button>
                </div>
                <div class="html-list-panel">
                    <h3>Cartouches Installées (${this.cartridges.length})</h3>
                    <div class="html-cartridge-grid" id="html-grid"></div>
                </div>
            </div>
        `;

        document.getElementById('console-shell').appendChild(this.container);

        document.getElementById('html-close-btn').addEventListener('click', () => this.close());

        // Gestionnaire d'importation de fichier HTML
        document.getElementById('html-file-picker').addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (event) => {
                document.getElementById('html-input-code').value = event.target.result;
                if (!document.getElementById('html-input-title').value) {
                    document.getElementById('html-input-title').value = file.name.replace(/\.[^/.]+$/, "");
                }
            };
            reader.readAsText(file);
        });

        // Bouton d'installation
        document.getElementById('html-install-btn').addEventListener('click', () => {
            const title = document.getElementById('html-input-title').value.trim();
            const desc = document.getElementById('html-input-desc').value.trim() || 'Application HTML importée.';
            const color = document.getElementById('html-input-color').value;
            let code = document.getElementById('html-input-code').value.trim();

            if (!title || !code) {
                alert('Veuillez renseigner un titre et du code HTML.');
                return;
            }

            // Nettoyage si le code commence par le double chevron de démo
            if (code.startsWith('<<')) code = code.substring(1);

            const newCartridge = {
                id: 'html_' + Date.now(),
                title,
                desc,
                color,
                code
            };

            this.cartridges.push(newCartridge);
            this.saveCartridges();

            // Met à jour l'OS instantanément pour refléter la nouvelle carte
            this.os.refreshCustomCartridges();

            alert(`Cartouche "${title}" installée avec succès sur la console !`);
            this.close();
        });

        this.renderGrid();

        this.escListener = (e) => {
            if (e.code === 'Escape' || e.code === 'KeyM') {
                e.preventDefault();
                this.close();
            }
        };
        window.addEventListener('keydown', this.escListener);
    }

    renderGrid() {
        const grid = document.getElementById('html-grid');
        grid.innerHTML = '';

        if (this.cartridges.length === 0) {
            grid.innerHTML = '<p style="color:#94a3b8;font-size:14px;">Aucune cartouche HTML installée pour le moment.</p>';
            return;
        }

        this.cartridges.forEach((cart) => {
            const card = document.createElement('div');
            card.className = 'html-cartridge-card';
            card.innerHTML = `
                <div style="background:${cart.color};height:8px;border-radius:4px;width:100%;"></div>
                <div class="html-cartridge-title">${cart.title}</div>
                <div class="html-cartridge-desc">${cart.desc}</div>
                <div class="html-cartridge-actions">
                    <button class="at-btn" style="flex:1;padding:6px;font-size:12px;" data-action="play" data-id="${cart.id}">▶ Lancer</button>
                    <button class="at-btn at-btn-secondary" style="padding:6px;font-size:12px;" data-action="delete" data-id="${cart.id}">🗑</button>
                </div>
            `;

            card.querySelector('[data-action="play"]').addEventListener('click', () => {
                this.launchCartridge(cart);
            });

            card.querySelector('[data-action="delete"]').addEventListener('click', () => {
                if (confirm(`Supprimer la cartouche "${cart.title}" ?`)) {
                    this.cartridges = this.cartridges.filter(c => c.id !== cart.id);
                    this.saveCartridges();
                    this.os.refreshCustomCartridges();
                    this.renderGrid();
                }
            });

            grid.appendChild(card);
        });
    }

    launchCartridge(cart) {
        const player = document.createElement('div');
        player.className = 'html-fullscreen-player';
        player.innerHTML = `
            <div class="html-player-topbar">
                <span style="font-weight:700;font-size:15px;">📦 ${cart.title}</span>
                <button id="html-exit-player" class="at-btn" style="padding:6px 14px;font-size:12px;">Quitter vers l'OS (Échap)</button>
            </div>
            <iframe sandbox="allow-scripts allow-same-origin allow-forms" id="html-iframe"></iframe>
        `;
        document.getElementById('console-shell').appendChild(player);

        const iframe = document.getElementById('html-iframe');
        iframe.srcdoc = cart.code;

        const exitPlayer = () => {
            window.removeEventListener('keydown', exitListener);
            if (player && player.parentNode) player.parentNode.removeChild(player);
        };

        const exitListener = (e) => {
            if (e.code === 'Escape' || e.code === 'KeyM') {
                e.preventDefault();
                exitPlayer();
            }
        };

        document.getElementById('html-exit-player').addEventListener('click', exitPlayer);
        window.addEventListener('keydown', exitListener);
    }

    close() {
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
