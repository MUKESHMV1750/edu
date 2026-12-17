/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        inter: ['Inter', 'sans-serif'],
      },
      colors: {
        brand: '#4F5FEF',
        brandDark: '#3D4CD6',
        brandSoft: '#EEF1FF',
        slateDark: '#1E293B',
        slateCard: '#283548',
        appBg: '#F5F7FB',
      },
      boxShadow: {
        phone: '0 28px 64px -16px rgba(15, 23, 42, 0.2), 0 0 0 1px rgba(15, 23, 42, 0.05)',
        card: '0 2px 14px -2px rgba(15, 23, 42, 0.05), 0 1px 3px 0 rgba(15, 23, 42, 0.03)',
        fab: '0 8px 20px -4px rgba(79, 95, 239, 0.42)',
      },
    },
  },
  plugins: [],
};
