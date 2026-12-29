/**
 * Oculta un elemento al lector de pantalla sin sacarlo de la pantalla. Se esparce en el
 * elemento (`<Image {...OCULTO_AL_LECTOR} />`):
 * - `accessibilityElementsHidden`: iOS.
 * - `importantForAccessibility`: Android.
 * - `aria-hidden`: la web (react-native-web no entiende las dos anteriores).
 */
export const OCULTO_AL_LECTOR = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
  'aria-hidden': true,
} as const;

/** Lo mismo cuando solo se oculta a veces (p. ej. `OcupacionBar`). */
export function ocultoAlLectorSi(oculto: boolean) {
  return oculto ? OCULTO_AL_LECTOR : {};
}
