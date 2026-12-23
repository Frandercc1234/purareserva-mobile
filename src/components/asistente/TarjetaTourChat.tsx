import { Image, Pressable, Text, View } from 'react-native';
import { useTextoGrande } from '@/hooks/useZonaSegura';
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
  // Con texto grande la miniatura pasa arriba, a todo el ancho, y los datos abajo.
  const apilada = useTextoGrande();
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
      <View
        testID="tarjeta-tour-fila"
        className={apilada ? 'gap-md p-md' : 'flex-row gap-md p-md'}
      >
        <Image
          source={{ uri: urlImagen(tour.imagen_url) }}
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          resizeMode="cover"
          className={`aspect-[4/3] rounded-control bg-borde ${
            apilada ? 'w-full' : 'w-[104px] self-start'
          }`}
        />
        <View className="flex-1 gap-1">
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
      </View>
    </Pressable>
  );
}
