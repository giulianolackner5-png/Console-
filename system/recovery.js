// system/recovery.js
export function openRecoveryMenu() {
  if (document.getElementById('at-recovery-menu')) return;

  const options = [
    'reboot system now (redémarrer)',
    'apply update from local storage / SD (appliquer une mise à jour)',
    'wipe data / factory reset (réinitialisation d\'usine)',
    'power off (éteindre)'
  ];
  let selectedIndex = 0;

  const overlay = document.createElement('div');
  overlay.id = 'at-recovery-menu';
  overlay.style.cssText = `
    position: fixed; inset: 0; z-index: 99999;
    background: #000000; color: #33b5e5;
    font-family: 'Courier New', monospace; font-size: 16px;
    padding: 25px; display: flex; flex-direction: column;
    user-select: none;
  `;

  overlay.innerHTML = `
    <div style="color: #ffbb33; font-weight: bold; margin-bottom: 5px;">
      A-T System Recovery &lt;3e&gt;
    </div>
    <div style="color: #888; font-size: 13px; margin-bottom: 20px;">
      Utilisez HAUT/BAS + ENTRÉE ou touchez une option pour valider.
    </div>
    <div id="recovery-list" style="display: flex; flex-direction: column; gap: 6px;"></div>
    <div id="recovery-log" style="margin-top: auto; border-top: 1px solid #333; padding-top: 15px; color: #cccccc; font-size: 14px; white-space: pre-wrap;"></div>
    <input type="file" id="recovery-file-input" accept=".json,.atup" style="display: none;" />
  `;

  document.body.appendChild(overlay);

  const listEl = overlay.querySelector('#recovery-list');
  const logEl = overlay.querySelector('#recovery-log');
  const fileInput = overlay.querySelector('#recovery-file-input');

  const log = (msg, color = '#cccccc') => {
    logEl.innerHTML += `<div style="color:${color}">${msg}</div>`;
  };

  const renderList = () => {
    listEl.innerHTML = '';
    options.forEach((opt, idx) => {
      const item = document.createElement('div');
      const active = idx === selectedIndex;
      item.textContent = `${active ? '> ' : '  '}${opt}`;
      item.style.cssText = `
        padding: 8px 12px; cursor: pointer;
        background: ${active ? '#005577' : 'transparent'};
        color: ${active ? '#ffffff' : '#33b5e5'};
        font-weight: ${active ? 'bold' : 'normal'};
      `;
      item.onclick = () => {
        selectedIndex = idx;
        renderList();
        executeOption(idx);
      };
      listEl.appendChild(item);
    });
  };

  const executeOption = (idx) => {
    logEl.innerHTML = '';
    if (idx === 0) {
      log('Redémarrage du système en cours...', '#ffbb33');
      setTimeout(() => window.location.reload(), 700);
    } else if (idx === 1) {
      log('Sélectionnez le fichier de mise à jour (.json / .atup)...', '#33b5e5');
      fileInput.click();
    } else if (idx === 2) {
      log('Suppression des données utilisateur et du CFW...', '#ff4444');
      localStorage.removeItem('at_jailbroken');
      localStorage.removeItem('at_cfw_data');
      setTimeout(() => {
        log('Réinitialisation terminée. Redémarrage...', '#00ff66');
        setTimeout(() => window.location.reload(), 900);
      }, 800);
    } else if (idx === 3) {
      log('Extinction de la console...', '#ff4444');
      setTimeout(() => {
        overlay.innerHTML = '';
      }, 600);
    }
  };

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      log(`Vérification du paquet : ${file.name}...`, '#ffbb33');
      setTimeout(() => {
        try {
          const data = JSON.parse(ev.target.result);
          if (data.exploit === 'AT_ROOT_BYPASS') {
            log('Vérification de signature : CONTOURNÉE (Payload accepté !)', '#00ff66');
            log(`Installation de ${data.payload?.install_cfw || 'A-T CFW'}...`, '#00ccff');
            localStorage.setItem('at_jailbroken', 'true');
            localStorage.setItem('at_cfw_data', JSON.stringify(data.payload || {}));
            setTimeout(() => {
              log('Custom Firmware installé avec succès ! Redémarrage...', '#00ff66');
              setTimeout(() => window.location.reload(), 1200);
            }, 1000);
          } else {
            log('E: Échec de la vérification de signature. Installation annulée.', '#ff4444');
          }
        } catch (err) {
          log('E: Fichier de mise à jour corrompu.', '#ff4444');
        }
      }, 900);
    };
    reader.readAsText(file);
  });

  const keyHandler = (e) => {
    if (!document.getElementById('at-recovery-menu')) {
      window.removeEventListener('keydown', keyHandler);
      return;
    }
    if (e.key === 'ArrowUp') {
      selectedIndex = (selectedIndex - 1 + options.length) % options.length;
      renderList();
    } else if (e.key === 'ArrowDown') {
      selectedIndex = (selectedIndex + 1) % options.length;
      renderList();
    } else if (e.key === 'Enter') {
      executeOption(selectedIndex);
    }
  };

  window.addEventListener('keydown', keyHandler);
  renderList();
}
