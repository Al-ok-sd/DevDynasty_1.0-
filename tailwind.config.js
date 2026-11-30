/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        void: '#08090C',
        panel: '#121419',
        card: '#191C23',
        line: '#2A2E38',
        crimson: { DEFAULT: '#E63946', soft: 'rgba(230,57,70,0.12)' },
        ember: '#FF6B35',
        ink: '#F5F5F5',
        mute: '#9297A1',
        ok: '#39D98A',
        warn: '#FFB020',
      },
      fontFamily: {
        display: ['"Chakra Petch"', 'system-ui', 'sans-serif'],
        body: ['Figtree', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(230,57,70,0.45), 0 0 28px rgba(230,57,70,0.22)',
        'glow-lg': '0 0 0 1px rgba(230,57,70,0.7), 0 0 48px rgba(230,57,70,0.35)',
        metal: 'inset 0 1px 0 rgba(255,255,255,0.06), 0 12px 32px rgba(0,0,0,0.5)',
      },
      keyframes: {
        'warn-pulse': {
          '0%, 100%': { opacity: '1', transform: 'scale(1)' },
          '50%': { opacity: '0.35', transform: 'scale(1.5)' },
        },
        'smoke-drift': {
          '0%': { transform: 'translate3d(-6%, 0, 0) scale(1)' },
          '50%': { transform: 'translate3d(6%, -4%, 0) scale(1.15)' },
          '100%': { transform: 'translate3d(-6%, 0, 0) scale(1)' },
        },
        'dust-rise': {
          '0%': { transform: 'translate3d(0, 0, 0)', opacity: '0' },
          '15%': { opacity: '0.7' },
          '100%': { transform: 'translate3d(var(--drift), -105vh, 0)', opacity: '0' },
        },
        scan: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(100vh)' },
        },
      },
      animation: {
        'warn-pulse': 'warn-pulse 1.6s ease-in-out infinite',
        'smoke-drift': 'smoke-drift 26s ease-in-out infinite',
        scan: 'scan 9s linear infinite',
      },
    },
  },
  plugins: [],
};
