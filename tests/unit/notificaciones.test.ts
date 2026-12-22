// Notificaciones locales (paso 11) con expo-notifications simulado (tests/simulados).
// Tokens inventados con el formato real (43 caracteres). Nunca sale a la red.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { CLAVE_TOKENS, huellaToken } from '@/lib/almacen';
import { cambiarIdioma } from '@/lib/i18n';
import { type ReservaGuardada, sinToken } from '@/lib/misReservas';
import {
  alCancelarReserva,
  alConfirmarReserva,
  alGuardarReserva,
  CLAVE_NOTIFICACIONES,
  configurarNotificaciones,
  estadoRecordatorio,
  marcarPagoEnCurso,
  programarRecordatorioDePrueba,
  reconciliarRecordatorios,
  textoRecordatorio,
} from '@/lib/notificaciones';
import type { ReservaMovil } from '@/types/reserva';
import { reservaMovil, TOKEN } from '../componentes/pago';
import { __simulado } from '../simulados/expo-notifications';

const mockMemoria = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockMemoria.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    mockMemoria.set(k, v);
  }),
}));

const TOKEN_2 = 'segundoTokenInventadoDePrueba'.padEnd(43, 'Q');
const HUELLA = huellaToken(TOKEN);
const FORMATO_TOKEN = /[A-Za-z0-9_-]{43}/;

// 30 de diciembre de 2099, 08:00 en Costa Rica: recordatorio el 29 a las 18:00 de CR.
const INICIO = '2099-12-30T14:00:00Z';
const RECORDATORIO = '2099-12-30T00:00:00.000Z';

function reserva(
  estado: ReservaMovil['estado'],
  token = TOKEN,
  iniciaEn = INICIO,
): ReservaMovil {
  return { ...reservaMovil(estado, token), inicia_en: iniciaEn };
}
const guardada = (
  estado: ReservaMovil['estado'],
  token = TOKEN,
  iniciaEn = INICIO,
): ReservaGuardada => sinToken(reserva(estado, token, iniciaEn));

function guardarTokens(tokens: string[]) {
  mockMemoria.set(CLAVE_TOKENS, JSON.stringify(tokens));
}

const programar = Notifications.scheduleNotificationAsync as jest.Mock;
const llamadas = () =>
  programar.mock.calls.map(
    ([s]) =>
      s as {
        identifier?: string;
        content: Record<string, unknown>;
        trigger: Record<string, unknown> | null;
      },
  );
const confirmaciones = () =>
  llamadas().filter((s) => s.identifier?.startsWith('confirmacion-'));
const recordatorios = () =>
  llamadas().filter((s) => s.identifier?.startsWith('recordatorio-'));

async function registro() {
  return JSON.parse(
    (await AsyncStorage.getItem(CLAVE_NOTIFICACIONES)) ?? '{}',
  ) as Record<string, Record<string, unknown>>;
}

let consola: jest.SpyInstance[];

beforeEach(async () => {
  jest.clearAllMocks();
  __simulado.reiniciar();
  mockMemoria.clear();
  await AsyncStorage.clear();
  Platform.OS = 'ios';
  guardarTokens([TOKEN]);
  await cambiarIdioma('es');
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

describe('alConfirmarReserva', () => {
  it('programa 1 aviso de confirmación inmediato y 1 recordatorio', async () => {
    await alConfirmarReserva(reserva('confirmada'));

    expect(confirmaciones()).toHaveLength(1);
    expect(confirmaciones()[0].trigger).toBeNull();
    expect(confirmaciones()[0].content.title).toBe(
      'Reserva confirmada: Canopy en el Rincón, miércoles, 30 de diciembre, 8:00',
    );
    expect(recordatorios()).toHaveLength(1);
    const r = recordatorios()[0];
    expect(r.identifier).toBe(`recordatorio-${HUELLA}`);
    expect(r.trigger).toMatchObject({ type: 'date' });
    expect(new Date(r.trigger!.date as Date).toISOString()).toBe(RECORDATORIO);
    expect(r.content).toEqual({
      title: 'Mañana: Canopy en el Rincón',
      body: 'Salida a las 8:00. Punto de encuentro: Entrada principal del parque.',
    });
    expect(await registro()).toEqual({
      [HUELLA]: {
        confirmacionAvisada: true,
        recordatorioId: `recordatorio-${HUELLA}`,
        recordatorioEn: RECORDATORIO,
      },
    });
  });

  it('pide el permiso la primera vez y no lo vuelve a pedir', async () => {
    __simulado.fijarPermiso('undetermined', 'granted');
    await alConfirmarReserva(reserva('confirmada'));
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    await alConfirmarReserva(reserva('confirmada'));
    await reconciliarRecordatorios([guardada('confirmada')]);
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(confirmaciones()).toHaveLength(1);
    expect(recordatorios()).toHaveLength(1);
  });

  it('en Android crea el canal antes de pedir el permiso y lo usa', async () => {
    Platform.OS = 'android';
    __simulado.fijarPermiso('undetermined', 'granted');
    await alConfirmarReserva(reserva('confirmada'));
    const canal = (Notifications.setNotificationChannelAsync as jest.Mock).mock
      .invocationCallOrder[0];
    const pedido = (Notifications.requestPermissionsAsync as jest.Mock).mock
      .invocationCallOrder[0];
    expect(canal).toBeLessThan(pedido);
    expect(confirmaciones()[0].trigger).toEqual({ channelId: 'reservas' });
    expect(recordatorios()[0].trigger).toMatchObject({
      type: 'date',
      channelId: 'reservas',
    });
  });

  it('permiso negado: no rompe, no avisa, no programa y no vuelve a preguntar', async () => {
    __simulado.fijarPermiso('undetermined', 'denied');
    await expect(
      alConfirmarReserva(reserva('confirmada')),
    ).resolves.toBeUndefined();
    expect(programar).not.toHaveBeenCalled();
    await reconciliarRecordatorios([guardada('confirmada')]);
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(programar).not.toHaveBeenCalled();
    expect(await estadoRecordatorio(guardada('confirmada'))).toEqual({
      tipo: 'sinPermiso',
    });
    // Si después lo habilita en Ajustes del sistema, se programa el recordatorio, pero la
    // confirmación vieja no se avisa.
    __simulado.fijarPermiso('granted');
    await reconciliarRecordatorios([guardada('confirmada')]);
    expect(recordatorios()).toHaveLength(1);
    expect(confirmaciones()).toHaveLength(0);
  });

  it('si programar falla, no rechaza y se reintenta en la reconciliación', async () => {
    await alGuardarReserva(HUELLA);
    __simulado.estado.fallarProgramar = true;
    await expect(
      alConfirmarReserva(reserva('confirmada')),
    ).resolves.toBeUndefined();
    expect(await estadoRecordatorio(guardada('confirmada'))).toMatchObject({
      tipo: 'pendiente',
    });
    __simulado.estado.fallarProgramar = false;
    programar.mockClear();
    await reconciliarRecordatorios([guardada('confirmada')]);
    expect(confirmaciones()).toHaveLength(1);
    expect(recordatorios()).toHaveLength(1);
  });

  it('confirmación + 2 reconciliaciones en paralelo: 1 recordatorio y 1 aviso', async () => {
    await alGuardarReserva(HUELLA);
    await Promise.all([
      reconciliarRecordatorios([guardada('confirmada')]),
      alConfirmarReserva(reserva('confirmada')),
      reconciliarRecordatorios([guardada('confirmada')]),
    ]);
    expect(confirmaciones()).toHaveLength(1);
    expect(recordatorios()).toHaveLength(1);
    expect(__simulado.estado.programadas.size).toBe(1);
  });

  it('con una respuesta vieja pendiente en paralelo, el recordatorio no se borra', async () => {
    await alGuardarReserva(HUELLA);
    await Promise.all([
      alConfirmarReserva(reserva('confirmada')),
      reconciliarRecordatorios([guardada('pendiente_pago')]),
    ]);
    expect(__simulado.estado.programadas.size).toBe(1);
    expect(confirmaciones()).toHaveLength(1);
  });
});

describe('cuándo se pide el permiso', () => {
  it('recordatorios de reservas viejas no piden el permiso ni se programan sin él', async () => {
    __simulado.fijarPermiso('undetermined', 'granted');
    await reconciliarRecordatorios([guardada('confirmada')]);
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(programar).not.toHaveBeenCalled();
    expect(await estadoRecordatorio(guardada('confirmada'))).toMatchObject({
      tipo: 'pendiente',
    });
  });

  it('con el permiso ya concedido, los recordatorios viejos se programan sin preguntar', async () => {
    await reconciliarRecordatorios([guardada('confirmada')]);
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(recordatorios()).toHaveLength(1);
  });

  it('la próxima confirmación real pide el permiso y después se programan los viejos', async () => {
    __simulado.fijarPermiso('undetermined', 'granted');
    guardarTokens([TOKEN, TOKEN_2]);
    await reconciliarRecordatorios([guardada('confirmada', TOKEN_2)]);
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    await alGuardarReserva(HUELLA);
    await alConfirmarReserva(reserva('confirmada'));
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    await reconciliarRecordatorios([
      guardada('confirmada'),
      guardada('confirmada', TOKEN_2),
    ]);
    expect(__simulado.estado.programadas.size).toBe(2);
    expect(confirmaciones()).toHaveLength(1);
  });

  it('con un pago en curso no se pide el permiso; la confirmación queda para después', async () => {
    __simulado.fijarPermiso('undetermined', 'granted');
    const pantalla = {};
    marcarPagoEnCurso(pantalla, true);
    try {
      await alGuardarReserva(HUELLA);
      await reconciliarRecordatorios([guardada('confirmada')]);
      expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
      expect(programar).not.toHaveBeenCalled();
      expect((await registro())[HUELLA]).toEqual({
        confirmacionAvisada: false,
      });
    } finally {
      marcarPagoEnCurso(pantalla, false);
    }
    await reconciliarRecordatorios([guardada('confirmada')]);
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(confirmaciones()).toHaveLength(1);
    expect(recordatorios()).toHaveLength(1);
  });

  it('con el permiso ya concedido, un pago en curso no impide avisar', async () => {
    const pantalla = {};
    marcarPagoEnCurso(pantalla, true);
    try {
      await alGuardarReserva(HUELLA);
      await reconciliarRecordatorios([guardada('confirmada')]);
      expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
      expect(confirmaciones()).toHaveLength(1);
    } finally {
      marcarPagoEnCurso(pantalla, false);
    }
  });
});

describe('reconciliarRecordatorios', () => {
  it('avisa una confirmación pendiente una sola vez aunque se repita', async () => {
    await alGuardarReserva(HUELLA);
    await reconciliarRecordatorios([guardada('pendiente_pago')]);
    expect(programar).not.toHaveBeenCalled();
    await reconciliarRecordatorios([guardada('confirmada')]);
    await reconciliarRecordatorios([guardada('confirmada')]);
    await Promise.all([
      reconciliarRecordatorios([guardada('confirmada')]),
      reconciliarRecordatorios([guardada('confirmada')]),
    ]);
    expect(confirmaciones()).toHaveLength(1);
    expect(recordatorios()).toHaveLength(1);
  });

  it('una reserva vista pendiente sin pasar por la pantalla de pago también se avisa', async () => {
    await reconciliarRecordatorios([guardada('pendiente_pago')]);
    await reconciliarRecordatorios([guardada('confirmada')]);
    expect(confirmaciones()).toHaveLength(1);
  });

  it('una reserva que aparece ya confirmada (anterior al paso 11) no se avisa: solo recordatorio', async () => {
    await reconciliarRecordatorios([guardada('confirmada')]);
    expect(confirmaciones()).toHaveLength(0);
    expect(recordatorios()).toHaveLength(1);
  });

  it('cambio de estado a cancelada o reembolsada cancela el recordatorio', async () => {
    for (const estado of ['cancelada', 'reembolsada'] as const) {
      __simulado.reiniciar();
      await AsyncStorage.clear();
      await reconciliarRecordatorios([guardada('confirmada')]);
      expect(__simulado.estado.programadas.size).toBe(1);
      await reconciliarRecordatorios([guardada(estado)]);
      expect(__simulado.estado.programadas.size).toBe(0);
      expect(
        Notifications.cancelScheduledNotificationAsync,
      ).toHaveBeenLastCalledWith(`recordatorio-${HUELLA}`);
      expect(await registro()).toEqual({
        [HUELLA]: { confirmacionAvisada: true, final: true },
      });
    }
  });

  it('expirada no es final: si el webhook la confirma tarde, se avisa y se programa', async () => {
    await alGuardarReserva(HUELLA);
    await reconciliarRecordatorios([guardada('expirada')]);
    expect(await registro()).toEqual({
      [HUELLA]: { confirmacionAvisada: false },
    });
    expect(programar).not.toHaveBeenCalled();
    await reconciliarRecordatorios([guardada('confirmada')]);
    expect(confirmaciones()).toHaveLength(1);
    expect(recordatorios()).toHaveLength(1);
  });

  it('expirada vista sin entrada previa queda como pendiente de avisar', async () => {
    await reconciliarRecordatorios([guardada('expirada')]);
    expect(await registro()).toEqual({
      [HUELLA]: { confirmacionAvisada: false },
    });
    await reconciliarRecordatorios([guardada('confirmada')]);
    expect(confirmaciones()).toHaveLength(1);
  });

  it('si cancelar el recordatorio falla, guarda su id y lo reintenta', async () => {
    await reconciliarRecordatorios([guardada('confirmada')]);
    __simulado.estado.fallarCancelar = true;
    await reconciliarRecordatorios([guardada('cancelada')]);
    // Sigue programado en el sistema: el id queda para reintentar.
    expect(__simulado.estado.programadas.size).toBe(1);
    expect(await registro()).toEqual({
      [HUELLA]: {
        confirmacionAvisada: true,
        recordatorioId: `recordatorio-${HUELLA}`,
        recordatorioEn: RECORDATORIO,
        final: true,
      },
    });
    __simulado.estado.fallarCancelar = false;
    await reconciliarRecordatorios([guardada('cancelada')]);
    expect(__simulado.estado.programadas.size).toBe(0);
    expect(await registro()).toEqual({
      [HUELLA]: { confirmacionAvisada: true, final: true },
    });
  });

  it('poda: si cancelar falla, no olvida la entrada hasta poder cancelarlo', async () => {
    await reconciliarRecordatorios([guardada('confirmada')]);
    guardarTokens([]);
    __simulado.estado.fallarCancelar = true;
    await reconciliarRecordatorios([]);
    expect(Object.keys(await registro())).toEqual([HUELLA]);
    expect(__simulado.estado.programadas.size).toBe(1);
    __simulado.estado.fallarCancelar = false;
    await reconciliarRecordatorios([]);
    expect(await registro()).toEqual({});
    expect(__simulado.estado.programadas.size).toBe(0);
  });

  it('si no se puede saber el permiso, no cancela ni programa nada', async () => {
    await reconciliarRecordatorios([guardada('confirmada')]);
    const cancelar =
      Notifications.cancelScheduledNotificationAsync as jest.Mock;
    cancelar.mockClear();
    programar.mockClear();
    __simulado.estado.fallarPermiso = true;
    await reconciliarRecordatorios([
      guardada('confirmada', TOKEN, '2099-12-31T14:00:00Z'),
    ]);
    expect(cancelar).not.toHaveBeenCalled();
    expect(programar).not.toHaveBeenCalled();
    expect(__simulado.estado.programadas.size).toBe(1);
    expect((await registro())[HUELLA]).toMatchObject({
      recordatorioId: `recordatorio-${HUELLA}`,
      recordatorioEn: RECORDATORIO,
    });
  });

  it('si no se puede saber el permiso, una confirmación pendiente se avisa después', async () => {
    await alGuardarReserva(HUELLA);
    __simulado.estado.fallarPermiso = true;
    await reconciliarRecordatorios([guardada('confirmada')]);
    expect(programar).not.toHaveBeenCalled();
    expect((await registro())[HUELLA]).toEqual({ confirmacionAvisada: false });
    __simulado.estado.fallarPermiso = false;
    await reconciliarRecordatorios([guardada('confirmada')]);
    expect(confirmaciones()).toHaveLength(1);
  });

  it('si cambia la hora de la salida, reprograma', async () => {
    await reconciliarRecordatorios([guardada('confirmada')]);
    await reconciliarRecordatorios([
      guardada('confirmada', TOKEN, '2099-12-31T14:00:00Z'),
    ]);
    expect(recordatorios()).toHaveLength(2);
    const [, segundo] = recordatorios();
    expect(new Date(segundo.trigger!.date as Date).toISOString()).toBe(
      '2099-12-31T00:00:00.000Z',
    );
    expect(__simulado.estado.programadas.size).toBe(1);
  });

  it('salida cuya hora de recordatorio ya pasó: no programa nada', async () => {
    const pronto = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    await reconciliarRecordatorios([guardada('confirmada', TOKEN, pronto)]);
    expect(recordatorios()).toHaveLength(0);
    expect(
      await estadoRecordatorio(guardada('confirmada', TOKEN, pronto)),
    ).toEqual({ tipo: 'paso' });
  });

  it('token que ya no está guardado: cancela su recordatorio y lo olvida', async () => {
    guardarTokens([TOKEN, TOKEN_2]);
    await reconciliarRecordatorios([
      guardada('confirmada'),
      guardada('confirmada', TOKEN_2),
    ]);
    expect(__simulado.estado.programadas.size).toBe(2);
    guardarTokens([TOKEN_2]);
    await reconciliarRecordatorios([guardada('confirmada', TOKEN_2)]);
    expect([...__simulado.estado.programadas.keys()]).toEqual([
      `recordatorio-${huellaToken(TOKEN_2)}`,
    ]);
    expect(Object.keys(await registro())).toEqual([huellaToken(TOKEN_2)]);
  });

  it('si no se pueden leer los tokens, no borra nada', async () => {
    await reconciliarRecordatorios([guardada('confirmada')]);
    const SecureStore = jest.requireMock('expo-secure-store') as {
      getItemAsync: jest.Mock;
    };
    SecureStore.getItemAsync.mockRejectedValueOnce(new Error('falla'));
    await reconciliarRecordatorios([]);
    expect(__simulado.estado.programadas.size).toBe(1);
  });

  it('lee el formato simple del plano y descarta claves con formato de token', async () => {
    await AsyncStorage.setItem(
      CLAVE_NOTIFICACIONES,
      JSON.stringify({ [HUELLA]: 'id-viejo', [TOKEN]: 'id-raro' }),
    );
    await reconciliarRecordatorios([guardada('confirmada')]);
    // Sin la hora guardada, reprograma con su identificador fijo; no se avisa de nuevo.
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(
      'id-viejo',
    );
    expect(recordatorios()).toHaveLength(1);
    expect(confirmaciones()).toHaveLength(0);
    const guardado = await AsyncStorage.getItem(CLAVE_NOTIFICACIONES);
    expect(guardado).not.toContain(TOKEN);
    expect(Object.keys(await registro())).toEqual([HUELLA]);
  });

  it('recordatorioEn inválido en AsyncStorage: se descarta y no rompe el detalle', async () => {
    await AsyncStorage.setItem(
      CLAVE_NOTIFICACIONES,
      JSON.stringify({
        [HUELLA]: {
          confirmacionAvisada: true,
          recordatorioId: `recordatorio-${HUELLA}`,
          recordatorioEn: 'no-es-una-fecha',
        },
      }),
    );
    // El detalle usa la hora calculada, nunca la inválida.
    const estado = await estadoRecordatorio(guardada('confirmada'));
    expect(estado).toEqual({
      tipo: 'programado',
      fecha: new Date(RECORDATORIO),
    });
    expect(() => textoRecordatorio(estado)).not.toThrow();
    // La reconciliación lo reprograma y guarda la fecha válida.
    await reconciliarRecordatorios([guardada('confirmada')]);
    expect(recordatorios()).toHaveLength(1);
    expect((await registro())[HUELLA]).toMatchObject({
      recordatorioEn: RECORDATORIO,
    });
  });

  it('JSON roto o con otro formato: empieza de cero sin romper', async () => {
    await AsyncStorage.setItem(CLAVE_NOTIFICACIONES, '{roto');
    await expect(
      reconciliarRecordatorios([guardada('confirmada')]),
    ).resolves.toBeUndefined();
    expect(recordatorios()).toHaveLength(1);
  });

  it('si AsyncStorage falla, no rechaza', async () => {
    (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(
      new Error('falla'),
    );
    await expect(
      reconciliarRecordatorios([guardada('confirmada')]),
    ).resolves.toBeUndefined();
  });
});

describe('alCancelarReserva', () => {
  it('ignora una huella con formato inválido (por ejemplo, un token)', async () => {
    await alCancelarReserva(TOKEN);
    await alCancelarReserva('');
    expect(await AsyncStorage.getItem(CLAVE_NOTIFICACIONES)).toBeNull();
    expect(
      Notifications.cancelScheduledNotificationAsync,
    ).not.toHaveBeenCalled();
  });

  it('si cancelar falla, la marca final y guarda el id para reintentar', async () => {
    await alConfirmarReserva(reserva('confirmada'));
    __simulado.estado.fallarCancelar = true;
    await alCancelarReserva(HUELLA);
    expect((await registro())[HUELLA]).toMatchObject({
      final: true,
      recordatorioId: `recordatorio-${HUELLA}`,
    });
    __simulado.estado.fallarCancelar = false;
    await reconciliarRecordatorios([guardada('confirmada')]);
    expect(__simulado.estado.programadas.size).toBe(0);
    expect(await registro()).toEqual({
      [HUELLA]: { confirmacionAvisada: true, final: true },
    });
  });

  it('cancela el recordatorio y una respuesta vieja confirmada no lo reprograma', async () => {
    await alConfirmarReserva(reserva('confirmada'));
    expect(__simulado.estado.programadas.size).toBe(1);
    await alCancelarReserva(HUELLA);
    expect(__simulado.estado.programadas.size).toBe(0);
    await reconciliarRecordatorios([guardada('confirmada')]);
    expect(__simulado.estado.programadas.size).toBe(0);
    expect(await registro()).toEqual({
      [HUELLA]: { confirmacionAvisada: true, final: true },
    });
  });
});

describe('reserva para hoy o mañana consultada después de las 18:00 de Costa Rica', () => {
  // "Ahora" = 28 de diciembre de 2099, 19:00 en Costa Rica (01:00 UTC del 29). Solo se
  // fija el reloj (Date): los temporizadores siguen siendo reales.
  const AHORA = new Date('2099-12-29T01:00:00Z');
  const SALIDAS = {
    'mañana a las 08:00': '2099-12-29T14:00:00Z',
    'hoy a las 20:30': '2099-12-29T02:30:00Z',
    'en menos de 1 hora (19:40)': '2099-12-29T01:40:00Z',
    'ya empezada (18:30)': '2099-12-29T00:30:00Z',
  };

  beforeEach(() => {
    jest.useFakeTimers({
      now: AHORA,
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

  for (const [caso, inicio] of Object.entries(SALIDAS)) {
    it(`${caso}: avisa la confirmación una vez y no programa ningún recordatorio`, async () => {
      await alGuardarReserva(HUELLA);
      await alConfirmarReserva(reserva('confirmada', TOKEN, inicio));
      await reconciliarRecordatorios([guardada('confirmada', TOKEN, inicio)]);
      await Promise.all([
        reconciliarRecordatorios([guardada('confirmada', TOKEN, inicio)]),
        reconciliarRecordatorios([guardada('confirmada', TOKEN, inicio)]),
      ]);

      // Lo único que se mostró o programó es la confirmación inmediata.
      expect(llamadas()).toHaveLength(1);
      expect(confirmaciones()).toHaveLength(1);
      expect(confirmaciones()[0].trigger).toBeNull();
      expect(recordatorios()).toHaveLength(0);
      expect(__simulado.estado.programadas.size).toBe(0);
      expect(__simulado.estado.inmediatas).toHaveLength(1);

      expect(await registro()).toEqual({
        [HUELLA]: { confirmacionAvisada: true },
      });

      const estado = await estadoRecordatorio(
        guardada('confirmada', TOKEN, inicio),
      );
      expect(estado).toEqual({ tipo: 'paso' });
      expect(textoRecordatorio(estado)).toBe(
        'Esta reserva no tiene recordatorio programado.',
      );
    });
  }

  it('confirmación y 2 reconciliaciones en paralelo: 1 aviso y ningún recordatorio', async () => {
    const inicio = SALIDAS['mañana a las 08:00'];
    await alGuardarReserva(HUELLA);
    await Promise.all([
      reconciliarRecordatorios([guardada('confirmada', TOKEN, inicio)]),
      alConfirmarReserva(reserva('confirmada', TOKEN, inicio)),
      reconciliarRecordatorios([guardada('confirmada', TOKEN, inicio)]),
    ]);
    expect(confirmaciones()).toHaveLength(1);
    expect(recordatorios()).toHaveLength(0);
    expect((await registro())[HUELLA]).not.toHaveProperty('recordatorioId');
  });

  it('un recordatorio guardado de antes con la hora ya pasada se cancela, no se reprograma', async () => {
    const inicio = SALIDAS['mañana a las 08:00'];
    await AsyncStorage.setItem(
      CLAVE_NOTIFICACIONES,
      JSON.stringify({
        [HUELLA]: {
          confirmacionAvisada: true,
          recordatorioId: `recordatorio-${HUELLA}`,
          recordatorioEn: '2099-12-29T00:00:00.000Z',
        },
      }),
    );
    await reconciliarRecordatorios([guardada('confirmada', TOKEN, inicio)]);
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(
      `recordatorio-${HUELLA}`,
    );
    expect(programar).not.toHaveBeenCalled();
    expect(await registro()).toEqual({
      [HUELLA]: { confirmacionAvisada: true },
    });
  });

  it('pasado mañana sí programa, para mañana a las 18:00 (en el futuro)', async () => {
    await alConfirmarReserva(
      reserva('confirmada', TOKEN, '2099-12-30T14:00:00Z'),
    );
    expect(recordatorios()).toHaveLength(1);
    const fecha = new Date(recordatorios()[0].trigger!.date as Date);
    expect(fecha.toISOString()).toBe(RECORDATORIO);
    expect(fecha.getTime()).toBeGreaterThan(AHORA.getTime());
  });
});

describe('nunca se programa un recordatorio con fecha pasada', () => {
  it('si la hora llega mientras se espera el permiso, no lo programa', async () => {
    // Reloj fijo: el recordatorio (30-dic 00:00 UTC) vence en 50 ms y, mientras se
    // consulta el permiso, el reloj pasa esa hora.
    jest.useFakeTimers({
      now: new Date('2099-12-29T23:59:59.950Z'),
      doNotFake: ['setTimeout', 'setImmediate', 'nextTick', 'queueMicrotask'],
    });
    try {
      // Salida el 30 a las 08:00 CR: recordatorio el 30 a las 00:00 UTC, en 50 ms.
      (Notifications.getPermissionsAsync as jest.Mock).mockImplementationOnce(
        async () => {
          jest.setSystemTime(new Date('2099-12-30T00:00:00.100Z'));
          return { ...__simulado.estado.permiso };
        },
      );
      await reconciliarRecordatorios([guardada('confirmada')]);
      expect(recordatorios()).toHaveLength(0);
      expect(__simulado.estado.programadas.size).toBe(0);
      expect((await registro())[HUELLA] ?? {}).not.toHaveProperty(
        'recordatorioId',
      );
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('estadoRecordatorio', () => {
  it('programado, con la fecha guardada', async () => {
    await alConfirmarReserva(reserva('confirmada'));
    const estado = await estadoRecordatorio(guardada('confirmada'));
    expect(estado).toEqual({
      tipo: 'programado',
      fecha: new Date(RECORDATORIO),
    });
    expect(textoRecordatorio(estado)).toBe(
      'Recordatorio programado para el martes, 29 de diciembre, 18:00.',
    );
  });

  it('pendiente si todavía no se programó (permiso sin responder)', async () => {
    __simulado.fijarPermiso('undetermined');
    const estado = await estadoRecordatorio(guardada('confirmada'));
    expect(estado).toEqual({
      tipo: 'pendiente',
      fecha: new Date(RECORDATORIO),
    });
    expect(textoRecordatorio(estado)).toBe(
      'Esta reserva no tiene recordatorio programado.',
    );
  });

  it('las no confirmadas no muestran nada', async () => {
    const estado = await estadoRecordatorio(guardada('pendiente_pago'));
    expect(estado).toEqual({ tipo: 'noAplica' });
    expect(textoRecordatorio(estado)).toBeNull();
  });

  it('textos de sin permiso, ya pasó y web', () => {
    expect(textoRecordatorio({ tipo: 'sinPermiso' })).toBe(
      'No vas a recibir recordatorio: las notificaciones de la app están desactivadas.',
    );
    expect(textoRecordatorio({ tipo: 'paso' })).toBe(
      'Esta reserva no tiene recordatorio programado.',
    );
    expect(textoRecordatorio({ tipo: 'web' })).toBe(
      'La versión web no tiene recordatorios.',
    );
  });
});

describe('web', () => {
  it('no hace nada: ni permisos, ni notificaciones, ni AsyncStorage', async () => {
    Platform.OS = 'web';
    // setItem ya es un jest.fn del simulado oficial: solo se limpian sus llamadas.
    const escribir = AsyncStorage.setItem as jest.Mock;
    escribir.mockClear();
    configurarNotificaciones();
    await alGuardarReserva(HUELLA);
    await alConfirmarReserva(reserva('confirmada'));
    await reconciliarRecordatorios([guardada('confirmada')]);
    await alCancelarReserva(HUELLA);
    expect(await programarRecordatorioDePrueba()).toBe('web');
    expect(await estadoRecordatorio(guardada('confirmada'))).toEqual({
      tipo: 'web',
    });
    for (const f of [
      Notifications.setNotificationHandler,
      Notifications.getPermissionsAsync,
      Notifications.requestPermissionsAsync,
      Notifications.scheduleNotificationAsync,
      Notifications.cancelScheduledNotificationAsync,
    ]) {
      expect(f).not.toHaveBeenCalled();
    }
    expect(escribir).not.toHaveBeenCalled();
    expect(await AsyncStorage.getItem(CLAVE_NOTIFICACIONES)).toBeNull();
  });
});

describe('configuración y depuración', () => {
  it('configura el manejador en primer plano sin sonido ni globo', async () => {
    configurarNotificaciones();
    const { handleNotification } = (
      Notifications.setNotificationHandler as jest.Mock
    ).mock.calls[0][0];
    expect(await handleNotification()).toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    });
  });

  it('el recordatorio de prueba llega en 60 s y no toca pr.notificaciones', async () => {
    expect(await programarRecordatorioDePrueba()).toBe('programado');
    expect(llamadas()[0].trigger).toEqual({
      type: 'timeInterval',
      seconds: 60,
    });
    expect(await AsyncStorage.getItem(CLAVE_NOTIFICACIONES)).toBeNull();
    __simulado.fijarPermiso('denied');
    expect(await programarRecordatorioDePrueba()).toBe('sinPermiso');
  });
});

describe('seguridad', () => {
  it('ni pr.notificaciones ni las notificaciones tienen tokens ni algo con su formato', async () => {
    guardarTokens([TOKEN, TOKEN_2]);
    await alGuardarReserva(HUELLA);
    await alGuardarReserva(huellaToken(TOKEN_2));
    await alConfirmarReserva(reserva('confirmada'));
    await reconciliarRecordatorios([
      guardada('confirmada'),
      guardada('confirmada', TOKEN_2),
    ]);
    await alCancelarReserva(huellaToken(TOKEN_2));
    await programarRecordatorioDePrueba();

    const pares = await AsyncStorage.multiGet(await AsyncStorage.getAllKeys());
    expect(pares.length).toBeGreaterThan(0);
    for (const [clave, valor] of pares) {
      for (const texto of [clave, valor ?? '']) {
        expect(texto).not.toContain(TOKEN);
        expect(texto).not.toContain(TOKEN_2);
        expect(texto).not.toMatch(FORMATO_TOKEN);
      }
    }

    expect(llamadas().length).toBeGreaterThan(0);
    for (const s of llamadas()) {
      expect(s.content.data).toBeUndefined();
      const texto = JSON.stringify([s.identifier, s.content]);
      expect(texto).not.toContain(TOKEN);
      expect(texto).not.toContain(TOKEN_2);
      expect(texto).not.toMatch(FORMATO_TOKEN);
      // Tampoco datos personales del cliente.
      expect(texto).not.toContain('Laura');
      expect(texto).not.toContain('@');
    }
  });
});
