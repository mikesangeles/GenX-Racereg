import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      colors: {
        abyss: "#04151E",
        petroleum: {
          950: "#04151E",
          900: "#071E2B",
          800: "#0C2D3F",
          700: "#144158",
          600: "#1E5874"
        },
        track: {
          300: "#7CEEF2",
          400: "#4AE3E8",
          500: "#14B8C4",
          600: "#0891B2",
          700: "#0E7490"
        },
        paper: {
          50: "#F5F8FA",
          100: "#EAF0F4",
          200: "#D5E2EA"
        },
        gcash: {
          DEFAULT: "#007DFE",
          dark: "#005BC5",
          soft: "#EFF6FF"
        }
      },
      fontFamily: {
        display: ["var(--font-display)", "sans-serif"],
        sans: ["var(--font-sans)", "system-ui", "-apple-system", "sans-serif"]
      }
    }
  },
  plugins: []
};

export default config;
