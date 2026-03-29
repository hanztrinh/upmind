/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#0c0e14",
        card: "#161923",
        "card-alt": "#1c2030",
        accent: "#7c6ef0",
        "accent-soft": "#a9a0f8",
        ok: "#34d399",
        bad: "#f87171",
        warn: "#fbbf24",
        dim: "#6b7194",
        brd: "#252940",
        inp: "#111420",
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', "sans-serif"],
      },
    },
  },
  plugins: [],
};
