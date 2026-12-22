import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ReservaForm } from '@/components/reserva/ReservaForm';
import {
  Aviso,
  Boton,
  Cargando,
  ErrorCarga,
  FilaVolver,
  NoEncontrado,
} from '@/components/ui';
import { estadoCarga } from '@/hooks/estadoCarga';
import {
  type SalidaReserva,
  salidaReservable,
  useSalida,
} from '@/hooks/useSalida';
import { useInsetSuperior } from '@/hooks/useZonaSegura';
import { t, useIdioma } from '@/lib/i18n';

export default function PantallaReservar() {
  const { salida: salidaId, personas } = useLocalSearchParams<{
    salida: string;
    personas?: string;
  }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const idioma = useIdioma();
  const top = useInsetSuperior();
  const { bottom } = useSafeAreaInsets();
  const consulta = useSalida(salidaId);

  // Una vez abierto el formulario se queda con esos datos: al reservar, los cupos libres
  // bajan (por la propia reserva) y la pantalla no debe cambiar a "no disponible".
  const [fija, setFija] = useState<SalidaReserva | null>(null);
  if (!fija && consulta.data && salidaReservable(consulta.data)) {
    setFija(consulta.data);
  }

  const irAlTour = (s: SalidaReserva, aviso?: string) => {
    void queryClient.invalidateQueries({
      queryKey: ['tour', s.negocio.slug, s.tour.slug],
    });
    void queryClient.invalidateQueries({ queryKey: ['salida', s.id] });
    router.dismissTo({
      pathname: '/tour/[negocio]/[tour]',
      params: {
        negocio: s.negocio.slug,
        tour: s.tour.slug,
        ...(aviso ? { aviso } : {}),
      },
    });
  };

  const pedidas = Number.parseInt(personas ?? '', 10);

  if (fija) {
    return (
      <View style={{ paddingTop: top }} className="flex-1 bg-hueso">
        <FilaVolver idioma={idioma} />
        <ReservaForm
          salida={fija}
          personasIniciales={Number.isInteger(pedidas) ? pedidas : undefined}
          idioma={idioma}
          insetInferior={bottom}
          onSalidaNoDisponible={(codigo) => irAlTour(fija, codigo)}
          onVerReservas={() => router.replace('/reservas')}
        />
      </View>
    );
  }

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
                : t('Reserva.errorCarga')
            }
            etiquetaReintentar={t('Comun.reintentar')}
            onReintentar={() => void consulta.refetch()}
          />
        )}
      </View>
    );
  }

  const datos = consulta.data;
  if (!datos) return <NoEncontrado />;

  // Existe pero ya no se puede reservar: se avisa y se lleva al tour.
  const codigo = datos.libres > 0 ? 'SALIDA_NO_DISPONIBLE' : 'SIN_CUPO';
  return (
    <View style={{ paddingTop: top }} className="flex-1 bg-hueso">
      <FilaVolver idioma={idioma} />
      <View className="gap-md p-md">
        <Aviso variante="aviso" testID="salida-no-disponible">
          {t(`Reserva.errores.${codigo}`)}
        </Aviso>
        <Boton
          titulo={t('Reserva.verSalidas')}
          variante="secundario"
          onPress={() => irAlTour(datos)}
        />
      </View>
    </View>
  );
}
