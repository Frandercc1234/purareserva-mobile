import { render, screen, userEvent } from '@testing-library/react-native';
import { AccessibilityInfo, Linking } from 'react-native';
import { cambiarIdioma } from '@/lib/i18n';
import Asistente from '../../app/(tabs)/asistente';

// Nada de red real: `expo/fetch` es un simulado que devuelve lo que arma cada prueba. El
// transporte (`DefaultChatTransport`) y el parseo del stream son los de verdad.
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
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
}));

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
});
