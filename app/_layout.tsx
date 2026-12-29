import '../global.css';

import { BigShoulders_800ExtraBold } from '@expo-google-fonts/big-shoulders';
import {
  HankenGrotesk_400Regular,
  HankenGrotesk_600SemiBold,
} from '@expo-google-fonts/hanken-grotesk';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { AvisoWeb, BannerSinConexion, RegionAnuncios } from '@/components/ui';
import { useReducirMovimiento } from '@/hooks/useReducirMovimiento';
import { cargarIdioma, useIdioma } from '@/lib/i18n';
import { configurarNotificaciones } from '@/lib/notificaciones';
import {
  MAX_EDAD_CACHE,
  opcionesDeshidratar,
  persister,
  queryClient,
  VERSION_CACHE,
} from '@/lib/query';
import { borrarDatosAjenos, instalarSesion } from '@/lib/sesion';

SplashScreen.preventAutoHideAsync();

// En la web el contenido se centra en una columna de 480 px como máximo (sección 10).
const ANCHO_MAXIMO_WEB = 480;
const COLUMNA_WEB =
  Platform.OS === 'web'
    ? ({
        width: '100%',
        maxWidth: ANCHO_MAXIMO_WEB,
        alignSelf: 'center',
        borderLeftWidth: 1,
        borderRightWidth: 1,
        borderColor: '#D8CBB4',
      } as const)
    : undefined;

// Notificaciones locales con la app abierta: se muestran como banner. En la web no hace nada.
configurarNotificaciones();

export default function RootLayout() {
  const [cargadas, errorFuentes] = useFonts({
    BigShoulders_800ExtraBold,
    HankenGrotesk_400Regular,
    HankenGrotesk_600SemiBold,
  });

  const [idiomaListo, setIdiomaListo] = useState(false);
  const reducirMovimiento = useReducirMovimiento();
  const idioma = useIdioma();

  // La página sale con lang="en": sin esto el lector lee el español con voz inglesa.
  useEffect(() => {
    if (Platform.OS === 'web') document.documentElement.lang = idioma;
  }, [idioma]);

  useEffect(() => {
    cargarIdioma()
      .catch(() => undefined)
      .finally(() => setIdiomaListo(true));
  }, []);

  // Sesión del dueño: eventos de Supabase Auth y renovación según AppState.
  useEffect(() => instalarSesion(), []);

  useEffect(() => {
    // Si las fuentes fallan, la app abre igual con las del sistema.
    if ((cargadas || errorFuentes) && idiomaListo) SplashScreen.hideAsync();
  }, [cargadas, errorFuentes, idiomaListo]);

  if ((!cargadas && !errorFuentes) || !idiomaListo) return null;

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: MAX_EDAD_CACHE,
        buster: VERSION_CACHE,
        dehydrateOptions: opcionesDeshidratar,
      }}
      // La caché guardada puede traer la agenda de una sesión que ya no existe.
      onSuccess={borrarDatosAjenos}
    >
      <StatusBar style="dark" />
      <View className="flex-1 bg-hueso">
        <View className="flex-1 bg-hueso" style={COLUMNA_WEB}>
          <RegionAnuncios />
          <AvisoWeb />
          <BannerSinConexion />
          <Stack
            screenOptions={{
              contentStyle: { backgroundColor: '#F2EADB' },
              // Con "Reducir movimiento" las pantallas cambian sin transición.
              animation: reducirMovimiento ? 'none' : 'default',
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen
              name="negocio/[negocio]"
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="tour/[negocio]/[tour]"
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="reservar/[salida]"
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="reserva/[token]"
              options={{ headerShown: false }}
            />
            <Stack.Screen name="ajustes" options={{ headerShown: false }} />
          </Stack>
        </View>
      </View>
    </PersistQueryClientProvider>
  );
}
