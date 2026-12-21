/** @type {import('tailwindcss').Config} */
// Tokens de DESIGN.md ("Hierro") traducidos a móvil. Ver design/tokens.md.
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  // Sin modo oscuro en el MVP (DESIGN.md). 'class' evita el error de NativeWind en web.
  darkMode: 'class',
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        carbon: '#1B1410',
        lena: '#2A2019',
        hueso: '#F2EADB',
        superficie: '#FBF8F1',
        brasa: '#E8622A',
        'brasa-hover': '#EA723F',
        cuero: '#C98E52',
        'texto-suave': '#564A3F',
        'borde-control': '#8C7F6B',
        borde: '#D8CBB4',
        'hueso-suave': '#B6AC9C',
        exito: '#426D48',
        aviso: '#8A5822',
        error: '#B43629',
      },
      borderRadius: {
        control: '4px',
        tarjeta: '4px',
      },
      spacing: {
        sm: '8px',
        md: '16px',
        lg: '24px',
        xl: '48px',
      },
      fontFamily: {
        display: ['BigShoulders_800ExtraBold'],
        body: ['HankenGrotesk_400Regular'],
        label: ['HankenGrotesk_600SemiBold'],
      },
      fontSize: {
        // Interlineado 56/44/32: las tildes de las mayúsculas Big Shoulders se cortaban con 0,92.
        // Excepción aprobada por Frander a DESIGN.md. Ver design/tokens.md.
        'display-movil': [
          '52px',
          { lineHeight: '56px', letterSpacing: '0.26px' },
        ],
        titulo: ['40px', { lineHeight: '44px', letterSpacing: '0.4px' }],
        subtitulo: ['28px', { lineHeight: '32px', letterSpacing: '0.28px' }],
        cuerpo: ['16px', { lineHeight: '24px' }],
        chat: ['15px', { lineHeight: '22px' }],
        etiqueta: ['14px', { lineHeight: '20px' }],
      },
    },
  },
  plugins: [],
};
