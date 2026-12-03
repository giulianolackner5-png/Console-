/**
 * FICHIER DE CONFIGURATION CENTRALISÉ (AETHER ONE)
 * Modifiez les valeurs ci-dessous pour rebrander instantanément toute la console.
 */
export const CONSOLE_CONFIG = {
    consoleName: "AETHER ONE",
    consoleTagline: "NEXT-GEN WEB CONSOLE",
    studioName: "Atelier Horizon",
    osVersion: "OS v2.0-XSTORE",
    releaseYear: "2026",
    targetStore: "Xstore",
    
    // Résolution interne HD (16:9 fluide et nette)
    screenWidth: 1280,
    screenHeight: 720,

    // Palettes de couleurs modernes (Glassmorphism & Gradients)
    themes: {
        midnight: {
            name: "Midnight Obsidian",
            primary: "#6366f1", // Indigo moderne
            secondary: "#a855f7", // Violet éclatant
            bgDark: "#090d16",
            bgCard: "rgba(30, 41, 59, 0.7)",
            borderCard: "rgba(255, 255, 255, 0.12)",
            text: "#f8fafc",
            textMuted: "#94a3b8"
        },
        cyberNeon: {
            name: "Cyber Emerald",
            primary: "#10b981", // Émeraude
            secondary: "#06b6d4", // Cyan
            bgDark: "#030712",
            bgCard: "rgba(6, 78, 59, 0.45)",
            borderCard: "rgba(16, 185, 129, 0.25)",
            text: "#ecfdf5",
            textMuted: "#6ee7b7"
        },
        pureLight: {
            name: "Pure Minimal",
            primary: "#2563eb", // Bleu franc
            secondary: "#7c3aed",
            bgDark: "#f1f5f9",
            bgCard: "rgba(255, 255, 255, 0.85)",
            borderCard: "rgba(0, 0, 0, 0.08)",
            text: "#0f172a",
            textMuted: "#64748b"
        }
    },
    defaultTheme: "midnight"
};
