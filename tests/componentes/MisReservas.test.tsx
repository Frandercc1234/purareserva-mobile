// Mis reservas y detalle con el hook real, SecureStore en memoria y fetch simulado.
// Tokens inventados (43 caracteres con el formato real). Nunca sale a la red.
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { persistQueryClientSave } from '@tanstack/react-query-persist-client';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import type { ReactElement } from 'react';
import {
  AccessibilityInfo,
  Alert,
  type AlertButton,
  RefreshControl,
  type RefreshControlProps,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import {
  CLAVE_TOKENS,
  esTokenValido,
  huellaToken,
  huellaTokens,
} from '@/lib/almacen';
import { cambiarIdioma } from '@/lib/i18n';
import { sinToken } from '@/lib/misReservas';
import * as notificaciones from '@/lib/notificaciones';
import {
  CLAVE_NOTIFICACIONES,
  esperarNotificaciones,
} from '@/lib/notificaciones';
import { CLAVE_QUERY, opcionesDeshidratar, persister } from '@/lib/query';
import type { ReservaMovil } from '@/types/reserva';
import MisReservas from '../../app/(tabs)/reservas';
import PantallaReserva from '../../app/reserva/[token]';
import { reservaMovil, responder, SITIO, TOKEN } from './pago';

const TOKEN_PENDIENTE = 'otroTokenInventadoParaPruebas_'.padEnd(43, 'Y');
const TOKEN_SIN_GUARDAR = 'tokenQueNoEstaGuardadoEnElTel'.padEnd(43, 'X');

import { expectAccesible } from '../ayudas/accesibilidad';
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);
// FlatList real: después de cada cambio de datos, VirtualizedList programa un
// `setTimeout` de 50 ms (`_scheduleCellsToRenderUpdate`) que hace setState. Bajo carga
// (toda la suite en paralelo) ese temporizador se disparaba mientras findBy/waitFor
// esperaban con temporizadores reales (fuera de act) o en el `setImmediate` de la limpieza
// de RNTL, y React avisaba "not wrapped in act". Estas pruebas no prueban la
// virtualización: se usa una lista sin temporizadores que renderiza todo de una vez, con
// las mismas props que usa la pantalla (encabezado, vacío, separador, RefreshControl).
jest.mock('react-native/Libraries/Lists/FlatList', () =>
  require('../simulados/lista-sin-temporizadores'),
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
const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  canGoBack: () => true,
};
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => {
  const { useEffect } = require('react');
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams,
    // En las pruebas la pantalla "toma el foco" al montarse.
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(cb, [cb]),
  };
});

// Confirmada el 30 de diciembre y pendiente el 23: la pendiente va primero.
const confirmada: ReservaMovil = {
  ...reservaMovil('confirmada', TOKEN),
  inicia_en: '2099-12-30T14:00:00Z',
  negocio: {
    ...reservaMovil('confirmada').negocio,
    whatsapp: '+506 8888 0000',
  },
};
const pendiente: ReservaMovil = {
  ...reservaMovil('pendiente_pago', TOKEN_PENDIENTE),
  inicia_en: '2099-12-23T22:30:00Z',
  tour: {
    ...reservaMovil('pendiente_pago').tour,
    nombre_es: 'Catamarán al atardecer',
  },
  negocio: {
    ...reservaMovil('pendiente_pago').negocio,
    nombre: 'Mar y Sol Tamarindo',
  },
  total_cents: 25500,
  deposito_cents: 6375,
};

let reservasServidor: ReservaMovil[];
let falla: boolean;
/** Respuesta de /cancelar (por defecto, falla la red). */
let cancelar: () => Promise<unknown>;
const fetchMock = jest.fn(async (url: string, init: RequestInit) => {
  if (url === `${SITIO}/api/movil/reservas/cancelar`) return cancelar();
  if (url !== `${SITIO}/api/movil/reservas/consultar`) {
    throw new Error(`Ruta no simulada: ${url}`);
  }
  if (falla) return responder(500, { error: 'DESCONOCIDO' });
  const { tokens } = JSON.parse(init.body as string) as { tokens: string[] };
  return responder(200, {
    reservas: reservasServidor.filter((r) => tokens.includes(r.token)),
  });
});

let cliente: QueryClient;

function guardarTokens(tokens: string[]) {
  mockMemoria.set(CLAVE_TOKENS, JSON.stringify(tokens));
}

async function mostrar(pantalla: ReactElement) {
  await render(
    <QueryClientProvider client={cliente}>{pantalla}</QueryClientProvider>,
  );
}

/**
 * Espera el estado final del detalle: que termine la fila de notificaciones
 * (reconciliación) y el recálculo del estado del recordatorio que esta dispara. No es un
 * tiempo fijo: `esperarNotificaciones` resuelve cuando la fila queda vacía y el
 * `setImmediate` deja terminar las promesas ya resueltas, todo dentro de act.
 */
async function asentar() {
  await act(async () => {
    await esperarNotificaciones();
    await new Promise((r) => setImmediate(r));
  });
}

let consola: jest.SpyInstance[];

beforeEach(async () => {
  jest.clearAllMocks();
  mockMemoria.clear();
  mockConectado = true;
  mockParams = {};
  await AsyncStorage.clear();
  reservasServidor = [confirmada, pendiente];
  falla = false;
  cancelar = async () => {
    throw new TypeError('Network request failed');
  };
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  process.env.EXPO_PUBLIC_SITIO_URL = SITIO;
  onlineManager.setOnline(true);
  cliente = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  await cambiarIdioma('es');
  consola = (['log', 'info', 'warn', 'error'] as const).map((m) =>
    jest.spyOn(console, m),
  );
});

afterEach(() => {
  // Ninguna prueba escribe en la consola, y menos un token.
  for (const espia of consola) {
    expect(espia).not.toHaveBeenCalled();
    espia.mockRestore();
  }
  cliente.clear();
  onlineManager.setOnline(true);
});

/** Todos los textos de un JSON (claves y valores). */
function textos(nodo: unknown): string[] {
  if (typeof nodo === 'string') return [nodo];
  if (nodo === null || typeof nodo !== 'object') return [];
  return Object.entries(nodo).flatMap(([k, v]) => [k, ...textos(v)]);
}

describe('Mis reservas', () => {
  it('sin tokens guardados muestra el vacío y no llama a la red', async () => {
    await mostrar(<MisReservas />);
    expect(
      await screen.findByText(
        'Todavía no tenés reservas. Las que hagas en este teléfono aparecen acá.',
      ),
    ).toBeOnTheScreen();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('lista las reservas con las próximas primero y el estado con texto', async () => {
    guardarTokens([TOKEN, TOKEN_PENDIENTE]);
    await mostrar(<MisReservas />);

    const tarjetas = await screen.findAllByRole('button', {
      name: /Canopy|Catamarán/,
    });
    expect(tarjetas.map((t) => t.props.accessibilityLabel)).toEqual([
      'Pendiente de pago. Catamarán al atardecer, Mar y Sol Tamarindo, miércoles, 23 de diciembre, 16:30, 2 personas',
      'Confirmada. Canopy en el Rincón, Aventuras Rincón, miércoles, 30 de diciembre, 8:00, 2 personas',
    ]);
    // El estado se lee con texto (Badge), no solo con color.
    expect(
      within(tarjetas[0]).getByLabelText('Pendiente de pago'),
    ).toBeOnTheScreen();
    expect(within(tarjetas[1]).getByLabelText('Confirmada')).toBeOnTheScreen();
    expect(within(tarjetas[0]).getByText('Depósito a pagar')).toBeOnTheScreen();
    expect(within(tarjetas[1]).getByText('Depósito pagado')).toBeOnTheScreen();
    expect(
      within(tarjetas[0]).getByText(
        'Estamos esperando la confirmación del pago.',
      ),
    ).toBeOnTheScreen();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('al tocar una reserva abre su detalle con el token en la ruta local', async () => {
    guardarTokens([TOKEN]);
    await mostrar(<MisReservas />);
    const tarjeta = await screen.findByRole('button', {
      name: /^Confirmada\./,
    });
    await fireEvent.press(tarjeta);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/reserva/[token]',
      params: { token: TOKEN },
    });
  });

  it('un token que el servidor no devuelve no aparece, pero sigue guardado', async () => {
    guardarTokens([TOKEN, TOKEN_SIN_GUARDAR]);
    await mostrar(<MisReservas />);
    expect(
      await screen.findAllByRole('button', { name: /^Confirmada\./ }),
    ).toHaveLength(1);
    expect(JSON.parse(mockMemoria.get(CLAVE_TOKENS)!)).toEqual([
      TOKEN,
      TOKEN_SIN_GUARDAR,
    ]);
  });

  it('si falla la actualización muestra la caché con "No se pudo actualizar"', async () => {
    guardarTokens([TOKEN]);
    cliente.setQueryData(
      ['mis-reservas', huellaTokens([TOKEN])],
      [sinToken(confirmada)],
      { updatedAt: Date.now() - 60_000 },
    );
    falla = true;
    await mostrar(<MisReservas />);

    expect(
      await screen.findByText(
        'No se pudo actualizar. Mostramos los datos guardados.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText('Canopy en el Rincón')).toBeOnTheScreen();
  });

  it('si falla sin caché muestra el error con Reintentar', async () => {
    guardarTokens([TOKEN]);
    falla = true;
    await mostrar(<MisReservas />);
    expect(
      await screen.findByText('No pudimos cargar tus reservas.'),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Reintentar' }),
    ).toBeOnTheScreen();
  });

  it('sin conexión muestra lo guardado sin llamar a la red', async () => {
    guardarTokens([TOKEN]);
    cliente.setQueryData(
      ['mis-reservas', huellaTokens([TOKEN])],
      [sinToken(confirmada)],
      {
        updatedAt: Date.now() - 60_000,
      },
    );
    onlineManager.setOnline(false);
    mockConectado = false;
    await mostrar(<MisReservas />);

    expect(await screen.findByText('Canopy en el Rincón')).toBeOnTheScreen();
    expect(screen.queryByText(/No se pudo actualizar/)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reconcilia los recordatorios solo tras una respuesta exitosa, sin tokens', async () => {
    const espia = jest.spyOn(notificaciones, 'reconciliarRecordatorios');
    guardarTokens([TOKEN, TOKEN_PENDIENTE]);
    await mostrar(<MisReservas />);
    await screen.findByText('Catamarán al atardecer');
    expect(espia).toHaveBeenCalledTimes(1);
    const recibidas = espia.mock.calls[0][0];
    expect(recibidas).toHaveLength(2);
    expect(JSON.stringify(recibidas)).not.toContain(TOKEN);
    espia.mockRestore();
  });

  it('una confirmación que llegó sin la pantalla de pago se avisa una vez al abrir', async () => {
    // Se salió con "Ver mis reservas" mientras estaba pendiente (la pantalla de pago la
    // anotó por huella) y el pago se confirmó después.
    await AsyncStorage.setItem(
      CLAVE_NOTIFICACIONES,
      JSON.stringify({ [huellaToken(TOKEN)]: { confirmacionAvisada: false } }),
    );
    guardarTokens([TOKEN, TOKEN_PENDIENTE]);
    await mostrar(<MisReservas />);
    await screen.findByText('Catamarán al atardecer');
    const avisos = () =>
      (Notifications.scheduleNotificationAsync as jest.Mock).mock.calls.filter(
        ([s]) => String(s.identifier).startsWith('confirmacion-'),
      );
    await waitFor(() => expect(avisos()).toHaveLength(1));
    // Al volver a consultar no se repite.
    await act(async () => {
      await cliente.refetchQueries({ queryKey: ['mis-reservas'] });
    });
    await waitFor(async () =>
      expect(
        JSON.parse((await AsyncStorage.getItem(CLAVE_NOTIFICACIONES))!)[
          huellaToken(TOKEN)
        ].confirmacionAvisada,
      ).toBe(true),
    );
    expect(avisos()).toHaveLength(1);
  });

  it('no reconcilia con la caché si la consulta falla', async () => {
    const espia = jest.spyOn(notificaciones, 'reconciliarRecordatorios');
    guardarTokens([TOKEN]);
    cliente.setQueryData(
      ['mis-reservas', huellaTokens([TOKEN])],
      [sinToken(confirmada)],
      { updatedAt: Date.now() - 60_000 },
    );
    falla = true;
    await mostrar(<MisReservas />);
    await screen.findByText(/No se pudo actualizar/);
    expect(espia).not.toHaveBeenCalled();
    espia.mockRestore();
  });

  it('sin conexión no reconcilia y el pull-to-refresh termina enseguida', async () => {
    const espia = jest.spyOn(notificaciones, 'reconciliarRecordatorios');
    guardarTokens([TOKEN]);
    cliente.setQueryData(
      ['mis-reservas', huellaTokens([TOKEN])],
      [sinToken(confirmada)],
      { updatedAt: Date.now() - 60_000 },
    );
    onlineManager.setOnline(false);
    mockConectado = false;
    await mostrar(<MisReservas />);
    await screen.findByText('Canopy en el Rincón');

    // El RefreshControl simulado de jest guarda la última instancia en `latestRef`.
    const control = () =>
      (
        RefreshControl as unknown as {
          latestRef: { props: RefreshControlProps };
        }
      ).latestRef.props;
    await act(async () => {
      control().onRefresh?.();
    });
    await waitFor(() => expect(control().refreshing).toBe(false));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(espia).not.toHaveBeenCalled();
    espia.mockRestore();
  });

  it('si cambió el conjunto de tokens y no hay red, muestra las reservas ya guardadas', async () => {
    // La caché tiene la consulta de [TOKEN]; después se guardó TOKEN_PENDIENTE (clave
    // nueva, sin datos) y no hay red.
    guardarTokens([TOKEN, TOKEN_PENDIENTE]);
    cliente.setQueryData(
      ['mis-reservas', huellaTokens([TOKEN])],
      [sinToken(confirmada)],
      { updatedAt: Date.now() - 60_000 },
    );
    onlineManager.setOnline(false);
    mockConectado = false;
    const espia = jest.spyOn(notificaciones, 'reconciliarRecordatorios');
    await mostrar(<MisReservas />);

    expect(await screen.findByText('Canopy en el Rincón')).toBeOnTheScreen();
    expect(screen.queryByText('Sin conexión')).toBeNull();
    expect(screen.queryByText(/No pudimos cargar/)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    // Provisorios: no reconcilian ni se escriben en la caché con la clave nueva.
    expect(espia).not.toHaveBeenCalled();
    expect(
      cliente.getQueryData([
        'mis-reservas',
        huellaTokens([TOKEN, TOKEN_PENDIENTE]),
      ]),
    ).toBeUndefined();
    espia.mockRestore();
  });

  it('los datos provisorios solo incluyen reservas de tokens que siguen guardados', async () => {
    guardarTokens([TOKEN_PENDIENTE]);
    cliente.setQueryData(
      [
        'mis-reservas',
        huellaTokens([TOKEN, TOKEN_PENDIENTE, TOKEN_SIN_GUARDAR]),
      ],
      [sinToken(confirmada), sinToken(pendiente)],
      { updatedAt: Date.now() - 60_000 },
    );
    onlineManager.setOnline(false);
    mockConectado = false;
    await mostrar(<MisReservas />);

    expect(await screen.findByText('Catamarán al atardecer')).toBeOnTheScreen();
    expect(screen.queryByText('Canopy en el Rincón')).toBeNull();
  });

  it('al volver la red, los datos provisorios se reemplazan por la respuesta del servidor', async () => {
    guardarTokens([TOKEN, TOKEN_PENDIENTE]);
    cliente.setQueryData(
      ['mis-reservas', huellaTokens([TOKEN])],
      [sinToken(confirmada)],
      { updatedAt: Date.now() - 60_000 },
    );
    onlineManager.setOnline(false);
    mockConectado = false;
    await mostrar(<MisReservas />);
    await screen.findByText('Canopy en el Rincón');
    expect(screen.queryByText('Catamarán al atardecer')).toBeNull();

    await act(async () => onlineManager.setOnline(true));
    expect(await screen.findByText('Catamarán al atardecer')).toBeOnTheScreen();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('SEGURIDAD: lo que se guarda en pr.query no tiene tokens ni textos con formato de token', async () => {
    guardarTokens([TOKEN, TOKEN_PENDIENTE]);
    await mostrar(<MisReservas />);
    await screen.findByText('Catamarán al atardecer');

    // Lo que de verdad escribe el persister en AsyncStorage.
    await persistQueryClientSave({
      queryClient: cliente,
      persister,
      dehydrateOptions: opcionesDeshidratar,
    });
    await waitFor(async () =>
      expect(await AsyncStorage.getItem(CLAVE_QUERY)).not.toBeNull(),
    );
    const guardado = (await AsyncStorage.getItem(CLAVE_QUERY))!;
    // La consulta sí se guardó (sin conexión hay que poder mostrarla)...
    expect(guardado).toContain('Catamarán al atardecer');
    expect(guardado).toContain(huellaTokens([TOKEN, TOKEN_PENDIENTE]));
    // ...pero sin tokens.
    for (const tk of [TOKEN, TOKEN_PENDIENTE])
      expect(guardado).not.toContain(tk);
    const todo = textos(JSON.parse(guardado));
    expect(todo).not.toContain('token');
    expect(todo).not.toContain('tokens');
    expect(todo.filter(esTokenValido)).toEqual([]);
    // Y nada más en AsyncStorage tiene tokens.
    const pares = await AsyncStorage.multiGet(await AsyncStorage.getAllKeys());
    for (const [, valor] of pares) {
      for (const tk of [TOKEN, TOKEN_PENDIENTE])
        expect(valor ?? '').not.toContain(tk);
    }
  });

  it('accesibilidad: las tarjetas de reserva tienen nombre accesible', async () => {
    guardarTokens([TOKEN, TOKEN_PENDIENTE]);
    await mostrar(<MisReservas />);
    await screen.findAllByRole('button', { name: /Canopy|Catamarán/ });

    expectAccesible(screen);
  });
});

describe('Detalle de reserva', () => {
  it('token guardado: muestra estado, punto de encuentro, WhatsApp, recordatorio y cancelar', async () => {
    guardarTokens([TOKEN]);
    mockParams = { token: TOKEN };
    await mostrar(<PantallaReserva />);

    expect(await screen.findByLabelText('Confirmada')).toBeOnTheScreen();
    expect(screen.getByText('Entrada principal del parque')).toBeOnTheScreen();
    expect(screen.getByText('Depósito pagado')).toBeOnTheScreen();
    // La reconciliación (con expo-notifications simulado) lo programa para el día antes
    // a las 18:00 de Costa Rica.
    expect(
      await screen.findByText(
        'Recordatorio programado para el martes, 29 de diciembre, 18:00.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Consultar por WhatsApp' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Cancelar reserva' }),
    ).toBeEnabled();
    await asentar();
  });

  it('pendiente de pago: nota por estado y sin botón de cancelar', async () => {
    guardarTokens([TOKEN_PENDIENTE]);
    mockParams = { token: TOKEN_PENDIENTE };
    await mostrar(<PantallaReserva />);
    expect(
      await screen.findByText('Estamos esperando la confirmación del pago.'),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: 'Cancelar reserva' }),
    ).toBeNull();
    await asentar();
  });

  it('token no guardado que no existe: "No encontramos esa reserva"', async () => {
    guardarTokens([TOKEN]);
    mockParams = { token: TOKEN_SIN_GUARDAR };
    await mostrar(<PantallaReserva />);
    expect(
      await screen.findByText('No encontramos esa reserva'),
    ).toBeOnTheScreen();
    // La consulta del token suelto no se guarda en el teléfono.
    const suelta = cliente
      .getQueryCache()
      .getAll()
      .find((q) => q.queryKey[0] === 'reserva');
    expect(suelta?.meta?.persist).toBe(false);
    await asentar();
  });

  it('token con formato inválido: "No encontramos esa reserva" sin llamar a la red', async () => {
    mockParams = { token: 'no-es-un-token' };
    await mostrar(<PantallaReserva />);
    expect(
      await screen.findByText('No encontramos esa reserva'),
    ).toBeOnTheScreen();
    // Deja terminar la lectura de tokens que igual hace el hook.
    await act(() => new Promise((ok) => setTimeout(ok, 20)));
    expect(fetchMock).not.toHaveBeenCalled();
    await asentar();
  });

  it('con datos provisorios sin esa reserva no dice "No encontramos esa reserva"', async () => {
    guardarTokens([TOKEN, TOKEN_PENDIENTE]);
    cliente.setQueryData(
      ['mis-reservas', huellaTokens([TOKEN])],
      [sinToken(confirmada)],
      { updatedAt: Date.now() - 60_000 },
    );
    onlineManager.setOnline(false);
    mockConectado = false;
    mockParams = { token: TOKEN_PENDIENTE };
    await mostrar(<PantallaReserva />);
    expect(await screen.findByText('Sin conexión')).toBeOnTheScreen();
    expect(screen.queryByText('No encontramos esa reserva')).toBeNull();
    await asentar();
  });

  it('sin conexión: muestra lo guardado y el botón de cancelar queda deshabilitado', async () => {
    guardarTokens([TOKEN]);
    cliente.setQueryData(
      ['mis-reservas', huellaTokens([TOKEN])],
      [sinToken(confirmada)],
      {
        updatedAt: Date.now() - 60_000,
      },
    );
    onlineManager.setOnline(false);
    mockConectado = false;
    mockParams = { token: TOKEN };
    await mostrar(<PantallaReserva />);

    expect(
      await screen.findByRole('button', { name: 'Cancelar reserva' }),
    ).toBeDisabled();
    expect(
      screen.getByText(
        'Sin conexión: conectate a internet para cancelar la reserva.',
      ),
    ).toBeOnTheScreen();
    expect(fetchMock).not.toHaveBeenCalled();
    await asentar();
  });

  it('accesibilidad: el detalle (estado, WhatsApp y cancelar) con nombre accesible', async () => {
    guardarTokens([TOKEN]);
    mockParams = { token: TOKEN };
    await mostrar(<PantallaReserva />);
    await screen.findByLabelText('Confirmada');

    expectAccesible(screen);
    await asentar();
  });
});

describe('Cancelar con el QueryClient real: "Consultar el estado"', () => {
  let botones: AlertButton[];

  beforeEach(() => {
    botones = [];
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, b) => {
      botones = b ?? [];
    });
    jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined);
  });

  /** Detalle de TOKEN, cancelar con falla de red: queda en "incierto". */
  async function quedarIncierto() {
    guardarTokens([TOKEN]);
    mockParams = { token: TOKEN };
    await mostrar(<PantallaReserva />);
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Cancelar reserva' }),
    );
    await act(async () => {
      botones.find((b) => b.text === 'Sí, cancelar')?.onPress?.();
    });
    expect(
      await screen.findByText(
        'No pudimos confirmar si se canceló la reserva. Consultá el estado antes de volver a intentar.',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: 'Cancelar reserva' }),
    ).toBeNull();
  }

  it('si la recarga falla, sigue en "incierto"', async () => {
    await quedarIncierto();
    falla = true;
    const antes = fetchMock.mock.calls.length;
    await fireEvent.press(
      screen.getByRole('button', { name: 'Consultar el estado' }),
    );
    // Se intentó de verdad la recarga (y falló)...
    await waitFor(() =>
      expect(fetchMock.mock.calls.length).toBeGreaterThan(antes),
    );
    expect(
      await screen.findByText(
        'No se pudo actualizar. Mostramos los datos guardados.',
      ),
    ).toBeOnTheScreen();
    // ...y no volvió a 'listo': ni botón de cancelar ni se borró el aviso.
    expect(
      screen.getByRole('button', { name: 'Consultar el estado' }),
    ).toBeEnabled();
    expect(
      screen.queryByRole('button', { name: 'Cancelar reserva' }),
    ).toBeNull();
    expect(screen.getByTestId('resultado-cancelar')).toBeOnTheScreen();
  });

  it('si la recarga sale bien, vuelve a "listo" con los datos nuevos', async () => {
    await quedarIncierto();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Consultar el estado' }),
    );
    // El servidor dice que sigue confirmada: se puede volver a intentar.
    expect(
      await screen.findByRole('button', { name: 'Cancelar reserva' }),
    ).toBeEnabled();
    expect(screen.queryByTestId('resultado-cancelar')).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Consultar el estado' }),
    ).toBeNull();
    // Consultar no vuelve a cancelar.
    expect(
      fetchMock.mock.calls.filter(([u]) => u.endsWith('/cancelar')),
    ).toHaveLength(1);
  });

  it('si la reserva sí se canceló, la recarga lo muestra y no ofrece cancelar', async () => {
    await quedarIncierto();
    reservasServidor = [
      {
        ...confirmada,
        estado: 'reembolsada',
        puede_cancelar: false,
        reembolso_si_cancela: false,
      },
    ];
    await fireEvent.press(
      screen.getByRole('button', { name: 'Consultar el estado' }),
    );
    expect(await screen.findByLabelText('Reembolsada')).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: 'Cancelar reserva' }),
    ).toBeNull();
  });
});
