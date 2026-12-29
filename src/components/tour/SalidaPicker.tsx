import { useRef } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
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

const TECLAS_SIGUIENTE = ['ArrowDown', 'ArrowRight'];
const TECLAS_ANTERIOR = ['ArrowUp', 'ArrowLeft'];

/**
 * Salidas agrupadas por día, con cupos libres. Las agotadas quedan deshabilitadas.
 *
 * En la web se comporta como un grupo de radios: una sola parada de Tab (la elegida, o la
 * primera con cupo) y las flechas mueven la selección. Sin esto, llegar al botón Reservar
 * con el teclado exigiría pasar por cada salida.
 */
export function SalidaPicker({
  salidas,
  seleccionadaId,
  onChange,
  idioma,
}: Props) {
  const web = Platform.OS === 'web';
  // Un nodo por salida, sin ids globales: con la pila de pantallas de la web puede haber el
  // mismo tour dos veces en el documento y `getElementById` devolvería el oculto.
  const nodos = useRef(new Map<string, { focus?: () => void }>());
  const disponibles = salidas.filter((s) => s.libres > 0);
  const paradaDeTab =
    disponibles.find((s) => s.id === seleccionadaId)?.id ??
    disponibles[0]?.id ??
    null;

  const alTeclear = (
    id: string,
    tecla: string,
    conModificador: boolean,
  ): boolean => {
    // Alt+← (atrás), Ctrl+… y Cmd+… son del navegador.
    if (conModificador) return false;
    // Espacio elige la salida enfocada (react-native-web solo lo hace con role=button).
    if (tecla === ' ' || tecla === 'Spacebar') {
      onChange(id);
      return true;
    }
    const paso = TECLAS_SIGUIENTE.includes(tecla)
      ? 1
      : TECLAS_ANTERIOR.includes(tecla)
        ? -1
        : 0;
    if (paso === 0) return false;
    const i = disponibles.findIndex((s) => s.id === id);
    const destino = disponibles[i + paso];
    if (!destino) return true;
    onChange(destino.id);
    nodos.current.get(destino.id)?.focus?.();
    return true;
  };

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
                {...(web
                  ? ({
                      ref: (nodo: { focus?: () => void } | null) => {
                        if (nodo) nodos.current.set(s.id, nodo);
                        else nodos.current.delete(s.id);
                      },
                      // react-native-web ignora accessibilityState: sin esto el radio no
                      // dice si está elegido.
                      'aria-checked': elegida,
                      tabIndex: s.id === paradaDeTab ? 0 : -1,
                      onKeyDown: (e: {
                        key: string;
                        altKey?: boolean;
                        ctrlKey?: boolean;
                        metaKey?: boolean;
                        preventDefault: () => void;
                      }) => {
                        const modificador = !!(
                          e.altKey ||
                          e.ctrlKey ||
                          e.metaKey
                        );
                        if (alTeclear(s.id, e.key, modificador))
                          e.preventDefault();
                      },
                    } as object)
                  : {})}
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
