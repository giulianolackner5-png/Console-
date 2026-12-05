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
          return;
        }

        if (data.target_system !== 'A-T OS' || !data.signature || data.signature === 'INVALID_0000') {
          log('E: Signature verification failed - Paquet incompatible (Code 0x02)', '#ff4444');
          return;
        }

        // 1. Paquet Omni-Installer (Photos, Programmes, APK, etc.)
        if (data.package_type === 'OMNI_INSTALLER_PACK') {
          log('Signature vérifiée : Installation du module OMNI-INSTALLER...', '#00ff66');
          localStorage.setItem('at_jailbroken', 'true');
          localStorage.setItem('at_omni_enabled', 'true');
          
          // Ajoute la carte Omni-Installer directement dans les cartouches de l'accueil
          const existingCarts = JSON.parse(localStorage.getItem('at_html_cartridges') || '[]');
          const omniCard = {
            id: 'omni_loader_app',
            title: '📦 OMNI-LOADER',
            color: '#0ea5e9',
            desc: 'Importer Photos, Vidéos, Programmes HTML ou Paquets APK.',
            isOmniLauncher: true
          };
          if (!existingCarts.some(c => c.id === 'omni_loader_app')) {
            existingCarts.unshift(omniCard);
            localStorage.setItem('at_html_cartridges', JSON.stringify(existingCarts));
          }

          setTimeout(() => {
            log('OMNI-LOADER installé sur l\'écran d\'accueil ! Redémarrage...', '#00ff66');
            setTimeout(() => window.location.reload(), 1200);
          }, 900);

        // 2. Paquet Jailbreak LumaCFW
        } else if (data.package_type === 'CFW_UNLOCK' && data.exploit === 'AT_ROOT_BYPASS') {
          log('Signature contournée : Payload LumaCFW accepté !', '#00ff66');
          localStorage.setItem('at_jailbroken', 'true');
          localStorage.setItem('at_cfw_data', JSON.stringify(data.payload || {}));
          setTimeout(() => {
            log('Jailbreak réussi ! Redémarrage...', '#00ff66');
            setTimeout(() => window.location.reload(), 1200);
          }, 900);

        // 3. Mise à jour officielle
        } else if (data.package_type === 'OFFICIAL_UPDATE' && data.version) {
          log(`Mise à jour officielle v${data.version} vérifiée.`, '#00ff66');
          localStorage.setItem('at_installed_version', data.version);
          setTimeout(() => {
            log('Mise à jour installée ! Redémarrage...', '#00ff66');
            setTimeout(() => window.location.reload(), 1200);
          }, 900);

        // 4. Pack de thèmes
        } else if (data.package_type === 'THEME_PACK' && data.themes) {
          log('Pack de thèmes néon vérifié !', '#00ff66');
          const existing = JSON.parse(localStorage.getItem('at_custom_themes') || '{}');
          localStorage.setItem('at_custom_themes', JSON.stringify({ ...existing, ...data.themes }));
          setTimeout(() => {
            log('Thèmes installés ! Redémarrage...', '#00ff66');
            setTimeout(() => window.location.reload(), 1200);
          }, 900);

        } else {
          log('E: Type de paquet non reconnu (Code 0x03).', '#ff4444');
        }
      }, 800);
    };
    reader.readAsText(file);
  });
