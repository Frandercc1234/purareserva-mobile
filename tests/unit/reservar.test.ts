import { agregarToken, CLAVE_TOKENS, leerTokens } from '@/lib/almacen';
import { prepararLugar, reservaEsFinal } from '@/lib/reservar';
import type { ReservaMovil } from '@/types/reserva';

const mockMemoria = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockMemoria.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    mockMemoria.set(k, v);
  }),
}));

/** Token válido de 43 caracteres a partir de un número (inventado, solo para pruebas). */
const tk = (n: number) => `t${String(n).padStart(4, '0')}`.padEnd(43, 'x');
const nada = () => false;
const AHORA = Date.parse('2026-12-21T12:00:00Z');
const FUTURO = '2026-12-25T15:00:00Z';
const PASADO = '2026-12-20T15:00:00Z';

function reserva(
  token: string,
  estado: ReservaMovil['estado'],
  inicia_en = FUTURO,
): ReservaMovil {
  return {
    token,
    estado,
    nombre: 'Ana',
    personas: 2,
    idioma: 'es',
    total_cents: 13000,
    deposito_cents: 3900,
    expira_en: FUTURO,
    inicia_en,
    tour: {
      slug: 'canopy-rincon',
      nombre_es: 'Canopy en el Rincón',
      nombre_en: 'Rincón Canopy',
      punto_encuentro: 'Entrada',
      punto_encuentro_en: 'Entrance',
      imagen_url: null,
    },
    negocio: {
      slug: 'aventuras-rincon',
      nombre: 'Aventuras Rincón',
      whatsapp: null,
      email_contacto: 'a@b.cr',
      horas_cancelacion: 24,
    },
    puede_cancelar: estado === 'confirmada',
    reembolso_si_cancela: false,
  };
}

const veinte = () => Array.from({ length: 20 }, (_, i) => tk(i + 1));

function deps(
  tokens: string[],
  consultar: (t: string[]) => Promise<ReservaMovil[]>,
) {
  return {
    leer: jest.fn(async () => tokens),
    consultar: jest.fn(consultar),
    ahora: () => AHORA,
  };
}

/** Las 20 como pendientes o confirmadas (ninguna final), salvo las que cambie `cambiar`. */
const todasActivas =
  (cambiar: Record<string, ReservaMovil> = {}) =>
  async (ts: string[]) =>
    ts.map(
      (t, i) =>
        cambiar[t] ?? reserva(t, i % 2 ? 'confirmada' : 'pendiente_pago'),
    );

beforeEach(() => {
  mockMemoria.clear();
});

describe('reservaEsFinal', () => {
  it('cancelada, reembolsada y expirada son finales', () => {
    for (const e of ['cancelada', 'reembolsada', 'expirada'] as const) {
      expect(reservaEsFinal(reserva(tk(1), e), AHORA)).toBe(true);
    }
  });

  it('pendiente o confirmada con salida futura no son finales', () => {
    expect(reservaEsFinal(reserva(tk(1), 'confirmada'), AHORA)).toBe(false);
    expect(reservaEsFinal(reserva(tk(1), 'pendiente_pago'), AHORA)).toBe(false);
  });

  it('una confirmada con la salida ya pasada es final', () => {
    expect(reservaEsFinal(reserva(tk(1), 'confirmada', PASADO), AHORA)).toBe(
      true,
    );
  });
});

describe('prepararLugar', () => {
  it('con 19 tokens hay lugar sin consultar ni marcar ninguno como final', async () => {
    const tokens = veinte().slice(0, 19);
    const d = deps(tokens, todasActivas());
    const lugar = await prepararLugar(d);
    expect(lugar.ok).toBe(true);
    expect(d.consultar).not.toHaveBeenCalled();
    if (lugar.ok) expect(tokens.some(lugar.esFinal)).toBe(false);
  });

  it('con 20 y una final: hay lugar y solo esa se puede liberar', async () => {
    const tokens = veinte();
    const d = deps(
      tokens,
      todasActivas({ [tk(7)]: reserva(tk(7), 'expirada') }),
    );
    const lugar = await prepararLugar(d);
    expect(d.consultar).toHaveBeenCalledWith(tokens);
    expect(lugar.ok).toBe(true);
    if (lugar.ok) {
      expect(tokens.filter(lugar.esFinal)).toEqual([tk(7)]);
    }
  });

  it('con 20 y una con la salida pasada: esa se puede liberar', async () => {
    const d = deps(
      veinte(),
      todasActivas({ [tk(3)]: reserva(tk(3), 'confirmada', PASADO) }),
    );
    const lugar = await prepararLugar(d);
    expect(lugar.ok && veinte().filter(lugar.esFinal)).toEqual([tk(3)]);
  });

  it('con 20 sin finales: lleno, no hay lugar', async () => {
    const lugar = await prepararLugar(deps(veinte(), todasActivas()));
    expect(lugar).toEqual({ ok: false, motivo: 'lleno' });
  });

  it('si falla la consulta: error, no hay lugar', async () => {
    const lugar = await prepararLugar(
      deps(veinte(), async () => {
        throw new Error('sin red');
      }),
    );
    expect(lugar).toEqual({ ok: false, motivo: 'error' });
  });

  it('si falla la lectura del almacenamiento: error, sin consultar', async () => {
    const d = {
      leer: jest.fn(async (): Promise<string[]> => {
        throw new Error('fallo');
      }),
      consultar: jest.fn(),
      ahora: () => AHORA,
    };
    expect(await prepararLugar(d)).toEqual({ ok: false, motivo: 'error' });
    expect(d.consultar).not.toHaveBeenCalled();
  });

  it('un token que el servidor no devuelve no se libera: si no hay finales, está lleno', async () => {
    const d = deps(veinte(), async (ts) =>
      ts.filter((t) => t !== tk(12)).map((t) => reserva(t, 'confirmada')),
    );
    expect(await prepararLugar(d)).toEqual({ ok: false, motivo: 'lleno' });
  });

  it('con tokens no devueltos y una final, solo se libera la final', async () => {
    const d = deps(veinte(), async (ts) =>
      ts
        .filter((t) => t !== tk(2))
        .map((t) => reserva(t, t === tk(15) ? 'cancelada' : 'confirmada')),
    );
    const lugar = await prepararLugar(d);
    expect(lugar.ok && veinte().filter(lugar.esFinal)).toEqual([tk(15)]);
  });

  it('si el servidor no devuelve ninguna de las 20: error y no se libera nada', async () => {
    expect(await prepararLugar(deps(veinte(), async () => []))).toEqual({
      ok: false,
      motivo: 'error',
    });
  });
});

describe('prepararLugar con el almacén real', () => {
  async function llenar() {
    for (const t of veinte()) await agregarToken(t, nada);
  }

  it('20 con una final: al guardar el nuevo sale solo la final', async () => {
    await llenar();
    const lugar = await prepararLugar({
      ...deps([], todasActivas({ [tk(5)]: reserva(tk(5), 'reembolsada') })),
      leer: leerTokens,
    });
    expect(lugar.ok).toBe(true);
    if (!lugar.ok) return;
    // Nada se borra hasta que se guarda el token nuevo.
    expect(await leerTokens()).toHaveLength(20);
    const tokens = await agregarToken(tk(21), lugar.esFinal);
    expect(tokens).toHaveLength(20);
    expect(tokens).not.toContain(tk(5));
    expect(tokens).toContain(tk(21));
    for (const t of veinte()) if (t !== tk(5)) expect(tokens).toContain(t);
  });

  it('nunca se pierde un token no final: sin lugar, el almacén queda igual', async () => {
    await llenar();
    const antes = mockMemoria.get(CLAVE_TOKENS);
    const lugar = await prepararLugar({
      ...deps([], todasActivas()),
      leer: leerTokens,
    });
    expect(lugar.ok).toBe(false);
    expect(mockMemoria.get(CLAVE_TOKENS)).toBe(antes);
  });
});
