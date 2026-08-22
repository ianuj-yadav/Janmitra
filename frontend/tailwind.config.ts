import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // theme-dependent semantic tokens (see globals.css)
        background: "var(--color-bg)",
        surface: "var(--color-surface)",
        "surface-alt": "var(--color-surface-alt)",
        border: "var(--color-border)",
        "border-strong": "var(--color-border-strong)",
        foreground: "var(--color-fg)",
        "foreground-muted": "var(--color-fg-muted)",
        input: "var(--color-input)",

        // brand green (PRIMARY)
        primary: {
          DEFAULT: "#7aa95d",
          light: "#beddb0",
          deep: "#395b39",
          dark: "#273f27",
        },
        // accent orange (CTA)
        accent: {
          DEFAULT: "#ec8e39",
          hover: "#e37830",
          pressed: "#cd5f29",
          deep: "#b13f21",
        },
        destructive: {
          DEFAULT: "#a52020",
          hover: "#8e0300",
          deep: "#76150c",
          darkest: "#5a0e07",
        },
        info: {
          light: "#347aea",
          DEFAULT: "#1c47c6",
          navy: "#1e4ba3",
          deep: "#041162",
        },
        // AI / chat
        ai: {
          light: "#b084f7",
          DEFAULT: "#8347ed",
          deep: "#6b31d9",
          darkest: "#582dca",
        },
        pink: {
          light: "#f6cae5",
          soft: "#f1abd6",
          DEFAULT: "#e978c2",
          deep: "#da3473",
        },
        lightblue: {
          light: "#b5cee5",
          soft: "#9eb8d2",
          DEFAULT: "#6d8cbe",
        },
        lime: {
          light: "#c3cda0",
          soft: "#b2c176",
          DEFAULT: "#89994c",
          deep: "#5c642a",
        },
        brown: {
          light: "#c4af93",
          DEFAULT: "#83664b",
          deep: "#5c4134",
          darkest: "#301e14",
        },
        grey: {
          light: "#d4d5d9",
          soft: "#b3b5ba",
          DEFAULT: "#94969b",
          deep: "#6b6e71",
        },
        yellow: {
          light: "#f5e06d",
          soft: "#f0cf47",
          DEFAULT: "#eabe41",
          deep: "#e5b23e",
        },
        // dark ink surfaces
        ink: {
          900: "#161616",
          700: "#232323",
          500: "#2c2c2c",
          300: "#363636",
        },
        // light surfaces
        cream: {
          0: "#f6f6f6",
          100: "#faf9f7",
          200: "#f2f1ef",
        },
      },
      fontFamily: {
        sans: [
          "var(--font-inter)",
          "var(--font-noto-devanagari)",
          "Inter",
          "Noto Sans Devanagari",
          "system-ui",
          "sans-serif",
        ],
      },
      borderRadius: {
        card: "12px",
      },
      boxShadow: {
        card: "0 1px 3px rgb(22 22 22 / 0.08), 0 4px 12px rgb(22 22 22 / 0.06)",
        pop: "0 8px 24px rgb(22 22 22 / 0.14)",
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "fade-in": "fade-in 0.4s cubic-bezier(0.25, 1, 0.5, 1) both",
      },
    },
  },
  plugins: [],
};

export default config;
