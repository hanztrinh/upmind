/** @type {import('tailwindcss').Config} */
// Bảng màu theo bộ nhận diện UpMind: xanh navy #2B465C + cam #FF9E00 (lấy từ logo)
module.exports = {
  content: ["./app/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#F6F3EC",          // nền giấy ấm
        card: "#FFFFFF",
        "card-alt": "#FBF9F4",
        accent: "#2B465C",      // navy thương hiệu
        "accent-soft": "#46708F",
        brand: "#FF9E00",       // cam thương hiệu
        ink: "#1E3243",         // màu chữ chính
        ok: "#1F9D63",
        bad: "#D9483B",
        warn: "#B86E00",
        dim: "#75808C",
        brd: "#E6E0D4",
        inp: "#FAF8F3",
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', "sans-serif"],
        brand: ['"Nunito"', '"Be Vietnam Pro"', "sans-serif"],
      },
    },
  },
  plugins: [],
};
