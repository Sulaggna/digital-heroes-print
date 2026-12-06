import type { Config } from 'tailwindcss';

// Boutique-industrial tokens. Neutral "plate" greys, one process-magenta accent.
const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: '#23272E', soft: '#4A515C', faint: '#7B828D' },
        plate: { DEFAULT: '#E9EAE6', light: '#F4F5F2', line: '#D3D5CF', dark: '#C9CCC5' },
        paper: '#FFFFFF',
        magenta: { DEFAULT: '#E6007E', dark: '#B80065', tint: '#FCE4F1' },
        cyan: { DEFAULT: '#009FE3', tint: '#E1F3FC' },
        yellow: { DEFAULT: '#FFED00', tint: '#FFFBD1' },
        ok: '#1F8A4C',
        bad: '#C8261E',
      },
      fontFamily: {
        head: ['var(--font-head)', 'system-ui', 'sans-serif'],
        body: ['var(--font-body)', 'system-ui', 'sans-serif'],
      },
      borderRadius: { tile: '6px', ctl: '4px' },
      boxShadow: { lift: '0 1px 0 #D3D5CF, 0 12px 24px -16px rgba(35,39,46,.35)' },
      keyframes: {
        tick: { '0%': { transform: 'translateY(30%)', opacity: '0' }, '100%': { transform: 'none', opacity: '1' } },
      },
      animation: { tick: 'tick 180ms ease-out' },
    },
  },
  plugins: [],
};
export default config;
