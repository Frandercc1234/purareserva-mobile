import { onlineManager } from '@tanstack/react-query';
import { Redirect, Stack } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import {
  ReservaFila,
  type ReservaOperadorFila,
} from '@/components/operador/ReservaFila';
import {
  Aviso,
  Cargando,
  ErrorCarga,
  FilaVolver,
  Vacio,
} from '@/components/ui';
import { estadoCarga } from '@/hooks/estadoCarga';
import { useNegocioPropio } from '@/hooks/useNegocioPropio';
import { useReservasOperador } from '@/hooks/useReservasOperador';
import { useSesionDueno } from '@/hooks/useSesionDueno';
import { useInsetSuperior } from '@/hooks/useZonaSegura';
import { type Idioma, t, useIdioma } from '@/lib/i18n';

const FILTROS = [
  'todas',
  'confirmada',
  'pendiente_pago',
  'cancelada',
  'reembolsada',
  'expirada',
] as const;
type Filtro = (typeof FILTROS)[number];

function ListaReservas({ idioma, top }: { idioma: Idioma; top: number }) {
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const negocio = useNegocioPropio();
  const consulta = useReservasOperador(filtro);
  const [refrescando, setRefrescando] = useState(false);

  const refrescar = async () => {
    setRefrescando(true);
    try {
      // Sin conexión un refetch queda en pausa y el spinner giraría sin fin.
      if (!onlineManager.isOnline()) return;
      // refetch ignora `enabled`: sin negocio solo se refresca la consulta del negocio.
      if (negocio.data) await consulta.refetch();
      else await negocio.refetch();
    } finally {
      setRefrescando(false);
    }
  };

  const estadoNegocio = estadoCarga(negocio);
  const estado = estadoCarga(consulta);

  const encabezado = (
    <View className="gap-md px-md pb-md">
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.5}
        className="font-display text-titulo uppercase text-carbon"
      >
        {t('Operador.reservas.titulo', {}, idioma)}
      </Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t('Operador.reservas.filtrarPor', {}, idioma)}
        className="flex-row flex-wrap gap-sm"
        testID="filtros-estado"
      >
        {FILTROS.map((f) => {
          const elegido = f === filtro;
          const etiqueta = t(`Operador.reservas.filtros.${f}`, {}, idioma);
          return (
            <Pressable
              key={f}
              accessibilityRole="radio"
              accessibilityLabel={etiqueta}
              accessibilityState={{ selected: elegido, checked: elegido }}
              onPress={() => setFiltro(f)}
              testID={`filtro-${f}`}
              className={`min-h-[44px] justify-center rounded-control border px-3 py-2 ${
                elegido
                  ? 'border-carbon bg-carbon'
                  : 'border-borde-control bg-superficie active:opacity-80'
              }`}
            >
              <Text
                className={`font-label text-etiqueta ${
                  elegido ? 'text-hueso' : 'text-carbon'
                }`}
              >
                {etiqueta}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {consulta.data !== undefined && consulta.isError ? (
        <Aviso variante="aviso" testID="aviso-no-actualizo">
          {t('Operador.noSeActualizo', {}, idioma)}
        </Aviso>
      ) : null}
    </View>
  );

  let vacio: React.ReactElement;
  if (estadoNegocio === 'cargando') {
    vacio = <Cargando lineas={4} etiqueta={t('Comun.cargando', {}, idioma)} />;
  } else if (estadoNegocio !== 'datos') {
    vacio = (
      <ErrorCarga
        mensaje={
          estadoNegocio === 'sinConexion'
            ? t('Red.sinConexionCorto', {}, idioma)
            : t('Operador.errorCarga', {}, idioma)
        }
        etiquetaReintentar={t('Comun.reintentar', {}, idioma)}
        onReintentar={() => void refrescar()}
      />
    );
  } else if (!negocio.data) {
    // La cuenta existe pero no tiene negocio: la app no lo crea.
    vacio = (
      <View className="px-md">
        <Aviso variante="info" testID="sin-negocio">
          {t('Operador.sinNegocio', {}, idioma)}
        </Aviso>
      </View>
    );
  } else if (estado === 'cargando') {
    vacio = <Cargando lineas={4} etiqueta={t('Comun.cargando', {}, idioma)} />;
  } else if (estado === 'error' || estado === 'sinConexion') {
    vacio = (
      <ErrorCarga
        mensaje={
          estado === 'sinConexion'
            ? t('Red.sinConexionCorto', {}, idioma)
            : t('Operador.reservas.errorCarga', {}, idioma)
        }
        etiquetaReintentar={t('Comun.reintentar', {}, idioma)}
        onReintentar={() => void refrescar()}
      />
    );
  } else {
    vacio = (
      <Vacio
        mensaje={t('Operador.reservas.vacio', {}, idioma)}
        testID="reservas-operador-vacio"
      />
    );
  }

  return (
    <View style={{ paddingTop: top }} className="flex-1 bg-hueso">
      <FilaVolver idioma={idioma} />
      <FlatList<ReservaOperadorFila>
        data={consulta.data ?? []}
        keyExtractor={(r) => r.id}
        ListHeaderComponent={encabezado}
        ListEmptyComponent={vacio}
        ItemSeparatorComponent={() => <View className="h-md" />}
        renderItem={({ item }) => (
          <View className="px-md">
            <ReservaFila reserva={item} idioma={idioma} />
          </View>
        )}
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={() => void refrescar()}
          />
        }
        testID="lista-reservas-operador"
      />
    </View>
  );
}

/** Reservas del negocio propio, solo lectura. Sin sesión vuelve a la pestaña Operador. */
export default function ReservasOperador() {
  const idioma = useIdioma();
  const top = useInsetSuperior();
  const sesion = useSesionDueno();

  let contenido: React.ReactElement;
  if (sesion.estado === 'cargando') {
    contenido = (
      <View style={{ paddingTop: top }} className="flex-1 bg-hueso">
        <Cargando lineas={4} etiqueta={t('Comun.cargando', {}, idioma)} />
      </View>
    );
  } else if (sesion.estado === 'sin-sesion') {
    contenido = <Redirect href="/operador" />;
  } else {
    contenido = <ListaReservas idioma={idioma} top={top} />;
  }

  // Sin encabezado nativo: la pantalla trae su propia fila "Volver" (como tour y negocio).
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      {contenido}
    </>
  );
}
