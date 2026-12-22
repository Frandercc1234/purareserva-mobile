// Huella, conversión sin token y orden de Mis reservas. Tokens inventados, sin red.
import { esTokenValido, huellaToken, huellaTokens } from '@/lib/almacen';
import {
  etiquetaReserva,
  ordenarReservas,
  type ReservaGuardada,
  sinToken,
} from '@/lib/misReservas';
import { estadoRecordatorio } from '@/lib/notificaciones';
import { contieneToken } from '@/lib/query';
import { reservaMovil, TOKEN } from '../componentes/pago';

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

const OTRO = 'otroTokenInventadoParaPruebas_'.padEnd(43, 'Y');

describe('huellaToken', () => {
  it('es corta, estable, distinta del token y no parece un token', () => {
    const h = huellaToken(TOKEN);
    expect(h).toMatch(/^[0-9a-f]{8}$/);
    expect(huellaToken(TOKEN)).toBe(h);
    expect(TOKEN).not.toContain(h);
    expect(esTokenValido(h)).toBe(false);
    expect(contieneToken({ huella: h })).toBe(false);
  });

  it('distingue tokens distintos y coincide con huellaTokens de uno', () => {
    expect(huellaToken(TOKEN)).not.toBe(huellaToken(OTRO));
    expect(huellaToken(TOKEN)).toBe(huellaTokens([TOKEN]));
  });

  it('la huella de un conjunto no depende del orden ni de repetidos', () => {
    expect(huellaTokens([TOKEN, OTRO])).toBe(huellaTokens([OTRO, TOKEN, OTRO]));
    expect(huellaTokens([TOKEN, OTRO])).not.toBe(huellaTokens([TOKEN]));
  });
});

describe('sinToken', () => {
  it('quita el token y pone la huella', () => {
    const guardada = sinToken(reservaMovil('confirmada'));
    expect(guardada).not.toHaveProperty('token');
    expect(guardada.huella).toBe(huellaToken(TOKEN));
    expect(JSON.stringify(guardada)).not.toContain(TOKEN);
    expect(contieneToken(guardada)).toBe(false);
  });
});

describe('ordenarReservas', () => {
  const ahora = Date.parse('2026-12-21T12:00:00Z');
  const con = (huella: string, inicia_en: string): ReservaGuardada => ({
    ...sinToken(reservaMovil('confirmada')),
    huella,
    inicia_en,
  });

  it('próximas primero (la más cercana arriba) y después las pasadas, la más reciente primero', () => {
    const lista = [
      con('pasada-vieja', '2026-12-01T12:00:00Z'),
      con('lejana', '2026-12-30T12:00:00Z'),
      con('pasada-reciente', '2026-12-20T12:00:00Z'),
      con('cercana', '2026-12-22T12:00:00Z'),
    ];
    expect(ordenarReservas(lista, ahora).map((r) => r.huella)).toEqual([
      'cercana',
      'lejana',
      'pasada-reciente',
      'pasada-vieja',
    ]);
    expect(lista[0].huella).toBe('pasada-vieja'); // no cambia el original
  });
});

describe('etiquetaReserva', () => {
  it('lee estado, tour, negocio, fecha y personas en una frase', () => {
    const r = sinToken(reservaMovil('confirmada'));
    expect(etiquetaReserva(r, 'es')).toBe(
      'Confirmada. Canopy en el Rincón, Aventuras Rincón, martes, 22 de diciembre, 10:30, 2 personas',
    );
    expect(etiquetaReserva(r, 'en')).toMatch(
      /^Confirmed\. Rincón Canopy, Aventuras Rincón, Tuesday, December 22, 10:30\sAM, 2 people$/,
    );
  });
});

describe('estadoRecordatorio (provisorio hasta el paso 11)', () => {
  const ahora = Date.parse('2026-12-21T12:00:00Z');
  it('solo las confirmadas con la salida por delante', () => {
    const futura = '2026-12-22T16:30:00Z';
    expect(
      estadoRecordatorio({ estado: 'confirmada', inicia_en: futura }, ahora),
    ).toBe('seProgramara');
    expect(
      estadoRecordatorio(
        { estado: 'pendiente_pago', inicia_en: futura },
        ahora,
      ),
    ).toBe('sin');
    expect(
      estadoRecordatorio(
        { estado: 'confirmada', inicia_en: '2026-12-20T16:30:00Z' },
        ahora,
      ),
    ).toBe('sin');
  });
});
