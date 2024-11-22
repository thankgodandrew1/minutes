import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Roboto', 'Helvetica', 'Arial', 'sans-serif'],
        heading: ['Montserrat', 'Helvetica', 'Arial', 'sans-serif'],
        body: ['Lato', 'Helvetica', 'Arial', 'sans-serif'],
      },
      keyframes: {
        slideInRight: {
          '0%': {
            transform: 'translateX(100%)',
            opacity: '0',
          },
          '100%': {
            transform: 'translateX(0)',
            opacity: '1',
          },
        },
      },
      animation: {
        'slide-in-right': 'slideInRight 0.3s forwards',
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-conic':
          'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))',
      },
      colors: {
        milk: '#F3F5F7',
        reds: '#F34F1C',
        greens: '#7FBC00',
        yellows: '#FFBA01',
        blues: '#01A6F0',
        warmBeige: '#F5F5DC',
        softSage: '#BCE3C5',
        navyBlue: '#032B44',
        brightCoral: '#FFC67D',
        deepTeal: '#0097A7',
        richGold: '#FFD700',
        blacky: '#232b2b',
        blackyHover: '#3b444b',
        softBlack: '#0e1111',
        familyGradient: 'linear-gradient(90deg, #F5F5DC, #BCE3C5)',
        orgGradient: 'linear-gradient(90deg, #032B44, #FFC67D)',
        individualGradient:  'linear-gradient(90deg, #0097A7, #FFD700)',
      },
    },
  },
  plugins: [],
};
export default config;
