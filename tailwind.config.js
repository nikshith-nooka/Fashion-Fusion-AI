/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './*.tsx', './features/**/*.tsx', './components/**/*.tsx', './contexts/**/*.tsx'],
  darkMode: 'class',
  theme: {
    extend: {
      keyframes: {
        orbit: {
          '0%': { transform: 'rotate(0deg) translateX(35px) rotate(0deg)' },
          '100%': { transform: 'rotate(360deg) translateX(35px) rotate(-360deg)' },
        },
      },
      animation: { orbit: 'orbit 2s linear infinite' },
    },
  },
  plugins: [],
};
