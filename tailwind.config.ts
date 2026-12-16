import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        sidebar: "#151B18",
        "sidebar-card": "#1E2722",
        lime: {
          accent: "#C3E956",
          soft: "#EEF9D4",
          bright: "#D5F472",
        },
        mint: {
          canvas: "#E3EFEA",
          bg: "#F6FBF9",
          pill: "#E6F7EE",
          border: "#E1ECE7",
        },
        forest: {
          DEFAULT: "#1F4B2C",
          olive: "#4D7111",
          dark: "#132A1C",
        },
      },
      borderRadius: {
        shell: "28px",
        bento: "20px",
      },
      boxShadow: {
        bento: "0 4px 20px -2px rgba(21, 27, 24, 0.04)",
        float: "0 10px 25px -5px rgba(21, 27, 24, 0.25)",
      },
    },
  },
  plugins: [],
};

export default config;
