import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // CLOTHES — Pistachio & Bronze luxury
        cream: "#F5F0E6",
        pistachio: {
          DEFAULT: "#BBC7A3",
          soft: "#DDE3D0",
          deep: "#A7B68C",
        },
        chocolate: {
          DEFAULT: "#76513C",
          soft: "#8E6A52",
          deep: "#5C3D2D",
        },
        bronze: {
          DEFAULT: "#A8794F",
          soft: "#C8A66A",
          dim: "#76513C",
        },
        champagne: {
          DEFAULT: "#C8A66A",
          soft: "#A8794F",
          dim: "#76513C",
        },
        espresso: {
          DEFAULT: "#342820",
          soft: "#4A3A2E",
          deep: "#241B15",
        },
        paper: "#F5F0E6",

        // Legacy aliases kept so every existing surface migrates together.
        cashmere: "#BBC7A3",
        burgundy: {
          DEFAULT: "#76513C",
          deep: "#342820",
        },
        ink: {
          DEFAULT: "#F5F0E6",
          900: "#342820",
          800: "#76513C",
          700: "#5C3D2D",
        },
        surface: {
          DEFAULT: "#F5F0E6",
          raised: "#BBC7A3",
        },
        // Legacy text-ivory means "dark ink on light surfaces".
        ivory: "#342820",
        muted: {
          DEFAULT: "#76513C",
          dark: "#A8794F",
        },
        line: "#DDE3D0",
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      letterSpacing: {
        luxe: "0.24em",
        wideish: "0.12em",
        editorial: "0.4em",
      },
      maxWidth: {
        site: "1440px",
      },
      transitionTimingFunction: {
        silk: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
      keyframes: {
        "fade-up": {
          from: { opacity: "0", transform: "translateY(18px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "slide-up": {
          from: { opacity: "0", transform: "translateY(24px) scale(0.985)" },
          to: { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        "scale-in": {
          from: { opacity: "0", transform: "scale(0.97)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        "reveal-left": {
          from: { opacity: "0", transform: "translateX(-26px)" },
          to: { opacity: "1", transform: "translateX(0)" },
        },
        "image-in": {
          from: { opacity: "0", transform: "scale(1.06)" },
          to: { opacity: "1", transform: "scale(1)" },
        },
        shimmer: {
          "100%": { transform: "translateX(100%)" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.8s cubic-bezier(0.22,1,0.36,1) both",
        "fade-in": "fade-in 0.7s ease both",
        "slide-up": "slide-up 0.5s cubic-bezier(0.22,1,0.36,1) both",
        "scale-in": "scale-in 0.35s cubic-bezier(0.22,1,0.36,1) both",
        "reveal-left": "reveal-left 0.9s cubic-bezier(0.22,1,0.36,1) both",
        "image-in": "image-in 1.5s cubic-bezier(0.22,1,0.36,1) both",
      },
      boxShadow: {
        luxe: "0 24px 70px -48px rgba(52, 40, 32, 0.42)",
        soft: "0 18px 46px -36px rgba(52, 40, 32, 0.38)",
      },
    },
  },
  plugins: [],
};

export default config;
