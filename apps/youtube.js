/**
 * VRAI CLIENT YOUTUBE COMPLET (STYLE YOUTUBE TV / NINTENDO SWITCH)
 * Utilise les instances API publiques Piped avec bascule automatique (fallback)
 * et lecteur plein écran sans tracking (youtube-nocookie).
 */
export class YouTubeApp {
    constructor(osInstance) {
        this.os = osInstance;
        this.sdk = osInstance.sdk;
        this.container = null;

        // Serveurs API publics Piped de secours
        this.pipedInstances = [
            'https://pipedapi.kavin.rocks',
            'https://pipedapi.adminforge.de',
            'https://pipedapi.drgns.space',
            'https://api.piped.yt'
        ];

        this.activeTab = 'trending'; // 'trending', 'gaming', 'music', 'search'
        this.videos = [];
        this.focusedIndex = 0;
        this.isPlayerOpen = false;
        this.isLoading = false;

        // Sélection de secours hors-ligne / si toutes les instances API sont surchargées
        this.fallbackVideos = [
            { id: 'jfKfPfyJRdk', title: 'lofi hip hop radio 📚 - beats to relax/study to', uploader: 'Lofi Girl', duration: 'LIVE', thumb: 'https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg' },
            { id: '4xDzrJKXOOY', title: 'synthwave radio 🌌 - beats to chill/game to', uploader: 'Lofi Girl', duration: 'LIVE', thumb: 'https://i.ytimg.com/vi/4xDzrJKXOOY/hqdefault.jpg' },
            { id: 'rUxyKA_-grg', title: 'lofi hip hop radio 💤 - beats to sleep/chill to', uploader: 'Lofi Girl', duration: 'LIVE', thumb: 'https://i.ytimg.com/vi/rUxyKA_-grg/hqdefault.jpg' },
            { id: 'dQw4w9WgXcQ', title: 'Rick Astley - Never Gonna Give You Up (Official Video)', uploader: 'Rick Astley', duration: '03:32', thumb: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' }
        ];

        this.initDOM();
        this.loadCategory('trending');
    }

    initDOM() {
        this.container = document.createElement('div');
        this.container.id = 'youtube-app-overlay';
        this.container.innerHTML = `
            <div class="yt-header">
                <div class="yt-brand">
                    <span class="yt-logo-badge">▶</span>
                    <span>YouTube TV</span>
                </div>
                <div class="yt-search-bar">
                    <input type="text" id="yt-search-input" class="yt-search-input" placeholder="Rechercher une vidéo, une musique, un jeu..." />
                    <button id="yt-search-btn" class="yt-btn">Rechercher</button>
                </div>
                <button id="yt-close-btn" class="yt-btn yt-btn-secondary">Retour à l'OS (Échap)</button>
            </div>

            <div class="yt-tabs-bar" id="yt-tabs">
                <button class="yt-tab active" data-tab="trending">🔥 Tendances</button>
                <button class="yt-tab" data-tab="gaming">🎮 Gaming</button>
                <button class="yt-tab" data-tab="music">🎵 Musique</button>
                <button class="yt-tab" data-tab="search">🔍 Recherche</button>
            </div>

            <div class="yt-main-area" id="yt-main-area">
                <div class="yt-status-msg" id="yt-status">Chargement des vidéos...</div>
                <div class="yt-grid" id="yt-grid"></div>
            </div>

            <div class="yt-direct-bar">
                <span>Lecture directe (lien ou ID) :</span>
                <input type="text" id="yt-direct-input" class="yt-direct-input" placeholder="Ex: https://youtu.be/dQw4w9WgXcQ ou ID vidéo" />
                <button id="yt-direct-btn" class="yt-btn yt-btn-secondary">Lire</button>
            </div>
        `;

        document.getElementById('console-shell').appendChild(this.container);

        // Événements Header & Recherche
        document.getElementById('yt-close-btn').addEventListener('click', () => this.close());
        document.getElementById('yt-search-btn').addEventListener('click', () => this.triggerSearch());

        const searchInput = document.getElementById('yt-search-input');
        searchInput.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') this.triggerSearch();
        });

        // Événements Onglets
        document.querySelectorAll('.yt-tab').forEach(btn => {
            btn.addEventListener('click', () => {
                const tab = btn.getAttribute('data-tab');
                if (tab === 'search') {
                    searchInput.focus();
                    this.setActiveTab('search');
                } else {
                    this.loadCategory(tab);
                }
            });
        });

        // Événement Barre directe de secours
        const directInput = document.getElementById('yt-direct-input');
        document.getElementById('yt-direct-btn').addEventListener('click', () => {
            if (directInput.value.trim()) this.openVideoFromInput(directInput.value);
        });
        directInput.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter' && directInput.value.trim()) {
                this.openVideoFromInput(directInput.value);
            }
        });

        // Navigation Clavier & Manette dans la grille YouTube
        this.keyListener = (e) => {
            if (document.activeElement === searchInput || document.activeElement === directInput) {
                if (e.code === 'Escape') document.activeElement.blur();
                return;
            }

            if (e.code === 'Escape' || e.code === 'KeyM') {
                e.preventDefault();
                if (this.isPlayerOpen) {
                    this.closePlayer();
                } else {
                    this.close();
                }
                return;
            }

            if (this.isPlayerOpen || this.videos.length === 0) return;

            if (e.code === 'ArrowRight') {
                e.preventDefault();
                this.focusedIndex = (this.focusedIndex + 1) % this.videos.length;
                this.updateCardFocus();
            } else if (e.code === 'ArrowLeft') {
                e.preventDefault();
                this.focusedIndex = (this.focusedIndex - 1 + this.videos.length) % this.videos.length;
                this.updateCardFocus();
            } else if (e.code === 'ArrowDown') {
                e.preventDefault();
                this.focusedIndex = Math.min(this.videos.length - 1, this.focusedIndex + 3);
                this.updateCardFocus();
            } else if (e.code === 'ArrowUp') {
                e.preventDefault();
                this.focusedIndex = Math.max(0, this.focusedIndex - 3);
                this.updateCardFocus();
            } else if (e.code === 'Enter' || e.code === 'Space') {
                e.preventDefault();
                const vid = this.videos[this.focusedIndex];
                if (vid) this.openPlayer(vid.id, vid.title);
            }
        };
        window.addEventListener('keydown', this.keyListener);
    }

    setActiveTab(tabName) {
        this.activeTab = tabName;
        document.querySelectorAll('.yt-tab').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-tab') === tabName);
        });
    }

    async fetchFromPiped(endpoint) {
        for (const baseUrl of this.pipedInstances) {
            try {
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 5000);
                const res = await fetch(`${baseUrl}${endpoint}`, { signal: controller.signal });
                clearTimeout(timeoutId);
                if (res.ok) {
                    return await res.json();
                }
            } catch (e) {
                // Bascule silencieusement vers le serveur de secours suivant
            }
        }
        throw new Error('Toutes les instances Piped sont indisponibles.');
    }

    formatDuration(sec) {
        if (!sec || sec < 0) return 'LIVE';
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    }

    extractIdFromUrl(urlStr) {
        if (!urlStr) return '';
        if (urlStr.includes('/watch?v=')) {
            return urlStr.split('/watch?v=')[1].split('&')[0];
        }
        if (urlStr.includes('youtu.be/')) {
            return urlStr.split('youtu.be/')[1].split('?')[0];
        }
        return urlStr.trim();
    }

    async loadCategory(category) {
        this.setActiveTab(category);
        const statusEl = document.getElementById('yt-status');
        const gridEl = document.getElementById('yt-grid');
        statusEl.style.display = 'block';
        statusEl.textContent = 'Chargement des vidéos en cours...';
        gridEl.innerHTML = '';

        try {
            let data;
            if (category === 'trending') {
                data = await this.fetchFromPiped('/trending?region=FR');
            } else if (category === 'gaming') {
                data = await this.fetchFromPiped('/search?q=gaming+trailers+gameplay+fr&filter=videos');
            } else if (category === 'music') {
                data = await this.fetchFromPiped('/search?q=lofi+synthwave+gaming+music&filter=videos');
            }

            const rawItems = Array.isArray(data) ? data : (data.items || []);
            this.videos = rawItems
                .filter(item => item.type === 'stream' || item.url)
                .slice(0, 18)
                .map(item => {
                    const id = this.extractIdFromUrl(item.url);
                    return {
                        id,
                        title: item.title || 'Vidéo YouTube',
                        uploader: item.uploaderName || 'Chaîne YouTube',
                        duration: this.formatDuration(item.duration),
                        thumb: item.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
                    };
                });

            if (this.videos.length === 0) throw new Error('Aucun résultat');
            statusEl.style.display = 'none';
            this.renderGrid();
        } catch (err) {
            // Mode secours élégant si l'API est temporairement bloquée
            this.videos = this.fallbackVideos;
            statusEl.textContent = 'Sélection recommandée (Serveurs de recherche occupés — utilisez la barre directe en bas si besoin) :';
            this.renderGrid();
        }
    }

    async triggerSearch() {
        const query = document.getElementById('yt-search-input').value.trim();
        if (!query) return;

        this.setActiveTab('search');
        const statusEl = document.getElementById('yt-status');
        const gridEl = document.getElementById('yt-grid');
        statusEl.style.display = 'block';
        statusEl.textContent = `Recherche de "${query}"...`;
        gridEl.innerHTML = '';

        try {
            const data = await this.fetchFromPiped(`/search?q=${encodeURIComponent(query)}&filter=videos`);
            const rawItems = data.items || [];
            this.videos = rawItems
                .filter(item => item.type === 'stream' || item.url)
                .slice(0, 18)
                .map(item => {
                    const id = this.extractIdFromUrl(item.url);
                    return {
                        id,
                        title: item.title || 'Vidéo YouTube',
                        uploader: item.uploaderName || 'Chaîne YouTube',
                        duration: this.formatDuration(item.duration),
                        thumb: item.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
                    };
                });

            if (this.videos.length === 0) {
                statusEl.textContent = `Aucun résultat trouvé pour "${query}".`;
                return;
            }
            statusEl.style.display = 'none';
            this.renderGrid();
        } catch (err) {
            statusEl.textContent = `Impossible de contacter le moteur de recherche pour "${query}". Utilisez le champ de lien direct ci-dessous.`;
        }
    }

    renderGrid() {
        const gridEl = document.getElementById('yt-grid');
        gridEl.innerHTML = '';
        this.focusedIndex = 0;

        this.videos.forEach((vid, index) => {
            const card = document.createElement('div');
            card.className = `yt-card ${index === 0 ? 'focused' : ''}`;
            card.innerHTML = `
                <div class="yt-card-thumb-wrap">
                    <img class="yt-card-thumb" src="${vid.thumb}" alt="" loading="lazy" />
                    <span class="yt-card-duration">${vid.duration}</span>
                </div>
                <div class="yt-card-body">
                    <div class="yt-card-title">${vid.title}</div>
                    <div class="yt-card-meta">${vid.uploader}</div>
                </div>
            `;
            card.addEventListener('click', () => {
                this.focusedIndex = index;
                this.updateCardFocus();
                this.openPlayer(vid.id, vid.title);
            });
            gridEl.appendChild(card);
        });
    }

    updateCardFocus() {
        const cards = document.querySelectorAll('.yt-card');
        cards.forEach((c, idx) => {
            const active = idx === this.focusedIndex;
            c.classList.toggle('focused', active);
            if (active) c.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
    }

    openVideoFromInput(rawInput) {
        const cleanId = this.extractIdFromUrl(rawInput);
        if (cleanId.length >= 5) {
            this.openPlayer(cleanId, `Lecture directe (${cleanId})`);
        }
    }

    openPlayer(videoId, title = 'Lecture YouTube') {
        if (this.isPlayerOpen) this.closePlayer();
        this.isPlayerOpen = true;

        const playerOverlay = document.createElement('div');
        playerOverlay.className = 'yt-fullscreen-player';
        playerOverlay.id = 'yt-fs-player';
        playerOverlay.innerHTML = `
            <div class="yt-player-topbar">
                <div class="yt-player-title">${title}</div>
                <button id="yt-exit-player-btn" class="yt-btn">Fermer la vidéo (Échap)</button>
            </div>
            <iframe src="https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>
        `;

        this.container.appendChild(playerOverlay);
        document.getElementById('yt-exit-player-btn').addEventListener('click', () => this.closePlayer());
    }

    closePlayer() {
        const player = document.getElementById('yt-fs-player');
        if (player && player.parentNode) {
            player.parentNode.removeChild(player);
        }
        this.isPlayerOpen = false;
    }

    close() {
        window.removeEventListener('keydown', this.keyListener);
        if (this.container && this.container.parentNode) {
            this.container.parentNode.removeChild(this.container);
        }
        this.os.activeApp = null;
        if (this.os.sdk.settings.ambientMusic) {
            this.os.startAmbientMusic();
        }
    }
}
