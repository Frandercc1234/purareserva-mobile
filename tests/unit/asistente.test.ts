import type { UIMessage } from 'ai';
import {
  bloquesDelMensaje,
  interpretarError,
  limpiarTextoAsistente,
  tieneReservaLista,
} from '@/lib/asistente';

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));

const TOUR = {
  tour: 'Canopy',
  negocio: 'Aventuras',
  precio_texto: 'US$65',
  duracion_texto: '2 h',
  url: '/es/aventuras/canopy',
  imagen_url: '/x.jpg',
  salidas: [{ id: 's1', fecha_hora_texto: 'mañana', cupos: 3 }],
};

const mensaje = (parts: object[]): UIMessage =>
  ({ id: 'm', role: 'assistant', parts }) as UIMessage;

describe('interpretarError', () => {
  it('sin error devuelve null', () => {
    expect(interpretarError(undefined)).toBeNull();
    expect(interpretarError(null)).toBeNull();
  });

  it('429 LIMITE con y sin WhatsApp', () => {
    expect(
      interpretarError(
        new Error('{"error":"LIMITE","whatsapp":"+506 8888 0000"}'),
      ),
    ).toEqual({ tipo: 'limite', whatsapp: '+506 8888 0000' });
    expect(
      interpretarError(new Error('{"error":"LIMITE","whatsapp":null}')),
    ).toEqual({ tipo: 'limite', whatsapp: null });
    expect(
      interpretarError(new Error('{"error":"LIMITE","whatsapp":"sin número"}')),
    ).toEqual({ tipo: 'limite', whatsapp: null });
  });

  it('NO_DISPONIBLE, DESCONOCIDO y errores de red son "no disponible"', () => {
    for (const m of [
      '{"error":"NO_DISPONIBLE"}',
      '{"error":"DESCONOCIDO"}',
      'Network request failed',
      '',
    ])
      expect(interpretarError(new Error(m))).toEqual({
        tipo: 'no-disponible',
      });
  });
});

describe('bloquesDelMensaje', () => {
  it('ordena texto, tarjetas y botón, e ignora las partes sin resultado', () => {
    const bloques = bloquesDelMensaje(
      mensaje([
        { type: 'text', text: 'Hola' },
        {
          type: 'tool-buscar_tours',
          state: 'output-available',
          output: { tours: [TOUR] },
        },
        { type: 'tool-buscar_tours', state: 'input-available', input: {} },
        {
          type: 'tool-preparar_reserva',
          state: 'output-available',
          output: { ok: true, url: '/es/a/b?salida=x', resumen: 'R' },
        },
        {
          type: 'tool-preparar_reserva',
          state: 'output-available',
          output: { ok: false, motivo: 'SIN_CUPO' },
        },
      ]),
    );
    expect(bloques.map((b) => b.tipo)).toEqual(['texto', 'tour', 'reserva']);
  });

  it('un resultado con otra forma se ignora sin romper', () => {
    expect(
      bloquesDelMensaje(
        mensaje([
          {
            type: 'tool-buscar_tours',
            state: 'output-available',
            output: { error: 'NO_DISPONIBLE' },
          },
          {
            type: 'tool-buscar_tours',
            state: 'output-available',
            output: { tours: [{ tour: 1 }] },
          },
        ]),
      ),
    ).toEqual([]);
  });

  it('tieneReservaLista solo con un preparar_reserva ok', () => {
    expect(tieneReservaLista(undefined)).toBe(false);
    expect(tieneReservaLista(mensaje([{ type: 'text', text: 'x' }]))).toBe(
      false,
    );
    expect(
      tieneReservaLista(
        mensaje([
          {
            type: 'tool-preparar_reserva',
            state: 'output-available',
            output: { ok: true, url: '/es/a/b', resumen: 'R' },
          },
        ]),
      ),
    ).toBe(true);
  });
});

describe('limpiarTextoAsistente', () => {
  it('quita URLs externas, código, JSON y rutas de la web', () => {
    expect(
      limpiarTextoAsistente(
        'Mirá [la web](https://malo.example/x) y www.otro.com. ```json\n{"salida_id":"x"}\n``` {"salida_id":"y","personas":2} Ver [tour](/es/a/b) o /en/a/b?salida=1.',
      ),
    ).toBe('Mirá la web y Ver tour o');
  });

  it('con el JSON a medio escribir no lo muestra', () => {
    expect(limpiarTextoAsistente('Listo {"salida_id": "ab')).toBe('Listo');
  });
});

describe('reserva con enlace que no encaja en la app', () => {
  const mensaje = (url: string) =>
    ({
      id: 'm',
      role: 'assistant',
      parts: [
        {
          type: 'tool-preparar_reserva',
          toolCallId: 'x',
          state: 'output-available',
          input: {},
          output: { ok: true, url, resumen: 'Resumen' },
        },
      ],
    }) as never;

  it('no es un bloque visible ni cuenta como reserva lista', () => {
    expect(bloquesDelMensaje(mensaje('https://otro.example/x'))).toEqual([]);
    expect(tieneReservaLista(mensaje('https://otro.example/x'))).toBe(false);
  });

  it('con un enlace válido sí', () => {
    const m = mensaje(
      '/es/aventuras-rincon/canopy-rincon?salida=3f2b8c1e-9a4d-4e6b-8f10-2c7d5a9b1e44&personas=2',
    );
    expect(bloquesDelMensaje(m)).toHaveLength(1);
    expect(tieneReservaLista(m)).toBe(true);
  });
});
