// system/luma_menu.js
export function getLumaConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem('at_luma_config'));
    if (saved) return saved;
  } catch (e) {}
  return {
    customIntro: true,
    overclock: false,
    cheatEngine: true,
    antiBanShield: true,
    blockUpdates: false,
    customName: ''
  };
}

export function saveLumaConfig(cfg) {
  localStorage.setItem('at_luma_config', JSON.stringify(cfg));
}

export function openLumaMenu(onExitCallback) {
  if (document.getElementById('at-luma-menu')) return;

  const cfg = getLumaConfig();
  const items = [
    { key: 'customIntro', label: 'Enable Custom Boot Intro (Luma Engine)' },
    { key: 'overclock', label: 'Overclock CPU (x2 Game Speed)' },
    { key: 'cheatEngine', label: 'Enable In-Game Cheat Engine' },
    { key: 'antiBanShield', label: 'Stealth Mode & Anti-Ban Shield (DNS.mitm)' },
    { key: 'blockUpdates', label: 'Block Official Telemetry & Auto-Updates' },
    { key: 'customName', label: 'Custom Console Name (Renommer la console)', isText: true },
    { key: 'save', label: 'SAVE AND EXIT', isAction: true }
  ];

  let selected = 0;

  const overlay = document.createElement('div');
  overlay.id = 'at-luma-menu';
  overlay.style.cssText = `
    position: fixed; inset: 0; z-index: 99999;
    background: #000000; color: #ffffff;
    font-family: 'Courier New', monospace; font-size: 16px;
    padding: 30px; display: flex; flex-direction: column;
    user-select: none;
  `;

  overlay.innerHTML = `
    <div style="color: #ffbb33; font-size: 20px; font-weight: bold; margin-bottom: 6px;">
      A-T LumaCFW v3.2 Configuration
    </div>
    <div style="color: #888888; font-size: 13px; margin-bottom: 24px;">
      Flèches HAUT/BAS pour naviguer, ENTRÉE pour cocher/modifier, START/ÉCHAP pour sauvegarder.
    </div>
    <div id="luma-list" style="display: flex; flex-direction: column; gap: 10px;"></div>
    <div id="luma-info" style="margin-top: auto; border-top: 1px solid #333; padding-top: 15px; color: #00ccff; font-size: 14px;"></div>
  `;

  document.body.appendChild(overlay);
  const listEl = overlay.querySelector('#luma-list');
  const infoEl = overlay.querySelector('#luma-info');

  const descriptions = {
    customIntro: 'Remplace le démarrage classique par l\'animation verte A-T CFW.',
    overclock: 'Double la fréquence de mise à jour des jeux (Vitesse x2).',
    cheatEngine: 'Active les bonus et l\'invincibilité dans le menu secret.',
    antiBanShield: 'Masque l\'ID matériel (Console ID: HIDDEN) et bloque les rapports de ban.',
    blockUpdates: 'Bloque les mises à jour officielles pour conserver les failles système.',
    customName: 'Permet de changer le nom affiché partout sur la console.',
    save: 'Enregistre la configuration Luma et démarre le système.'
  };

  const render = () => {
    listEl.innerHTML = '';
    items.forEach((item, idx) => {
      const row = document.createElement('div');
      const active = idx === selected;
      let prefix = '';

      if (item.isAction) {
        prefix = '▶ ';
      } else if (item.isText) {
        prefix = `[${cfg.customName ? cfg.customName : 'DÉFAUT'}] `;
      } else {
        prefix = cfg[item.key] ? '[x] ' : '[ ] ';
      }

      row.textContent = `${active ? '> ' : '  '}${prefix}${item.label}`;
      row.style.cssText = `
        padding: 8px 12px; cursor: pointer;
        background: ${active ? '#1e293b' : 'transparent'};
        color: ${active ? '#00ff66' : (item.isAction ? '#ffbb33' : '#e2e8f0')};
        font-weight: ${active ? 'bold' : 'normal'};
      `;

      row.onclick = () => {
        selected = idx;
        toggleItem(item);
      };
      listEl.appendChild(row);
    });

    infoEl.textContent = `INFO : ${descriptions[items[selected].key]}`;
  };

  const toggleItem = (item) => {
    if (item.isAction) {
      saveLumaConfig(cfg);
      window.removeEventListener('keydown', keyHandler);
      overlay.remove();
      if (onExitCallback) onExitCallback();
      return;
    }
    if (item.isText) {
      const newName = prompt('Nouveau nom de la console (laisser vide pour A-T) :', cfg.customName || '');
      if (newName !== null) {
        cfg.customName = newName.trim();
      }
    } else {
      cfg[item.key] = !cfg[item.key];
    }
    render();
  };

  const keyHandler = (e) => {
    if (e.key === 'ArrowUp') {
      selected = (selected - 1 + items.length) % items.length;
      render();
    } else if (e.key === 'ArrowDown') {
      selected = (selected + 1) % items.length;
      render();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggleItem(items[selected]);
    } else if (e.key === 'Escape') {
      saveLumaConfig(cfg);
      window.removeEventListener('keydown', keyHandler);
      overlay.remove();
      if (onExitCallback) onExitCallback();
    }
  };

  window.addEventListener('keydown', keyHandler);
  render();
}
