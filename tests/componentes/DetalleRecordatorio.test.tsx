// Estado del recordatorio en el detalle de la reserva (paso 11), con expo-notifications
// simulado (tests/simulados) y la reserva dada por un useReserva simulado. Token inventado.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { CLAVE_TOKENS, huellaToken } from '@/lib/almacen';
import { cambiarIdioma } from '@/lib/i18n';
import { type ReservaGuardada, sinToken } from '@/lib/misReservas';
import * as Notifications from 'expo-notifications';
import {
  alConfirmarReserva,
  CLAVE_NOTIFICACIONES,
  reconciliarRecordatorios,
} from '@/lib/notificaciones';
import type { ReservaMovil } from '@/types/reserva';
import PantallaReserva from '../../app/reserva/[token]';
import { __simulado } from '../simulados/expo-notifications';
import { reservaMovil, TOKEN } from './pago';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/hooks/useConexion', () => ({ useConexion: () => true }));
const mockMemoria = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockMemoria.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    mockMemoria.set(k, v);
  }),
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ token: require('./pago').TOKEN }),
}));
let mockReserva: ReservaGuardada;
jest.mock('@/hooks/useMisReservas', () => ({
  useReserva: () => ({
    reserva: mockReserva,
    guardado: true,
    consulta: { isPending: false, isError: false, fetchStatus: 'idle' },
    refrescar: async () => undefined,
  }),
  invalidarReservas: async () => undefined,
}));

const HUELLA = huellaToken(TOKEN);
// 30 de diciembre de 2099, 08:00 en Costa Rica: recordatorio el 29 a las 18:00 de CR.
const INICIO = '2099-12-30T14:00:00Z';

function conEstado(
  estado: ReservaMovil['estado'],
  iniciaEn = INICIO,
): ReservaGuardada {
  return sinToken({ ...reservaMovil(estado, TOKEN), inicia_en: iniciaEn });
}

async function mostrar() {
  const cliente = new QueryClient();
  await render(
    <QueryClientProvider client={cliente}>
      <PantallaReserva />
    </QueryClientProvider>,
  );
}

let consola: jest.SpyInstance[];

beforeEach(async () => {
  jest.clearAllMocks();
  __simulado.reiniciar();
  mockMemoria.clear();
  mockMemoria.set(CLAVE_TOKENS, JSON.stringify([TOKEN]));
  await AsyncStorage.clear();
  Platform.OS = 'ios';
  await cambiarIdioma('es');
  mockReserva = conEstado('confirmada');
  consola = (['log', 'info', 'warn', 'error'] as const).map((m) =>
    jest.spyOn(console, m),
  );
});

afterEach(() => {
  for (const espia of consola) {
    expect(espia).not.toHaveBeenCalled();
    espia.mockRestore();
  }
  Platform.OS = 'ios';
});

describe('Detalle: estado del recordatorio', () => {
  it('programado: muestra la fecha y hora guardadas', async () => {
    await AsyncStorage.setItem(
      CLAVE_NOTIFICACIONES,
      JSON.stringify({
        [HUELLA]: {
          confirmacionAvisada: true,
          recordatorioId: `recordatorio-${HUELLA}`,
          recordatorioEn: '2099-12-30T00:00:00.000Z',
        },
      }),
    );
    await mostrar();
    expect(
      await screen.findByText(
        'Recordatorio programado para el martes, 29 de diciembre, 18:00.',
      ),
    ).toBeOnTheScreen();
  });

  it('todavía sin programar (permiso sin responder): no promete nada ni pide activar notificaciones', async () => {
    __simulado.fijarPermiso('undetermined');
    await mostrar();
    expect(
      await screen.findByText('Esta reserva no tiene recordatorio programado.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/se programará|notificaciones/)).toBeNull();
  });

  it('se actualiza solo cuando la reconciliación lo programa', async () => {
    await mostrar();
    expect(
      await screen.findByText('Esta reserva no tiene recordatorio programado.'),
    ).toBeOnTheScreen();
    await act(async () => {
      await reconciliarRecordatorios([mockReserva]);
    });
    expect(
      await screen.findByText(/Recordatorio programado para el martes/),
    ).toBeOnTheScreen();
  });

  it('sin permiso: dice que no habrá recordatorio', async () => {
    __simulado.fijarPermiso('denied');
    await mostrar();
    expect(
      await screen.findByText(
        'No vas a recibir recordatorio: las notificaciones de la app están desactivadas.',
      ),
    ).toBeOnTheScreen();
  });

  it('la hora del recordatorio ya pasó', async () => {
    mockReserva = conEstado(
      'confirmada',
      new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    );
    await mostrar();
    expect(
      await screen.findByText('Esta reserva no tiene recordatorio programado.'),
    ).toBeOnTheScreen();
  });

  it('versión web: no tiene recordatorios', async () => {
    Platform.OS = 'web';
    await mostrar();
    expect(
      await screen.findByText('La versión web no tiene recordatorios.'),
    ).toBeOnTheScreen();
  });

  it('una reserva no confirmada no muestra el recordatorio', async () => {
    mockReserva = conEstado('pendiente_pago');
    await mostrar();
    expect(
      await screen.findByText('Estamos esperando la confirmación del pago.'),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId('estado-recordatorio')).toBeNull();
  });
});

describe('Detalle: reserva para hoy o mañana vista después de las 18:00 de Costa Rica', () => {
  // "Ahora" = 28-dic-2099, 19:00 en Costa Rica. Solo se fija Date.
  beforeEach(() => {
    jest.useFakeTimers({
      now: new Date('2099-12-29T01:00:00Z'),
      doNotFake: [
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'setImmediate',
        'clearImmediate',
        'nextTick',
        'queueMicrotask',
        'hrtime',
        'performance',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'requestIdleCallback',
        'cancelIdleCallback',
      ],
    });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  for (const [caso, inicio] of [
    ['mañana a las 08:00', '2099-12-29T14:00:00Z'],
    ['hoy a las 20:30', '2099-12-29T02:30:00Z'],
    ['en menos de 1 hora', '2099-12-29T01:40:00Z'],
  ] as const) {
    it(`${caso}: no promete recordatorio y no programa ninguno`, async () => {
      mockReserva = conEstado('confirmada', inicio);
      await act(async () => {
        await alConfirmarReserva({
          ...reservaMovil('confirmada', TOKEN),
          inicia_en: inicio,
        });
      });
      await mostrar();
      expect(
        await screen.findByText(
          'Esta reserva no tiene recordatorio programado.',
        ),
      ).toBeOnTheScreen();
      expect(
        screen.queryByText(/Recordatorio programado|se programará/),
      ).toBeNull();
      await act(async () => {
        await Promise.all([
          reconciliarRecordatorios([mockReserva]),
          reconciliarRecordatorios([mockReserva]),
        ]);
      });
      const llamadas = (Notifications.scheduleNotificationAsync as jest.Mock)
        .mock.calls;
      expect(llamadas).toHaveLength(1);
      expect(llamadas[0][0].identifier).toBe(`confirmacion-${HUELLA}`);
      expect(__simulado.estado.programadas.size).toBe(0);
      expect(
        screen.getByText('Esta reserva no tiene recordatorio programado.'),
      ).toBeOnTheScreen();
    });
  }
});
