/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{vue,ts,html}'],
  theme: {
    extend: {
      colors: {
        mock: '#3b82f6',
        header: '#8b5cf6',
      }
    }
  },
  plugins: []
}
