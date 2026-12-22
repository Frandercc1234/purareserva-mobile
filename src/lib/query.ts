import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import {
  defaultShouldDehydrateQuery,
  type DehydrateOptions,
  onlineManager,
  QueryClient,
} from '@tanstack/react-query';
import { esTokenValido } from '@/lib/almacen';

export const CLAVE_QUERY = 'pr.query';

/** La caché guardada en el teléfono dura 7 días. */
export const MAX_EDAD_CACHE = 7 * 24 * 60 * 60 * 1000;

/** Súbela cuando cambie la forma de los datos guardados: descarta la caché vieja. */
export const VERSION_CACHE = '1';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      // Debe ser >= a la edad máxima de la caché persistida.
      gcTime: MAX_EDAD_CACHE,
      retry: 2,
    },
  },
});

export const persister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: CLAVE_QUERY,
});

/** Primer elemento de las queryKey del modo operador. El segundo es siempre el userId. */
export const CLAVE_NEGOCIO_PROPIO = 'negocio-propio';
export const CLAVE_AGENDA = 'agenda';
export const CLAVE_RESERVAS_OPERADOR = 'reservas-operador';

const CLAVES_OPERADOR: readonly unknown[] = [
  CLAVE_NEGOCIO_PROPIO,
  CLAVE_AGENDA,
  CLAVE_RESERVAS_OPERADOR,
];

/**
 * Borra de la caché lo del modo operador, menos lo de `userId` (null: borra todo). Una
 * consulta en vuelo se cancela al borrarla: su respuesta ya no vuelve a la caché. El
 * persister reescribe `pr.query` sin esas consultas.
 */
export function borrarDatosOperador(
  cliente: QueryClient,
  userId: string | null,
): void {
  cliente.removeQueries({
    predicate: ({ queryKey }) =>
      CLAVES_OPERADOR.includes(queryKey[0]) &&
      (userId === null || queryKey[1] !== userId),
  });
}

/**
 * true si el valor tiene algo que parezca un token de reserva: una propiedad `token` o
 * `tokens`, o un texto con el formato exacto de un token. Puede dar falsos positivos (un
 * texto cualquiera de 43 caracteres con ese alfabeto): en ese caso esa consulta solo deja
 * de guardarse en el teléfono, que es lo seguro.
 */
export function contieneToken(valor: unknown, profundidad = 0): boolean {
  if (profundidad > 10) return true; // demasiado anidado para revisarlo: no se guarda
  if (typeof valor === 'string') return esTokenValido(valor);
  if (valor === null || typeof valor !== 'object') return false;
  if (Array.isArray(valor)) {
    return valor.some((v) => contieneToken(v, profundidad + 1));
  }
  return Object.entries(valor).some(
    ([clave, v]) =>
      clave === 'token' ||
      clave === 'tokens' ||
      contieneToken(v, profundidad + 1),
  );
}

/**
 * Qué se guarda en `pr.query` (defensa en profundidad: ninguna consulta con tokens debería
 * llegar a la caché, pero si llega, no se escribe en el teléfono):
 * - solo consultas terminadas con éxito (lo de siempre de TanStack Query);
 * - nunca las marcadas con `meta: { persist: false }`;
 * - nunca las reservas del operador (nombres de clientes), aunque falte ese `meta`;
 * - nunca las que tengan un token en la clave o en los datos;
 * - nunca mutaciones: sus variables pueden llevar email y teléfono.
 * La consulta de estado del pago (cada 3 s) ni siquiera usa TanStack Query.
 */
export const opcionesDeshidratar: DehydrateOptions = {
  shouldDehydrateQuery: (query) =>
    defaultShouldDehydrateQuery(query) &&
    query.meta?.persist !== false &&
    query.queryKey[0] !== CLAVE_RESERVAS_OPERADOR &&
    !contieneToken(query.queryKey) &&
    !contieneToken(query.state.data),
  shouldDehydrateMutation: () => false,
};

// Las consultas se pausan sin conexión y siguen solas al volver.
onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((estado) => {
    setOnline(estado.isConnected !== false);
  }),
);
