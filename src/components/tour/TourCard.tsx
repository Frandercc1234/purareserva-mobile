import type { Href } from 'expo-router';
import { Image, Text, View } from 'react-native';
import { Enlace } from '@/components/ui/Enlace';
import { useTextoGrande } from '@/hooks/useZonaSegura';
import { formatearUSD } from '@/lib/dinero';
import { formatearDuracion } from '@/lib/fechas';
import { type Idioma, t } from '@/lib/i18n';
import { urlImagen } from '@/lib/imagenes';
import type { TourLista } from '@/types/tour';
import { OCULTO_AL_LECTOR } from '@/lib/ocultarAlLector';

type Props = {
  tour: TourLista;
  idioma: Idioma;
  /** A dónde lleva: en la web es el href del enlace. */
  href: Href | string;
  onPress: () => void;
  testID?: string;
};

// Única sombra de DESIGN.md: una línea inferior casi invisible.
const linea = { boxShadow: '0 1px 0 rgba(27, 20, 16, 0.08)' } as const;

/** Etiqueta de lector de pantalla: una sola unidad con todos los datos. */
export function etiquetaTour(tour: TourLista, idioma: Idioma): string {
  const nombre = idioma === 'en' ? tour.nombre_en : tour.nombre_es;
  return [
    nombre,
    tour.negocios.nombre,
    `${formatearUSD(tour.precio_cents, idioma)} ${t('Comun.porPersona', {}, idioma)}`,
    formatearDuracion(tour.duracion_min),
  ].join(', ');
}

export function TourCard({ tour, idioma, href, onPress, testID }: Props) {
  const apilado = useTextoGrande();
  const nombre = idioma === 'en' ? tour.nombre_en : tour.nombre_es;
  const precio = formatearUSD(tour.precio_cents, idioma);
  const duracion = formatearDuracion(tour.duracion_min);
  const porPersona = t('Comun.porPersona', {}, idioma);

  return (
    <Enlace
      href={href}
      accessibilityLabel={etiquetaTour(tour, idioma)}
      onPress={onPress}
      style={linea}
      testID={testID}
      className="overflow-hidden rounded-tarjeta border border-borde bg-superficie active:opacity-80"
    >
      <Image
        source={{ uri: urlImagen(tour.imagen_url) }}
        accessible={false}
        {...OCULTO_AL_LECTOR}
        resizeMode="cover"
        className="aspect-[4/3] w-full bg-borde"
      />
      <View className="p-md">
        <Text
          maxFontSizeMultiplier={1.5}
          className="mb-1 font-display text-subtitulo uppercase text-carbon"
        >
          {nombre}
        </Text>
        <Text className="font-label text-etiqueta text-texto-suave">
          {tour.negocios.nombre}
        </Text>
        {apilado ? (
          // Con texto grande: precio y duración en líneas separadas, sin punto.
          <View>
            <Text className="font-label text-cuerpo text-carbon">
              {precio}{' '}
              <Text className="font-body text-texto-suave">{porPersona}</Text>
            </Text>
            <Text className="font-label text-cuerpo text-carbon">
              {duracion}
            </Text>
          </View>
        ) : (
          <Text className="font-label text-cuerpo text-carbon">
            {precio}{' '}
            <Text className="font-body text-texto-suave">{porPersona}</Text>
            <Text className="font-body">{' · '}</Text>
            {duracion}
          </Text>
        )}
      </View>
    </Enlace>
  );
}
