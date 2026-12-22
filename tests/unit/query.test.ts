import { dehydrate, QueryClient } from '@tanstack/react-query';
import { contieneToken, opcionesDeshidratar } from '@/lib/query';

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

// Inventado: 43 caracteres con el formato de un token real.
const TOKEN = 'tokenDePruebaInventadoNoEsReal_'.padEnd(43, 'Z');

describe('contieneToken', () => {
  it('detecta propiedades token y tokens y textos con formato de token', () => {
    expect(contieneToken({ token: 'x' })).toBe(true);
    expect(contieneToken({ a: [{ b: { tokens: [] } }] })).toBe(true);
    expect(contieneToken(['mis-reservas', TOKEN])).toBe(true);
    expect(contieneToken({ nota: TOKEN })).toBe(true);
  });

  it('no marca datos públicos normales', () => {
    expect(
      contieneToken([
        'tour',
        'aventuras-rincon',
        { nombre_es: 'Canopy en el Rincón', precio_cents: 6500 },
      ]),
    ).toBe(false);
    expect(contieneToken(null)).toBe(false);
    expect(contieneToken(42)).toBe(false);
  });
});

describe('opcionesDeshidratar (lo que se guarda en pr.query)', () => {
  it('guarda la agenda, nunca las reservas del operador (aunque falte meta)', () => {
    const cliente = new QueryClient();
    cliente.setQueryData(['agenda', 'u', 'n'], [{ tour_nombre: 'Canopy' }]);
    cliente.setQueryData(['reservas-operador', 'u', 'n', 'todas'], []);
    const { queries } = dehydrate(cliente, opcionesDeshidratar);
    expect(queries.map((q) => q.queryKey[0])).toEqual(['agenda']);
  });

  it('deja afuera consultas con tokens, meta persist:false y mutaciones', async () => {
    const cliente = new QueryClient();
    cliente.setQueryData(['tours'], [{ nombre_es: 'Canopy en el Rincón' }]);
    cliente.setQueryData(['trampa-datos'], { reservas: [{ token: TOKEN }] });
    cliente.setQueryData(['trampa-clave', TOKEN], { ok: true });
    await cliente.fetchQuery({
      queryKey: ['trampa-meta'],
      queryFn: async () => ({ secreto: 'no se guarda' }),
      meta: { persist: false },
    });
    const mutacion = cliente.getMutationCache().build(cliente, {
      mutationFn: async () => null,
    });
    mutacion.state.isPaused = true;

    const estado = dehydrate(cliente, opcionesDeshidratar);
    const texto = JSON.stringify(estado);

    expect(estado.queries.map((q) => q.queryKey)).toEqual([['tours']]);
    expect(estado.mutations).toEqual([]);
    expect(texto).not.toContain(TOKEN);
    expect(texto).not.toContain('no se guarda');
  });
});
