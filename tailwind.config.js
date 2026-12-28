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
        linen: '#F6F2EB',
        cream: '#FDFBF7',
        sand: '#E6DFD3',
        terracotta: '#C2593F',
        'terracotta-dark': '#A3462F',
        indigoYarn: '#364966',
        'indigoYarn-dark': '#27374F',
        charcoal: '#2B2927',
        muted: '#6D6861',
      },
    },
  },
  plugins: [],
};
