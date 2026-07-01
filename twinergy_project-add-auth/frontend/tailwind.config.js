// tailwind.config.js
/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Twinergy brand colors
        navy: {
          DEFAULT: '#0B1020',   // page background
          card:    '#0D1428',   // card background
          border:  '#1a2444',   // borders
          hover:   '#2a3a64',   // hover states
        },
        electric: {
          DEFAULT: '#0066FF',   // primary blue
          dim:     '#0066FF18', // active nav background
          muted:   '#4d9fff',   // blue text on dark
        },
        energy: {
          DEFAULT: '#38B000',   // green
          dim:     '#38B00022', // green background
          muted:   '#4a9a00',   // green text
        },
        // Text colors
        text: {
          primary:   '#c8d8f0',  // main text on dark
          secondary: '#7a9ac0',  // secondary text
          muted:     '#4a6a9a',  // muted text
          dim:       '#2a3a64',  // very muted
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
    },
  },
  plugins: [],
}