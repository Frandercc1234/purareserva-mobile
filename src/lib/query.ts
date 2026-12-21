import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { onlineManager, QueryClient } from '@tanstack/react-query';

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

// Las consultas se pausan sin conexión y siguen solas al volver.
onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((estado) => {
    setOnline(estado.isConnected !== false);
  }),
);
