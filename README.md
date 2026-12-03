# AETHER ONE — Guide Complet

## 1. Architecture du Projet
- `index.html` & `style.css` : Conteneur responsive HD (1280x720) avec contrôles tactiles Glassmorphism.
- `config.js` : **Fichier centralisé**. Modifiez le nom de la console ou du studio ici pour mettre à jour tout le système instantanément.
- `system/` : Contient le BIOS, l'OS (Dashboard, Paramètres, Thèmes) et le SDK unifié.
- `games/` : Jeux natifs modernes (`neon_pulse.js`, `orbit_dash.js`).
- `legal/` : Licence et accords de distribution.

## 2. Comment changer le nom de la console ?
Ouvrez `config.js` et modifiez la ligne `consoleName: "AETHER ONE"`. Le BIOS, l'OS, les titres HTML et l'écran d'allumage s'actualiseront automatiquement.

## 3. Comment tester sur Chromebook ?
1. Ouvrez Chrome sur votre Chromebook.
2. Glissez-déposez le dossier du projet ou ouvrez-le via un serveur local (ex: extension VS Code *Live Server*).
3. Testez au clavier, à la souris, au tactile ou connectez une manette Bluetooth (Xbox/PS).

## 4. Comment publier sur Xstore ?
1. Assurez-vous que `manifest.json`, `sw.js` et les icônes (`icon-192.png`, `icon-512.png`) sont présents à la racine.
2. Signez l'accord de distribution avec votre ami propriétaire de Xstore (`legal/ACCORD_DISTRIBUTION_XSTORE.md`).
3. Téléchargez l'application sur Xstore en tant que PWA autonome.

## 5. Comment ajouter un nouveau jeu ?
1. Créez un fichier dans `games/mon_jeu.js` basé sur la structure des jeux existants.
2. Importez-le et ajoutez-le au tableau `games` dans `system/os.js`.
