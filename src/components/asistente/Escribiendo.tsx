import { ActivityIndicator, Text, View } from 'react-native';
import { t } from '@/lib/i18n';
import { OCULTO_AL_LECTOR } from '@/lib/ocultarAlLector';

/**
 * Indicador "Escribiendo…" del chat (lector de pantalla: barra de progreso ocupada). No es
 * una región viva: la pantalla del asistente ya lo anuncia una vez con
 * `announceForAccessibility` y los dos juntos lo dirían dos veces en Android.
 */
export function Escribiendo({ testID }: { testID: string }) {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('Asistente.escribiendo')}
      accessibilityState={{ busy: true }}
      testID={testID}
      className="flex-row items-center gap-sm self-start"
    >
      <ActivityIndicator color="#564A3F" {...OCULTO_AL_LECTOR} />
      <Text className="font-body text-etiqueta text-texto-suave">
        {t('Asistente.escribiendo')}
      </Text>
    </View>
  );
}
