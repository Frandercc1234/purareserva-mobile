import {
  ApiError,
  cancelarReserva,
  consultarReservas,
  crearReserva,
} from '@/lib/api';
import { cambiarIdioma } from '@/lib/i18n';
import type { ReservaInput } from '@/lib/validaciones';
import type { ReservaMovil } from '@/types/reserva';
import es from '@/i18n/es.json';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
}));

const SITIO = 'https://sitio.test';
const TOKEN = 'A'.repeat(21) + '_-' + 'b'.repeat(20);
const OTRO = 'Z'.repeat(43);

const datos: ReservaInput = {
  salida_id: '11111111-1111-1111-1111-111111111111',
  nombre: 'Ana Pérez',
  email: 'ana@correo.test',
  telefono: '+506 8888 8888',
  personas: 2,
  idioma: 'es',
};

const reserva: ReservaMovil = {
  token: TOKEN,
  estado: 'confirmada',
  nombre: 'Ana Pérez',
  personas: 2,
  idioma: 'es',
  total_cents: 9000,
  deposito_cents: 2700,
  expira_en: '2026-12-22T10:30:00.000Z',
  inicia_en: '2026-12-23T14:00:00.000Z',
  tour: {
    slug: 'canopy-rincon',
    nombre_es: 'Canopy en el Rincón',
    nombre_en: 'Rincón Canopy',
    punto_encuentro: 'Entrada del parque',
    punto_encuentro_en: 'Park entrance',
    imagen_url: null,
  },
  negocio: {
    slug: 'aventuras-rincon',
    nombre: 'Aventuras Rincón',
    whatsapp: null,
    email_contacto: 'hola@aventuras.test',
    horas_cancelacion: 24,
  },
  puede_cancelar: true,
  reembolso_si_cancela: true,
};

const fetchMock = jest.fn();

function responder(status: number, cuerpo: unknown) {
  fetchMock.mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    json: async () => cuerpo,
  });
}

/** Ejecuta y devuelve el ApiError lanzado. */
async function errorDe(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ApiError);
    return e as ApiError;
  }
  throw new Error('No lanzó');
}

beforeAll(async () => {
  await cambiarIdioma('es');
});

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock;
  process.env.EXPO_PUBLIC_SITIO_URL = SITIO;
});

describe('crearReserva', () => {
  it('manda POST JSON y devuelve token, url y expiración', async () => {
    const ok = {
      token: TOKEN,
      url_pago: 'https://checkout.stripe.com/c/pay/cs_test_1',
      expira_en: '2026-12-22T10:30:00.000Z',
    };
    responder(200, ok);
    await expect(crearReserva(datos)).resolves.toEqual(ok);
    expect(fetchMock).toHaveBeenCalledWith(`${SITIO}/api/movil/reservas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(datos),
      signal: expect.any(AbortSignal),
    });
  });

  it('quita la barra final de EXPO_PUBLIC_SITIO_URL', async () => {
    process.env.EXPO_PUBLIC_SITIO_URL = `${SITIO}/`;
    responder(200, {
      token: TOKEN,
      url_pago: 'https://checkout.stripe.com/x',
      expira_en: 'x',
    });
    await crearReserva(datos);
    expect(fetchMock.mock.calls[0][0]).toBe(`${SITIO}/api/movil/reservas`);
  });

  it.each([
    [404, 'SALIDA_NO_EXISTE'],
    [409, 'SIN_CUPO'],
    [409, 'SALIDA_NO_DISPONIBLE'],
    [502, 'STRIPE_ERROR'],
    [500, 'DESCONOCIDO'],
  ] as const)('%i %s da su texto', async (status, codigo) => {
    responder(status, { error: codigo });
    const e = await errorDe(crearReserva(datos));
    expect(e.codigo).toBe(codigo);
    expect(e.mensaje).toBe(es.Reserva.errores[codigo]);
    expect(e.message).toBe(e.mensaje);
  });

  it.each([
    [
      'es',
      'Hoy se alcanzó el límite de intentos de reserva. No se creó ninguna reserva. Probá de nuevo mañana.',
    ],
    [
      'en',
      "Today's booking attempt limit has been reached. No booking was created. Please try again tomorrow.",
    ],
  ] as const)('429 LIMITE da su texto en %s', async (idioma, texto) => {
    await cambiarIdioma(idioma);
    try {
      responder(429, { error: 'LIMITE' });
      const e = await errorDe(crearReserva(datos));
      expect(e.codigo).toBe('LIMITE');
      expect(e.mensaje).toBe(texto);
    } finally {
      await cambiarIdioma('es');
    }
  });

  it('400 VALIDACION trae los campos', async () => {
    responder(400, { error: 'VALIDACION', campos: { email: 'Invalid' } });
    const e = await errorDe(crearReserva(datos));
    expect(e.codigo).toBe('VALIDACION');
    expect(e.campos).toEqual({ email: 'Invalid' });
    expect(e.mensaje).toBe(es.Reserva.errores.VALIDACION);
  });

  it('un código desconocido del servidor queda DESCONOCIDO', async () => {
    responder(418, { error: 'TETERA' });
    const e = await errorDe(crearReserva(datos));
    expect(e.codigo).toBe('DESCONOCIDO');
    expect(e.mensaje).toBe(es.Reserva.errores.DESCONOCIDO);
  });

  it('fetch rechazado da SIN_CONEXION', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    const e = await errorDe(crearReserva(datos));
    expect(e.codigo).toBe('SIN_CONEXION');
    expect(e.mensaje).toBe(es.Reserva.errores.SIN_CONEXION);
  });

  it('respuesta que no es JSON da DESCONOCIDO', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 504,
      json: async () => {
        throw new SyntaxError('Unexpected token <');
      },
    });
    const e = await errorDe(crearReserva(datos));
    expect(e.codigo).toBe('DESCONOCIDO');
  });

  it.each([
    [{}],
    [
      {
        token: 'corto',
        url_pago: 'https://checkout.stripe.com/x',
        expira_en: 'x',
      },
    ],
    [null],
  ])('200 con forma rara da DESCONOCIDO (%j)', async (cuerpo) => {
    responder(200, cuerpo);
    const e = await errorDe(crearReserva(datos));
    expect(e.codigo).toBe('DESCONOCIDO');
  });

  it.each([
    'http://checkout.stripe.com/c/pay/cs_test_1',
    'javascript:alert(1)',
    'https://evil.com/c/pay/cs_test_1',
    'https://checkout.stripe.com.evil.com/c/pay/cs_test_1',
    'https://checkout.stripe.com@evil.com/',
    'https://usuario:clave@checkout.stripe.com/c/pay/cs_test_1',
    'https://checkout.stripe.com:8443/c/pay/cs_test_1',
    'no es una url',
  ])(
    'url_pago fuera de Stripe Checkout no se devuelve, pero el token sí (%s)',
    async (url) => {
      responder(200, { token: TOKEN, url_pago: url, expira_en: 'x' });
      await expect(crearReserva(datos)).resolves.toEqual({
        token: TOKEN,
        url_pago: null,
        expira_en: 'x',
      });
    },
  );

  describe('con una red que no responde', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('a los 20 s corta la llamada y da SIN_CONEXION', async () => {
      fetchMock.mockImplementationOnce(
        (_url: string, init: RequestInit) =>
          new Promise((_ok, fallo) => {
            init.signal?.addEventListener('abort', () =>
              fallo(new Error('abortada')),
            );
          }),
      );
      const p = errorDe(crearReserva(datos));
      await jest.advanceTimersByTimeAsync(19_999);
      expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(false);
      await jest.advanceTimersByTimeAsync(1);
      expect((await p).codigo).toBe('SIN_CONEXION');
    });

    it('si el cuerpo no llega en 20 s también da SIN_CONEXION', async () => {
      fetchMock.mockImplementationOnce(
        async (_url: string, init: RequestInit) => ({
          ok: true,
          status: 200,
          json: () =>
            new Promise((_ok, fallo) => {
              init.signal?.addEventListener('abort', () =>
                fallo(new Error('abortada')),
              );
            }),
        }),
      );
      const p = errorDe(crearReserva(datos));
      await jest.advanceTimersByTimeAsync(20_000);
      expect((await p).codigo).toBe('SIN_CONEXION');
    });
  });

  it('acepta url_pago de Stripe Checkout', async () => {
    responder(200, {
      token: TOKEN,
      url_pago: 'https://checkout.stripe.com/c/pay/cs_test_1',
      expira_en: 'x',
    });
    await expect(crearReserva(datos)).resolves.toMatchObject({
      url_pago: 'https://checkout.stripe.com/c/pay/cs_test_1',
    });
  });

  it('los errores no incluyen email ni teléfono', async () => {
    responder(400, { error: 'VALIDACION', campos: {} });
    const e = await errorDe(crearReserva(datos));
    expect(e.message).not.toContain(datos.email);
    expect(e.message).not.toContain(datos.telefono);
  });

  it('sin EXPO_PUBLIC_SITIO_URL lanza un error de configuración', async () => {
    delete process.env.EXPO_PUBLIC_SITIO_URL;
    await expect(crearReserva(datos)).rejects.toThrow(/EXPO_PUBLIC_SITIO_URL/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('consultarReservas', () => {
  it('manda los tokens solo en el cuerpo y devuelve las reservas', async () => {
    responder(200, { reservas: [reserva] });
    await expect(consultarReservas([TOKEN])).resolves.toEqual([reserva]);
    const [url, opciones] = fetchMock.mock.calls[0];
    expect(url).toBe(`${SITIO}/api/movil/reservas/consultar`);
    expect(url).not.toContain(TOKEN);
    expect(JSON.stringify(opciones.headers)).not.toContain(TOKEN);
    expect(JSON.parse(opciones.body)).toEqual({ tokens: [TOKEN] });
  });

  it('sin tokens devuelve [] sin llamar a la red', async () => {
    await expect(consultarReservas([])).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('token mal formado da VALIDACION sin llamar a fetch', async () => {
    const e = await errorDe(consultarReservas([TOKEN, 'malo']));
    expect(e.codigo).toBe('VALIDACION');
    expect(e.message).not.toContain(TOKEN);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('más de 20 tokens da VALIDACION sin llamar a fetch', async () => {
    const muchos = Array.from({ length: 21 }, (_, i) =>
      String(i).padStart(43, 'a'),
    );
    const e = await errorDe(consultarReservas(muchos));
    expect(e.codigo).toBe('VALIDACION');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('descarta reservas de tokens que no se pidieron', async () => {
    responder(200, { reservas: [reserva, { ...reserva, token: OTRO }] });
    await expect(consultarReservas([TOKEN])).resolves.toEqual([reserva]);
  });

  it('200 con forma rara da DESCONOCIDO', async () => {
    responder(200, { reservas: [{ ...reserva, estado: 'otra' }] });
    expect((await errorDe(consultarReservas([TOKEN]))).codigo).toBe(
      'DESCONOCIDO',
    );
    responder(200, { reservas: 'no' });
    expect((await errorDe(consultarReservas([TOKEN]))).codigo).toBe(
      'DESCONOCIDO',
    );
  });

  it('fetch rechazado da SIN_CONEXION', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    const e = await errorDe(consultarReservas([TOKEN]));
    expect(e.codigo).toBe('SIN_CONEXION');
    expect(e.mensaje).toBe(es.ReservaPagina.errores.SIN_CONEXION);
  });

  it('400 del servidor da VALIDACION con el texto genérico', async () => {
    responder(400, { error: 'VALIDACION' });
    const e = await errorDe(consultarReservas([TOKEN]));
    expect(e.codigo).toBe('VALIDACION');
    expect(e.mensaje).toBe(es.ReservaPagina.errores.DESCONOCIDO);
  });
});

describe('cancelarReserva', () => {
  it('manda el token solo en el cuerpo y devuelve el estado', async () => {
    responder(200, { estado: 'reembolsada', reembolso: true });
    await expect(cancelarReserva(TOKEN)).resolves.toEqual({
      estado: 'reembolsada',
      reembolso: true,
    });
    const [url, opciones] = fetchMock.mock.calls[0];
    expect(url).toBe(`${SITIO}/api/movil/reservas/cancelar`);
    expect(url).not.toContain(TOKEN);
    expect(JSON.stringify(opciones.headers)).not.toContain(TOKEN);
    expect(JSON.parse(opciones.body)).toEqual({ token: TOKEN });
  });

  it('token mal formado no llama a fetch', async () => {
    const e = await errorDe(cancelarReserva('a'.repeat(44)));
    expect(e.codigo).toBe('VALIDACION');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [404, 'RESERVA_NO_EXISTE'],
    [409, 'NO_CANCELABLE'],
    [502, 'STRIPE_ERROR'],
  ] as const)('%i %s da su texto', async (status, codigo) => {
    responder(status, { error: codigo });
    const e = await errorDe(cancelarReserva(TOKEN));
    expect(e.codigo).toBe(codigo);
    expect(e.mensaje).toBe(es.ReservaPagina.errores[codigo]);
    expect(e.message).not.toContain(TOKEN);
  });

  it('400 VALIDACION usa el texto genérico de ReservaPagina', async () => {
    responder(400, { error: 'VALIDACION' });
    const e = await errorDe(cancelarReserva(TOKEN));
    expect(e.codigo).toBe('VALIDACION');
    expect(e.mensaje).toBe(es.ReservaPagina.errores.DESCONOCIDO);
  });

  it('fetch rechazado da SIN_CONEXION', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
    const e = await errorDe(cancelarReserva(TOKEN));
    expect(e.codigo).toBe('SIN_CONEXION');
    expect(e.mensaje).toBe(es.ReservaPagina.errores.SIN_CONEXION);
  });

  it('200 con forma rara da DESCONOCIDO', async () => {
    responder(200, { estado: 'confirmada', reembolso: false });
    expect((await errorDe(cancelarReserva(TOKEN))).codigo).toBe('DESCONOCIDO');
  });
});
