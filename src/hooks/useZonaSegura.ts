import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useConexion } from '@/hooks/useConexion';

/**
 * Zona segura de arriba que tiene que sumar la pantalla. Con el banner sin conexión visible
 * ya la sumó el banner, así que la pantalla no la repite (si no, quedaría un hueco doble).
 */
export function useInsetSuperior(): number {
  const { top } = useSafeAreaInsets();
  const conectado = useConexion();
  return conectado ? top : 0;
}

/** Escala de texto a partir de la cual precio y duración van en líneas separadas. */
const TEXTO_GRANDE = 1.5;

/** `true` si el usuario subió mucho el tamaño de texto del sistema. */
export function useTextoGrande(): boolean {
  return useWindowDimensions().fontScale >= TEXTO_GRANDE;
}
