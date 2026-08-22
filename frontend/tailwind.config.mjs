/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}"],
  theme: {
    extend: {
      colors: {
        clay: {
          50: "#FAF7F4",
          100: "#F0EBE3",
          200: "#E0D5C8",
          500: "#8B6914",
          700: "#5C4033",
          800: "#3D2B1F",
        },
        terracotta: {
          500: "#C4704B",
          600: "#A85A38",
        },
      },
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "Segoe UI", "sans-serif"],
      },
    },
  },
  plugins: [],
};
