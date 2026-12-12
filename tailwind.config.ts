import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        deepEmerald: "#102C21",
        heritageGreen: "#1E4937",
        antiqueGold: "#C3A269",
        ivoryBrand: "#F7F3EA",
        warmSand: "#E9E0CE",
        inkBrand: "#242820",
        burgundyBrand: "#782F40",
        // Legacy utility names remain mapped so existing storefront and admin
        // surfaces keep their behavior while sharing the new brand palette.
        cream: "#F7F3EA",
        pistachio: {
          DEFAULT: "#E9E0CE",
          soft: "#F1EBDD",
          deep: "#1E4937",
        },
        chocolate: {
          DEFAULT: "#102C21",
          soft: "#1E4937",
          deep: "#242820",
        },
        bronze: {
          DEFAULT: "#1E4937",
          soft: "#C3A269",
          dim: "#102C21",
        },
        champagne: {
          DEFAULT: "#C3A269",
          soft: "#E9E0CE",
          dim: "#1E4937",
        },
        espresso: {
          DEFAULT: "#242820",
          soft: "#1E4937",
          deep: "#102C21",
        },
        paper: "#F7F3EA",

        cashmere: "#E9E0CE",
        burgundy: {
          DEFAULT: "#782F40",
          deep: "#242820",
        },
        ink: {
          DEFAULT: "#F7F3EA",
          900: "#242820",
          800: "#102C21",
          700: "#1E4937",
        },
        surface: {
          DEFAULT: "#F7F3EA",
          raised: "#E9E0CE",
        },
        // Legacy text-ivory is used for dark text on light surfaces.
        ivory: "#102C21",
        muted: {
          DEFAULT: "#1E4937",
          dark: "#1E4937",
        },
        line: "#E9E0CE",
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
        luxe: "0 24px 70px -48px rgba(16, 44, 33, 0.34)",
        soft: "0 18px 46px -36px rgba(16, 44, 33, 0.28)",
      },
    },
  },
  plugins: [],
};

export default config;
