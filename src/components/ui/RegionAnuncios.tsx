import { useSyncExternalStore } from 'react';
import { Platform, Text, View } from 'react-native';
import { suscribirAnuncios, textoAnunciadoWeb } from '@/lib/anuncios';

// Fuera de la vista pero dentro del árbol: los lectores solo leen regiones que existen.
const OCULTA = {
  position: 'absolute',
  width: 1,
  height: 1,
  margin: -1,
  overflow: 'hidden',
} as const;

/**
 * Región `aria-live` de la versión web: aquí aterriza todo lo que `anunciar` dice en la
 * web (errores del formulario, avisos de pago, "Reserva confirmada"). En iOS y Android no
 * dibuja nada. Va una sola vez, en el layout raíz.
 */
export function RegionAnuncios() {
  const texto = useSyncExternalStore(
    suscribirAnuncios,
    textoAnunciadoWeb,
    textoAnunciadoWeb,
  );
  if (Platform.OS !== 'web') return null;

  return (
    <View
      testID="region-anuncios"
      aria-live="polite"
      aria-atomic
      role="status"
      pointerEvents="none"
      style={OCULTA}
    >
      <Text>{texto}</Text>
    </View>
  );
}
