import { Stack } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Boton } from '@/components/ui';
import { t } from '@/lib/i18n';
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
    <View style={styles.depuracion} testID="depuracion-recordatorio">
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
        <Text accessibilityLiveRegion="polite">{resultado}</Text>
      ) : null}
    </View>
  );
}

export default function Pantalla() {
  return (
    <View style={styles.contenedor}>
      <Stack.Screen options={{ title: t('Ajustes.acceso') }} />
      <Text accessibilityRole="header" style={styles.titulo}>
        {t('Ajustes.acceso')}
      </Text>
      <Text>Pantalla pendiente de construir.</Text>
      {__DEV__ && Platform.OS !== 'web' ? <DepuracionRecordatorio /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  titulo: { fontSize: 24, fontWeight: '700', marginBottom: 8 },
  depuracion: { marginTop: 24, gap: 8, alignSelf: 'stretch' },
});
