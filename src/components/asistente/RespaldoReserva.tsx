import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import type { UIMessage } from 'ai';
import { BotonReservaChat } from '@/components/asistente/BotonReservaChat';
import { Escribiendo } from '@/components/asistente/Escribiendo';
import { Aviso, Boton } from '@/components/ui';
import { useConexion } from '@/hooks/useConexion';
import { salidaReservable, useSalida } from '@/hooks/useSalida';
import {
  bloquesDelMensaje,
  textoCrudoDelMensaje,
  tieneReservaLista,
} from '@/lib/asistente';
import { formatearFechaHora } from '@/lib/fechas';
import { t, useIdioma } from '@/lib/i18n';
import { reservaEscrita } from '@/lib/reservaEscrita';

/**
 * Respaldo de reserva escrita: el modelo puso la reserva como JSON en el texto en vez de
 * llamar a `preparar_reserva`. Solo con el mensaje terminado (`terminado`) y sin un
 * `preparar_reserva` exitoso. Se consulta la salida (con el uuid ya validado) y, si se puede
 * reservar, hay un botón al formulario con las personas limitadas a los cupos libres.
 * La pantalla y cada mensaje comparten la consulta (misma queryKey: no duplica pedidos).
 */
export function useRespaldoReserva(
  mensaje: UIMessage | undefined,
  terminado: boolean,
) {
  const escrita =
    terminado && mensaje?.role === 'assistant' && !tieneReservaLista(mensaje)
      ? reservaEscrita(textoCrudoDelMensaje(mensaje))
      : null;
  const consulta = useSalida(escrita?.salida_id ?? '', escrita !== null);
  const salida = consulta.data;
  const respaldo =
    escrita && salida && salidaReservable(salida)
      ? {
          salida,
          personas: Math.max(1, Math.min(escrita.personas, salida.libres)),
        }
      : null;
  return {
    escrita,
    respaldo,
    consultando: escrita !== null && consulta.isLoading,
    // Solo si no hay datos: un refresco fallido no debe tapar un botón ya válido.
    fallo: escrita !== null && consulta.isError && consulta.data === undefined,
    // Ya hay respuesta de la consulta (hay salida o se sabe que no existe).
    resuelta: escrita !== null && consulta.data !== undefined,
    reintentar: () => void consulta.refetch(),
  };
}

type Props = { mensaje: UIMessage; terminado: boolean };

export function RespaldoReserva({ mensaje, terminado }: Props) {
  const router = useRouter();
  const idioma = useIdioma();
  const conectado = useConexion();
  const { respaldo, consultando, fallo, resuelta, reintentar } =
    useRespaldoReserva(mensaje, terminado);

  const resumen = respaldo
    ? [
        idioma === 'en'
          ? respaldo.salida.tour.nombre_en
          : respaldo.salida.tour.nombre_es,
        formatearFechaHora(respaldo.salida.inicia_en, idioma),
        t('Reserva.cantPersonas', { n: respaldo.personas }),
      ].join(' · ')
    : null;

  // Anuncia el resultado una sola vez: el resumen si hay botón; si no se puede reservar y no
  // hay nada más que ver en el mensaje, que no pudo terminar.
  const anunciado = useRef(false);
  useEffect(() => {
    if (anunciado.current || !resuelta) return;
    anunciado.current = true;
    if (resumen) AccessibilityInfo.announceForAccessibility(resumen);
    else if (bloquesDelMensaje(mensaje).length === 0)
      AccessibilityInfo.announceForAccessibility(t('Asistente.noPudoTerminar'));
  }, [resuelta, resumen, mensaje]);

  // El fallo de la consulta también se anuncia (sin marcar `anunciado`: si el reintento
  // funciona, después se anuncia el resumen).
  useEffect(() => {
    if (fallo)
      AccessibilityInfo.announceForAccessibility(t('Asistente.noDisponible'));
  }, [fallo]);

  if (consultando) return <Escribiendo testID="asistente-consultando" />;
  if (fallo)
    return (
      <View className="items-start gap-sm" testID="asistente-respaldo-error">
        <Aviso variante="error">{t('Asistente.noDisponible')}</Aviso>
        <Boton
          titulo={t('Comun.reintentar')}
          variante="secundario"
          deshabilitado={!conectado}
          // Repite solo la consulta de la salida: no gasta cuota del asistente.
          onPress={reintentar}
        />
      </View>
    );
  if (!respaldo || !resumen) return null;
  return (
    <BotonReservaChat
      testID="asistente-respaldo-reserva"
      resumen={resumen}
      onPress={() =>
        router.push({
          pathname: '/reservar/[salida]',
          params: {
            salida: respaldo.salida.id,
            personas: String(respaldo.personas),
          },
        })
      }
    />
  );
}
