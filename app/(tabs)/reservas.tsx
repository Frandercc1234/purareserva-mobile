import { useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { TarjetaReserva } from '@/components/reserva/TarjetaReserva';
import { Aviso, Cargando, ErrorCarga, Vacio } from '@/components/ui';
import { estadoCarga } from '@/hooks/estadoCarga';
import { useMisReservas } from '@/hooks/useMisReservas';
import { useInsetSuperior } from '@/hooks/useZonaSegura';
import { t, useIdioma } from '@/lib/i18n';
import type { ReservaGuardada } from '@/lib/misReservas';

export default function MisReservas() {
  const router = useRouter();
  const idioma = useIdioma();
  const top = useInsetSuperior();
  const { consulta, reservas, tokenDe, refrescar } = useMisReservas();
  const [refrescando, setRefrescando] = useState(false);

  const alRefrescar = async () => {
    setRefrescando(true);
    try {
      await refrescar();
    } finally {
      setRefrescando(false);
    }
  };

  const abrir = (r: ReservaGuardada) => {
    const token = tokenDe(r.huella);
    if (!token) return;
    // El token va solo en la ruta local de la app (como el enlace del correo de la web).
    router.push({ pathname: '/reserva/[token]', params: { token } });
  };

  const estado = estadoCarga({ ...consulta, data: reservas });
  // Hay datos (de la caché) pero la última consulta falló: se muestran igual con un aviso.
  const fallo = estado === 'datos' && consulta.isError;

  const encabezado = (
    <View className="gap-md px-md pb-md pt-sm">
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.5}
        className="font-display text-titulo uppercase text-carbon"
      >
        {t('Tabs.reservas')}
      </Text>
      {fallo ? (
        <Aviso variante="aviso" testID="aviso-no-actualizo">
          {t('MisReservas.noSeActualizo')}
        </Aviso>
      ) : null}
    </View>
  );

  let vacio: React.ReactElement | undefined;
  if (estado === 'cargando') {
    vacio = <Cargando lineas={4} etiqueta={t('Comun.cargando')} />;
  } else if (estado === 'error' || estado === 'sinConexion') {
    vacio = (
      <ErrorCarga
        mensaje={
          estado === 'sinConexion'
            ? t('Red.sinConexionCorto')
            : t('MisReservas.errorCarga')
        }
        etiquetaReintentar={t('Comun.reintentar')}
        onReintentar={() => void refrescar()}
      />
    );
  } else {
    vacio = (
      <Vacio
        mensaje={t('MisReservas.vacio')}
        accion={{
          titulo: t('Comun.verTours'),
          onPress: () => router.push('/'),
        }}
        testID="mis-reservas-vacio"
      />
    );
  }

  return (
    <View style={{ paddingTop: top }} className="flex-1 bg-hueso">
      <FlatList<ReservaGuardada>
        data={reservas ?? []}
        keyExtractor={(r) => r.huella}
        ListHeaderComponent={encabezado}
        ListEmptyComponent={vacio}
        ItemSeparatorComponent={() => <View className="h-md" />}
        renderItem={({ item }) => (
          <View className="px-md">
            <TarjetaReserva
              reserva={item}
              idioma={idioma}
              onPress={() => abrir(item)}
            />
          </View>
        )}
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={() => void alRefrescar()}
          />
        }
        testID="lista-mis-reservas"
      />
    </View>
  );
}
