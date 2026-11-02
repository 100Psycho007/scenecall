/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./client/index.html",
    "./client/src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        wa: {
          teal: '#008069',
          'teal-dark': '#00a884',
          'teal-light': '#25d366',
          'bg-dark': '#111b21',
          'surface-dark': '#202c33',
          'surface-dark-active': '#2a3942',
          'border-dark': '#222d34',
          'text-primary-dark': '#e9edef',
          'text-secondary-dark': '#8696a0',
          'bubble-out': '#005c4b',
          'bubble-in': '#202c33',
          'bg-light': '#efeae2',
          'surface-light': '#ffffff',
          'border-light': '#e9edef',
          'bubble-out-light': '#d9fdd3',
          'bubble-in-light': '#ffffff',
          'blue-tick': '#53bdeb',
          'call-red': '#ea0038',
          'call-green': '#00a884',
          'call-bg': '#0b141a',
          'director-accent': '#f59e0b',
        }
      },
      fontFamily: {
        sans: ['Segoe UI', 'Helvetica Neue', 'Helvetica', 'Lucida Grande', 'Arial', 'Ubuntu', 'Cantarell', 'Fira Sans', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
