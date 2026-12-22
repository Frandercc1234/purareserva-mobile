// Precarga de Mis reservas (corrección del paso 10), de punta a punta:
// reservar -> confirmar -> NO abrir Mis reservas -> reinicio sin red con un QueryClient
// nuevo restaurado desde lo que escribió el persister real (AsyncStorage simulado).
// fetch simulado y tokens inventados (43 caracteres con el formato real): nunca sale a la
// red ni crea reservas reales.
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import {
  persistQueryClientRestore,
  persistQueryClientSave,
} from '@tanstack/react-query-persist-client';
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Platform } from 'react-native';
import { usePagoReserva } from '@/hooks/usePagoReserva';
import { CLAVE_TOKENS, esTokenValido, huellaTokens } from '@/lib/almacen';
import { cambiarIdioma } from '@/lib/i18n';
import { sinToken } from '@/lib/misReservas';
import {
  CLAVE_QUERY,
  MAX_EDAD_CACHE,
  opcionesDeshidratar,
  persister,
  VERSION_CACHE,
} from '@/lib/query';
import type { ReservaMovil } from '@/types/reserva';
import MisReservas from '../../app/(tabs)/reservas';
import {
  ID_SALIDA,
  reservaMovil,
  responder,
  SITIO,
  TOKEN,
  URL_PAGO,
} from './pago';

// Usa temporizadores reales (el persister escribe con throttle y el pago consulta cada 3 s).
jest.setTimeout(20_000);

const TOKEN_VIEJO = 'tokenViejoInventadoParaPruebas'.padEnd(43, 'V');

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
let mockConectado = true;
jest.mock('@/hooks/useConexion', () => ({
  useConexion: () => mockConectado,
}));
const mockMemoria = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockMemoria.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    mockMemoria.set(k, v);
  }),
}));
// iOS: openBrowserAsync resuelve al cerrar el navegador.
jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(async () => ({ type: 'dismiss' })),
}));
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return {
    useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(cb, [cb]),
  };
});

// Reserva anterior (ya guardada) y la nueva, que empieza pendiente y se confirma.
const vieja: ReservaMovil = {
  ...reservaMovil('confirmada', TOKEN_VIEJO),
  inicia_en: '2099-12-30T14:00:00Z',
  tour: {
    ...reservaMovil('confirmada').tour,
    nombre_es: 'Catamarán al atardecer',
  },
};
let estadoNueva: ReservaMovil['estado'];
/** Si es true, /consultar con más de un token falla (la precarga no llega a guardar). */
let fallaPrecarga: boolean;

const fetchMock = jest.fn(async (url: string, init: RequestInit) => {
  if (url === `${SITIO}/api/movil/reservas`) {
    return responder(200, {
      token: TOKEN,
      url_pago: URL_PAGO,
      expira_en: '2099-01-01T00:00:00Z',
    });
  }
  if (url === `${SITIO}/api/movil/reservas/consultar`) {
    const { tokens } = JSON.parse(init.body as string) as { tokens: string[] };
    if (fallaPrecarga && tokens.length > 1) {
      return responder(500, { error: 'DESCONOCIDO' });
    }
    const todas = [vieja, reservaMovil(estadoNueva, TOKEN)];
    return responder(200, {
      reservas: todas.filter((r) => tokens.includes(r.token)),
    });
  }
  throw new Error(`Ruta no simulada: ${url}`);
});

const datos = {
  salida_id: ID_SALIDA,
  nombre: 'Laura Jiménez',
  email: 'laura@example.com',
  telefono: '+1 555 123 4567',
  personas: 2,
  idioma: 'es' as const,
};

let clientes: QueryClient[];
function nuevoCliente() {
  // Mismo gcTime que la app (query.ts): lo precargado sin pantalla no se borra enseguida.
  const c = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: MAX_EDAD_CACHE } },
  });
  clientes.push(c);
  return c;
}

let consola: jest.SpyInstance[];

beforeEach(async () => {
  jest.clearAllMocks();
  mockMemoria.clear();
  await AsyncStorage.clear();
  mockConectado = true;
  onlineManager.setOnline(true);
  estadoNueva = 'pendiente_pago';
  fallaPrecarga = false;
  clientes = [];
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  process.env.EXPO_PUBLIC_SITIO_URL = SITIO;
  Platform.OS = 'ios';
  await cambiarIdioma('es');
  consola = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
    jest.spyOn(console, m),
  );
});

afterEach(() => {
  // Nada en la consola, y menos un token.
  for (const espia of consola) {
    expect(espia).not.toHaveBeenCalled();
    espia.mockRestore();
  }
  for (const c of clientes) c.clear();
  onlineManager.setOnline(true);
});

/** Reserva y confirma con el hook real, sin abrir nunca Mis reservas. */
async function reservarYConfirmar(cliente: QueryClient) {
  const { result } = await renderHook(
    () =>
      usePagoReserva({ onSalidaNoDisponible: jest.fn(), onCampos: jest.fn() }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={cliente}>{children}</QueryClientProvider>
      ),
    },
  );
  await act(async () => {
    await result.current.pagar(datos);
  });
  // Cerró el navegador: consulta cada 3 s. El webhook confirma.
  await waitFor(() => expect(result.current.fase).toBe('esperando'));
  estadoNueva = 'confirmada';
  await waitFor(() => expect(result.current.fase).toBe('confirmada'), {
    timeout: 5_000,
  });
  return result;
}

/** Lo que de verdad escribe el persister en AsyncStorage, con las opciones de la app. */
async function guardarCache(cliente: QueryClient): Promise<string> {
  await persistQueryClientSave({
    queryClient: cliente,
    persister,
    buster: VERSION_CACHE,
    dehydrateOptions: opcionesDeshidratar,
  });
  // El persister escribe con un retraso (throttle de 1 s).
  await waitFor(
    async () => expect(await AsyncStorage.getItem(CLAVE_QUERY)).not.toBeNull(),
    { timeout: 3_000 },
  );
  return (await AsyncStorage.getItem(CLAVE_QUERY))!;
}

/** Reinicio: QueryClient nuevo restaurado desde AsyncStorage, sin red. */
async function reiniciarSinRed() {
  const cliente = nuevoCliente();
  await persistQueryClientRestore({
    queryClient: cliente,
    persister,
    maxAge: MAX_EDAD_CACHE,
    buster: VERSION_CACHE,
  });
  onlineManager.setOnline(false);
  mockConectado = false;
  fetchMock.mockClear();
  await render(
    <QueryClientProvider client={cliente}>
      <MisReservas />
    </QueryClientProvider>,
  );
  return cliente;
}

/** Todos los textos de un JSON (claves y valores). */
function textos(nodo: unknown): string[] {
  if (typeof nodo === 'string') return [nodo];
  if (nodo === null || typeof nodo !== 'object') return [];
  return Object.entries(nodo).flatMap(([k, v]) => [k, ...textos(v)]);
}

function sinTokens(guardado: string) {
  for (const tk of [TOKEN, TOKEN_VIEJO]) expect(guardado).not.toContain(tk);
  const todo = textos(JSON.parse(guardado));
  expect(todo).not.toContain('token');
  expect(todo).not.toContain('tokens');
  expect(todo.filter(esTokenValido)).toEqual([]);
}

describe('Precarga de Mis reservas', () => {
  it('reservar, confirmar y reiniciar sin red: se ven la reserva nueva y las anteriores', async () => {
    mockMemoria.set(CLAVE_TOKENS, JSON.stringify([TOKEN_VIEJO]));
    const cliente = nuevoCliente();
    await reservarYConfirmar(cliente);

    // La precarga dejó la consulta de los tokens actuales, ya confirmada y sin token.
    const clave = ['mis-reservas', huellaTokens([TOKEN_VIEJO, TOKEN])];
    await waitFor(() =>
      expect(cliente.getQueryData(clave)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            estado: 'confirmada',
            nombre: 'Laura Jiménez',
          }),
        ]),
      ),
    );
    expect(JSON.stringify(cliente.getQueryData(clave))).not.toContain(TOKEN);

    const guardado = await guardarCache(cliente);
    expect(guardado).toContain(huellaTokens([TOKEN_VIEJO, TOKEN]));
    expect(guardado).toContain('Canopy en el Rincón');
    expect(guardado).toContain('Catamarán al atardecer');
    sinTokens(guardado);
    // Y nada más en AsyncStorage tiene tokens.
    const pares = await AsyncStorage.multiGet(await AsyncStorage.getAllKeys());
    for (const [, valor] of pares) {
      for (const tk of [TOKEN, TOKEN_VIEJO])
        expect(valor ?? '').not.toContain(tk);
    }

    await reiniciarSinRed();
    expect(await screen.findByText('Canopy en el Rincón')).toBeOnTheScreen();
    expect(screen.getByText('Catamarán al atardecer')).toBeOnTheScreen();
    expect(screen.getAllByLabelText('Confirmada')).toHaveLength(2);
    expect(screen.queryByText('Sin conexión')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('si la precarga falla, el pago se confirma igual y sin red se ven las reservas ya guardadas', async () => {
    mockMemoria.set(CLAVE_TOKENS, JSON.stringify([TOKEN_VIEJO]));
    const cliente = nuevoCliente();
    // Antes de reservar, Mis reservas ya había cargado la reserva vieja.
    cliente.setQueryData(
      ['mis-reservas', huellaTokens([TOKEN_VIEJO])],
      [sinToken(vieja)],
    );
    fallaPrecarga = true;
    await reservarYConfirmar(cliente);
    expect(
      cliente.getQueryData([
        'mis-reservas',
        huellaTokens([TOKEN_VIEJO, TOKEN]),
      ]),
    ).toBeUndefined();

    sinTokens(await guardarCache(cliente));
    await reiniciarSinRed();
    // Clave nueva sin datos y sin red: se muestran las ya guardadas, no "Sin conexión".
    expect(await screen.findByText('Catamarán al atardecer')).toBeOnTheScreen();
    expect(screen.queryByText('Sin conexión')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
