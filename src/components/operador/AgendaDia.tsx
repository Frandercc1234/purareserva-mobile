import { Text, View } from 'react-native';
import { formatearHora } from '@/lib/fechas';
import { type Idioma, t } from '@/lib/i18n';
import { OcupacionBar } from './OcupacionBar';

/** Una salida de la agenda (próximos 7 días del negocio propio). */
export type SalidaAgendaFila = {
  id: string;
  tour_nombre: string;
  inicia_en: string;
  cupo: number;
  ocupados: number;
};

type Props = {
  titulo: string;
  salidas: readonly SalidaAgendaFila[];
  idioma: Idioma;
};

/** Un día de la agenda: encabezado y sus salidas con hora, tour y ocupación. */
export function AgendaDia({ titulo, salidas, idioma }: Props) {
  return (
    <View className="mt-md" testID="agenda-dia">
      <Text
        accessibilityRole="header"
        className="mb-sm font-label text-cuerpo text-carbon"
      >
        {titulo}
      </Text>
      {salidas.map((s, i) => (
        <View
          key={s.id}
          testID={`salida-agenda-${s.id}`}
          className={`py-2 ${i > 0 ? 'border-t border-borde' : ''}`}
        >
          <Text className="font-body text-cuerpo text-carbon">
            <Text className="font-label">
              {formatearHora(s.inicia_en, idioma)}
            </Text>
            {` · ${s.tour_nombre}`}
          </Text>
          <Text className="font-label text-etiqueta text-texto-suave">
            {t('Operador.ocupados', { n: s.ocupados, cupo: s.cupo }, idioma)}
          </Text>
          <OcupacionBar ocupados={s.ocupados} cupo={s.cupo} idioma={idioma} />
        </View>
      ))}
    </View>
  );
}
