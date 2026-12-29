import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image, Linking, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TourCard } from '@/components/tour/TourCard';
import {
  Boton,
  Cargando,
  ErrorCarga,
  FilaVolver,
  NoEncontrado,
  Vacio,
} from '@/components/ui';
import { estadoCarga } from '@/hooks/estadoCarga';
import { useNegocio } from '@/hooks/useNegocio';
import { useInsetSuperior } from '@/hooks/useZonaSegura';
import { t, useIdioma } from '@/lib/i18n';
import { urlImagen } from '@/lib/imagenes';
import { enlaceWhatsApp } from '@/lib/texto';
import { OCULTO_AL_LECTOR } from '@/lib/ocultarAlLector';

export default function PantallaNegocio() {
  const { negocio: slug } = useLocalSearchParams<{ negocio: string }>();
  const router = useRouter();
  const idioma = useIdioma();
  const top = useInsetSuperior();
  const { bottom } = useSafeAreaInsets();
  const consulta = useNegocio(slug);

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
                : t('Negocio.error')
            }
            etiquetaReintentar={t('Comun.reintentar')}
            onReintentar={() => void consulta.refetch()}
          />
        )}
      </View>
    );
  }
  if (!consulta.data) return <NoEncontrado />;

  const { negocio, tours } = consulta.data;
  const descripcion =
    idioma === 'en' ? negocio.descripcion_en : negocio.descripcion_es;
  // Portada del negocio o, si no tiene, la imagen del primer tour.
  const portada = urlImagen(
    negocio.portada_url ?? tours[0]?.imagen_url ?? null,
  );

  return (
    <View style={{ paddingTop: top }} className="flex-1 bg-hueso">
      <FilaVolver idioma={idioma} />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 24 + bottom }}
      >
        <Image
          source={{ uri: portada }}
          accessible={false}
          {...OCULTO_AL_LECTOR}
          resizeMode="cover"
          className="aspect-[4/3] w-full bg-borde"
        />
        <View className="items-start gap-md bg-carbon px-md py-lg">
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.5}
            className="font-display text-titulo uppercase text-hueso"
          >
            {negocio.nombre}
          </Text>
          {descripcion ? (
            <Text className="font-body text-cuerpo text-hueso">
              {descripcion}
            </Text>
          ) : null}
          {negocio.whatsapp ? (
            <Boton
              titulo={t('Comun.whatsapp')}
              variante="sobre-oscuro"
              onPress={() =>
                void Linking.openURL(enlaceWhatsApp(negocio.whatsapp!))
              }
            />
          ) : null}
        </View>

        <View className="mt-lg px-md">
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.5}
            className="mb-sm font-display text-subtitulo uppercase text-carbon"
          >
            {t('Negocio.tours')}
          </Text>
          {tours.length === 0 ? (
            <Vacio mensaje={t('Negocio.sinTours')} />
          ) : (
            <View className="gap-md">
              {tours.map((tour) => (
                <TourCard
                  key={tour.id}
                  tour={{
                    ...tour,
                    negocios: {
                      id: negocio.id,
                      slug: negocio.slug,
                      nombre: negocio.nombre,
                    },
                  }}
                  idioma={idioma}
                  testID={`tour-${tour.slug}`}
                  href={{
                    pathname: '/tour/[negocio]/[tour]',
                    params: { negocio: negocio.slug, tour: tour.slug },
                  }}
                  onPress={() =>
                    router.push({
                      pathname: '/tour/[negocio]/[tour]',
                      params: { negocio: negocio.slug, tour: tour.slug },
                    })
                  }
                />
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
