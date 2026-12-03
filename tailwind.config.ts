import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: { extend: {
    fontFamily: { display: ["Arial Black", "Impact", "sans-serif"] },
    colors: { ink: "#111111", lime: "#d5ff00", pink: "#ff4f9a", violet: "#7b2cff" }
  }},
  plugins: []
};
export default config;
