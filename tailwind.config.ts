import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: ["class", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        // Dynamic tenant brand accent
        brand: {
          accent: "var(--brand-accent)",
          "accent-soft": "var(--brand-accent-soft)",
          "accent-glow": "var(--brand-accent-glow)",
        },
        // Semantic tokens mapped to active theme (light or dark)
        surface: {
          canvas: "var(--surface-canvas)",
          card: "var(--surface-card)",
          elevated: "var(--surface-elevated)",
          border: "var(--surface-border)",
          muted: "var(--surface-muted)",
        },
        ink: {
          primary: "var(--ink-primary)",
          secondary: "var(--ink-secondary)",
          muted: "var(--ink-muted)",
        },
        // Explicit theme palette references
        guest: {
          bg: "#F8F7F4",
          card: "#FFFFFF",
          border: "#E5E5E0",
          accent: "#F25C2A",
          live: "#22C55E",
        },
        ops: {
          canvas: "#0D0D0F",
          card: "#16161A",
          border: "#26262C",
          accent: "#F25C2A",
          alert: "#EF4444",
          ready: "#22C55E",
        },
        status: {
          live: "#22C55E",
          ready: "#22C55E",
          alert: "#EF4444",
          warning: "#F59E0B",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "-apple-system", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        "card-light": "0 1px 2px rgba(17, 17, 17, 0.04), 0 4px 16px rgba(17, 17, 17, 0.03)",
        "card-dark": "0 4px 24px rgba(0, 0, 0, 0.45)",
        "glow-orange": "0 0 20px rgba(242, 92, 42, 0.35)",
        "glow-alert": "0 0 24px rgba(239, 68, 68, 0.45)",
        "glow-ready": "0 0 20px rgba(34, 197, 94, 0.30)",
      },
      keyframes: {
        "pulse-alert": {
          "0%, 100%": {
            boxShadow: "0 0 0 0 rgba(239, 68, 68, 0.55)",
            borderColor: "#EF4444",
          },
          "50%": {
            boxShadow: "0 0 0 10px rgba(239, 68, 68, 0)",
            borderColor: "#F87171",
          },
        },
        "pulse-live": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.45" },
        },
      },
      animation: {
        "pulse-alert": "pulse-alert 1.6s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "pulse-live": "pulse-live 2s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
