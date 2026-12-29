import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BarraReserva } from '@/components/tour/BarraReserva';
import { SalidaPicker } from '@/components/tour/SalidaPicker';
import {
  Aviso,
  Cargando,
  Enlace,
  ErrorCarga,
  FilaVolver,
  NoEncontrado,
  Vacio,
} from '@/components/ui';
import { estadoCarga } from '@/hooks/estadoCarga';
import { useTour } from '@/hooks/useTour';
import { useInsetSuperior } from '@/hooks/useZonaSegura';
import { formatearUSD } from '@/lib/dinero';
import { formatearDuracion } from '@/lib/fechas';
import { t, useIdioma } from '@/lib/i18n';
import { urlImagen } from '@/lib/imagenes';
import { enlaceWhatsApp } from '@/lib/texto';
import { OCULTO_AL_LECTOR } from '@/lib/ocultarAlLector';

// Avisos que puede traer la ruta al volver de reservar (?aviso=SIN_CUPO, ...).
const AVISOS_RESERVA = new Set([
  'SIN_CUPO',
  'SALIDA_NO_DISPONIBLE',
  'SALIDA_NO_EXISTE',
]);

// Igual que la web: el tope es el de reservaSchema (50) o los cupos libres de la salida.
const MAX_PERSONAS = 50;

function Dato({
  etiqueta,
  children,
  primero,
}: {
  etiqueta: string;
  children: React.ReactNode;
  primero?: boolean;
}) {
  return (
    <View
      accessible
      className={`flex-row flex-wrap justify-between gap-x-md py-sm ${
        primero ? '' : 'border-t border-lena'
      }`}
    >
      <Text className="font-body text-cuerpo text-hueso-suave">{etiqueta}</Text>
      <Text className="shrink font-label text-cuerpo text-hueso">
        {children}
      </Text>
    </View>
  );
}

function ContenidoTour() {
  const {
    negocio: negocioSlug,
    tour: tourSlug,
    ...params
  } = useLocalSearchParams<{
    negocio: string;
    tour: string;
    salida?: string;
    personas?: string;
    aviso?: string;
  }>();
  const router = useRouter();
  const idioma = useIdioma();
  const top = useInsetSuperior();
  const { bottom } = useSafeAreaInsets();
  const consulta = useTour(negocioSlug, tourSlug);

  // La salida y las personas del enlace se respetan solo mientras el usuario no elige otra.
  const [elegida, setElegida] = useState<string | null>(null);
  const [personasElegidas, setPersonas] = useState<number | null>(null);

  const estado = estadoCarga(consulta);
  if (estado !== 'datos') {
    return (
      <View style={{ paddingTop: top }} className="flex-1 bg-hueso">
        <FilaVolver idioma={idioma} />
        {estado === 'cargando' ? (
          <Cargando lineas={4} etiqueta={t('Comun.cargando')} />
        ) : (
          <ErrorCarga
            mensaje={
              estado === 'sinConexion'
                ? t('Red.sinConexionCorto')
                : t('Tour.error')
            }
            etiquetaReintentar={t('Comun.reintentar')}
            onReintentar={() => void consulta.refetch()}
          />
        )}
      </View>
    );
  }
  if (!consulta.data) return <NoEncontrado />;

  const { negocio, tour, salidas } = consulta.data;
  const nombre = idioma === 'en' ? tour.nombre_en : tour.nombre_es;
  const descripcion =
    idioma === 'en' ? tour.descripcion_en : tour.descripcion_es;
  const punto =
    (idioma === 'en' && tour.punto_encuentro_en) || tour.punto_encuentro;

  const conCupo = salidas.filter((s) => s.libres > 0);
  const idSalida = elegida ?? params.salida ?? null;
  const salida = conCupo.find((s) => s.id === idSalida) ?? null;

  const maximo = salida ? Math.min(MAX_PERSONAS, salida.libres) : MAX_PERSONAS;
  const pedidas = Number.parseInt(params.personas ?? '', 10);
  const inicial = Number.isInteger(pedidas) && pedidas >= 1 ? pedidas : 1;
  const personas = Math.min(personasElegidas ?? inicial, maximo);

  const total = tour.precio_cents * personas;
  // Mismo cálculo que `crear_reserva` y el asistente de la web.
  const deposito = Math.round((total * negocio.deposito_pct) / 100);

  const reservar = () => {
    if (!salida) return;
    router.push({
      pathname: '/reservar/[salida]',
      params: { salida: salida.id, personas: String(personas) },
    });
  };

  return (
    <View style={{ paddingTop: top }} className="flex-1 bg-hueso">
      <FilaVolver idioma={idioma} />
      <ScrollView className="flex-1" contentContainerClassName="pb-lg">
        <Image
          source={{ uri: urlImagen(tour.imagen_url) }}
          accessible={false}
          {...OCULTO_AL_LECTOR}
          resizeMode="cover"
          className="aspect-[4/3] w-full bg-borde"
        />

        <View className="bg-carbon px-md py-lg">
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.5}
            className="font-display text-titulo uppercase text-hueso"
          >
            {nombre}
          </Text>
          <Enlace
            href={{
              pathname: '/negocio/[negocio]',
              params: { negocio: negocio.slug },
            }}
            accessibilityLabel={negocio.nombre}
            onPress={() =>
              router.push({
                pathname: '/negocio/[negocio]',
                params: { negocio: negocio.slug },
              })
            }
            className="mt-sm min-h-[44px] justify-center self-start active:opacity-80"
          >
            <Text className="font-label text-etiqueta text-hueso-suave underline">
              {negocio.nombre}
            </Text>
          </Enlace>
          {descripcion ? (
            <Text className="font-body text-cuerpo text-hueso">
              {descripcion}
            </Text>
          ) : null}

          <View className="mt-md">
            <Dato etiqueta={t('Tour.precio')} primero>
              {formatearUSD(tour.precio_cents, idioma)}{' '}
              <Text className="font-body">{t('Comun.porPersona')}</Text>
            </Dato>
            <Dato etiqueta={t('Tour.duracion')}>
              {formatearDuracion(tour.duracion_min)}
            </Dato>
            {punto ? (
              <Dato etiqueta={t('Tour.puntoEncuentro')}>{punto}</Dato>
            ) : null}
          </View>
          <Text className="mt-sm font-body text-cuerpo text-hueso-suave">
            {t('Tour.deposito', { pct: negocio.deposito_pct })}
          </Text>
          <Text className="font-body text-cuerpo text-hueso-suave">
            {t('Tour.cancelacion', { horas: negocio.horas_cancelacion })}
          </Text>
        </View>

        <View className="mt-lg px-md">
          {params.aviso && AVISOS_RESERVA.has(params.aviso) ? (
            <View className="mb-md">
              <Aviso variante="error" testID="aviso-reserva">
                {t(`Reserva.errores.${params.aviso}`)}
              </Aviso>
            </View>
          ) : null}
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.5}
            className="mb-sm font-display text-subtitulo uppercase text-carbon"
          >
            {t('Tour.salidas')}
          </Text>
          {conCupo.length > 0 ? (
            <SalidaPicker
              salidas={salidas}
              seleccionadaId={salida?.id ?? null}
              onChange={setElegida}
              idioma={idioma}
            />
          ) : (
            <Vacio
              mensaje={t('Tour.sinSalidas')}
              accion={
                negocio.whatsapp
                  ? {
                      titulo: t('Comun.whatsapp'),
                      onPress: () =>
                        void Linking.openURL(enlaceWhatsApp(negocio.whatsapp!)),
                    }
                  : undefined
              }
            />
          )}
        </View>

        {conCupo.length > 0 ? (
          <View className="mt-lg px-md">
            <Text className="font-label text-etiqueta text-carbon">
              {t('Reserva.personas')}
            </Text>
            <View className="mt-1 flex-row items-center gap-sm">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Reserva.quitarUna')}
                accessibilityState={{ disabled: personas <= 1 }}
                disabled={personas <= 1}
                onPress={() => setPersonas(Math.max(1, personas - 1))}
                testID="personas-menos"
                className="h-[44px] w-[44px] items-center justify-center rounded-control border border-borde-control bg-superficie active:opacity-80"
              >
                <Text className="font-label text-[20px] text-carbon">−</Text>
              </Pressable>
              <Text
                accessibilityLiveRegion="polite"
                accessibilityLabel={t('Reserva.cantPersonas', { n: personas })}
                className="min-w-[40px] text-center font-label text-[18px] text-carbon"
                testID="personas-valor"
              >
                {personas}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Reserva.sumarUna')}
                accessibilityState={{ disabled: personas >= maximo }}
                disabled={personas >= maximo}
                onPress={() => setPersonas(Math.min(maximo, personas + 1))}
                testID="personas-mas"
                className="h-[44px] w-[44px] items-center justify-center rounded-control border border-borde-control bg-superficie active:opacity-80"
              >
                <Text className="font-label text-[20px] text-carbon">+</Text>
              </Pressable>
            </View>
            <Text className="mt-1 font-body text-etiqueta text-texto-suave">
              {t('Reserva.personasAyuda', { max: maximo })}
            </Text>
          </View>
        ) : null}
      </ScrollView>

      {conCupo.length > 0 ? (
        <BarraReserva
          totalCents={total}
          depositoCents={deposito}
          idioma={idioma}
          puedeReservar={salida !== null}
          onReservar={reservar}
          insetInferior={bottom}
        />
      ) : null}
    </View>
  );
}

// Un deep link nuevo al mismo tour (otros ?salida o ?personas) debe mandar sobre lo que el
// usuario eligió antes: la `key` descarta la selección local cuando cambian esos parámetros.
export default function PantallaTour() {
  const { salida, personas } = useLocalSearchParams<{
    salida?: string;
    personas?: string;
  }>();
  return <ContenidoTour key={`${salida ?? ''}|${personas ?? ''}`} />;
}
