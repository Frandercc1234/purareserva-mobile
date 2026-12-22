import { Text, View } from 'react-native';
import { Boton } from '@/components/ui';
import { t } from '@/lib/i18n';

type Props = {
  resumen: string;
  onPress: () => void;
  testID?: string;
};

/**
 * Resumen de una reserva (tour, fecha, personas y, si lo trae, el depósito) con el botón
 * "Reservar". Lo usan la reserva que prepara el asistente (abre el tour con la salida y las
 * personas) y el respaldo de reserva escrita (abre el formulario de reserva).
 * El botón es secundario: el único botón brasa de la pantalla es "Enviar".
 * No crea ni cobra nada.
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
        variante="secundario"
        accessibilityLabel={`${t('Asistente.reservar')}: ${resumen}`}
        onPress={onPress}
      />
    </View>
  );
}
