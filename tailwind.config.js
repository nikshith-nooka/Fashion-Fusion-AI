/** @type {import('tailwindcss').Config} */
import plugin from 'tailwindcss/plugin';

const v = name => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './*.tsx', './features/**/*.tsx', './components/**/*.tsx', './contexts/**/*.tsx'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        bg: v('bg'), surface: v('surface'), sunk: v('sunk'), tile: v('tile'), line: v('line'),
        ink: v('ink'), 'ink-2': v('ink-2'), 'ink-3': v('ink-3'),
        accent: v('accent'), 'on-accent': v('on-accent'), 'accent-soft': v('accent-soft'), camel: v('camel'),
        selvedge: v('selvedge'), ok: v('ok'), danger: v('danger'), 'danger-soft': v('danger-soft'),
      },
      fontFamily: {
        sans: ['"IBM Plex Sans Variable"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
        display: ['"Bodoni Moda Variable"', 'Didot', 'Georgia', 'serif'],
      },
      fontSize: {
        // A 1.25 scale for interface text from a 16px body; display sizes step up faster for editorial headlines.
        xs: ['0.8125rem', { lineHeight: '1.25rem' }],
        sm: ['0.875rem', { lineHeight: '1.375rem' }],
        base: ['1rem', { lineHeight: '1.65rem' }],
        lg: ['1.125rem', { lineHeight: '1.75rem' }],
        xl: ['1.375rem', { lineHeight: '1.8rem' }],
        '2xl': ['1.75rem', { lineHeight: '2.1rem' }],
        '3xl': ['2.25rem', { lineHeight: '2.5rem' }],
        '4xl': ['3rem', { lineHeight: '3.15rem' }],
        '5xl': ['4rem', { lineHeight: '4.1rem' }],
        '6xl': ['5.25rem', { lineHeight: '5.2rem' }],
      },
      maxWidth: { page: '88rem' },
      borderRadius: { card: '0.5rem', ctl: '0.375rem' }, // Ledger: square-ish, same as every app
      boxShadow: {
        lift: '0 1px 2px rgb(var(--shadow) / 0.06)', // Ledger: flat cards, a hairline of shadow
        pop: '0 2px 4px rgb(var(--shadow) / 0.06), 0 30px 60px -24px rgb(var(--shadow) / 0.35)',
      },
      transitionTimingFunction: { out: 'cubic-bezier(0.23, 1, 0.32, 1)', drawer: 'cubic-bezier(0.32, 0.72, 0, 1)' },
      keyframes: {
        shimmer: { '0%': { backgroundPosition: '-200% 0' }, '100%': { backgroundPosition: '200% 0' } },
      },
      animation: { shimmer: 'shimmer 1.8s linear infinite' },
    },
  },
  plugins: [
    // Touch screens get 44px targets; hover effects only where a real pointer can hover.
    plugin(({ addVariant }) => {
      addVariant('coarse', '@media (pointer: coarse)');
      addVariant('can-hover', '@media (hover: hover) and (pointer: fine)');
    }),
  ],
};
