/**
 * Un solo lugar para todo lo que la app le anuncia al lector de pantalla.
 *
 * - iOS y Android: `AccessibilityInfo.announceForAccessibility` (en iOS, en cola si se pide,
 *   para no cortar el foco).
 * - Web: react-native-web deja `announceForAccessibility` vacío, así que el mensaje va a una
 *   región `aria-live` (`RegionAnuncios`, montada una vez en el layout raíz).
 */
import { AccessibilityInfo, Platform } from 'react-native';

type Oyente = () => void;

let textoWeb = '';
// Alterna un carácter invisible para que el mismo mensaje dos veces seguidas cambie el DOM
// y el lector lo vuelva a leer.
let alterno = false;
const oyentes = new Set<Oyente>();
let temporizador: ReturnType<typeof setTimeout> | undefined;
// Pasado este tiempo la región se vacía: el lector no debe encontrar un anuncio viejo al
// recorrer la página.
const VACIAR_REGION_MS = 6000;

export function anunciar(
  mensaje: string,
  opciones: { enCola?: boolean } = {},
): void {
  if (Platform.OS === 'web') {
    alterno = !alterno;
    textoWeb = alterno ? mensaje : `${mensaje}\u00a0`;
    oyentes.forEach((o) => o());
    if (temporizador) clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      textoWeb = '';
      oyentes.forEach((o) => o());
    }, VACIAR_REGION_MS);
    return;
  }
  if (Platform.OS === 'ios' && opciones.enCola) {
    AccessibilityInfo.announceForAccessibilityWithOptions(mensaje, {
      queue: true,
    });
  } else {
    AccessibilityInfo.announceForAccessibility(mensaje);
  }
}

/** Para `useSyncExternalStore` en `RegionAnuncios`. */
export function suscribirAnuncios(oyente: Oyente): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

export function textoAnunciadoWeb(): string {
  return textoWeb;
}

/**
 * Rol `alert` para un texto que ya se anuncia con `anunciar`. En la web `role="alert"` es
 * una región en vivo por sí misma: con los dos, el lector lo diría dos veces, así que ahí
 * se quita y manda la región `aria-live`.
 */
export function rolAlertaSiNoSeAnuncia(): 'alert' | undefined {
  return Platform.OS === 'web' ? undefined : 'alert';
}
