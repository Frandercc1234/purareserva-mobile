import Constants from 'expo-constants';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AvisoPrueba } from '@/components/reserva/AvisoPrueba';
import { Boton, FilaVolver } from '@/components/ui';
import { useInsetSuperior } from '@/hooks/useZonaSegura';
import { cambiarIdioma, t, useIdioma } from '@/lib/i18n';
import { programarRecordatorioDePrueba } from '@/lib/notificaciones';

// Textos de depuración: solo existen con __DEV__ (nunca en el APK de release ni en la web
// publicada), así que van sin traducir y no están en es.json ni en en.json.
const RESULTADO_PRUEBA = {
  programado: 'Listo: llega en 1 minuto (podés cerrar la app).',
  sinPermiso: 'Sin permiso de notificaciones.',
  error: 'No se pudo programar.',
  web: 'La versión web no tiene notificaciones.',
} as const;

/** Paso 11: botón para probar la entrega de un recordatorio (solo en desarrollo). */
function DepuracionRecordatorio() {
  const [resultado, setResultado] = useState<string | null>(null);
  const [enCurso, setEnCurso] = useState(false);
  return (
    <View className="gap-sm" testID="depuracion-recordatorio">
      <Boton
        titulo="Depuración: recordatorio en 1 minuto"
        variante="secundario"
        cargando={enCurso}
        onPress={() => {
          setEnCurso(true);
          void programarRecordatorioDePrueba().then((r) => {
            setResultado(RESULTADO_PRUEBA[r]);
            setEnCurso(false);
          });
        }}
      />
      {resultado ? (
        <Text
          accessibilityLiveRegion="polite"
          className="font-body text-cuerpo text-carbon"
        >
          {resultado}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Ajustes (sección 9 del plano): idioma de la app, aviso de modo de prueba y versión.
 * Sin encabezado nativo: la pantalla trae su fila "Volver" y un solo título, así el lector
 * lo dice una vez (como tour y negocio).
 */
export default function Pantalla() {
  const idioma = useIdioma();
  const top = useInsetSuperior();
  const { bottom } = useSafeAreaInsets();
  const version = Constants.expoConfig?.version ?? '';

  return (
    <View style={{ paddingTop: top }} className="flex-1 bg-hueso">
      <Stack.Screen options={{ headerShown: false }} />
      <FilaVolver idioma={idioma} />
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottom + 24 }}
        contentContainerClassName="gap-lg px-md pt-sm"
        keyboardShouldPersistTaps="handled"
      >
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.5}
          className="font-display text-titulo uppercase text-carbon"
        >
          {t('Ajustes.acceso', {}, idioma)}
        </Text>

        <View className="gap-sm">
          <Text className="font-label text-etiqueta text-carbon">
            {t('Comun.idioma', {}, idioma)}
          </Text>
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel={t('Comun.idioma', {}, idioma)}
            className="flex-row"
            testID="selector-idioma"
          >
            {(['es', 'en'] as const).map((opcion, i) => {
              const elegido = idioma === opcion;
              return (
                <Pressable
                  key={opcion}
                  accessibilityRole="radio"
                  accessibilityLabel={t(`Comun.${opcion}`, {}, idioma)}
                  accessibilityState={{ selected: elegido, checked: elegido }}
                  onPress={() => {
                    // Se aplica y se re-renderiza al instante; guardarlo puede fallar sin
                    // que la app deje de funcionar (solo no recordaría el idioma).
                    void cambiarIdioma(opcion).catch(() => undefined);
                  }}
                  testID={`idioma-${opcion}`}
                  className={`min-h-[44px] flex-1 items-center justify-center border px-2 py-1 ${
                    i === 0
                      ? 'rounded-l-control'
                      : 'rounded-r-control border-l-0'
                  } ${
                    elegido
                      ? 'border-carbon bg-carbon'
                      : 'border-borde-control bg-superficie'
                  }`}
                >
                  <Text
                    className={`font-label text-etiqueta ${
                      elegido ? 'text-hueso' : 'text-carbon'
                    }`}
                  >
                    {t(`Comun.${opcion}`, {}, idioma)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <AvisoPrueba idioma={idioma} />

        <Text
          className="font-body text-cuerpo text-texto-suave"
          testID="version-app"
        >
          {t('Ajustes.version', { version }, idioma)}
        </Text>

        {__DEV__ && Platform.OS !== 'web' ? <DepuracionRecordatorio /> : null}
      </ScrollView>
    </View>
  );
}
