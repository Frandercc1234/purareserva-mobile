import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { AccessibilityInfo, AppState, Platform, TextInput } from 'react-native';
import { ReservaForm } from '@/components/reserva/ReservaForm';
import { CLAVE_TOKENS } from '@/lib/almacen';
import { cambiarIdioma } from '@/lib/i18n';
import { alConfirmarReserva } from '@/lib/notificaciones';
import {
  ID_SALIDA,
  responder,
  salidaCanopy,
  servidorSimulado,
  SITIO,
  TOKEN,
  URL_PAGO,
} from './pago';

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
let mockConectado = true;
jest.mock('@/hooks/useConexion', () => ({
  useConexion: () => mockConectado,
}));
jest.mock('@/lib/notificaciones', () => ({ alConfirmarReserva: jest.fn() }));

jest.useFakeTimers();

const abrir = WebBrowser.openBrowserAsync as jest.Mock;
const PAGAR = 'Pagar depósito US$39';
let servidor: ReturnType<typeof servidorSimulado>;
let onSalidaNoDisponible: jest.Mock;
let anunciar: jest.SpyInstance;
let anunciarEnCola: jest.SpyInstance;

async function mostrar() {
  await render(
    <ReservaForm
      salida={salidaCanopy}
      personasIniciales={2}
      idioma="es"
      onSalidaNoDisponible={onSalidaNoDisponible}
      onVerReservas={jest.fn()}
    />,
  );
}

async function llenar() {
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
}

/** Deja correr promesas y temporizadores pendientes. */
async function esperar(ms = 0) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
}

async function pagar() {
  await fireEvent.press(screen.getByRole('button', { name: PAGAR }));
  await esperar();
}

beforeEach(async () => {
  mockMemoria.clear();
  mockConectado = true;
  jest.clearAllMocks();
  servidor = servidorSimulado();
  globalThis.fetch = servidor.fetchMock as unknown as typeof fetch;
  process.env.EXPO_PUBLIC_SITIO_URL = SITIO;
  onSalidaNoDisponible = jest.fn();
  anunciar = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => {});
  anunciarEnCola = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
    .mockImplementation(() => {});
  Platform.OS = 'ios';
  await cambiarIdioma('es');
});

afterEach(() => {
  anunciar.mockRestore();
  anunciarEnCola.mockRestore();
});

describe('ReservaForm', () => {
  it('muestra el resumen, el aviso de prueba y el botón con el depósito', async () => {
    await mostrar();

    expect(screen.getByText('Canopy en el Rincón')).toBeOnTheScreen();
    expect(screen.getByText('2 personas')).toBeOnTheScreen();
    expect(screen.getByText('US$130')).toBeOnTheScreen();
    expect(screen.getByText('US$39')).toBeOnTheScreen();
    expect(screen.getByText('US$91')).toBeOnTheScreen();
    expect(screen.getByTestId('aviso-prueba')).toHaveAccessibleName(
      'Modo de prueba: no se cobra dinero real. En la página de pago usá la tarjeta 4242 4242 4242 4242, cualquier fecha futura y cualquier CVC.',
    );
    expect(screen.getByRole('button', { name: PAGAR })).toBeEnabled();
  });

  it('vacío muestra los errores y no llama a la API', async () => {
    await mostrar();
    await pagar();

    expect(
      screen.getByText('Ingresá tu nombre (mínimo 2 letras)'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Ingresá un correo válido')).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Ingresá un teléfono válido (8 a 20 dígitos, con + opcional)',
      ),
    ).toBeOnTheScreen();
    expect(servidor.fetchMock).not.toHaveBeenCalled();
    expect(abrir).not.toHaveBeenCalled();
  });

  it('el primer campo inválido recibe el foco y se anuncia una sola vez', async () => {
    const foco = TextInput.prototype.focus as jest.Mock;
    foco.mockClear();
    await mostrar();
    await fireEvent.changeText(
      screen.getByLabelText('Nombre completo'),
      'Laura Jiménez',
    );
    await pagar();

    // El nombre está bien: el primero con error es el correo.
    expect(foco).toHaveBeenCalledTimes(1);
    const enfocado = foco.mock.contexts[0] as { props: { testID?: string } };
    expect(enfocado.props.testID).toBe('campo-email');

    const anuncios = [...anunciar.mock.calls, ...anunciarEnCola.mock.calls];
    expect(anuncios).toHaveLength(1);
    expect(anuncios[0][0]).toBe('Revisá: correo, teléfono');
  });

  it('email inválido muestra su error y no llama a la API', async () => {
    await mostrar();
    await llenar();
    await fireEvent.changeText(
      screen.getByLabelText('Correo electrónico'),
      'laura@',
    );
    await pagar();

    expect(screen.getByText('Ingresá un correo válido')).toBeOnTheScreen();
    expect(
      screen.queryByText('Ingresá tu nombre (mínimo 2 letras)'),
    ).not.toBeOnTheScreen();
    expect(servidor.fetchMock).not.toHaveBeenCalled();
  });

  it('las personas no pasan de los cupos libres', async () => {
    const user = userEvent.setup();
    await render(
      <ReservaForm
        salida={{ ...salidaCanopy, libres: 3 }}
        personasIniciales={12}
        idioma="es"
        onSalidaNoDisponible={onSalidaNoDisponible}
        onVerReservas={jest.fn()}
      />,
    );

    expect(screen.getByTestId('personas-valor')).toHaveTextContent('3');
    expect(screen.getByText('Máximo 3')).toBeOnTheScreen();
    expect(screen.getByTestId('personas-mas')).toBeDisabled();
    await user.press(screen.getByTestId('personas-mas'));
    expect(screen.getByTestId('personas-valor')).toHaveTextContent('3');

    await llenar();
    await fireEvent.press(
      screen.getByRole('button', { name: /^Pagar depósito/ }),
    );
    await esperar();
    const cuerpo = JSON.parse(
      (servidor.fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]
        .body as string,
    );
    expect(cuerpo).toMatchObject({ salida_id: ID_SALIDA, personas: 3 });
  });

  it('dos toques seguidos crean una sola reserva', async () => {
    await mostrar();
    await llenar();
    const boton = screen.getByRole('button', { name: PAGAR });
    await fireEvent.press(boton);
    await fireEvent.press(boton);
    await esperar();

    expect(servidor.crearLlamadas()).toBe(1);
    expect(abrir).toHaveBeenCalledTimes(1);
  });

  it('guarda el token antes de abrir el pago', async () => {
    let guardadoAlAbrir: string | undefined;
    abrir.mockImplementationOnce(async () => {
      guardadoAlAbrir = mockMemoria.get(CLAVE_TOKENS);
      return { type: 'cancel' };
    });
    await mostrar();
    await llenar();
    await pagar();

    expect(abrir).toHaveBeenCalledWith(URL_PAGO);
    expect(JSON.parse(guardadoAlAbrir!)).toEqual([TOKEN]);
  });

  it('si no se puede guardar el token, no abre el pago y avisa; reintentar guarda y abre el mismo pago', async () => {
    (SecureStore.setItemAsync as jest.Mock).mockRejectedValueOnce(
      new Error('lleno'),
    );
    await mostrar();
    await llenar();
    await pagar();

    expect(abrir).not.toHaveBeenCalled();
    expect(screen.getByTestId('aviso-pago')).toHaveTextContent(
      /no pudimos guardarla en este teléfono, así que no abrimos el pago/,
    );
    expect(screen.queryByText(TOKEN)).not.toBeOnTheScreen();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Guardar y abrir el pago' }),
    );
    await esperar();

    expect(servidor.crearLlamadas()).toBe(1);
    expect(abrir).toHaveBeenCalledWith(URL_PAGO);
    expect(JSON.parse(mockMemoria.get(CLAVE_TOKENS)!)).toEqual([TOKEN]);
  });

  it('al cerrar sin pagar deja volver a abrir el mismo pago sin crear otra reserva', async () => {
    await mostrar();
    await llenar();
    await pagar();
    await esperar(60_000);

    expect(screen.getByTestId('aviso-pago')).toHaveTextContent(
      'Todavía no recibimos la confirmación del pago. Si pagaste, se actualiza sola en unos minutos.',
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Volver a abrir el pago' }),
    );
    await esperar();

    expect(abrir).toHaveBeenCalledTimes(2);
    expect(abrir).toHaveBeenLastCalledWith(URL_PAGO);
    expect(servidor.crearLlamadas()).toBe(1);
    // Con una reserva ya creada, el formulario no se edita.
    expect(screen.getByLabelText('Nombre completo')).toBeDisabled();
  });

  it('SIN_CUPO avisa a la pantalla para llevar al tour y rehabilita el botón', async () => {
    servidor.estado.crear = async () => responder(409, { error: 'SIN_CUPO' });
    await mostrar();
    await llenar();
    await pagar();

    expect(onSalidaNoDisponible).toHaveBeenCalledWith('SIN_CUPO');
    expect(abrir).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: PAGAR })).toBeEnabled();
  });

  it('SIN_CONEXION no reintenta solo y avisa que la reserva pudo crearse', async () => {
    servidor.estado.crear = async () => {
      throw new TypeError('Network request failed');
    };
    await mostrar();
    await llenar();
    await pagar();
    await esperar(120_000);

    expect(servidor.crearLlamadas()).toBe(1);
    expect(screen.getByTestId('aviso-pago')).toHaveTextContent(
      /No pudimos confirmar si se creó la reserva/,
    );
    expect(abrir).not.toHaveBeenCalled();

    // El reintento es manual.
    await pagar();
    expect(servidor.crearLlamadas()).toBe(2);
  });

  it('STRIPE_ERROR muestra el mensaje y permite reintentar', async () => {
    servidor.estado.crear = async () =>
      responder(502, { error: 'STRIPE_ERROR' });
    await mostrar();
    await llenar();
    await pagar();

    expect(screen.getByTestId('aviso-pago')).toHaveTextContent(
      'No pudimos iniciar el pago. Intentá de nuevo en unos minutos.',
    );
    await pagar();
    expect(servidor.crearLlamadas()).toBe(2);
  });

  it('VALIDACION del servidor muestra los errores en cada campo', async () => {
    servidor.estado.crear = async () =>
      responder(400, {
        error: 'VALIDACION',
        campos: { telefono: 'Invalid string' },
      });
    await mostrar();
    await llenar();
    await pagar();

    expect(
      screen.getByText(
        'Ingresá un teléfono válido (8 a 20 dígitos, con + opcional)',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Invalid string')).not.toBeOnTheScreen();
  });

  it('sin conexión el botón queda deshabilitado con el motivo', async () => {
    mockConectado = false;
    await mostrar();

    expect(screen.getByRole('button', { name: PAGAR })).toBeDisabled();
    expect(
      screen.getByText(
        'Sin conexión: conectate a internet para pagar el depósito.',
      ),
    ).toBeOnTheScreen();
  });

  it('con 20 reservas activas guardadas no crea la reserva y avisa', async () => {
    const tokens = Array.from({ length: 20 }, (_, i) =>
      `guardado${String(i).padStart(2, '0')}`.padEnd(43, 'q'),
    );
    mockMemoria.set(CLAVE_TOKENS, JSON.stringify(tokens));
    servidor.fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('/consultar')) {
        const { reservaMovil } = require('./pago');
        return responder(200, {
          reservas: tokens.map((t) => reservaMovil('confirmada', t)),
        });
      }
      throw new Error(`Ruta no simulada: ${url}`);
    });
    await mostrar();
    await llenar();
    await pagar();

    expect(servidor.crearLlamadas()).toBe(0);
    expect(screen.getByTestId('aviso-pago')).toHaveTextContent(
      /Ya tenés 20 reservas activas/,
    );
    expect(JSON.parse(mockMemoria.get(CLAVE_TOKENS)!)).toEqual(tokens);
  });

  describe('consulta del estado', () => {
    it('cada 3 s mientras siga pendiente; al confirmarse muestra la confirmación', async () => {
      await mostrar();
      await llenar();
      await pagar();

      expect(servidor.consultarLlamadas()).toBe(1);
      expect(
        screen.getByRole('button', {
          name: 'Esperando la confirmación del pago…',
        }),
      ).toBeDisabled();
      await esperar(3_000);
      expect(servidor.consultarLlamadas()).toBe(2);

      servidor.estado.estadoReserva = 'confirmada';
      await esperar(3_000);

      expect(screen.getByTestId('reserva-confirmada')).toHaveTextContent(
        /Reserva confirmada/,
      );
      expect(alConfirmarReserva).toHaveBeenCalledTimes(1);
      await esperar(30_000);
      expect(servidor.consultarLlamadas()).toBe(3);
    });

    it('a los 60 s deja de consultar y muestra el mensaje', async () => {
      await mostrar();
      await llenar();
      await pagar();
      await esperar(60_000);

      // Una al volver y una cada 3 s: 0, 3, ..., 57 s. A los 60 s corta el reloj.
      expect(servidor.consultarLlamadas()).toBe(20);
      expect(screen.getByTestId('aviso-pago')).toHaveTextContent(
        /Todavía no recibimos la confirmación del pago/,
      );
      await esperar(30_000);
      expect(servidor.consultarLlamadas()).toBe(20);
    });

    it('si la reserva venció deja empezar de nuevo', async () => {
      servidor.estado.estadoReserva = 'expirada';
      await mostrar();
      await llenar();
      await pagar();

      expect(screen.getByTestId('aviso-pago')).toHaveTextContent(
        'El tiempo para pagar esta reserva venció y los cupos se liberaron.',
      );
      await fireEvent.press(
        screen.getByRole('button', { name: 'Empezar de nuevo' }),
      );
      expect(screen.getByRole('button', { name: PAGAR })).toBeEnabled();
      expect(screen.getByLabelText('Nombre completo')).toBeEnabled();
    });

    it('al desmontar se detienen los temporizadores', async () => {
      await mostrar();
      await llenar();
      await pagar();
      expect(servidor.consultarLlamadas()).toBe(1);

      await screen.unmount();
      await esperar(30_000);
      expect(servidor.consultarLlamadas()).toBe(1);
    });
  });

  it('si la URL de pago no es de Stripe guarda la reserva, no abre el pago y avisa', async () => {
    servidor.estado.crear = async () =>
      responder(200, {
        token: TOKEN,
        url_pago: 'https://evil.example/pagar',
        expira_en: '2099-01-01T00:00:00Z',
      });
    await mostrar();
    await llenar();
    await pagar();

    expect(abrir).not.toHaveBeenCalled();
    expect(JSON.parse(mockMemoria.get(CLAVE_TOKENS)!)).toEqual([TOKEN]);
    expect(screen.getByTestId('aviso-pago')).toHaveTextContent(
      /no pudimos abrir el pago de forma segura/,
    );
    expect(
      screen.getByRole('button', { name: 'Ver mis reservas' }),
    ).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: /^Pagar depósito/ }),
    ).not.toBeOnTheScreen();
  });

  it('VALIDACION solo con campos que no están en pantalla muestra el error general', async () => {
    servidor.estado.crear = async () =>
      responder(400, {
        error: 'VALIDACION',
        campos: { salida_id: 'Invalid', idioma: 'Invalid' },
      });
    await mostrar();
    await llenar();
    await pagar();

    expect(screen.getByTestId('aviso-pago')).toHaveTextContent(
      'Revisá los datos del formulario',
    );
    expect(screen.getByRole('button', { name: PAGAR })).toBeEnabled();
  });

  it('sin conexión, "Guardar y abrir el pago" sigue habilitado (guardar es local)', async () => {
    (SecureStore.setItemAsync as jest.Mock).mockRejectedValueOnce(
      new Error('lleno'),
    );
    await mostrar();
    await llenar();
    await pagar();
    mockConectado = false;
    await screen.rerender(
      <ReservaForm
        salida={salidaCanopy}
        personasIniciales={2}
        idioma="es"
        onSalidaNoDisponible={onSalidaNoDisponible}
        onVerReservas={jest.fn()}
      />,
    );

    expect(
      screen.getByRole('button', { name: 'Guardar y abrir el pago' }),
    ).toBeEnabled();
  });

  it('al reintentar guardar vuelve a calcular el lugar con las reservas guardadas', async () => {
    const otros = Array.from({ length: 19 }, (_, i) =>
      `guardado${String(i).padStart(2, '0')}`.padEnd(43, 'q'),
    );
    mockMemoria.set(CLAVE_TOKENS, JSON.stringify(otros));
    const { reservaMovil } = require('./pago');
    const consultadas: string[][] = [];
    const crear = servidor.estado.crear;
    servidor.fetchMock.mockImplementation(
      async (url: string, init?: RequestInit) => {
        if (url.endsWith('/api/movil/reservas')) return crear();
        const { tokens } = JSON.parse(init!.body as string);
        consultadas.push(tokens);
        return responder(200, {
          reservas: tokens.map((t: string) =>
            reservaMovil(t === otros[3] ? 'expirada' : 'confirmada', t),
          ),
        });
      },
    );
    // Mientras tanto se guardó otra reserva (por ejemplo, desde otra pantalla): hay 20.
    (SecureStore.setItemAsync as jest.Mock).mockImplementationOnce(async () => {
      mockMemoria.set(
        CLAVE_TOKENS,
        JSON.stringify([...otros, 'otraPantalla'.padEnd(43, 'w')]),
      );
      throw new Error('fallo');
    });
    await mostrar();
    await llenar();
    await pagar();
    expect(consultadas).toHaveLength(0);
    expect(abrir).not.toHaveBeenCalled();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Guardar y abrir el pago' }),
    );
    await esperar();

    // Consultó las 20 guardadas y liberó solo la expirada.
    expect(consultadas[0]).toHaveLength(20);
    const guardados = JSON.parse(mockMemoria.get(CLAVE_TOKENS)!);
    expect(guardados).toHaveLength(20);
    expect(guardados).toContain(TOKEN);
    expect(guardados).not.toContain(otros[3]);
    expect(servidor.crearLlamadas()).toBe(1);
    expect(abrir).toHaveBeenCalledWith(URL_PAGO);
  });

  describe('vuelta del navegador', () => {
    let oyentes: ((estado: string) => void)[];
    // Se reemplaza a mano (no con spyOn): en jest-expo addEventListener ya es un mock y
    // mockRestore le borraría la implementación para las pruebas siguientes.
    const original = AppState.addEventListener;

    beforeEach(() => {
      oyentes = [];
      AppState.addEventListener = ((_tipo: string, fn: (e: string) => void) => {
        oyentes.push(fn);
        return {
          remove: () => {
            oyentes = oyentes.filter((o) => o !== fn);
          },
        };
      }) as unknown as typeof AppState.addEventListener;
    });
    afterEach(() => {
      AppState.addEventListener = original;
    });

    const cambiar = async (estado: string) => {
      await act(async () => {
        for (const o of [...oyentes]) o(estado);
      });
      await esperar();
    };

    it('Android: openBrowserAsync resuelve al abrir; consulta recién al volver a primer plano', async () => {
      Platform.OS = 'android';
      abrir.mockResolvedValueOnce({ type: 'opened' });
      await mostrar();
      await llenar();
      await pagar();
      await esperar(10_000);

      expect(servidor.consultarLlamadas()).toBe(0);
      expect(
        screen.getByRole('button', { name: 'Volver a abrir el pago' }),
      ).toBeOnTheScreen();

      await cambiar('background');
      expect(servidor.consultarLlamadas()).toBe(0);
      await cambiar('active');
      expect(servidor.consultarLlamadas()).toBe(1);
      // Un solo bucle: otra vuelta a primer plano no suma consultas.
      await cambiar('active');
      expect(servidor.consultarLlamadas()).toBe(1);
      await esperar(3_000);
      expect(servidor.consultarLlamadas()).toBe(2);
    });

    it('iOS: al cerrar el navegador consulta una sola vez aunque AppState cambie', async () => {
      let cerrar: (r: { type: string }) => void = () => undefined;
      abrir.mockImplementationOnce(() => new Promise((ok) => (cerrar = ok)));
      await mostrar();
      await llenar();
      await pagar();
      expect(servidor.consultarLlamadas()).toBe(0);

      await cambiar('inactive');
      await cambiar('active');
      await act(async () => cerrar({ type: 'cancel' }));
      await esperar();

      expect(servidor.consultarLlamadas()).toBe(1);
      await esperar(3_000);
      expect(servidor.consultarLlamadas()).toBe(2);
    });
  });

  it('el corte de 60 s es por reloj aunque una consulta siga sin respuesta', async () => {
    const crear = servidor.estado.crear;
    servidor.fetchMock.mockImplementation(
      async (url: string, init?: RequestInit) => {
        if (url.endsWith('/api/movil/reservas')) return crear();
        return new Promise((_ok, fallo) =>
          init?.signal?.addEventListener('abort', () =>
            fallo(new Error('corte')),
          ),
        );
      },
    );
    await mostrar();
    await llenar();
    await pagar();
    await esperar(59_000);
    expect(
      screen.getByRole('button', {
        name: 'Esperando la confirmación del pago…',
      }),
    ).toBeOnTheScreen();
    await esperar(1_000);

    expect(screen.getByTestId('aviso-pago')).toHaveTextContent(
      /Todavía no recibimos la confirmación del pago/,
    );
    // Cada consulta colgada se corta a los 20 s y cuenta como un intento: 0, 23 y 46 s.
    expect(servidor.consultarLlamadas()).toBe(3);
  });

  describe('en la web', () => {
    const local = new Map<string, string>();
    const oyentes = new Map<string, () => void>();
    const g = globalThis as unknown as Record<string, unknown>;
    const originales = {
      localStorage: g.localStorage,
      open: (globalThis as { open?: unknown }).open,
      addEventListener: (globalThis as { addEventListener?: unknown })
        .addEventListener,
      removeEventListener: (globalThis as { removeEventListener?: unknown })
        .removeEventListener,
      document: g.document,
    };
    let abrirVentana: jest.Mock;

    beforeEach(() => {
      local.clear();
      oyentes.clear();
      Platform.OS = 'web';
      abrirVentana = jest.fn(() => null);
      const registrar = (tipo: string, fn: () => void) => oyentes.set(tipo, fn);
      const quitar = (tipo: string) => oyentes.delete(tipo);
      Object.assign(globalThis, {
        open: abrirVentana,
        addEventListener: registrar,
        removeEventListener: quitar,
      });
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: {
          getItem: (k: string) => local.get(k) ?? null,
          setItem: (k: string, v: string) => local.set(k, v),
        },
      });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: {
          visibilityState: 'visible',
          addEventListener: (t: string, fn: () => void) =>
            registrar(`doc:${t}`, fn),
          removeEventListener: (t: string) => quitar(`doc:${t}`),
        },
      });
    });

    afterEach(() => {
      Object.assign(globalThis, {
        open: originales.open,
        addEventListener: originales.addEventListener,
        removeEventListener: originales.removeEventListener,
      });
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: originales.localStorage,
      });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: originales.document,
      });
    });

    it('si el navegador bloquea window.open muestra el botón para abrir el pago', async () => {
      await mostrar();
      await llenar();
      await pagar();

      expect(abrirVentana).toHaveBeenCalledWith(URL_PAGO, '_blank');
      expect(screen.getByTestId('aviso-pago')).toHaveTextContent(
        /El navegador bloqueó la ventana del pago/,
      );
      expect(JSON.parse(local.get(CLAVE_TOKENS)!)).toEqual([TOKEN]);

      // El toque del usuario es un gesto válido: esta vez el navegador la abre.
      const ventana = { opener: {} as unknown };
      abrirVentana.mockReturnValueOnce(ventana);
      await fireEvent.press(
        screen.getByRole('button', { name: 'Abrir el pago' }),
      );
      expect(abrirVentana).toHaveBeenCalledTimes(2);
      expect(ventana.opener).toBeNull();
      expect(servidor.crearLlamadas()).toBe(1);
      expect(servidor.consultarLlamadas()).toBe(0);

      // Al volver a la pestaña empieza la consulta del estado.
      await act(async () => {
        oyentes.get('focus')?.();
      });
      await esperar();
      expect(servidor.consultarLlamadas()).toBe(1);
      expect(abrir).not.toHaveBeenCalled();
    });
  });
});
