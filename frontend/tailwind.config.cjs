module.exports = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { charcoal: '#152525' },
      fontFamily: {
        display: ['Inter', 'Segoe UI', 'sans-serif'],
        inter: ['"Inter Variable"', 'Inter', 'Segoe UI', 'sans-serif'],
        outfit: ['"Outfit Variable"', 'Inter', 'sans-serif'],
        jetbrains: ['"JetBrains Mono Variable"', 'ui-monospace', 'monospace'],
      },
    },
  },
};
