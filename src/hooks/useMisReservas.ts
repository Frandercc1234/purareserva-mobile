// Mis reservas y detalle (paso 10, sección 8.5 del plano).
//
// Seguridad (regla crítica): ningún token entra a la caché de TanStack Query, que se
// guarda en el teléfono como `pr.query`.
// - Los tokens se leen de SecureStore (`leerTokens`) y quedan solo en el estado de React.
// - La queryKey usa la huella del conjunto de tokens (`['mis-reservas', huella]`).
// - La queryFn convierte cada reserva a `ReservaGuardada` (sin `token`) antes de devolverla.
// - Además, `opcionesDeshidratar` (query.ts) descarta cualquier consulta que tenga un token.
//
// Un token guardado que el servidor no devuelve (la reserva ya no existe o el token no es
// de esta base) NO se borra del teléfono: simplemente no aparece en la lista. Así, una falla
// momentánea del servidor nunca hace perder reservas. Si se abre su detalle, se ve "No
// encontramos esa reserva".
import {
  onlineManager,
  type QueryClient,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import {
  esTokenValido,
  huellaToken,
  huellaTokens,
  leerTokens,
} from '@/lib/almacen';
import { consultarReservas } from '@/lib/api';
import {
  ordenarReservas,
  type ReservaGuardada,
  sinToken,
} from '@/lib/misReservas';
import { reconciliarRecordatorios } from '@/lib/notificaciones';

export const CLAVE_MIS_RESERVAS = 'mis-reservas';
const CLAVE_RESERVA_SUELTA = 'reserva';

/** Vuelve a consultar Mis reservas y el detalle (después de cancelar, por ejemplo). */
export function invalidarReservas(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: [CLAVE_MIS_RESERVAS] }),
    queryClient.invalidateQueries({ queryKey: [CLAVE_RESERVA_SUELTA] }),
  ]);
}

/**
 * Reservas de los tokens guardados en este teléfono. Se vuelve a consultar cada vez que la
 * pantalla toma el foco (staleTime 0). Sin conexión muestra lo guardado en la caché.
 */
export function useMisReservas() {
  const queryClient = useQueryClient();
  // null mientras no se leyó SecureStore. Nunca se pasa a la caché.
  const [tokens, setTokens] = useState<string[] | null>(null);
  // Copia para los callbacks asíncronos del foco (se actualiza junto con `setTokens`).
  const tokensRef = useRef<string[] | null>(null);
  const huella = tokens ? huellaTokens(tokens) : null;

  const consulta = useQuery({
    queryKey: [CLAVE_MIS_RESERVAS, huella],
    enabled: tokens !== null,
    staleTime: 0,
    queryFn: async (): Promise<ReservaGuardada[]> => {
      const reservas = (await consultarReservas(tokens ?? [])).map(sinToken);
      // Reconciliación de recordatorios (paso 11): solo acá, después de una respuesta
      // exitosa del servidor; nunca con datos de la caché restaurada ni tras un error.
      reconciliarRecordatorios(reservas);
      return reservas;
    },
  });

  /** Vuelve a leer los tokens. true si cambiaron (la consulta nueva arranca sola). */
  const releerTokens = useCallback(async () => {
    const leidos = await leerTokens();
    const actuales = tokensRef.current;
    if (actuales && huellaTokens(actuales) === huellaTokens(leidos))
      return false;
    tokensRef.current = leidos;
    setTokens(leidos);
    return true;
  }, []);

  // Al tomar el foco: se releen los tokens (pudo haberse agregado una reserva) y, si son
  // los mismos, se vuelve a consultar el servidor.
  useFocusEffect(
    useCallback(() => {
      let vivo = true;
      void releerTokens().then((cambiaron) => {
        if (!vivo || cambiaron || !tokensRef.current) return;
        void queryClient.refetchQueries({
          queryKey: [CLAVE_MIS_RESERVAS, huellaTokens(tokensRef.current)],
          type: 'active',
        });
      });
      return () => {
        vivo = false;
      };
    }, [queryClient, releerTokens]),
  );

  /**
   * Para el pull-to-refresh y "Reintentar". Sin conexión termina enseguida: una consulta
   * en pausa no resuelve hasta que vuelve la red y el indicador quedaría girando.
   */
  const refrescar = useCallback(async () => {
    const cambiaron = await releerTokens();
    if (!cambiaron && onlineManager.isOnline()) await consulta.refetch();
  }, [consulta, releerTokens]);

  const { data } = consulta;

  const reservas = useMemo(
    () => (data ? ordenarReservas(data) : undefined),
    [data],
  );

  /** Token guardado de una reserva de la lista (solo en memoria, para navegar). */
  const tokenDe = useCallback(
    (h: string) => tokens?.find((t) => huellaToken(t) === h),
    [tokens],
  );

  return { consulta, reservas, tokens, tokenDe, refrescar };
}

/**
 * Una reserva por el token de la ruta `reserva/[token]`.
 * - Token con formato inválido: `reserva` null ("No encontramos esa reserva").
 * - Token guardado: sale de la consulta de Mis reservas (funciona sin conexión).
 * - Token no guardado (p. ej. un enlace): se consulta solo ese token. Esa consulta no se
 *   guarda en el teléfono (`persist: false`) y tampoco guarda el token.
 * `reserva` es undefined mientras no hay datos, null si no existe.
 */
export function useReserva(token: string) {
  const valido = esTokenValido(token);
  const huella = valido ? huellaToken(token) : '';
  const mis = useMisReservas();
  const guardado = mis.tokens === null ? null : mis.tokens.includes(token);

  const suelta = useQuery({
    queryKey: [CLAVE_RESERVA_SUELTA, huella],
    enabled: valido && guardado === false,
    staleTime: 0,
    meta: { persist: false },
    queryFn: async (): Promise<ReservaGuardada | null> => {
      const [r] = await consultarReservas([token]);
      return r ? sinToken(r) : null;
    },
  });

  if (!valido) {
    return {
      reserva: null,
      guardado: false,
      consulta: { isPending: false, isError: false, fetchStatus: 'idle' },
      refrescar: async () => undefined,
    } as const;
  }
  if (guardado === false) {
    return {
      reserva: suelta.data,
      guardado,
      consulta: suelta,
      refrescar: async () => {
        if (onlineManager.isOnline()) await suelta.refetch();
      },
    } as const;
  }
  const lista = mis.consulta.data;
  return {
    reserva: lista
      ? (lista.find((r) => r.huella === huella) ?? null)
      : undefined,
    guardado,
    // Mientras se leen los tokens, la consulta está deshabilitada: cuenta como cargando.
    consulta: mis.consulta,
    refrescar: mis.refrescar,
  } as const;
}
