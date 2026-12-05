/**
 * SYSTÈME BIOS & DÉMARRAGE (A-T v2.2)
 * Initialise le matériel virtuel, le SDK, le terminal noyau et gère
 * la séquence de démarrage (Boot Sequence) avec support du mode Custom Firmware.
 */
import { CONSOLE_CONFIG } from '../config.js';
import { ConsoleSDK } from './sdk.js';
import { ConsoleOS } from './os.js';
import { initKernelTerminal } from './kernel_term.js';

window.addEventListener('DOMContentLoaded', async () => {
    // 1. Initialisation de l'élément Canvas principal
    const canvas = document.getElementById('console-screen');
    if (!canvas) {
        console.error("Canvas de console introuvable !");
        return;
    }

    // 2. Initialisation du SDK d'affichage et d'entrées
    const sdk = new ConsoleSDK(canvas);

    // 3. Appel du terminal noyau optionnel (kernel_term.js)
    try {
        if (typeof initKernelTerminal === 'function') {
            initKernelTerminal(sdk);
        }
    } catch (e) {
        console.warn("Terminal noyau non initialisé :", e);
    }

    // 4. Vérification du mode Custom Firmware (Jailbreak)
    const isJailbroken = localStorage.getItem('at_jailbroken') === 'true';
    const bgBootColor = isJailbroken ? '#050a08' : '#030712';
    const consoleTitleColor = isJailbroken ? '#00ff66' : '#ffffff';
    const subtitleText = isJailbroken 
        ? "CUSTOM FIRMWARE UNLOCKED // ROOT ACCESS" 
        : CONSOLE_CONFIG.consoleTagline;

    // 5. Chargement de l'image du logo de démarrage
    const logoImg = new Image();
    let logoLoaded = false;
    logoImg.onload = () => { logoLoaded = true; };
    logoImg.src = './logo.png';

    // 6. Gestionnaire de démarrage interactif (Écran Power ON / Splash Screen)
    const powerOverlay = document.getElementById('power-overlay');
    const powerBtn = document.getElementById('btn-power-on');

    let bootFinished = false;

    const startSystem = () => {
        if (bootFinished) return;
        bootFinished = true;

        sdk.initAudio();
        sdk.playTone(523.25, 0.15, 'sine'); // Do5
        setTimeout(() => sdk.playTone(659.25, 0.15, 'sine'), 120); // Mi5
        setTimeout(() => sdk.playTone(783.99, 0.30, 'sine'), 240); // Sol5

        if (powerOverlay) {
            powerOverlay.classList.add('hidden');
            setTimeout(() => powerOverlay.remove(), 500);
        }

        // 7. Initialisation et lancement de l'OS principal
        const os = new ConsoleOS(sdk);

        // 8. Boucle principale du jeu / système à 60 FPS
        let lastTime = performance.now();
        const mainLoop = (currentTime) => {
            const dt = (currentTime - lastTime) / 1000;
            lastTime = currentTime;

            sdk.updateInputs();
            os.update(dt);
            os.draw();

            requestAnimationFrame(mainLoop);
        };

        requestAnimationFrame(mainLoop);
    };

    if (powerBtn) {
        powerBtn.addEventListener('click', startSystem);
    }

    // Affichage de l'animation de démarrage du BIOS en attendant l'allumage
    let bootAnimTimer = 0;
    const biosSplashLoop = () => {
        if (bootFinished) return;

        bootAnimTimer += 0.03;
        sdk.clear(bgBootColor);

        const cx = sdk.width / 2;
        const cy = sdk.height / 2;

        // Affichage du Logo centré et proportionné
        if (logoLoaded) {
            const size = 110;
            const floatOffset = Math.sin(bootAnimTimer * 2) * 8;
            sdk.ctx.drawImage(logoImg, cx - size / 2, cy - size / 2 - 30 + floatOffset, size, size);
        }

        // Titre de la console et sous-titre dynamique (CFW ou Standard)
        sdk.text(CONSOLE_CONFIG.consoleName, cx, cy + 60, {
            color: consoleTitleColor,
            size: 32,
            align: 'center',
            bold: true
        });

        sdk.text(subtitleText, cx, cy + 105, {
            color: isJailbroken ? '#00cc55' : '#64748b',
            size: 14,
            align: 'center',
            bold: isJailbroken
        });

        requestAnimationFrame(biosSplashLoop);
    };

    requestAnimationFrame(biosSplashLoop);
});
