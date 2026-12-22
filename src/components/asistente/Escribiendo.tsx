import { ActivityIndicator, Text, View } from 'react-native';
import { t } from '@/lib/i18n';

/** Indicador "Escribiendo…" del chat (lector de pantalla: barra de progreso ocupada). */
export function Escribiendo({ testID }: { testID: string }) {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('Asistente.escribiendo')}
      accessibilityLiveRegion="polite"
      accessibilityState={{ busy: true }}
      testID={testID}
      className="flex-row items-center gap-sm self-start"
    >
      <ActivityIndicator color="#564A3F" accessibilityElementsHidden />
      <Text className="font-body text-etiqueta text-texto-suave">
        {t('Asistente.escribiendo')}
      </Text>
    </View>
  );
}
