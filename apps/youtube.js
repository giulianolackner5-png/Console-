export class YouTubeApp {
    constructor(osInstance) {
        this.os = osInstance;
        this.sdk = osInstance.sdk;
        this.container = null;
        this.currentVideoId = 'jfKfPfyJRdk';

        this.favorites = [
            { id: 'jfKfPfyJRdk', title: 'Lofi Hip Hop Radio', channel: 'Lofi Records' },
            { id: '9bZkp7q19f0', title: 'PSY - GANGNAM STYLE', channel: 'officialpsy' },
            { id: 'dQw4w9WgXcQ', title: 'Rick Astley - Never Gonna Give You Up', channel: 'Rick Astley' },
            { id: '5qap5aO4i9A', title: 'Lofi Chill Beats to Relax/Study', channel: 'ChilledCow' }
        ];

        this.initDOM();
    }

    initDOM() {
        this.container = document.createElement('div');
        this.container.id = 'youtube-app-overlay';
        this.container.innerHTML = `
            <div class="yt-header">
                <div class="yt-brand">
                    <span class="yt-logo-badge">▶</span>
                    <span>YouTube A-T Edition</span>
                </div>
                <div class="yt-search-bar">
                    <input type="text" id="yt-url-input" class="yt-search-input" placeholder="Collez un lien YouTube ou ID (ex: dQw4w9WgXcQ)..." />
                    <button id="yt-load-btn" class="yt-btn">Lancer</button>
                </div>
                <button id="yt-close-btn" class="yt-btn yt-btn-secondary">Retour à l'OS (Échap)</button>
            </div>
            <div class="yt-content">
                <div class="yt-sidebar">
                    <h3>Sélection & Favoris</h3>
                    <div id="yt-playlist"></div>
                </div>
                <div class="yt-player-container" id="yt-player-box">
                    <iframe id="yt-iframe" src="https://www.youtube-nocookie.com/embed/${this.currentVideoId}?autoplay=1" allow="autoplay; encrypted-media" allowfullscreen></iframe>
                </div>
            </div>
        `;

        document.getElementById('console-shell').appendChild(this.container);

        document.getElementById('yt-close-btn').addEventListener('click', () => this.close());
        document.getElementById('yt-load-btn').addEventListener('click', () => this.handleCustomInput());
        
        const inputEl = document.getElementById('yt-url-input');
        inputEl.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') this.handleCustomInput();
            e.stopPropagation();
        });

        this.renderPlaylist();

        this.escListener = (e) => {
            if (e.code === 'Escape' || e.code === 'KeyM') {
                e.preventDefault();
                this.close();
            }
        };
        window.addEventListener('keydown', this.escListener);
    }

    renderPlaylist() {
        const listEl = document.getElementById('yt-playlist');
        listEl.innerHTML = '';

        this.favorites.forEach((fav) => {
            const item = document.createElement('div');
            item.className = `yt-playlist-item ${fav.id === this.currentVideoId ? 'active' : ''}`;
            item.innerHTML = `
                <div class="yt-thumb-placeholder">▶</div>
                <div class="yt-video-info">
                    <h4>${fav.title}</h4>
                    <p>${fav.channel}</p>
                </div>
            `;
            item.addEventListener('click', () => {
                this.loadVideo(fav.id);
            });
            listEl.appendChild(item);
        });
    }

    loadVideo(videoId) {
        let cleanId = videoId.trim();
        if (cleanId.includes('youtube.com/watch?v=')) {
            const urlParams = new URLSearchParams(cleanId.split('?')[1]);
            cleanId = urlParams.get('v') || cleanId;
        } else if (cleanId.includes('youtu.be/')) {
            cleanId = cleanId.split('youtu.be/')[1].split('?')[0];
        }

        if (cleanId.length >= 5) {
            this.currentVideoId = cleanId;
            const iframe = document.getElementById('yt-iframe');
            if (iframe) {
                iframe.src = `https://www.youtube-nocookie.com/embed/${this.currentVideoId}?autoplay=1`;
            }
            this.renderPlaylist();
        }
    }

    handleCustomInput() {
        const val = document.getElementById('yt-url-input').value;
        if (val) this.loadVideo(val);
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
