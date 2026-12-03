/** Colori Nocanty (rame e crema) con i nomi usati dalle pagine del kit Pilota. */
const rame = { 50: '#fbf4ec', 100: '#f3e2cf', 200: '#e9c9a8', 300: '#e2a578', 400: '#cf8a57', 500: '#b06a3a', 600: '#9a5629', 700: '#834520', 800: '#6b3818', 900: '#4a2410' }
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: { brand: rame, bordeaux: rame, ink: { 700: '#4a3d34', 800: '#3a2f28', 900: '#2a1e17' }, lavender: { 50: '#f6efe5' }, cream: '#f6efe5' },
      fontFamily: { sans: ['system-ui', '-apple-system', 'Segoe UI', 'sans-serif'], serif: ['Georgia', 'serif'] },
    },
  },
  plugins: [],
}
