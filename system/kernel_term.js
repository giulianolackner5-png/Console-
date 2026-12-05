// system/kernel_term.js
import { openRecoveryMenu } from './recovery.js';

let initialized = false;
let tapCount = 0;
let tapTimer = null;

export function initKernelTerminal() {
  if (initialized) return;
  initialized = true;

  // 1. Clavier : Alt + T ou Ctrl + T
  window.addEventListener('keydown', (e) => {
    if ((e.altKey || e.ctrlKey) && e.key.toLowerCase() === 't') {
      e.preventDefault();
      openKernelShell();
    }
  });

  // 2. Mobile : Triple-tap rapide dans le coin supérieur droit
  window.addEventListener('touchstart', (e) => {
    const touch = e.touches[0];
    if (touch.clientX > window.innerWidth - 80 && touch.clientY < 80) {
      tapCount++;
      clearTimeout(tapTimer);
      tapTimer = setTimeout(() => { tapCount = 0; }, 600);
      if (tapCount >= 3) {
        tapCount = 0;
        openKernelShell();
      }
    }
  });
}

export function openKernelShell() {
  if (document.getElementById('at-kernel-shell')) return;

  const isJailbroken = localStorage.getItem('at_jailbroken') === 'true';

  const shell = document.createElement('div');
  shell.id = 'at-kernel-shell';
  shell.style.cssText = `
    position: fixed; inset: 0; z-index: 99999;
    background: #050505; color: #00ff66;
    font-family: 'Courier New', monospace; font-size: 15px;
    padding: 20px; display: flex; flex-direction: column;
    overflow-y: auto; box-sizing: border-box;
  `;

  shell.innerHTML = `
    <div id="kernel-output" style="flex: 1; white-space: pre-wrap; line-height: 1.5;">
A-T KERNEL SHELL v1.0 [MODE SÉCURISÉ]
Tapez 'help' pour afficher les commandes système de base.
--------------------------------------------------
    </div>
    <div style="display: flex; align-items: center; margin-top: 10px;">
      <span style="color: #00ccff; margin-right: 8px;">root@at-kernel:~#</span>
      <input id="kernel-input" type="text" autocomplete="off" spellcheck="false"
        style="flex: 1; background: transparent; border: none; outline: none;
        color: #ffffff; font-family: inherit; font-size: inherit;" />
    </div>
  `;

  document.body.appendChild(shell);

  const output = shell.querySelector('#kernel-output');
  const input = shell.querySelector('#kernel-input');
  input.focus();

  shell.addEventListener('click', () => input.focus());

  const print = (text, color = '#00ff66') => {
    const line = document.createElement('div');
    line.style.color = color;
    line.textContent = text;
    output.appendChild(line);
    shell.scrollTop = shell.scrollHeight;
  };

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const cmd = input.value.trim().toLowerCase();
      input.value = '';
      print(`root@at-kernel:~# ${cmd}`, '#ffffff');

      if (!cmd) return;

      switch (cmd) {
        case 'help':
          print('Commandes disponibles :\n  status    - Afficher l\'état de verrouillage du système\n  restart   - Redémarrer la console normalement\n  shutdown  - Éteindre la console\n  clear     - Effacer l\'écran du terminal');
          break;
        case 'status':
          print(`ÉTAT DU BOOTLOADER : ${isJailbroken ? 'DÉVERROUILLÉ (CFW ACTIF)' : 'VERROUILLÉ'}`, isJailbroken ? '#ffaa00' : '#00ccff');
          print('SÉCURITÉ NOYAU     : ACTIVE');
          break;
        case 'clear':
          output.innerHTML = '';
          break;
        case 'restart':
          print('Redémarrage du système...', '#ffaa00');
          setTimeout(() => window.location.reload(), 600);
          break;
        case 'shutdown':
          print('Arrêt du système.', '#ff4444');
          setTimeout(() => {
            shell.innerHTML = '<div style="margin:auto;color:#333;">AUCUN SIGNAL</div>';
          }, 800);
          break;
        case 'recoveryall':
          print('CONTOURNEMENT DU VERROU NOYAU...', '#ffaa00');
          print('DÉMARRAGE EN MODE A-T RECOVERY...', '#00ccff');
          setTimeout(() => {
            shell.remove();
            openRecoveryMenu();
          }, 1000);
          break;
        default:
          print(`ACCÈS REFUSÉ : Commande inconnue ou niveau de sécurité 0 requis.`, '#ff4444');
      }
    }
  });
}
