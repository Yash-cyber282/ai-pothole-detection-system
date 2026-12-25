/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: '#04090b',
          900: '#071014',
          850: '#0b161b',
          800: '#0f1f26',
          700: '#162d36',
        },
        cyber: {
          cyan: '#22d3ee',
          teal: '#0d9488',
          glow: '#56d9e8',
        },
        line: '#1a323b',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
