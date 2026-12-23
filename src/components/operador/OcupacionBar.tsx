import { View } from 'react-native';
import { type Idioma, t } from '@/lib/i18n';

type Props = {
  ocupados: number;
  cupo: number;
  idioma: Idioma;
  /** Dentro de una fila que ya dice la ocupación: la barra queda solo como dibujo. */
  soloVisual?: boolean;
};

/**
 * Barra de ocupación de una salida (maqueta `operador.html`). La lee el lector de pantalla
 * como barra de progreso con sus valores y el mismo texto "N de M ocupados" de la fila:
 * el estado no depende solo del color ni del ancho.
 */
export function OcupacionBar({
  ocupados,
  cupo,
  idioma,
  soloVisual = false,
}: Props) {
  const porcentaje =
    cupo > 0 ? Math.min(100, Math.max(0, (ocupados / cupo) * 100)) : 0;
  return (
    <View
      accessible={!soloVisual}
      accessibilityElementsHidden={soloVisual || undefined}
      importantForAccessibility={soloVisual ? 'no-hide-descendants' : undefined}
      aria-hidden={soloVisual || undefined}
      accessibilityRole="progressbar"
      accessibilityLabel={t('Operador.ocupacion', {}, idioma)}
      accessibilityValue={{
        min: 0,
        max: cupo,
        now: ocupados,
        text: t('Operador.ocupados', { n: ocupados, cupo }, idioma),
      }}
      testID="ocupacion-bar"
      className="mt-1 h-[8px] overflow-hidden rounded-control border border-borde-control bg-borde"
    >
      <View style={{ width: `${porcentaje}%` }} className="h-full bg-carbon" />
    </View>
  );
}
