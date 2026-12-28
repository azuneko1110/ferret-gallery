/** @type {import('tailwindcss').Config} */

// Theme-aware colors are CSS variables (RGB channels) defined in src/app.css.
// In dark mode the neutral scale is inverted, so `bg-gray-50` / `text-gray-900`
// keep their meaning ("page background" / "primary text") in both themes.
const themed = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const scale = (prefix, steps) =>
  Object.fromEntries(steps.map((s) => [s, themed(`${prefix}-${s}`)]));

export default {
  content: ['./src/**/*.{html,js,svelte,ts}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        white: themed('surface'),
        gray: scale('gray', [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]),
        red: scale('red', [50, 200, 500, 600, 700]),
        // Brand accent, taken from the logo. Use sparingly: favorites,
        // focus rings, active indicators.
        accent: {
          50: '#fff1f3',
          100: '#ffe0e6',
          200: '#ffc2ce',
          300: '#ff94a9',
          400: '#fb6584',
          500: '#f0446b',
          600: '#db2b57',
          700: '#b81f48',
          800: '#991c41',
          900: '#831b3d',
        },
      },
      fontFamily: {
        sans: [
          '"Geist Variable"',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          '"PingFang SC"',
          '"Hiragino Sans"',
          '"Noto Sans SC"',
          'sans-serif',
        ],
      },
      borderRadius: {
        DEFAULT: '0.5rem',
        '4xl': '2rem',
      },
      boxShadow: {
        soft: '0 1px 2px rgb(var(--shadow) / 0.04), 0 4px 16px -4px rgb(var(--shadow) / 0.08)',
        float:
          '0 1px 1px rgb(var(--shadow) / 0.03), 0 8px 24px -6px rgb(var(--shadow) / 0.12), 0 24px 48px -12px rgb(var(--shadow) / 0.10)',
      },
      transitionDuration: {
        DEFAULT: '200ms',
      },
      transitionTimingFunction: {
        DEFAULT: 'cubic-bezier(0.22, 1, 0.36, 1)',
        out: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      keyframes: {
        'fade-in': { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        'sheet-up': {
          '0%': { transform: 'translateY(100%)' },
          '100%': { transform: 'translateY(0)' },
        },
        'card-in': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'heart-pop': {
          '0%': { transform: 'scale(1)' },
          '35%': { transform: 'scale(1.35)' },
          '65%': { transform: 'scale(0.9)' },
          '100%': { transform: 'scale(1)' },
        },
        'pop-in': {
          '0%': { opacity: '0', transform: 'translateY(-4px) scale(0.98)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 200ms ease-out',
        'sheet-up': 'sheet-up 320ms cubic-bezier(0.22, 1, 0.36, 1)',
        'card-in': 'card-in 450ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'heart-pop': 'heart-pop 400ms cubic-bezier(0.22, 1, 0.36, 1)',
        'pop-in': 'pop-in 180ms cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
};
