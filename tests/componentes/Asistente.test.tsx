import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native';
import { AccessibilityInfo, AppState, Linking, ScrollView } from 'react-native';
import { formatearFechaHora } from '@/lib/fechas';
import { cambiarIdioma } from '@/lib/i18n';
import Asistente from '../../app/(tabs)/asistente';

// Nada de red real: `expo/fetch` es un simulado que devuelve lo que arma cada prueba. El
// transporte (`DefaultChatTransport`) y el parseo del stream son los de verdad.
import { expectAccesible } from '../ayudas/accesibilidad';
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

let mockConectado = true;
jest.mock('@/hooks/useConexion', () => ({
  useConexion: () => mockConectado,
}));

const mockPush = jest.fn();
// `enfocar` simula volver a la pestaña (useFocusEffect corre el callback al enfocar).
let mockEnfocar: (() => void) | undefined;
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (callback: () => void) => {
    require('react').useEffect(() => {
      mockEnfocar = callback;
      callback();
    }, [callback]);
  },
}));

// La consulta de la salida (respaldo de reserva escrita) se simula: nada de red.
const mockUseSalida = jest.fn();
jest.mock('@/hooks/useSalida', () => ({
  ...jest.requireActual('@/hooks/useSalida'),
  useSalida: (id: string, habilitada: boolean) => mockUseSalida(id, habilitada),
}));

let mockTextoGrande = false;
jest.mock('@/hooks/useZonaSegura', () => ({
  ...jest.requireActual('@/hooks/useZonaSegura'),
  useTextoGrande: () => mockTextoGrande,
}));

// AppState simulado: guarda los oyentes para poder disparar "active" desde las pruebas.
const oyentesAppState: ((estado: string) => void)[] = [];
const quitarAppState = jest.fn();

const mockFetch = jest.fn();
jest.mock('expo/fetch', () => ({
  fetch: (...args: unknown[]) => mockFetch(...args),
}));

const SALIDA = '3f2b8c1e-9a4d-4e6b-8f10-2c7d5a9b1e44';
const TOUR = {
  tour: 'Canopy en el Rincón',
  negocio: 'Aventuras Rincón',
  precio_texto: 'US$65',
  duracion_texto: '2 h 30 min',
  url: '/es/aventuras-rincon/canopy-rincon',
  imagen_url: '/tours/canopy.jpg',
  salidas: [
    {
      id: SALIDA,
      fecha: '2037-12-22',
      fecha_hora_texto: 'mar 22 dic, 08:00',
      cupos: 5,
    },
  ],
};

/**
 * Respuesta del servidor: el stream de mensajes de la web (SSE con fragmentos UIMessageChunk).
 * El cuerpo usa el `ReadableStream` del entorno de Jest (el de `Response` de Node es de otro
 * ámbito y `pipeThrough` lo rechaza), igual que lo ve la app con `expo/fetch`.
 */
function stream(fragmentos: object[]): Response {
  const cuerpo =
    fragmentos.map((f) => `data: ${JSON.stringify(f)}\n\n`).join('') +
    'data: [DONE]\n\n';
  const bytes = new TextEncoder().encode(cuerpo);
  return {
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'text/event-stream' }),
    body: new ReadableStream({
      start(controlador) {
        controlador.enqueue(bytes);
        controlador.close();
      },
    }),
  } as unknown as Response;
}

const texto = (id: string, contenido: string) => [
  { type: 'text-start', id },
  { type: 'text-delta', id, delta: contenido },
  { type: 'text-end', id },
];

const herramienta = (nombre: string, input: object, output: object) => [
  { type: 'tool-input-available', toolCallId: nombre, toolName: nombre, input },
  { type: 'tool-output-available', toolCallId: nombre, output },
];

const respuesta = (...partes: object[][]) =>
  stream([
    { type: 'start' },
    { type: 'start-step' },
    ...partes.flat(),
    { type: 'finish-step' },
    { type: 'finish' },
  ]);

const error = (estado: number, cuerpo: object) =>
  new Response(JSON.stringify(cuerpo), { status: estado });

async function escribirYEnviar(
  user: ReturnType<typeof userEvent.setup>,
  mensaje: string,
  enviar = 'Enviar',
) {
  await user.type(screen.getByTestId('asistente-entrada'), mensaje);
  await user.press(screen.getByRole('button', { name: enviar }));
}

describe('Pestaña Asistente', () => {
  const anunciar = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  const abrirUrl = jest
    .spyOn(Linking, 'openURL')
    .mockResolvedValue(undefined as never);

  beforeEach(async () => {
    process.env.EXPO_PUBLIC_SITIO_URL = 'https://sitio.test';
    mockConectado = true;
    mockPush.mockClear();
    mockEnfocar = undefined;
    oyentesAppState.length = 0;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, cb) => {
      oyentesAppState.push(cb as (estado: string) => void);
      return { remove: quitarAppState };
    });
    quitarAppState.mockClear();
    mockTextoGrande = false;
    mockUseSalida.mockReset();
    mockUseSalida.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: false,
      refetch: jest.fn(),
    });
    mockFetch.mockReset();
    anunciar.mockClear();
    abrirUrl.mockClear();
    await cambiarIdioma('es');
  });

  it('con el chat vacío muestra el saludo y las dos sugerencias', async () => {
    await render(<Asistente />);

    expect(screen.getByText(/Te ayudo con tours/)).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: '¿Qué tours hay mañana?' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: '¿Cómo llego a Tamarindo?' }),
    ).toBeOnTheScreen();
  });

  it('tocar una sugerencia la envía con el idioma y sin contexto de tour', async () => {
    mockFetch.mockResolvedValue(respuesta(texto('a', 'Hay un tour mañana.')));
    const user = userEvent.setup();
    await render(<Asistente />);

    await user.press(
      screen.getByRole('button', { name: '¿Qué tours hay mañana?' }),
    );

    expect(await screen.findByText('Hay un tour mañana.')).toBeOnTheScreen();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, opciones] = mockFetch.mock.calls[0] as [
      string,
      { method: string; body: string },
    ];
    expect(url).toBe('https://sitio.test/api/asistente');
    expect(opciones.method).toBe('POST');
    const cuerpo = JSON.parse(opciones.body);
    expect(cuerpo.locale).toBe('es');
    expect(cuerpo.contexto).toEqual({});
    // Solo lo que espera el servidor (más lo que agrega el SDK): ningún campo extra.
    expect(
      Object.keys(cuerpo).filter(
        (k) =>
          ![
            'id',
            'trigger',
            'messageId',
            'messages',
            'locale',
            'contexto',
          ].includes(k),
      ),
    ).toEqual([]);
    expect(cuerpo.messages).toHaveLength(1);
    expect(cuerpo.messages[0].role).toBe('user');
    expect(cuerpo.messages[0].parts[0].text).toBe('¿Qué tours hay mañana?');
    // Ya no se ofrecen las sugerencias y el mensaje del usuario quedó en la lista.
    expect(
      screen.queryByRole('button', { name: '¿Cómo llego a Tamarindo?' }),
    ).toBeNull();
    expect(
      screen.getByLabelText('Vos: ¿Qué tours hay mañana?'),
    ).toBeOnTheScreen();
  });

  it('un mensaje con buscar_tours muestra la tarjeta y tocarla abre el tour', async () => {
    mockFetch.mockResolvedValue(
      respuesta(
        herramienta('buscar_tours', { personas: 2 }, { tours: [TOUR] }),
        texto('a', 'Encontré este tour.'),
      ),
    );
    const user = userEvent.setup();
    await render(<Asistente />);
    await escribirYEnviar(user, 'canopy');

    const tarjeta = await screen.findByRole('link', {
      name: /Canopy en el Rincón, Aventuras Rincón, US\$65, 2 h 30 min/,
    });
    expect(tarjeta).toHaveAccessibleName(/5 cupos libres/);
    await user.press(tarjeta);

    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith(
      '/tour/aventuras-rincon/canopy-rincon',
    );
  });

  it('un tour repetido en dos búsquedas sale una sola vez', async () => {
    mockFetch.mockResolvedValue(
      respuesta(herramienta('buscar_tours', {}, { tours: [TOUR] }), [
        {
          type: 'tool-input-available',
          toolCallId: 'otra',
          toolName: 'buscar_tours',
          input: {},
        },
        {
          type: 'tool-output-available',
          toolCallId: 'otra',
          output: { tours: [TOUR] },
        },
      ]),
    );
    const user = userEvent.setup();
    await render(<Asistente />);
    await escribirYEnviar(user, 'canopy');

    expect(await screen.findAllByRole('link')).toHaveLength(1);
  });

  it.each([
    ['es', 'Reservar', '/es/aventuras-rincon/canopy-rincon'],
    ['en', 'Book', '/en/aventuras-rincon/canopy-rincon'],
  ] as const)(
    'el botón de preparar_reserva (%s) abre el tour con la salida y las personas',
    async (idioma, boton, ruta) => {
      await cambiarIdioma(idioma);
      const url = `${ruta}?salida=${SALIDA}&personas=2`;
      mockFetch.mockResolvedValue(
        respuesta(
          herramienta(
            'preparar_reserva',
            { salida_id: SALIDA, personas: 2, fecha: '2037-12-22' },
            { ok: true, url, resumen: 'Canopy · mar 22 dic · 2 personas' },
          ),
        ),
      );
      const user = userEvent.setup();
      await render(<Asistente />);
      await escribirYEnviar(
        user,
        'book it',
        idioma === 'en' ? 'Send' : 'Enviar',
      );

      expect(
        await screen.findByText('Canopy · mar 22 dic · 2 personas'),
      ).toBeOnTheScreen();
      await user.press(screen.getByRole('button', { name: new RegExp(boton) }));

      expect(mockPush).toHaveBeenCalledWith(
        `/tour/aventuras-rincon/canopy-rincon?salida=${SALIDA}&personas=2`,
      );
    },
  );

  it('si preparar_reserva trae un enlace ajeno, no hay botón', async () => {
    mockFetch.mockResolvedValue(
      respuesta(
        herramienta(
          'preparar_reserva',
          { salida_id: SALIDA, personas: 2 },
          { ok: true, url: 'https://malo.example/es/a/b', resumen: 'Resumen' },
        ),
        texto('a', 'Listo.'),
      ),
    );
    const user = userEvent.setup();
    await render(<Asistente />);
    await escribirYEnviar(user, 'reservar');

    expect(await screen.findByText('Listo.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /Reservar/ })).toBeNull();
  });

  it('429 LIMITE con WhatsApp: aviso, Ver tours y WhatsApp, y entrada deshabilitada', async () => {
    mockFetch.mockResolvedValue(
      error(429, { error: 'LIMITE', whatsapp: '+506 8888 0000' }),
    );
    const user = userEvent.setup();
    await render(<Asistente />);
    await escribirYEnviar(user, 'hola');

    expect(
      await screen.findByText('Llegaste al límite de hoy'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        'Podés seguir viendo los tours o escribirle al operador por WhatsApp.',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId('asistente-entrada')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled();
    expect(screen.queryByTestId('asistente-no-disponible')).toBeNull();

    await user.press(screen.getByRole('button', { name: 'Ver tours' }));
    expect(mockPush).toHaveBeenCalledWith('/');
    await user.press(
      screen.getByRole('button', { name: 'Consultar por WhatsApp' }),
    );
    expect(abrirUrl).toHaveBeenCalledWith('https://wa.me/50688880000');
  });

  it('429 LIMITE sin WhatsApp no ofrece el botón de WhatsApp', async () => {
    mockFetch.mockResolvedValue(
      error(429, { error: 'LIMITE', whatsapp: null }),
    );
    const user = userEvent.setup();
    await render(<Asistente />);
    await escribirYEnviar(user, 'hola');

    expect(
      await screen.findByText('Podés seguir viendo los tours.'),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Ver tours' })).toBeOnTheScreen();
    expect(
      screen.queryByRole('button', { name: 'Consultar por WhatsApp' }),
    ).toBeNull();
  });

  it('503 NO_DISPONIBLE muestra el aviso y Reintentar vuelve a pedir la respuesta', async () => {
    mockFetch
      .mockResolvedValueOnce(error(503, { error: 'NO_DISPONIBLE' }))
      .mockResolvedValueOnce(respuesta(texto('a', 'Ahora sí.')));
    const user = userEvent.setup();
    await render(<Asistente />);
    await escribirYEnviar(user, 'hola');

    expect(
      await screen.findByText(
        'El asistente no está disponible ahora. Probá en unos minutos.',
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Llegaste al límite de hoy')).toBeNull();

    await user.press(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('Ahora sí.')).toBeOnTheScreen();
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/El asistente no está disponible/)).toBeNull();
  });

  it('sin conexión la entrada y las sugerencias quedan deshabilitadas con el motivo', async () => {
    mockConectado = false;
    const user = userEvent.setup();
    await render(<Asistente />);

    expect(screen.getByTestId('asistente-sin-conexion')).toBeOnTheScreen();
    expect(
      screen.getAllByText(
        'Sin conexión: el asistente necesita internet para responder.',
      ).length,
    ).toBeGreaterThan(0);
    expect(screen.getByTestId('asistente-entrada')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled();
    const sugerencia = screen.getByRole('button', {
      name: '¿Qué tours hay mañana?',
    });
    expect(sugerencia).toBeDisabled();
    await user.press(sugerencia);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('Enviar está deshabilitado con la entrada vacía y se habilita al escribir', async () => {
    const user = userEvent.setup();
    await render(<Asistente />);

    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled();
    await user.type(screen.getByTestId('asistente-entrada'), 'hola');
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeEnabled();
  });

  it('quita enlaces externos, código y JSON del texto del asistente', async () => {
    mockFetch.mockResolvedValue(
      respuesta(
        texto(
          'a',
          'Mirá **Canopy** en https://malo.example/x ```json\n{"salida_id":"x"}\n```\n- Primero\n- Segundo',
        ),
      ),
    );
    const user = userEvent.setup();
    await render(<Asistente />);
    await escribirYEnviar(user, 'hola');

    expect(await screen.findByText('• Primero')).toBeOnTheScreen();
    expect(screen.getByText('• Segundo')).toBeOnTheScreen();
    expect(screen.queryByText(/malo\.example/)).toBeNull();
    expect(screen.queryByText(/salida_id/)).toBeNull();
    expect(
      screen.getByLabelText(/^Asistente: Mirá Canopy en/),
    ).toBeOnTheScreen();
  });

  it('anuncia que está escribiendo y, al terminar, la respuesta', async () => {
    mockFetch.mockResolvedValue(respuesta(texto('a', 'Hay cupo el sábado.')));
    const user = userEvent.setup();
    await render(<Asistente />);
    await escribirYEnviar(user, 'hola');

    expect(await screen.findByText('Hay cupo el sábado.')).toBeOnTheScreen();
    expect(anunciar).toHaveBeenCalledWith('Escribiendo…');
    expect(anunciar).toHaveBeenCalledWith('Hay cupo el sábado.');
    expect(screen.queryByTestId('asistente-escribiendo')).toBeNull();
  });

  it('con step-start entre las partes no hay claves duplicadas', async () => {
    const reserva = herramienta(
      'preparar_reserva',
      { salida_id: SALIDA, personas: 2 },
      {
        ok: true,
        url: `/es/aventuras-rincon/canopy-rincon?salida=${SALIDA}&personas=2`,
        resumen: 'Resumen de la reserva',
      },
    );
    mockFetch.mockResolvedValue(
      stream([
        { type: 'start' },
        { type: 'start-step' },
        ...reserva,
        { type: 'finish-step' },
        { type: 'start-step' },
        ...texto('a', 'Listo, ahí tenés el botón.'),
        { type: 'finish-step' },
        { type: 'finish' },
      ]),
    );
    const errores = jest.spyOn(console, 'error').mockImplementation(() => {});
    const user = userEvent.setup();
    await render(<Asistente />);
    await escribirYEnviar(user, 'reservar');

    expect(
      await screen.findByText('Listo, ahí tenés el botón.'),
    ).toBeOnTheScreen();
    expect(screen.getByText('Resumen de la reserva')).toBeOnTheScreen();
    expect(
      errores.mock.calls.filter((c) =>
        /same key|unique "key"/.test(String(c[0])),
      ),
    ).toEqual([]);
    errores.mockRestore();
  });

  it('una tarjeta con enlace ajeno no navega', async () => {
    mockFetch.mockResolvedValue(
      respuesta(
        herramienta(
          'buscar_tours',
          {},
          { tours: [{ ...TOUR, url: 'https://malo.example/es/a/b' }] },
        ),
      ),
    );
    const user = userEvent.setup();
    await render(<Asistente />);
    await escribirYEnviar(user, 'canopy');

    await user.press(await screen.findByRole('link'));
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('anuncia el límite (429) al lector de pantalla', async () => {
    mockFetch.mockResolvedValue(
      error(429, { error: 'LIMITE', whatsapp: '+506 8888 0000' }),
    );
    const user = userEvent.setup();
    await render(<Asistente />);
    await escribirYEnviar(user, 'hola');

    await screen.findByText('Llegaste al límite de hoy');
    expect(anunciar).toHaveBeenCalledWith(
      'Llegaste al límite de hoy. Podés seguir viendo los tours o escribirle al operador por WhatsApp.',
    );
  });

  it('anuncia "no disponible" (503) al lector de pantalla', async () => {
    mockFetch.mockResolvedValue(error(503, { error: 'NO_DISPONIBLE' }));
    const user = userEvent.setup();
    await render(<Asistente />);
    await escribirYEnviar(user, 'hola');

    await screen.findByTestId('asistente-no-disponible');
    expect(anunciar).toHaveBeenCalledWith(
      'El asistente no está disponible ahora. Probá en unos minutos.',
    );
  });

  it('con una respuesta de solo tarjetas anuncia los nombres de los tours', async () => {
    mockFetch.mockResolvedValue(
      respuesta(herramienta('buscar_tours', {}, { tours: [TOUR] })),
    );
    const user = userEvent.setup();
    await render(<Asistente />);
    await escribirYEnviar(user, 'canopy');

    await screen.findByRole('link');
    expect(anunciar).toHaveBeenCalledWith('Canopy en el Rincón');
  });

  it('sin conexión Reintentar queda deshabilitado', async () => {
    mockFetch.mockResolvedValue(error(503, { error: 'NO_DISPONIBLE' }));
    const user = userEvent.setup();
    await render(<Asistente />);
    await escribirYEnviar(user, 'hola');
    expect(
      await screen.findByRole('button', { name: 'Reintentar' }),
    ).toBeEnabled();

    mockConectado = false;
    await screen.rerender(<Asistente />);

    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeDisabled();
  });

  describe('tarjeta compacta (punto 1)', () => {
    const conTarjeta = async () => {
      mockFetch.mockResolvedValue(
        respuesta(herramienta('buscar_tours', {}, { tours: [TOUR] })),
      );
      const user = userEvent.setup();
      await render(<Asistente />);
      await escribirYEnviar(user, 'canopy');
      await screen.findByRole('link');
    };

    it('con texto normal la miniatura va a la izquierda y los datos a la derecha', async () => {
      await conTarjeta();
      expect(screen.getByTestId('tarjeta-tour-fila').props.className).toContain(
        'flex-row',
      );
      // Conserva la próxima salida.
      expect(
        screen.getByText('Próxima salida: mar 22 dic, 08:00 · 5 cupos libres'),
      ).toBeOnTheScreen();
    });

    it('con texto grande se apila (miniatura arriba, datos abajo)', async () => {
      mockTextoGrande = true;
      await conTarjeta();
      expect(
        screen.getByTestId('tarjeta-tour-fila').props.className,
      ).not.toContain('flex-row');
      expect(
        screen.getByText('Próxima salida: mar 22 dic, 08:00 · 5 cupos libres'),
      ).toBeOnTheScreen();
    });
  });

  it('el botón Reservar del asistente es secundario: el único botón brasa es Enviar', async () => {
    mockFetch.mockResolvedValue(
      respuesta(
        herramienta(
          'preparar_reserva',
          { salida_id: SALIDA, personas: 2 },
          {
            ok: true,
            url: `/es/aventuras-rincon/canopy-rincon?salida=${SALIDA}&personas=2`,
            resumen: 'Resumen R',
          },
        ),
      ),
    );
    const user = userEvent.setup();
    await render(<Asistente />);
    await user.type(screen.getByTestId('asistente-entrada'), 'reservar');
    expect(
      screen.getByRole('button', { name: 'Enviar' }).props.className,
    ).toContain('bg-brasa');
    await user.press(screen.getByRole('button', { name: 'Enviar' }));

    const reservar = await screen.findByRole('button', { name: /Reservar/ });
    expect(reservar.props.className).not.toContain('bg-brasa');
    expect(reservar.props.className).toContain('border-carbon');
  });

  describe('respaldo de reserva escrita (punto 3)', () => {
    const FECHA = '2037-12-22T14:00:00Z';
    const salidaLibre = (libres: number, extra: object = {}) => ({
      id: SALIDA,
      inicia_en: FECHA,
      estado: 'programada',
      libres,
      tour: {
        slug: 'canopy-rincon',
        nombre_es: 'Canopy en el Rincón',
        nombre_en: 'Rincón Canopy',
        precio_cents: 6500,
      },
      negocio: {
        slug: 'aventuras-rincon',
        nombre: 'Aventuras',
        deposito_pct: 30,
      },
      ...extra,
    });
    const json = (salida: string, personas: unknown) =>
      `{"salida_id":"${salida}","personas":${personas}}`;
    const hacerQue = (data: object | undefined) =>
      mockUseSalida.mockImplementation((_id: string, habilitada: boolean) => ({
        data: habilitada ? data : undefined,
        isLoading: false,
        isError: false,
        refetch: jest.fn(),
      }));
    const responder = async (texto_: string) => {
      mockFetch.mockResolvedValue(respuesta(texto('a', texto_)));
      const user = userEvent.setup();
      await render(<Asistente />);
      await escribirYEnviar(user, 'reservar');
      return user;
    };

    it('caso feliz: muestra tour, fecha y personas, y abre el formulario con N limitado a los libres', async () => {
      hacerQue(salidaLibre(3));
      const user = await responder(json(SALIDA, 5));

      const boton = await screen.findByRole('button', { name: /Reservar/ });
      expect(boton).toHaveAccessibleName(
        `Reservar: Canopy en el Rincón · ${formatearFechaHora(FECHA, 'es')} · 3 personas`,
      );
      // El JSON no se ve como texto.
      expect(screen.queryByText(/salida_id/)).toBeNull();
      expect(mockUseSalida).toHaveBeenCalledWith(SALIDA, true);

      await user.press(boton);
      expect(mockPush).toHaveBeenCalledTimes(1);
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/reservar/[salida]',
        params: { salida: SALIDA, personas: '3' },
      });
    });

    it('con cupo de sobra respeta las personas escritas', async () => {
      hacerQue(salidaLibre(10));
      const user = await responder(json(SALIDA, 2));
      await user.press(await screen.findByRole('button', { name: /Reservar/ }));
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/reservar/[salida]',
        params: { salida: SALIDA, personas: '2' },
      });
    });

    it.each([
      ['JSON inválido', '{"salida_id": "x", personas: }'],
      ['uuid malformado', json('no-es-un-uuid', 2)],
      ['personas fuera de rango', json(SALIDA, 0)],
    ])('%s: no consulta ni ofrece el botón', async (_caso, texto_) => {
      hacerQue(salidaLibre(10));
      await responder(texto_);

      expect(
        await screen.findByText('El asistente no pudo terminar la respuesta.'),
      ).toBeOnTheScreen();
      expect(screen.queryByRole('button', { name: /Reservar/ })).toBeNull();
      expect(mockUseSalida).not.toHaveBeenCalledWith(expect.anything(), true);
    });

    it('salida no reservable: no hay botón', async () => {
      hacerQue(salidaLibre(0));
      await responder(json(SALIDA, 2));

      expect(
        await screen.findByText('El asistente no pudo terminar la respuesta.'),
      ).toBeOnTheScreen();
      expect(screen.queryByRole('button', { name: /Reservar/ })).toBeNull();
      expect(mockUseSalida).toHaveBeenCalledWith(SALIDA, true);
      // El lector de pantalla oye que no se pudo terminar.
      expect(anunciar).toHaveBeenCalledWith(
        'El asistente no pudo terminar la respuesta.',
      );
    });

    it('al aparecer el botón se anuncia el resumen al lector de pantalla', async () => {
      hacerQue(salidaLibre(3));
      await responder(json(SALIDA, 2));
      await screen.findByRole('button', { name: /Reservar/ });

      expect(anunciar).toHaveBeenCalledWith(
        `Canopy en el Rincón · ${formatearFechaHora(FECHA, 'es')} · 2 personas`,
      );
    });

    it('mientras se consulta la salida muestra "Escribiendo…" sin bloquear el envío ni la pantalla en blanco', async () => {
      mockUseSalida.mockImplementation((_id: string, habilitada: boolean) => ({
        data: undefined,
        isLoading: habilitada,
        isError: false,
        refetch: jest.fn(),
      }));
      const user = await responder(json(SALIDA, 2));

      expect(
        await screen.findByTestId('asistente-consultando'),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId('asistente-sin-respuesta')).toBeNull();
      // No está "ocupado": se puede escribir y enviar otro mensaje.
      await user.type(screen.getByTestId('asistente-entrada'), 'otra');
      expect(screen.getByRole('button', { name: 'Enviar' })).toBeEnabled();
    });

    it('si falla la consulta de la salida, Reintentar repite solo la consulta (no gasta cuota)', async () => {
      const refetch = jest.fn();
      mockUseSalida.mockImplementation((_id: string, habilitada: boolean) => ({
        data: undefined,
        isLoading: false,
        isError: habilitada,
        refetch,
      }));
      const user = await responder(json(SALIDA, 2));

      expect(
        await screen.findByTestId('asistente-respaldo-error'),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId('asistente-sin-respuesta')).toBeNull();
      await user.press(screen.getByRole('button', { name: 'Reintentar' }));

      expect(refetch).toHaveBeenCalledTimes(1);
      expect(mockFetch).toHaveBeenCalledTimes(1); // no se volvió a llamar al asistente
    });

    it('el fallo de la consulta de la salida se anuncia al lector de pantalla', async () => {
      mockUseSalida.mockImplementation((_id: string, habilitada: boolean) => ({
        data: undefined,
        isLoading: false,
        isError: habilitada,
        refetch: jest.fn(),
      }));
      await responder(json(SALIDA, 2));

      await screen.findByTestId('asistente-respaldo-error');
      expect(anunciar).toHaveBeenCalledWith(
        'El asistente no está disponible ahora. Probá en unos minutos.',
      );
    });

    it('un refresco fallido con datos ya cargados no tapa el botón de reserva', async () => {
      mockUseSalida.mockImplementation((_id: string, habilitada: boolean) => ({
        data: habilitada ? salidaLibre(3) : undefined,
        isLoading: false,
        isError: habilitada,
        refetch: jest.fn(),
      }));
      await responder(json(SALIDA, 2));

      expect(
        await screen.findByRole('button', { name: /Reservar/ }),
      ).toBeOnTheScreen();
      expect(screen.queryByTestId('asistente-respaldo-error')).toBeNull();
    });

    it('el botón sigue al mandar otro mensaje y el mensaje de solo JSON no deja un hueco', async () => {
      hacerQue(salidaLibre(3));
      mockFetch
        .mockResolvedValueOnce(respuesta(texto('a', json(SALIDA, 2))))
        .mockResolvedValueOnce(respuesta(texto('b', 'Cualquier otra duda.')));
      const user = userEvent.setup();
      await render(<Asistente />);
      await escribirYEnviar(user, 'reservar');
      await screen.findByRole('button', { name: /Reservar/ });

      await escribirYEnviar(user, 'una duda');
      expect(await screen.findByText('Cualquier otra duda.')).toBeOnTheScreen();

      expect(screen.getAllByRole('button', { name: /Reservar/ })).toHaveLength(
        1,
      );
      expect(screen.queryByTestId('asistente-sin-respuesta')).toBeNull();
    });

    it('si ya hay un preparar_reserva exitoso no se duplica ni se consulta', async () => {
      hacerQue(salidaLibre(10));
      mockFetch.mockResolvedValue(
        respuesta(
          herramienta(
            'preparar_reserva',
            { salida_id: SALIDA, personas: 2 },
            {
              ok: true,
              url: `/es/aventuras-rincon/canopy-rincon?salida=${SALIDA}&personas=2`,
              resumen: 'Resumen R',
            },
          ),
          texto('a', json(SALIDA, 2)),
        ),
      );
      const user = userEvent.setup();
      await render(<Asistente />);
      await escribirYEnviar(user, 'reservar');

      await screen.findByText('Resumen R');
      expect(screen.getAllByRole('button', { name: /Reservar/ })).toHaveLength(
        1,
      );
      expect(mockUseSalida).not.toHaveBeenCalledWith(expect.anything(), true);
    });

    it('mientras la respuesta sigue llegando no consulta; al terminar sí', async () => {
      hacerQue(salidaLibre(10));
      let cerrar: () => void = () => {};
      const bytes = (f: object[]) =>
        new TextEncoder().encode(
          f.map((x) => `data: ${JSON.stringify(x)}\n\n`).join(''),
        );
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers(),
        body: new ReadableStream({
          start(c) {
            c.enqueue(
              bytes([
                { type: 'start' },
                { type: 'start-step' },
                { type: 'text-start', id: 'a' },
                { type: 'text-delta', id: 'a', delta: json(SALIDA, 2) },
              ]),
            );
            cerrar = () => {
              c.enqueue(
                bytes([
                  { type: 'text-end', id: 'a' },
                  { type: 'finish-step' },
                  { type: 'finish' },
                ]),
              );
              c.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));
              c.close();
            };
          },
        }),
      });
      const user = userEvent.setup();
      await render(<Asistente />);
      await escribirYEnviar(user, 'reservar');

      await screen.findByTestId('asistente-escribiendo');
      expect(mockUseSalida).not.toHaveBeenCalledWith(expect.anything(), true);
      expect(screen.queryByRole('button', { name: /Reservar/ })).toBeNull();

      await act(async () => cerrar());
      expect(
        await screen.findByRole('button', { name: /Reservar/ }),
      ).toBeOnTheScreen();
      expect(mockUseSalida).toHaveBeenCalledWith(SALIDA, true);
    });
  });

  describe('respuesta sin nada visible (punto 4)', () => {
    it('un preparar_reserva con enlace que no encaja no cuenta como visible', async () => {
      mockFetch.mockResolvedValue(
        respuesta(
          herramienta(
            'preparar_reserva',
            { salida_id: SALIDA, personas: 2 },
            { ok: true, url: 'https://otro.example/x', resumen: 'Resumen X' },
          ),
        ),
      );
      const user = userEvent.setup();
      await render(<Asistente />);
      await escribirYEnviar(user, 'reservar');

      expect(
        await screen.findByTestId('asistente-sin-respuesta'),
      ).toBeOnTheScreen();
      expect(screen.queryByRole('button', { name: /Reservar/ })).toBeNull();
      expect(screen.getByRole('button', { name: 'Reintentar' })).toBeEnabled();
    });

    it('muestra "no pudo terminar" y Reintentar, y no reenvía solo', async () => {
      mockFetch
        .mockResolvedValueOnce(respuesta([]))
        .mockResolvedValueOnce(respuesta(texto('a', 'Ahora sí.')));
      const user = userEvent.setup();
      await render(<Asistente />);
      await escribirYEnviar(user, 'hola');

      expect(
        await screen.findByTestId('asistente-sin-respuesta'),
      ).toBeOnTheScreen();
      expect(
        screen.getByText('El asistente no pudo terminar la respuesta.'),
      ).toBeOnTheScreen();
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(anunciar).toHaveBeenCalledWith(
        'El asistente no pudo terminar la respuesta.',
      );

      await user.press(screen.getByRole('button', { name: 'Reintentar' }));
      expect(await screen.findByText('Ahora sí.')).toBeOnTheScreen();
      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(screen.queryByTestId('asistente-sin-respuesta')).toBeNull();
    });

    it('con solo espacios en el texto también', async () => {
      mockFetch.mockResolvedValue(respuesta(texto('a', '   ')));
      const user = userEvent.setup();
      await render(<Asistente />);
      await escribirYEnviar(user, 'hola');
      expect(
        await screen.findByTestId('asistente-sin-respuesta'),
      ).toBeOnTheScreen();
    });

    it('con una tarjeta visible no aparece', async () => {
      mockFetch.mockResolvedValue(
        respuesta(herramienta('buscar_tours', {}, { tours: [TOUR] })),
      );
      const user = userEvent.setup();
      await render(<Asistente />);
      await escribirYEnviar(user, 'canopy');
      await screen.findByRole('link');
      expect(screen.queryByTestId('asistente-sin-respuesta')).toBeNull();
    });

    it('sin conexión Reintentar queda deshabilitado', async () => {
      mockFetch.mockResolvedValue(respuesta([]));
      const user = userEvent.setup();
      await render(<Asistente />);
      await escribirYEnviar(user, 'hola');
      await screen.findByTestId('asistente-sin-respuesta');
      mockConectado = false;
      await screen.rerender(<Asistente />);
      expect(screen.getByRole('button', { name: 'Reintentar' })).toBeDisabled();
    });
  });

  describe('límite diario (punto 5)', () => {
    const conLimite = async () => {
      mockFetch.mockImplementation(async () =>
        error(429, { error: 'LIMITE', whatsapp: null }),
      );
      const user = userEvent.setup();
      await render(<Asistente />);
      await escribirYEnviar(user, 'hola');
      await screen.findByTestId('asistente-limite');
      return user;
    };

    it('al volver a la pestaña se limpia el aviso y se puede escribir, sin reenviar nada', async () => {
      await conLimite();
      expect(screen.getByTestId('asistente-entrada')).toBeDisabled();

      await act(async () => mockEnfocar?.());

      expect(screen.queryByTestId('asistente-limite')).toBeNull();
      expect(screen.getByTestId('asistente-entrada')).toBeEnabled();
      // Limpiar el aviso no es una respuesta vacía.
      expect(screen.queryByTestId('asistente-sin-respuesta')).toBeNull();
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('al volver a la app (AppState activo) también', async () => {
      await conLimite();

      await act(async () => oyentesAppState.forEach((cb) => cb('background')));
      expect(screen.getByTestId('asistente-limite')).toBeOnTheScreen();
      await act(async () => oyentesAppState.forEach((cb) => cb('active')));

      expect(screen.queryByTestId('asistente-limite')).toBeNull();
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('al cerrar la pantalla se da de baja el oyente de AppState', async () => {
      await render(<Asistente />);
      expect(quitarAppState).not.toHaveBeenCalled();
      await screen.unmount();
      expect(quitarAppState).toHaveBeenCalledTimes(1);
    });

    it('si el servidor vuelve a responder 429, el aviso reaparece', async () => {
      const user = await conLimite();
      await act(async () => mockEnfocar?.());
      await escribirYEnviar(user, 'otra vez');

      expect(await screen.findByTestId('asistente-limite')).toBeOnTheScreen();
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('otros errores no se limpian al volver a la pestaña', async () => {
      mockFetch.mockResolvedValue(error(503, { error: 'NO_DISPONIBLE' }));
      const user = userEvent.setup();
      await render(<Asistente />);
      await escribirYEnviar(user, 'hola');
      await screen.findByTestId('asistente-no-disponible');

      await act(async () => mockEnfocar?.());
      expect(screen.getByTestId('asistente-no-disponible')).toBeOnTheScreen();
    });
  });

  describe('scroll (punto 6)', () => {
    const scrollToEnd = () =>
      (ScrollView.prototype as unknown as { scrollToEnd: jest.Mock })
        .scrollToEnd;
    const desplazar = async (y: number, alto = 2000) => {
      await fireEvent.scroll(screen.getByTestId('chat-lista'), {
        nativeEvent: {
          contentOffset: { y },
          contentSize: { height: alto, width: 375 },
          layoutMeasurement: { height: 600, width: 375 },
        },
      });
    };
    const creceElContenido = async () => {
      await fireEvent(
        screen.getByTestId('chat-lista'),
        'contentSizeChange',
        375,
        2400,
      );
    };

    beforeEach(() => scrollToEnd().mockClear());

    it('si estaba abajo (a menos de 80 px) sigue el final', async () => {
      await render(<Asistente />);
      await desplazar(1330); // faltan 70 px
      await creceElContenido();
      expect(scrollToEnd()).toHaveBeenCalled();
    });

    it('si subió a leer (a más de 80 px) no la mueve', async () => {
      await render(<Asistente />);
      await desplazar(1000); // faltan 400 px
      scrollToEnd().mockClear();
      await creceElContenido();
      expect(scrollToEnd()).not.toHaveBeenCalled();
    });

    it('al enviar un mensaje propio baja siempre', async () => {
      mockFetch.mockResolvedValue(respuesta(texto('a', 'Hola.')));
      const user = userEvent.setup();
      await render(<Asistente />);
      await desplazar(0);
      await user.type(screen.getByTestId('asistente-entrada'), 'hola');
      await user.press(screen.getByRole('button', { name: 'Enviar' }));
      scrollToEnd().mockClear();
      await creceElContenido();
      expect(scrollToEnd()).toHaveBeenCalled();
    });
  });

  it('etiquetas accesibles: título, entrada, enviar y tarjeta', async () => {
    mockFetch.mockResolvedValue(
      respuesta(herramienta('buscar_tours', {}, { tours: [TOUR] })),
    );
    const user = userEvent.setup();
    await render(<Asistente />);

    expect(screen.getByRole('header', { name: 'Asistente' })).toBeOnTheScreen();
    const entrada = screen.getByLabelText('Escribí tu pregunta…');
    expect(entrada).toHaveAccessibilityValue({});
    expect(entrada.props.accessibilityHint).toBe('Máximo 500 caracteres');
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeOnTheScreen();

    await escribirYEnviar(user, 'canopy');
    const tarjeta = await screen.findByRole('link');
    expect(tarjeta.props.accessibilityLabel).toBe(
      'Canopy en el Rincón, Aventuras Rincón, US$65, 2 h 30 min, Próxima salida: mar 22 dic, 08:00 · 5 cupos libres',
    );
    // La foto no se lee aparte: la tarjeta es una sola unidad.
    expect(screen.queryByRole('image')).toBeNull();
  });

  it('accesibilidad: chat vacío, tarjeta de tour y entrada con nombre accesible', async () => {
    mockFetch.mockResolvedValue(
      respuesta(
        herramienta('buscar_tours', { personas: 2 }, { tours: [TOUR] }),
        texto('a', 'Encontré este tour.'),
      ),
    );
    const user = userEvent.setup();
    await render(<Asistente />);
    expectAccesible(screen);

    await escribirYEnviar(user, 'canopy');
    await screen.findByRole('link', { name: /Canopy en el Rincón/ });
    expectAccesible(screen);
  });
});
