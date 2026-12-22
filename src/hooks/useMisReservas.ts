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
//
// Precarga (corrección del paso 10): al guardar el token de una reserva nueva y al pasar a
// 'confirmada', `precargarMisReservas` deja cargada la consulta del conjunto de tokens
// actual con la MISMA queryKey y queryFn que la pantalla (`opcionesMisReservas`). Así, si
// el teléfono se reinicia sin red antes de abrir Mis reservas, la caché guardada ya tiene la
// reserva nueva. Si la precarga falla, no pasa nada (no afecta el pago ni muestra errores).
//
// Datos provisorios (decisión del paso 10): si cambia el conjunto de tokens (clave nueva)
// y no hay datos para esa clave (p. ej. sin red), se muestran como `placeholderData` las
// reservas ya guardadas en cualquier entrada `['mis-reservas', *]` de la caché, una por
// huella (gana la entrada actualizada más recientemente) y solo las de tokens que siguen
// guardados. Son provisorios: no se escriben en la caché ni en `pr.query`, no disparan la
// reconciliación de recordatorios y se reemplazan en cuanto llega la respuesta del
// servidor. Una reserva cuyo token no aparece en ninguna entrada simplemente no se ve
// hasta que vuelva la red.
import {
  onlineManager,
  type QueryClient,
  type RefetchOptions,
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

/**
 * Vuelve a consultar Mis reservas y el detalle (después de cancelar, por ejemplo). Por
 * defecto no rechaza aunque falle la recarga (así se puede llamar con `void`). Con
 * `{ throwOnError: true }` rechaza si falla alguna recarga que no quedó en pausa: lo usa
 * "Consultar el estado" de `CancelarReserva` para saber si de verdad se actualizó.
 */
export function invalidarReservas(
  queryClient: QueryClient,
  opciones?: Pick<RefetchOptions, 'throwOnError'>,
) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: [CLAVE_MIS_RESERVAS] }, opciones),
    queryClient.invalidateQueries(
      { queryKey: [CLAVE_RESERVA_SUELTA] },
      opciones,
    ),
  ]);
}

/**
 * queryKey y queryFn de Mis reservas para un conjunto de tokens. La usan la pantalla y la
 * precarga, así las dos escriben lo mismo en la caché: `ReservaGuardada[]`, sin tokens.
 */
function opcionesMisReservas(tokens: readonly string[]) {
  return {
    queryKey: [CLAVE_MIS_RESERVAS, huellaTokens([...tokens])],
    queryFn: async (): Promise<ReservaGuardada[]> => {
      const reservas = (await consultarReservas([...tokens])).map(sinToken);
      // Reconciliación de recordatorios (paso 11): solo acá, después de una respuesta
      // exitosa del servidor; nunca con datos de la caché restaurada ni tras un error.
      // No se espera: no demora la lista y nunca rechaza.
      void reconciliarRecordatorios(reservas);
      return reservas;
    },
  };
}

/**
 * Deja cargada en la caché la consulta de Mis reservas de los tokens guardados ahora (al
 * guardar el token de una reserva nueva y al confirmarse). Nunca rechaza ni registra nada:
 * si falla, Mis reservas la vuelve a pedir al abrirse.
 */
export async function precargarMisReservas(
  queryClient: QueryClient,
): Promise<void> {
  try {
    const tokens = await leerTokens();
    if (tokens.length === 0) return;
    // staleTime 0: siempre consulta (la reserva nueva pudo haber cambiado de estado).
    // prefetchQuery ignora el error y no reintenta.
    await queryClient.prefetchQuery({
      ...opcionesMisReservas(tokens),
      staleTime: 0,
    });
  } catch {
    // Nada: la precarga es una ayuda para el modo sin conexión, no parte del pago.
  }
}

/**
 * Reservas ya guardadas en la caché (cualquier `['mis-reservas', *]`) de los tokens dados,
 * una por huella, ganando la entrada actualizada más recientemente. undefined si no hay
 * ninguna. Solo para `placeholderData`: no escribe nada.
 */
export function reservasEnCache(
  queryClient: QueryClient,
  tokens: readonly string[],
): ReservaGuardada[] | undefined {
  const huellas = new Set(tokens.map(huellaToken));
  const consultas = queryClient
    .getQueryCache()
    .findAll({ queryKey: [CLAVE_MIS_RESERVAS] })
    .filter((q) => Array.isArray(q.state.data))
    .sort((a, b) => a.state.dataUpdatedAt - b.state.dataUpdatedAt);
  const porHuella = new Map<string, ReservaGuardada>();
  for (const q of consultas) {
    for (const r of q.state.data as ReservaGuardada[]) {
      if (huellas.has(r.huella)) porHuella.set(r.huella, r);
    }
  }
  return porHuella.size > 0 ? [...porHuella.values()] : undefined;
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

  // Datos provisorios mientras la clave nueva no tiene datos (ver el comentario de arriba).
  const provisorios = useCallback(
    () => (tokens ? reservasEnCache(queryClient, tokens) : undefined),
    [queryClient, tokens],
  );

  const consulta = useQuery({
    ...opcionesMisReservas(tokens ?? []),
    queryKey: [CLAVE_MIS_RESERVAS, huella],
    enabled: tokens !== null,
    staleTime: 0,
    placeholderData: provisorios,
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
  const encontrada = lista?.find((r) => r.huella === huella);
  // Con datos provisorios (otra entrada de la caché), que no esté no significa que no
  // exista: cuenta como todavía sin datos (cargando o sin conexión), no como "No
  // encontramos esa reserva".
  const sinDatosTodavia = !encontrada && mis.consulta.isPlaceholderData;
  return {
    reserva: encontrada ?? (lista && !sinDatosTodavia ? null : undefined),
    guardado,
    // Mientras se leen los tokens, la consulta está deshabilitada: cuenta como cargando.
    consulta: sinDatosTodavia
      ? { ...mis.consulta, isPending: true }
      : mis.consulta,
    refrescar: mis.refrescar,
  } as const;
}
