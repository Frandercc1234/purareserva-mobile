import { Image, Pressable, Text, View } from 'react-native';
import { t } from '@/lib/i18n';
import { urlImagen } from '@/lib/imagenes';
import type { TourParaChat } from '@/lib/asistente';

type Props = {
  tour: TourParaChat;
  onPress: () => void;
  testID?: string;
};

// Única sombra de DESIGN.md: una línea inferior casi invisible.
const linea = { boxShadow: '0 1px 0 rgba(27, 20, 16, 0.08)' } as const;

/** Tarjeta de un tour que encontró el asistente. Tocarla abre el tour. */
export function TarjetaTourChat({ tour, onPress, testID }: Props) {
  const proxima = tour.salidas[0];
  const textoProxima = proxima
    ? t('Asistente.proxima', {
        fecha: proxima.fecha_hora_texto,
        cupos: t('Tour.cupos', { n: proxima.cupos }),
      })
    : null;

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={[
        tour.tour,
        tour.negocio,
        tour.precio_texto,
        tour.duracion_texto,
        textoProxima,
      ]
        .filter(Boolean)
        .join(', ')}
      onPress={onPress}
      style={linea}
      testID={testID}
      className="w-full self-start overflow-hidden rounded-tarjeta border border-borde bg-superficie active:opacity-80"
    >
      <Image
        source={{ uri: urlImagen(tour.imagen_url) }}
        accessible={false}
        resizeMode="cover"
        className="aspect-[4/3] w-full bg-borde"
      />
      <View className="gap-1 p-md">
        <Text
          maxFontSizeMultiplier={1.5}
          className="font-display text-subtitulo uppercase text-carbon"
        >
          {tour.tour}
        </Text>
        <Text className="font-label text-etiqueta text-texto-suave">
          {tour.negocio}
        </Text>
        <Text className="font-label text-cuerpo text-carbon">
          {tour.precio_texto}
          <Text className="font-body">{` · ${tour.duracion_texto}`}</Text>
        </Text>
        {textoProxima ? (
          <Text className="font-body text-etiqueta text-exito">
            {textoProxima}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}
