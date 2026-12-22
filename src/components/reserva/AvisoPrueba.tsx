import { Text, View } from 'react-native';
import { type Idioma, t } from '@/lib/i18n';

/**
 * Aviso de tarjeta de prueba antes de pagar. Es una nota (no una alerta): se lee en su
 * lugar, sin interrumpir. La parte antes de los dos puntos ("Modo de prueba") va en negrita,
 * como en la maqueta.
 */
export function AvisoPrueba({ idioma }: { idioma: Idioma }) {
  const texto = t('Reserva.avisoPrueba', {}, idioma);
  const corte = texto.indexOf(':');
  const titulo = corte > 0 ? texto.slice(0, corte + 1) : '';
  const resto = corte > 0 ? texto.slice(corte + 1) : texto;

  return (
    <View
      accessible
      accessibilityLabel={texto}
      testID="aviso-prueba"
      className="rounded-tarjeta border border-borde border-l-4 border-l-aviso bg-superficie p-md"
    >
      <Text className="font-body text-cuerpo text-carbon">
        {titulo ? <Text className="font-label">{titulo}</Text> : null}
        {resto}
      </Text>
    </View>
  );
}
