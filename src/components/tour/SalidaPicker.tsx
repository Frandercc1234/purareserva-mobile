import { Pressable, Text, View } from 'react-native';
import { diaCR, formatearDia, formatearHora } from '@/lib/fechas';
import { type Idioma, t } from '@/lib/i18n';
import { capitalizar } from '@/lib/texto';
import type { SalidaDisponible } from '@/types/tour';

type Props = {
  salidas: readonly SalidaDisponible[];
  seleccionadaId: string | null;
  onChange: (id: string) => void;
  idioma: Idioma;
};

type Grupo = { dia: string; titulo: string; salidas: SalidaDisponible[] };

/** Agrupa las salidas por día calendario de Costa Rica, en el orden recibido. */
function agruparPorDia(salidas: readonly SalidaDisponible[], idioma: Idioma) {
  const grupos: Grupo[] = [];
  for (const s of salidas) {
    const dia = diaCR(s.inicia_en);
    let grupo = grupos.find((g) => g.dia === dia);
    if (!grupo) {
      grupo = {
        dia,
        titulo: capitalizar(formatearDia(s.inicia_en, idioma)),
        salidas: [],
      };
      grupos.push(grupo);
    }
    grupo.salidas.push(s);
  }
  return grupos;
}

/** Salidas agrupadas por día, con cupos libres. Las agotadas quedan deshabilitadas. */
export function SalidaPicker({
  salidas,
  seleccionadaId,
  onChange,
  idioma,
}: Props) {
  return (
    <View className="gap-md">
      {agruparPorDia(salidas, idioma).map((grupo) => (
        <View key={grupo.dia} className="gap-sm" accessibilityRole="radiogroup">
          <Text
            accessibilityRole="header"
            className="font-label text-cuerpo text-carbon"
          >
            {grupo.titulo}
          </Text>
          {grupo.salidas.map((s) => {
            const agotada = s.libres <= 0;
            const elegida = s.id === seleccionadaId && !agotada;
            const hora = formatearHora(s.inicia_en, idioma);
            const cupos = agotada
              ? t('Tour.agotada', {}, idioma)
              : t('Tour.cupos', { n: s.libres }, idioma);
            const detalle = elegida
              ? `${cupos} · ${t('Tour.elegida', {}, idioma)}`
              : cupos;

            return (
              <Pressable
                key={s.id}
                accessibilityRole="radio"
                accessibilityLabel={`${hora}, ${detalle}`}
                accessibilityState={{ selected: elegida, disabled: agotada }}
                disabled={agotada}
                onPress={() => onChange(s.id)}
                testID={`salida-${s.id}`}
                className={`min-h-[44px] flex-row flex-wrap items-center justify-between gap-x-md gap-y-1 rounded-control px-3 py-2 ${
                  elegida
                    ? 'border-2 border-carbon bg-carbon'
                    : agotada
                      ? 'border border-borde bg-hueso'
                      : 'border border-borde-control bg-superficie active:opacity-80'
                }`}
              >
                <Text
                  className={`font-label text-cuerpo ${
                    elegida
                      ? 'text-hueso'
                      : agotada
                        ? 'text-texto-suave'
                        : 'text-carbon'
                  }`}
                >
                  {hora}
                </Text>
                <Text
                  className={`font-body text-etiqueta ${
                    elegida ? 'text-hueso-suave' : 'text-texto-suave'
                  }`}
                >
                  {detalle}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}
