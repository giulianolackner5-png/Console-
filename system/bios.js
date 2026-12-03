// 1. Chargement de ton image exacte (à placer en haut de system/bios.js)
const bootLogo = new Image();
bootLogo.src = 'logo.png';

// 2. Fonction d'affichage plein écran (à appeler dans l'animation du boot)
function renderBootScreen(ctx, width, height, opacity = 1) {
  // Fond blanc pur pour se fondre parfaitement avec les bords de ton image
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  if (!bootLogo.complete) return;

  ctx.save();
  ctx.globalAlpha = opacity;
  // Dessine ton image exacte sur tout l'écran de la console
  ctx.drawImage(bootLogo, 0, 0, width, height);
  ctx.restore();
}
