// system/recovery.js
export function openRecoveryMenu() {
  if (document.getElementById('at-recovery-menu')) return;

  const options = [
    'reboot system now (redémarrer)',
    'apply update from local storage / SD (appliquer un paquet JSON)',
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
      A-T System Recovery &lt;3e&gt; (v3.2)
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
      log('Sélectionnez un fichier paquet local (.json)...', '#33b5e5');
      fileInput.click();
    } else if (idx === 2) {
      log('Suppression complète des données utilisateur, thèmes et CFW...', '#ff4444');
      localStorage.removeItem('at_jailbroken');
      localStorage.removeItem('at_cfw_data');
      localStorage.removeItem('at_luma_config');
      localStorage.removeItem('at_custom_themes');
      localStorage.removeItem('at_installed_version');
      setTimeout(() => {
        log('Réinitialisation d\'usine terminée. Redémarrage...', '#00ff66');
        setTimeout(() => window.location.reload(), 900);
      }, 800);
    } else if (idx === 3) {
      log('Extinction de la console...', '#ff4444');
      setTimeout(() => { overlay.innerHTML = ''; }, 600);
    }
  };

  fileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      log(`Analyse du paquet : ${file.name}...`, '#ffbb33');
      setTimeout(() => {
        let data;
        try {
          data = JSON.parse(ev.target.result);
        } catch (err) {
          log('E: footer is wrong / JSON Syntax Error (Code 0x01)', '#ff4444');
          log('Installation annulée : le fichier est mal codé.', '#ff4444');
          return;
        }

        // Vérification stricte de la carte mère et de la signature
        if (data.target_system !== 'A-T OS' || !data.signature || data.signature === 'INVALID_0000') {
          log('E: Signature verification failed - Paquet incompatible (Code 0x02)', '#ff4444');
          log('Installation annulée : signature invalide pour A-T OS.', '#ff4444');
          return;
        }

        // Exécution selon le type de paquet valide
        if (data.package_type === 'CFW_UNLOCK' && data.exploit === 'AT_ROOT_BYPASS') {
          log('Signature contournée : Payload LumaCFW accepté !', '#00ff66');
          log(`Installation de ${data.payload?.install_cfw || 'A-T LumaCFW v3.2'}...`, '#00ccff');
          localStorage.setItem('at_jailbroken', 'true');
          localStorage.setItem('at_cfw_data', JSON.stringify(data.payload || {}));
          setTimeout(() => {
            log('Jailbreak réussi ! Redémarrage...', '#00ff66');
            setTimeout(() => window.location.reload(), 1200);
          }, 900);

        } else if (data.package_type === 'OFFICIAL_UPDATE' && data.version) {
          log(`Mise à jour officielle v${data.version} vérifiée.`, '#00ff66');
          log(`Notes : ${data.notes || 'Correctifs système'}`, '#cccccc');
          localStorage.setItem('at_installed_version', data.version);
          setTimeout(() => {
            log('Mise à jour installée ! Redémarrage...', '#00ff66');
            setTimeout(() => window.location.reload(), 1200);
          }, 900);

        } else if (data.package_type === 'THEME_PACK' && data.themes) {
          log('Pack de thèmes néon vérifié !', '#00ff66');
          const existing = JSON.parse(localStorage.getItem('at_custom_themes') || '{}');
          localStorage.setItem('at_custom_themes', JSON.stringify({ ...existing, ...data.themes }));
          setTimeout(() => {
            log('Thèmes installés dans Paramètres ! Redémarrage...', '#00ff66');
            setTimeout(() => window.location.reload(), 1200);
          }, 900);

        } else {
          log('E: Type de paquet non reconnu (Code 0x03). Installation annulée.', '#ff4444');
        }
      }, 800);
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
