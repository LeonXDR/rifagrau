import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: { extend: { colors: { ink: "#080D18", navy: "#101B30", orange: "#FF7628", gold: "#F7BD4A" } } },
  plugins: []
};
export default config;