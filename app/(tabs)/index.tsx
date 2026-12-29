import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, RefreshControl, Text, TextInput, View } from 'react-native';
import { Filtros } from '@/components/tour/Filtros';
import { TourCard } from '@/components/tour/TourCard';
import { Boton, Cargando, Enlace, ErrorCarga, Vacio } from '@/components/ui';
import { estadoCarga } from '@/hooks/estadoCarga';
import { useSalidasProximas, useTours } from '@/hooks/useTours';
import { useInsetSuperior } from '@/hooks/useZonaSegura';
import {
  contarFiltros,
  diasConCupo,
  FILTROS_VACIOS,
  filtrarTours,
  type FiltrosTour,
} from '@/lib/filtros';
import { t, useIdioma } from '@/lib/i18n';
import type { TourLista } from '@/types/tour';

export default function Explorar() {
  const router = useRouter();
  const idioma = useIdioma();
  const top = useInsetSuperior();
  const tours = useTours();
  const salidas = useSalidasProximas();

  const [texto, setTexto] = useState('');
  const [filtros, setFiltros] = useState<FiltrosTour>(FILTROS_VACIOS);
  const [hojaAbierta, setHojaAbierta] = useState(false);
  const [refrescando, setRefrescando] = useState(false);

  const todos = tours.data;
  const salidasProximas = salidas.data;
  const activos = contarFiltros(filtros);

  const visibles = useMemo(
    () =>
      todos
        ? filtrarTours(todos, {
            texto,
            filtros,
            salidas: salidasProximas ?? [],
            idioma,
          })
        : [],
    [todos, texto, filtros, salidasProximas, idioma],
  );

  // Negocios activos reales: los de los tours activos que devuelve la base.
  const negocios = useMemo(() => {
    const porId = new Map<string, string>();
    for (const tour of todos ?? [])
      porId.set(tour.negocios.id, tour.negocios.nombre);
    return [...porId].map(([id, nombre]) => ({ id, nombre }));
  }, [todos]);
  const dias = useMemo(
    () => diasConCupo(salidasProximas ?? []),
    [salidasProximas],
  );

  const quitarFiltros = () => {
    setFiltros(FILTROS_VACIOS);
    setTexto('');
  };

  const refrescar = async () => {
    setRefrescando(true);
    await Promise.allSettled([tours.refetch(), salidas.refetch()]);
    setRefrescando(false);
  };

  const encabezado = (
    <View className="px-md">
      <View className="min-h-[44px] flex-row items-center justify-end">
        <Enlace
          href="/ajustes"
          accessibilityLabel={t('Ajustes.acceso')}
          onPress={() => router.push('/ajustes')}
          testID="boton-ajustes"
          className="-mr-sm min-h-[44px] min-w-[44px] items-center justify-center px-sm active:opacity-80"
        >
          <Text className="font-label text-cuerpo text-carbon">
            {t('Ajustes.acceso')}
          </Text>
        </Enlace>
      </View>
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.5}
        className="font-display text-titulo uppercase text-carbon"
      >
        {t('Explorar.titulo')}
      </Text>
      <Text className="mt-sm font-body text-cuerpo text-texto-suave">
        {t('Explorar.deposito')}
      </Text>

      <View
        className="mt-lg flex-row flex-wrap gap-sm"
        accessibilityRole="search"
      >
        <TextInput
          accessibilityLabel={t('Explorar.buscar')}
          placeholder={t('Explorar.buscarEjemplo')}
          placeholderTextColor="#564A3F"
          value={texto}
          onChangeText={setTexto}
          returnKeyType="search"
          autoCorrect={false}
          clearButtonMode="while-editing"
          testID="buscador"
          className="min-h-[44px] min-w-[160px] flex-1 rounded-control border border-borde-control bg-superficie px-3 py-2 font-body text-cuerpo text-carbon"
        />
        <Boton
          titulo={
            activos > 0
              ? t('Explorar.filtrosActivos', { n: activos })
              : t('Explorar.filtros')
          }
          variante="secundario"
          onPress={() => setHojaAbierta(true)}
          testID="boton-filtros"
        />
      </View>

      {tours.data ? (
        <Text
          accessibilityLiveRegion="polite"
          className="mb-sm mt-md font-label text-etiqueta text-texto-suave"
        >
          {t('Explorar.cantidad', { n: visibles.length })}
        </Text>
      ) : (
        <View className="h-md" />
      )}
    </View>
  );

  const estado = estadoCarga(tours);
  let vacio: React.ReactElement | undefined;
  if (estado === 'cargando') {
    vacio = <Cargando lineas={4} etiqueta={t('Comun.cargando')} />;
  } else if (estado === 'error' || estado === 'sinConexion') {
    vacio = (
      <ErrorCarga
        mensaje={
          estado === 'sinConexion'
            ? t('Red.sinConexionCorto')
            : t('Explorar.error')
        }
        etiquetaReintentar={t('Comun.reintentar')}
        onReintentar={() => void tours.refetch()}
      />
    );
  } else if (visibles.length === 0) {
    vacio = (
      <Vacio
        mensaje={t('Explorar.sinResultados')}
        accion={
          activos > 0 || texto
            ? { titulo: t('Filtros.quitar'), onPress: quitarFiltros }
            : undefined
        }
      />
    );
  }

  return (
    <View style={{ paddingTop: top }} className="flex-1 bg-hueso">
      <FlatList<TourLista>
        data={visibles}
        keyExtractor={(tour) => tour.id}
        ListHeaderComponent={encabezado}
        ListEmptyComponent={vacio}
        ItemSeparatorComponent={() => <View className="h-md" />}
        renderItem={({ item }) => (
          <View className="px-md">
            <TourCard
              tour={item}
              idioma={idioma}
              testID={`tour-${item.slug}`}
              href={{
                pathname: '/tour/[negocio]/[tour]',
                params: { negocio: item.negocios.slug, tour: item.slug },
              }}
              onPress={() =>
                router.push({
                  pathname: '/tour/[negocio]/[tour]',
                  params: { negocio: item.negocios.slug, tour: item.slug },
                })
              }
            />
          </View>
        )}
        contentContainerStyle={{ paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl refreshing={refrescando} onRefresh={refrescar} />
        }
      />

      <Filtros
        visible={hojaAbierta}
        valor={filtros}
        negocios={negocios}
        dias={dias}
        idioma={idioma}
        onAplicar={(nuevo) => {
          setFiltros(nuevo);
          setHojaAbierta(false);
        }}
        onCerrar={() => setHojaAbierta(false)}
      />
    </View>
  );
}
