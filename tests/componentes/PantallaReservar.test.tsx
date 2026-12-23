import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  dehydrate,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { persistQueryClientSave } from '@tanstack/react-query-persist-client';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import type { SalidaReserva } from '@/hooks/useSalida';
import { huellaTokens } from '@/lib/almacen';
import { cambiarIdioma, t } from '@/lib/i18n';
import { CLAVE_QUERY, opcionesDeshidratar, persister } from '@/lib/query';
import PantallaReservar from '../../app/reservar/[salida]';
import {
  ID_SALIDA,
  responder,
  salidaCanopy,
  servidorSimulado,
  SITIO,
  TOKEN,
} from './pago';

import { expectAccesible } from '../ayudas/accesibilidad';
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
const mockMemoria = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockMemoria.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    mockMemoria.set(k, v);
  }),
}));
jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(async () => ({ type: 'cancel' })),
}));
const mockRouter = {
  dismissTo: jest.fn(),
  replace: jest.fn(),
  push: jest.fn(),
  back: jest.fn(),
  canGoBack: () => true,
};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({
    salida: '11111111-1111-4111-8111-111111111111',
    personas: '2',
  }),
}));

jest.useFakeTimers();

let servidor: ReturnType<typeof servidorSimulado>;
let cliente: QueryClient;

async function mostrar(salida: SalidaReserva | null) {
  cliente = new QueryClient({
    defaultOptions: { queries: { staleTime: 60_000, retry: false } },
  });
  cliente.setQueryData(['salida', ID_SALIDA], salida);
  await render(
    <QueryClientProvider client={cliente}>
      <PantallaReservar />
    </QueryClientProvider>,
  );
}

async function esperar(ms = 0) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

async function llenarYPagar() {
  await fireEvent.changeText(
    screen.getByLabelText('Nombre completo'),
    'Laura Jiménez',
  );
  await fireEvent.changeText(
    screen.getByLabelText('Correo electrónico'),
    'laura@example.com',
  );
  await fireEvent.changeText(
    screen.getByLabelText('Teléfono (con código de país)'),
    '+1 555 123 4567',
  );
  await fireEvent.press(
    screen.getByRole('button', { name: 'Pagar depósito US$39' }),
  );
  await esperar();
}

beforeEach(async () => {
  mockMemoria.clear();
  await AsyncStorage.clear();
  jest.clearAllMocks();
  servidor = servidorSimulado();
  globalThis.fetch = servidor.fetchMock as unknown as typeof fetch;
  process.env.EXPO_PUBLIC_SITIO_URL = SITIO;
  await cambiarIdioma('es');
});

afterEach(() => {
  cliente?.clear();
});

describe('Pantalla de reservar', () => {
  it('la caché que se guarda en el teléfono no contiene el token después de crear, pagar y confirmar', async () => {
    const consola = (['log', 'info', 'warn', 'error', 'debug'] as const).map(
      (m) => jest.spyOn(console, m),
    );
    await mostrar(salidaCanopy);
    await llenarYPagar();
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalled();
    await esperar(3_000);
    servidor.estado.estadoReserva = 'confirmada';
    await esperar(3_000);
    expect(screen.getByTestId('reserva-confirmada')).toBeOnTheScreen();
    // La consulta de estado se hizo de verdad (con el token en la respuesta).
    expect(servidor.consultarLlamadas()).toBeGreaterThanOrEqual(2);

    // Lo mismo que guardaría PersistQueryClientProvider, con las mismas opciones.
    const deshidratada = JSON.stringify(
      dehydrate(cliente, opcionesDeshidratar),
    );
    expect(deshidratada).toContain('Canopy en el Rincón');
    expect(deshidratada).not.toContain(TOKEN);
    // La precarga dejó Mis reservas cargada con el estado nuevo, sin token.
    await esperar();
    expect(
      cliente.getQueryData(['mis-reservas', huellaTokens([TOKEN])]),
    ).toEqual([expect.objectContaining({ estado: 'confirmada' })]);
    expect(deshidratada).toContain(huellaTokens([TOKEN]));

    // Y lo que de verdad escribe el persister en AsyncStorage (`pr.query`).
    await persistQueryClientSave({
      queryClient: cliente,
      persister,
      dehydrateOptions: opcionesDeshidratar,
    });
    await esperar(2_000);
    const guardado = await AsyncStorage.getItem(CLAVE_QUERY);
    expect(guardado).toContain('Canopy en el Rincón');
    expect(guardado).not.toContain(TOKEN);
    const todo = await AsyncStorage.multiGet(await AsyncStorage.getAllKeys());
    for (const [, valor] of todo) expect(valor ?? '').not.toContain(TOKEN);

    // Ningún log con el token.
    for (const espia of consola) {
      expect(JSON.stringify(espia.mock.calls)).not.toContain(TOKEN);
      espia.mockRestore();
    }
  });

  it('sin confirmar, "Ver mis reservas" lleva a la pestaña como la confirmación', async () => {
    await mostrar(salidaCanopy);
    await llenarYPagar();
    await esperar(60_000);
    await fireEvent.press(
      screen.getByRole('button', { name: 'Ver mis reservas' }),
    );
    expect(mockRouter.replace).toHaveBeenCalledWith('/reservas');
  });

  it('SIN_CUPO lleva al tour con el mensaje', async () => {
    servidor.estado.crear = async () => responder(409, { error: 'SIN_CUPO' });
    await mostrar(salidaCanopy);
    await llenarYPagar();

    expect(mockRouter.dismissTo).toHaveBeenCalledWith({
      pathname: '/tour/[negocio]/[tour]',
      params: {
        negocio: 'aventuras-rincon',
        tour: 'canopy-rincon',
        aviso: 'SIN_CUPO',
      },
    });
  });

  it('si la salida no existe muestra No encontrado', async () => {
    await mostrar(null);

    expect(screen.getByText(t('NotFound.titulo'))).toBeOnTheScreen();
  });

  it('si la salida ya no tiene cupo lo avisa y lleva al tour', async () => {
    await mostrar({ ...salidaCanopy, libres: 0 });

    expect(screen.getByTestId('salida-no-disponible')).toHaveTextContent(
      'Ya no quedan suficientes cupos en esta salida',
    );
    expect(screen.queryByLabelText('Nombre completo')).not.toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Ver otras salidas' }),
    );
    expect(mockRouter.dismissTo).toHaveBeenCalledWith({
      pathname: '/tour/[negocio]/[tour]',
      params: { negocio: 'aventuras-rincon', tour: 'canopy-rincon' },
    });
  });

  it('si la salida empieza en menos de 1 hora no deja reservar', async () => {
    await mostrar({
      ...salidaCanopy,
      inicia_en: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    });

    expect(screen.getByTestId('salida-no-disponible')).toHaveTextContent(
      'Esta salida ya no está disponible',
    );
  });

  it('con el formulario abierto, si bajan los cupos no cambia de pantalla', async () => {
    await mostrar(salidaCanopy);
    expect(screen.getByLabelText('Nombre completo')).toBeOnTheScreen();

    await act(async () => {
      cliente.setQueryData(['salida', ID_SALIDA], {
        ...salidaCanopy,
        libres: 0,
      });
    });

    expect(screen.getByLabelText('Nombre completo')).toBeOnTheScreen();
    expect(screen.queryByTestId('salida-no-disponible')).not.toBeOnTheScreen();
  });

  it('accesibilidad: formulario, selector de personas e idioma y barra de pago', async () => {
    await mostrar(salidaCanopy);

    expectAccesible(screen);
  });
});
