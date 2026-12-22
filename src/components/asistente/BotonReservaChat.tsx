import { Text, View } from 'react-native';
import { Boton } from '@/components/ui';
import { t } from '@/lib/i18n';

type Props = {
  resumen: string;
  onPress: () => void;
  testID?: string;
};

/**
 * Reserva que preparó el asistente: el resumen (tour, fecha, personas y depósito) y el botón
 * "Reservar", que abre el tour con la salida y las personas elegidas. No crea ni cobra nada.
 */
export function BotonReservaChat({ resumen, onPress, testID }: Props) {
  return (
    <View
      testID={testID}
      className="w-full gap-sm rounded-tarjeta border border-borde bg-superficie p-md"
    >
      <Text className="font-body text-chat text-carbon">{resumen}</Text>
      <Boton
        titulo={t('Asistente.reservar')}
        accessibilityLabel={`${t('Asistente.reservar')}: ${resumen}`}
        onPress={onPress}
      />
    </View>
  );
}
