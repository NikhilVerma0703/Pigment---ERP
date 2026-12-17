import type { Config } from "tailwindcss";

// Same palette as Pacific ERP so the Pigment department's screens read as
// part of the same family of tools.
const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#0f4c5c",
          dark: "#0a3540",
          light: "#5f8c97",
          50: "#eef5f7",
          100: "#d7e8ec",
          200: "#b0d1d9",
          300: "#7fb3bf",
          400: "#4b8fa0",
          500: "#1f6d80",
          600: "#0f4c5c",
          700: "#0d4150",
          800: "#0a3540",
          900: "#07262e",
        },
        pacific: {
          dark: "#112732",
          mid: "#9AA8B6",
          light: "#DAE1E8",
        },
      },
      borderRadius: {
        card: "0.875rem",
      },
      // Soft, layered shadows: a card sits just above the page, a raised
      // element (a KPI card on hover, the primary button) lifts with a teal tint.
      boxShadow: {
        card: "0 1px 2px 0 rgb(16 24 40 / 0.04), 0 1px 3px 0 rgb(16 24 40 / 0.06)",
        raised: "0 14px 32px -14px rgb(15 76 92 / 0.32), 0 2px 6px -2px rgb(16 24 40 / 0.08)",
        brand: "0 6px 16px -6px rgb(15 76 92 / 0.55)",
      },
    },
  },
  plugins: [],
};

export default config;
