import type { ConfigContext, ExpoConfig } from 'expo/config';

// APP_VARIANT: 'produccion' (por defecto) o 'e2e'.
// Con 'e2e' se permite tráfico HTTP sin cifrar, porque el emulador de Android
// llega a Supabase y a la web locales por http://10.0.2.2.
const variante = process.env.APP_VARIANT === 'e2e' ? 'e2e' : 'produccion';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'PuraReserva',
  slug: 'purareserva-mobile',
  version: '1.0.0',
  scheme: 'purareserva',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: 'com.frandercc.purareserva',
  },
  android: {
    package: 'com.frandercc.purareserva',
    adaptiveIcon: {
      backgroundColor: '#1B1410',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
  },
  web: {
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        backgroundColor: '#1B1410',
        image: './assets/images/splash-icon.png',
        imageWidth: 76,
      },
    ],
    ...(variante === 'e2e'
      ? ([
          [
            'expo-build-properties',
            { android: { usesCleartextTraffic: true } },
          ],
        ] as NonNullable<ExpoConfig['plugins']>)
      : []),
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: { variante },
});
