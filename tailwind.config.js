/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx,js,html}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['Playfair Display', 'Georgia', 'serif'],
      },
      colors: {
        linen: 'rgb(var(--c-linen) / <alpha-value>)',
        cream: 'rgb(var(--c-cream) / <alpha-value>)',
        sand: 'rgb(var(--c-sand) / <alpha-value>)',
        terracotta: 'rgb(var(--c-terracotta) / <alpha-value>)',
        'terracotta-dark': 'rgb(var(--c-terracotta-dark) / <alpha-value>)',
        indigoYarn: 'rgb(var(--c-indigo) / <alpha-value>)',
        'indigoYarn-dark': 'rgb(var(--c-indigo-dark) / <alpha-value>)',
        charcoal: 'rgb(var(--c-charcoal) / <alpha-value>)',
        muted: 'rgb(var(--c-muted) / <alpha-value>)',
      },
    },
  },
  plugins: [],
};
