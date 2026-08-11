/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f4eefc",
          100: "#e6d9f7",
          200: "#cbb0ef",
          500: "#6b2fb3",
          600: "#5a2494",
          700: "#3d1372",
          900: "#2a0d52",
        },
      },
      backgroundImage: {
        "brand-hero": "linear-gradient(135deg, #3d1372 0%, #5a2494 55%, #6b2fb3 100%)",
      },
    },
  },
  plugins: [],
};
