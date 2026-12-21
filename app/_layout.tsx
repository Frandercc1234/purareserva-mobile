import '../global.css';

import { BigShoulders_800ExtraBold } from '@expo-google-fonts/big-shoulders';
import {
  HankenGrotesk_400Regular,
  HankenGrotesk_600SemiBold,
} from '@expo-google-fonts/hanken-grotesk';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [cargadas, errorFuentes] = useFonts({
    BigShoulders_800ExtraBold,
    HankenGrotesk_400Regular,
    HankenGrotesk_600SemiBold,
  });

  useEffect(() => {
    // Si las fuentes fallan, la app abre igual con las del sistema.
    if (cargadas || errorFuentes) SplashScreen.hideAsync();
  }, [cargadas, errorFuentes]);

  if (!cargadas && !errorFuentes) return null;

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ contentStyle: { backgroundColor: '#F2EADB' } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack>
    </>
  );
}
