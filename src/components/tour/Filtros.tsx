import { useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Boton } from '@/components/ui';
import { useReducirMovimiento } from '@/hooks/useReducirMovimiento';
import { formatearUSD } from '@/lib/dinero';
import { formatearDia } from '@/lib/fechas';
import {
  FILTROS_VACIOS,
  type FiltrosTour,
  PRECIOS_MAXIMOS_CENTS,
  RANGOS_DURACION,
  type RangoDuracion,
} from '@/lib/filtros';
import { type Idioma, t } from '@/lib/i18n';
import { capitalizar } from '@/lib/texto';
import { OCULTO_AL_LECTOR } from '@/lib/ocultarAlLector';

type Campo = 'negocio' | 'fecha' | 'precio' | 'duracion';

type Props = {
  visible: boolean;
  valor: FiltrosTour;
  /** Negocios activos que aparecen como opción. */
  negocios: readonly { id: string; nombre: string }[];
  /** Días ("2026-12-22") con al menos una salida con cupo libre. */
  dias: readonly string[];
  idioma: Idioma;
  onAplicar: (valor: FiltrosTour) => void;
  onCerrar: () => void;
};

type Opcion = { clave: string; texto: string; seleccionada: boolean };

const CLAVE_DURACION: Record<RangoDuracion, string> = {
  corta: 'Filtros.duracionCorta',
  media: 'Filtros.duracionMedia',
  larga: 'Filtros.duracionLarga',
};

/** Fecha de mediodía en Costa Rica de un día "2026-12-22", para darle formato. */
const mediodiaCR = (dia: string) => new Date(`${dia}T12:00:00-06:00`);

/**
 * Hoja inferior de filtros (Modal de React Native). Al tocar un campo, sus opciones se
 * despliegan en la misma hoja, de a una por vez. La hoja tiene scroll: con texto grande no
 * entra en la pantalla.
 */
function Hoja({
  valor,
  negocios,
  dias,
  idioma,
  onAplicar,
  onCerrar,
}: Omit<Props, 'visible'>) {
  const [borrador, setBorrador] = useState<FiltrosTour>(valor);
  const [abierto, setAbierto] = useState<Campo | null>(null);
  const { height } = useWindowDimensions();
  const { top, bottom } = useSafeAreaInsets();

  const todas = (clave: string): Opcion => ({
    clave: 'todas',
    texto: t(clave, {}, idioma),
    seleccionada: false,
  });

  const campos: {
    campo: Campo;
    etiqueta: string;
    valorActual: string;
    opciones: Opcion[];
    elegir: (clave: string) => void;
  }[] = [
    {
      campo: 'negocio',
      etiqueta: t('Filtros.negocio', {}, idioma),
      valorActual:
        negocios.find((n) => n.id === borrador.negocioId)?.nombre ??
        t('Filtros.todos', {}, idioma),
      opciones: [
        {
          ...todas('Filtros.todos'),
          seleccionada: borrador.negocioId === null,
        },
        ...negocios.map((n) => ({
          clave: n.id,
          texto: n.nombre,
          seleccionada: borrador.negocioId === n.id,
        })),
      ],
      elegir: (clave) =>
        setBorrador((b) => ({
          ...b,
          negocioId: clave === 'todas' ? null : clave,
        })),
    },
    {
      campo: 'fecha',
      etiqueta: t('Filtros.fecha', {}, idioma),
      valorActual: borrador.dia
        ? capitalizar(formatearDia(mediodiaCR(borrador.dia), idioma))
        : t('Filtros.cualquiera', {}, idioma),
      opciones: [
        { ...todas('Filtros.cualquiera'), seleccionada: borrador.dia === null },
        ...dias.map((d) => ({
          clave: d,
          texto: capitalizar(formatearDia(mediodiaCR(d), idioma)),
          seleccionada: borrador.dia === d,
        })),
      ],
      elegir: (clave) =>
        setBorrador((b) => ({ ...b, dia: clave === 'todas' ? null : clave })),
    },
    {
      campo: 'precio',
      etiqueta: t('Filtros.precio', {}, idioma),
      valorActual:
        borrador.precioMaxCents === null
          ? t('Filtros.cualquiera', {}, idioma)
          : t(
              'Filtros.precioHasta',
              { monto: formatearUSD(borrador.precioMaxCents, idioma) },
              idioma,
            ),
      opciones: [
        {
          ...todas('Filtros.cualquiera'),
          seleccionada: borrador.precioMaxCents === null,
        },
        ...PRECIOS_MAXIMOS_CENTS.map((cents) => ({
          clave: String(cents),
          texto: t(
            'Filtros.precioHasta',
            { monto: formatearUSD(cents, idioma) },
            idioma,
          ),
          seleccionada: borrador.precioMaxCents === cents,
        })),
      ],
      elegir: (clave) =>
        setBorrador((b) => ({
          ...b,
          precioMaxCents: clave === 'todas' ? null : Number(clave),
        })),
    },
    {
      campo: 'duracion',
      etiqueta: t('Filtros.duracion', {}, idioma),
      valorActual: borrador.duracion
        ? t(CLAVE_DURACION[borrador.duracion], {}, idioma)
        : t('Filtros.cualquiera', {}, idioma),
      opciones: [
        {
          ...todas('Filtros.cualquiera'),
          seleccionada: borrador.duracion === null,
        },
        ...RANGOS_DURACION.map((rango) => ({
          clave: rango,
          texto: t(CLAVE_DURACION[rango], {}, idioma),
          seleccionada: borrador.duracion === rango,
        })),
      ],
      elegir: (clave) =>
        setBorrador((b) => ({
          ...b,
          duracion: clave === 'todas' ? null : (clave as RangoDuracion),
        })),
    },
  ];

  return (
    <View className="flex-1 justify-end">
      {/* Fondo atenuado de un solo color: tocarlo cierra la hoja. */}
      <Pressable
        accessible={false}
        onPress={onCerrar}
        style={{ backgroundColor: 'rgba(27, 20, 16, 0.5)' }}
        className="absolute inset-0"
      />
      <ScrollView
        accessibilityViewIsModal
        keyboardShouldPersistTaps="handled"
        // flexGrow 0: la hoja mide lo que mide su contenido y solo crece hasta el tope.
        style={[
          { flexGrow: 0, maxHeight: height - top },
          // El Modal de la web cuelga de <body>, fuera de la columna: se centra a 480 px.
          Platform.OS === 'web'
            ? { width: '100%', maxWidth: 480, alignSelf: 'center' }
            : null,
        ]}
        contentContainerStyle={{ paddingBottom: 16 + bottom }}
        className="rounded-t-tarjeta border-t border-borde-control bg-hueso"
        contentContainerClassName="px-md pt-md"
        testID="hoja-filtros"
      >
        <View className="mb-sm flex-row flex-wrap items-center justify-between gap-x-md gap-y-sm">
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.5}
            className="shrink font-display text-titulo uppercase text-carbon"
          >
            {t('Explorar.filtros', {}, idioma)}
          </Text>
          <Boton
            titulo={t('Filtros.cerrar', {}, idioma)}
            variante="secundario"
            onPress={onCerrar}
          />
        </View>

        <View className="gap-3">
          {campos.map(({ campo, etiqueta, valorActual, opciones, elegir }) => {
            const desplegado = abierto === campo;
            return (
              <View key={campo} className="gap-1">
                {/* El botón de abajo ya dice "<etiqueta>, <valor>": no se lee dos veces. */}
                <Text
                  {...OCULTO_AL_LECTOR}
                  className="font-label text-etiqueta text-carbon"
                >
                  {etiqueta}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${etiqueta}, ${valorActual}`}
                  accessibilityState={{ expanded: desplegado }}
                  onPress={() => setAbierto(desplegado ? null : campo)}
                  testID={`campo-${campo}`}
                  className="min-h-[44px] flex-row items-center justify-between gap-sm rounded-control border border-borde-control bg-superficie px-3 py-2 active:opacity-80"
                >
                  <Text className="shrink font-body text-cuerpo text-carbon">
                    {valorActual}
                  </Text>
                  <Text
                    {...OCULTO_AL_LECTOR}
                    className="font-label text-cuerpo text-carbon"
                  >
                    {desplegado ? '▴' : '▾'}
                  </Text>
                </Pressable>
                {desplegado ? (
                  <View
                    accessibilityRole="radiogroup"
                    // Sin esto, en Android la vista se aplana y Maestro no ve a las opciones
                    // como hijas de `opciones-<campo>`.
                    collapsable={false}
                    className="mt-1 gap-sm"
                    testID={`opciones-${campo}`}
                  >
                    {opciones.map((o) => (
                      <Pressable
                        key={o.clave}
                        accessibilityRole="radio"
                        accessibilityLabel={o.texto}
                        accessibilityState={{ selected: o.seleccionada }}
                        onPress={() => {
                          elegir(o.clave);
                          setAbierto(null);
                        }}
                        className={`min-h-[44px] justify-center rounded-control px-3 py-2 ${
                          o.seleccionada
                            ? 'border-2 border-carbon bg-carbon'
                            : 'border border-borde-control bg-superficie active:opacity-80'
                        }`}
                      >
                        <Text
                          className={`font-label text-cuerpo ${
                            o.seleccionada ? 'text-hueso' : 'text-carbon'
                          }`}
                        >
                          {o.texto}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>

        <View className="mt-md gap-sm">
          <Boton
            titulo={t('Filtros.aplicar', {}, idioma)}
            onPress={() => onAplicar(borrador)}
            testID="filtros-aplicar"
          />
          <Boton
            titulo={t('Filtros.quitar', {}, idioma)}
            variante="secundario"
            onPress={() => onAplicar(FILTROS_VACIOS)}
            testID="filtros-quitar"
          />
        </View>
      </ScrollView>
    </View>
  );
}

/** Hoja inferior de filtros. Se monta al abrirse, así que parte siempre de los filtros aplicados. */
export function Filtros({ visible, onCerrar, ...resto }: Props) {
  // Con "Reducir movimiento" la hoja aparece sin deslizarse.
  const reducirMovimiento = useReducirMovimiento();
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reducirMovimiento ? 'none' : 'slide'}
      onRequestClose={onCerrar}
      statusBarTranslucent
    >
      <Hoja {...resto} onCerrar={onCerrar} />
    </Modal>
  );
}
