import withMT from "@material-tailwind/react/utils/withMT";
import scrollbarHide from "tailwind-scrollbar-hide"; // 👈 import the plugin

export default withMT({
  content: ["./index.html", "./src/**/*.{vue,js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        // Exact colors sampled from the Franko logo (frankoIcon.png):
        // green #006738 · red #BF1E30
        brand: {
          green: "#006738",
          red: "#BF1E30",
        },
        // Tailwind green/red scales re-derived from the logo colors so every
        // bg-green-*/text-red-* utility matches the brand palette. The exact
        // logo green sits on green-900 (primary) and the exact logo red on
        // red-600 (primary); all other steps keep the original lightness
        // hierarchy, re-hued to the logo.
        green: {
          50: "#E9F8F0",
          100: "#CCF0DF",
          200: "#A8E3C4",
          300: "#5EC98F",
          400: "#26B36B",
          500: "#00A057",
          600: "#00914E",
          700: "#00874B",
          800: "#007A41",
          900: "#006738",
          950: "#004727",
        },
        red: {
          50: "#FEF2F3",
          100: "#FFE1E5",
          200: "#FFC9CF",
          300: "#FEA3AD",
          400: "#FB6E7D",
          500: "#D6263B",
          600: "#BF1E30",
          700: "#A51A28",
          800: "#8F1624",
          900: "#75121E",
          950: "#5C0E18",
        },
      },
      keyframes: {
        marquee: {
          '0%': { transform: 'translateX(0%)' },
          '100%': { transform: 'translateX(-100%)' },
        },
      },
      animation: {
        marquee: 'marquee 40s linear infinite',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'sans-serif'],
      },
    },

  },
  plugins: [
    scrollbarHide, // 👈 use the imported plugin
  ],
});
