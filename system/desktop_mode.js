// system/desktop_mode.js
import { CONSOLE_CONFIG } from '../config.js';
import { openKernelShell } from './kernel_term.js';

export class DesktopModeApp {
  constructor(os) {
    this.os = os;
    this.zIndexCounter = 1000;
    this.windows = new Map();
    this.clockInterval = null;
    this.init();
  }

  init() {
    if (document.getElementById('at-desktop-env')) return;

    const isCFW = localStorage.getItem('at_jailbroken') === 'true';

    this.root = document.createElement('div');
    this.root.id = 'at-desktop-env';
    this.root.style.cssText = `
      position: fixed; inset: 0; z-index: 9000;
      background: ${isCFW
        ? 'radial-gradient(circle at top right, #06281e, #030712 75%)'
        : 'radial-gradient(circle at top right, #1e1b4b, #090d16 75%)'};
      font-family: system-ui, -apple-system, sans-serif;
      color: #f8fafc; overflow: hidden; user-select: none;
      display: flex; flex-direction: column;
    `;

    this.desktopArea = document.createElement('div');
    this.desktopArea.style.cssText = `
      flex: 1; padding: 24px; display: flex; flex-direction: column;
      flex-wrap: wrap; align-content: flex-start; gap: 18px; position: relative;
    `;

    const icons = [
      { id: 'console_return', icon: '🎮', label: 'Mode Console', special: true },
      { id: 'games', icon: '🕹️', label: 'Mes Jeux' },
      { id: 'youtube', icon: '▶️', label: 'YouTube TV' },
      { id: 'html_runner', icon: '🌐', label: 'Lecteur HTML' },
      { id: 'files', icon: '📁', label: 'Fichiers & Stockage' },
      { id: 'notepad', icon: '📝', label: 'Bloc-notes' },
      { id: 'terminal', icon: '💻', label: 'Terminal Système' }
    ];

    icons.forEach(item => {
      const btn = document.createElement('div');
      btn.style.cssText = `
        width: 92px; padding: 10px 6px; border-radius: 12px;
        display: flex; flex-direction: column; align-items: center; gap: 6px;
        cursor: pointer; text-align: center; transition: background 0.15s;
        ${item.special ? 'background: rgba(99, 102, 241, 0.22); border: 1px solid rgba(99, 102, 241, 0.5);' : ''}
      `;
      btn.innerHTML = `
        <div style="font-size: 32px; filter: drop-shadow(0 4px 6px rgba(0,0,0,0.4));">${item.icon}</div>
        <div style="font-size: 12px; font-weight: 500; line-height: 1.2; text-shadow: 0 1px 3px rgba(0,0,0,0.8);">${item.label}</div>
      `;
      btn.onmouseenter = () => { btn.style.background = 'rgba(255, 255, 255, 0.12)'; };
      btn.onmouseleave = () => {
        btn.style.background = item.special ? 'rgba(99, 102, 241, 0.22)' : 'transparent';
      };
      btn.onclick = () => this.handleIconClick(item.id);
      this.desktopArea.appendChild(btn);
    });

    this.taskbar = document.createElement('div');
    this.taskbar.style.cssText = `
      height: 46px; background: rgba(15, 23, 42, 0.85);
      backdrop-filter: blur(14px); border-top: 1px solid rgba(255, 255, 255, 0.1);
      display: flex; align-items: center; padding: 0 14px; gap: 10px; z-index: 9500;
    `;

    const startBtn = document.createElement('button');
    startBtn.innerHTML = `⚡ <b>${CONSOLE_CONFIG.consoleName}</b>`;
    startBtn.style.cssText = `
      background: linear-gradient(135deg, #6366f1, #8b5cf6); color: white;
      border: none; border-radius: 8px; padding: 6px 14px; font-size: 13px;
      cursor: pointer; display: flex; align-items: center; gap: 6px;
    `;
    startBtn.onclick = () => this.toggleStartMenu();

    this.taskList = document.createElement('div');
    this.taskList.style.cssText = `flex: 1; display: flex; align-items: center; gap: 8px; overflow-x: auto;`;

    const rightTray = document.createElement('div');
    rightTray.style.cssText = `display: flex; align-items: center; gap: 14px; font-size: 12px; color: #cbd5e1;`;

    const backQuickBtn = document.createElement('button');
    backQuickBtn.textContent = '🎮 Retour Console';
    backQuickBtn.style.cssText = `
      background: rgba(16, 185, 129, 0.2); color: #34d399;
      border: 1px solid rgba(16, 185, 129, 0.4); border-radius: 6px;
      padding: 4px 10px; font-size: 12px; cursor: pointer; font-weight: 600;
    `;
    backQuickBtn.onclick = () => this.closeDesktop();

    this.clockEl = document.createElement('div');
    this.clockEl.style.fontWeight = '600';

    rightTray.appendChild(backQuickBtn);
    rightTray.appendChild(this.clockEl);

    this.taskbar.appendChild(startBtn);
    this.taskbar.appendChild(this.taskList);
    this.taskbar.appendChild(rightTray);

    this.startMenu = document.createElement('div');
    this.startMenu.style.cssText = `
      position: absolute; bottom: 54px; left: 14px; width: 260px;
      background: rgba(15, 23, 42, 0.95); backdrop-filter: blur(16px);
      border: 1px solid rgba(255, 255, 255, 0.12); border-radius: 14px;
      padding: 14px; display: none; flex-direction: column; gap: 8px;
      box-shadow: 0 20px 40px rgba(0,0,0,0.6); z-index: 9600;
    `;
    this.startMenu.innerHTML = `
      <div style="font-size: 12px; color: #94a3b8; font-weight: bold; padding-bottom: 6px; border-bottom: 1px solid rgba(255,255,255,0.08);">
        ${CONSOLE_CONFIG.consoleName} DESKTOP v${CONSOLE_CONFIG.osVersion} ${isCFW ? '[CFW]' : ''}
      </div>
    `;

    icons.forEach(item => {
      const row = document.createElement('div');
      row.innerHTML = `${item.icon} &nbsp; ${item.label}`;
      row.style.cssText = `padding: 8px 10px; border-radius: 8px; cursor: pointer; font-size: 13px;`;
      row.onmouseenter = () => { row.style.background = 'rgba(255,255,255,0.1)'; };
      row.onmouseleave = () => { row.style.background = 'transparent'; };
      row.onclick = () => {
        this.startMenu.style.display = 'none';
        this.handleIconClick(item.id);
      };
      this.startMenu.appendChild(row);
    });

    this.root.appendChild(this.desktopArea);
    this.root.appendChild(this.startMenu);
    this.root.appendChild(this.taskbar);
    document.body.appendChild(this.root);

    this.updateClock();
    this.clockInterval = setInterval(() => this.updateClock(), 1000);
  }

  updateClock() {
    if (!this.clockEl) return;
    const now = new Date();
    this.clockEl.textContent = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  toggleStartMenu() {
    this.startMenu.style.display = this.startMenu.style.display === 'none' ? 'flex' : 'none';
  }

  handleIconClick(id) {
    if (id === 'console_return') {
      this.closeDesktop();
      return;
    }
    if (id === 'terminal') {
      openKernelShell();
      return;
    }

    if (this.windows.has(id)) {
      this.focusWindow(id);
      return;
    }

    if (id === 'games') {
      this.createWindow('games', '🕹️ Mes Jeux Installés', this.buildGamesContent());
    } else if (id === 'youtube') {
      this.createWindow('youtube', '▶️ YouTube TV', this.buildYouTubeContent());
    } else if (id === 'html_runner') {
      this.createWindow('html_runner', '🌐 Exécuteur de Fichier HTML', this.buildHtmlRunnerContent());
    } else if (id === 'files') {
      this.createWindow('files', '📁 Explorateur de Stockage', this.buildFilesContent());
    } else if (id === 'notepad') {
      this.createWindow('notepad', '📝 Bloc-notes A-T', this.buildNotepadContent());
    }
  }
  createWindow(id, title, contentEl) {
    const win = document.createElement('div');
    const offset = (this.windows.size % 5) * 28;
    win.style.cssText = `
      position: absolute; top: ${50 + offset}px; left: ${130 + offset}px;
      width: min(680px, 88vw); height: min(440px, 75vh);
      background: rgba(15, 23, 42, 0.92); backdrop-filter: blur(16px);
      border: 1px solid rgba(255, 255, 255, 0.15); border-radius: 12px;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.65);
      display: flex; flex-direction: column; overflow: hidden;
      z-index: ${++this.zIndexCounter};
    `;

    const header = document.createElement('div');
    header.style.cssText = `
      height: 36px; background: rgba(30, 41, 59, 0.9);
      padding: 0 12px; display: flex; align-items: center; justify-content: space-between;
      cursor: move; border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    `;
    header.innerHTML = `<span style="font-size: 13px; font-weight: 600;">${title}</span>`;

    const controls = document.createElement('div');
    controls.style.cssText = `display: flex; gap: 8px;`;

    let maximized = false;
    let prevRect = {};

    const maxBtn = document.createElement('button');
    maxBtn.textContent = '⬜';
    maxBtn.style.cssText = `background: none; border: none; color: #94a3b8; cursor: pointer; font-size: 12px;`;
    maxBtn.onclick = () => {
      if (!maximized) {
        prevRect = { top: win.style.top, left: win.style.left, width: win.style.width, height: win.style.height };
        win.style.top = '0px';
        win.style.left = '0px';
        win.style.width = '100vw';
        win.style.height = 'calc(100vh - 46px)';
        win.style.borderRadius = '0px';
      } else {
        Object.assign(win.style, prevRect);
        win.style.borderRadius = '12px';
      }
      maximized = !maximized;
    };

    const closeBtn = document.createElement('button');
    closeBtn.textContent = '✕';
    closeBtn.style.cssText = `background: #ef4444; border: none; color: white; border-radius: 4px; width: 22px; height: 22px; cursor: pointer; font-size: 12px;`;
    closeBtn.onclick = () => {
      win.remove();
      this.windows.delete(id);
      this.renderTaskbar();
    };

    controls.appendChild(maxBtn);
    controls.appendChild(closeBtn);
    header.appendChild(controls);

    let isDragging = false, startX = 0, startY = 0, origX = 0, origY = 0;
    header.onmousedown = (e) => {
      if (maximized || e.target.tagName === 'BUTTON') return;
      isDragging = true;
      this.focusWindow(id);
      startX = e.clientX;
      startY = e.clientY;
      origX = win.offsetLeft;
      origY = win.offsetTop;
    };
    window.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      win.style.left = `${origX + (e.clientX - startX)}px`;
      win.style.top = `${Math.max(0, origY + (e.clientY - startY))}px`;
    });
    window.addEventListener('mouseup', () => { isDragging = false; });

    win.onmousedown = () => this.focusWindow(id);

    const body = document.createElement('div');
    body.style.cssText = `flex: 1; overflow: auto; padding: 16px;`;
    body.appendChild(contentEl);

    win.appendChild(header);
    win.appendChild(body);
    this.desktopArea.appendChild(win);

    this.windows.set(id, { win, title });
    this.renderTaskbar();
  }

  focusWindow(id) {
    const entry = this.windows.get(id);
    if (entry) entry.win.style.zIndex = ++this.zIndexCounter;
  }

  renderTaskbar() {
    this.taskList.innerHTML = '';
    this.windows.forEach((entry, id) => {
      const tab = document.createElement('button');
      tab.textContent = entry.title;
      tab.style.cssText = `background: rgba(255, 255, 255, 0.1); color: #f8fafc; border: 1px solid rgba(255, 255, 255, 0.15); border-radius: 6px; padding: 4px 12px; font-size: 12px; cursor: pointer; white-space: nowrap;`;
      tab.onclick = () => this.focusWindow(id);
      this.taskList.appendChild(tab);
    });
  }

  buildGamesContent() {
    const div = document.createElement('div');
    div.style.cssText = `display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 14px;`;

    this.os.games.forEach((g, index) => {
      const card = document.createElement('div');
      card.style.cssText = `background: rgba(30, 41, 59, 0.8); border: 1px solid ${g.color}; border-radius: 10px; padding: 14px; cursor: pointer;`;
      card.innerHTML = `<div style="font-weight: bold; color: ${g.color}; margin-bottom: 4px;">${g.title}</div><div style="font-size: 11px; color: #94a3b8; margin-bottom: 10px;">${g.genre}</div><button style="background: ${g.color}; color: white; border: none; border-radius: 6px; padding: 5px 10px; font-size: 12px; cursor: pointer;">▶ Jouer</button>`;
      card.onclick = () => {
        this.closeDesktop();
        this.os.selectedIndex = index;
        this.os.activeGame = g.create(this.os.sdk);
        this.os.currentGameId = g.id;
        this.os.gameStartTime = Date.now();
        this.os.mode = 'GAME';
      };
      div.appendChild(card);
    });
    return div;
  }

  buildYouTubeContent() {
    const div = document.createElement('div');
    div.style.cssText = `display: flex; flex-direction: column; height: 100%; gap: 10px;`;
    div.innerHTML = `<div style="display: flex; gap: 8px;"><input id="dt-yt-input" type="text" placeholder="Collez un lien ou ID YouTube (ex: jfKfPfyJRdk)..." style="flex: 1; padding: 8px 12px; border-radius: 8px; border: 1px solid #334155; background: #0f172a; color: white;" /><button id="dt-yt-go" style="background: #ef4444; color: white; border: none; border-radius: 8px; padding: 8px 16px; cursor: pointer; font-weight: bold;">Lire</button></div><iframe id="dt-yt-frame" src="https://youtube-nocookie.com" style="flex: 1; width: 100%; border: none; border-radius: 8px;" allowfullscreen></iframe>`;
    setTimeout(() => {
      const btn = div.querySelector('#dt-yt-go');
      const input = div.querySelector('#dt-yt-input');
      const frame = div.querySelector('#dt-yt-frame');
      btn.onclick = () => {
        const val = input.value.trim();
        if (!val) return;
        const match = val.match(/(?:v=|youtu\.be\/|embed\/)([a-zA-Z0-9_-]{11})/);
        const videoId = match ? match[1] : val;
        frame.src = `https://youtube-nocookie.com{videoId}?autoplay=1`;
      };
    }, 50);
    return div;
  }

  buildHtmlRunnerContent() {
    const div = document.createElement('div');
    div.style.cssText = `display: flex; flex-direction: column; height: 100%; gap: 10px;`;
    div.innerHTML = `<div style="display: flex; align-items: center; gap: 10px;"><input id="dt-html-file" type="file" accept=".html,.htm" style="color: #cbd5e1; font-size: 13px;" /></div><iframe id="dt-html-frame" sandbox="allow-scripts allow-forms allow-pointer-lock" style="flex: 1; width: 100%; background: white; border: none; border-radius: 8px;"></iframe>`;
    setTimeout(() => {
      const fileInput = div.querySelector('#dt-html-file');
      const frame = div.querySelector('#dt-html-frame');
      fileInput.onchange = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => { frame.srcdoc = ev.target.result; };
        reader.readAsText(file);
      };
    }, 50);
    return div;
  }

  buildFilesContent() {
    const div = document.createElement('div');
    const isCFW = localStorage.getItem('at_jailbroken') === 'true';
    const ver = localStorage.getItem('at_installed_version') || CONSOLE_CONFIG.osVersion;
    div.innerHTML = `
      <h3 style="margin-top:0;color:#38bdf8;">Système de Fichiers (${CONSOLE_CONFIG.consoleName})</h3>
      <ul style="line-height:1.8;font-size:14px;">
        <li><b>Version OS :</b> v${ver}</li>
        <li><b>État Bootloader :</b> ${isCFW ? '<span style="color:#4ade80;">DÉVERROUILLÉ (LumaCFW)</span>' : 'VERROUILLÉ'}</li>
        <li><b>Dossier /system :</b> bios.js, os.js, sdk.js, desktop_mode.js, kernel_term.js, recovery.js</li>
        <li><b>Cartouches HTML :</b> ${this.os.customCartridges.length} installée(s)</li>
      </ul>
    `;
    return div;
  }

  buildNotepadContent() {
    const div = document.createElement('div');
    div.style.cssText = `display: flex; flex-direction: column; height: 100%; gap: 8px;`;
    const savedNote = localStorage.getItem('at_desktop_note') || '';
    div.innerHTML = `<textarea id="dt-note-area" placeholder="Écrivez vos notes ici..." style="flex: 1; width: 100%; background: #0f172a; color: #f8fafc; border: 1px solid #334155; border-radius: 8px; padding: 12px; font-family: inherit; font-size: 14px; resize: none;">${savedNote}</textarea>`;
    setTimeout(() => {
      const area = div.querySelector('#dt-note-area');
      area.oninput = () => localStorage.setItem('at_desktop_note', area.value);
    }, 50);
    return div;
  }

  closeDesktop() {
    if (this.clockInterval) clearInterval(this.clockInterval);
    if (this.root) this.root.remove();
    this.os.activeApp = null;
  }
}
