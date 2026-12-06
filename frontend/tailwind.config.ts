// Tailwind v4 — most configuration has moved to CSS (@layer, @theme in globals.css)
// This file is kept minimal to avoid type errors
import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  plugins : [require("tailwind-scrollbar")]
};

export default config;
