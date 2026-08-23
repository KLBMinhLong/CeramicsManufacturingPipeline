/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}"],
  theme: {
    extend: {
      colors: {
        clay: {
          50: "#FAF7F4", // nền trang sáng ấm
          100: "#F0EBE3", // nền cột Kanban
          200: "#E0D5C8", // viền / đường phân cách
          300: "#C8B9A6",
          400: "#A9947E",
          500: "#8B6914", // accent / link vàng đất
          600: "#6E5020",
          700: "#5C4033", // text heading / nâu gốm
          800: "#3D2B1F", // text body đậm
          900: "#2B1E15",
        },
        terracotta: {
          50: "#FCF5F2",
          100: "#F8EAE4",
          200: "#F1D4C8",
          300: "#E6B5A1",
          400: "#D68E71",
          500: "#C4704B", // primary button / điểm nhấn đất nung
          600: "#A85A38", // hover button
          700: "#8B472A",
          800: "#6E3620",
          900: "#542918",
        },
      },
      fontFamily: {
        sans: [
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "'Segoe UI'",
          "Roboto",
          "'Helvetica Neue'",
          "Arial",
          "sans-serif",
        ],
      },
      boxShadow: {
        subtle: "0 1px 3px 0 rgba(61, 43, 31, 0.06), 0 1px 2px -1px rgba(61, 43, 31, 0.04)",
        card: "0 2px 6px -1px rgba(61, 43, 31, 0.08), 0 2px 4px -2px rgba(61, 43, 31, 0.05)",
        cardHover: "0 8px 20px -3px rgba(196, 112, 75, 0.12), 0 4px 6px -4px rgba(61, 43, 31, 0.06)",
        modal: "0 20px 25px -5px rgba(61, 43, 31, 0.15), 0 8px 10px -6px rgba(61, 43, 31, 0.1)",
      },
      animation: {
        "pulse-subtle": "pulseSubtle 2.5s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "fade-in": "fadeIn 0.25s ease-out forwards",
      },
      keyframes: {
        pulseSubtle: {
          "0%, 100%": { opacity: 1 },
          "50%": { opacity: 0.75 },
        },
        fadeIn: {
          "0%": { opacity: 0, transform: "translateY(4px)" },
          "100%": { opacity: 1, transform: "translateY(0)" },
        },
      },
    },
  },
  plugins: [],
};
