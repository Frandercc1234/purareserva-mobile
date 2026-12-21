import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import {
  agregarToken,
  CLAVE_TOKENS,
  huellaTokens,
  leerTokens,
  quitarToken,
} from '@/lib/almacen';

const mockMemoria = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockMemoria.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string) => {
    mockMemoria.set(k, v);
  }),
}));

/** Token válido de 43 caracteres a partir de un número. */
const tk = (n: number) => `t${String(n).padStart(4, '0')}`.padEnd(43, 'x');

const guardado = () => JSON.parse(mockMemoria.get(CLAVE_TOKENS) ?? 'null');

beforeEach(() => {
  mockMemoria.clear();
  jest.clearAllMocks();
  Platform.OS = 'ios';
});

describe('almacen', () => {
  it('agrega tokens en orden e ignora duplicados', async () => {
    await agregarToken(tk(1));
    await agregarToken(tk(2));
    await agregarToken(tk(1));
    expect(await leerTokens()).toEqual([tk(1), tk(2)]);
  });

  it('rechaza un token con formato inválido sin guardar', async () => {
    await expect(agregarToken('corto')).rejects.toThrow();
    await expect(agregarToken(`${tk(1)}!`)).rejects.toThrow();
    expect(mockMemoria.has(CLAVE_TOKENS)).toBe(false);
  });

  it('el error de formato no incluye el token', async () => {
    const malo = 'a'.repeat(42) + '$';
    await expect(agregarToken(malo)).rejects.toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining(malo),
      }),
    );
  });

  it('nunca pasa de 20 y, sin finales, borra el más viejo', async () => {
    for (let i = 1; i <= 21; i++) await agregarToken(tk(i));
    const tokens = await leerTokens();
    expect(tokens).toHaveLength(20);
    expect(tokens[0]).toBe(tk(2));
    expect(tokens[19]).toBe(tk(21));
  });

  it('al pasar de 20 borra primero el más viejo con estado final', async () => {
    for (let i = 1; i <= 20; i++) await agregarToken(tk(i));
    const finales = new Set([tk(5), tk(9)]);
    const tokens = await agregarToken(tk(21), (t) => finales.has(t));
    expect(tokens).toHaveLength(20);
    expect(tokens).not.toContain(tk(5));
    expect(tokens).toContain(tk(1));
    expect(tokens).toContain(tk(9));
    expect(guardado()).toEqual(tokens);
  });

  it('nunca borra el token recién agregado aunque esFinal lo marque', async () => {
    for (let i = 1; i <= 20; i++) await agregarToken(tk(i));
    const tokens = await agregarToken(tk(21), (t) => t === tk(21));
    expect(tokens).toContain(tk(21));
    expect(tokens).not.toContain(tk(1));
  });

  it('JSON corrupto o con otra forma da [] sin lanzar', async () => {
    mockMemoria.set(CLAVE_TOKENS, '{no es json');
    expect(await leerTokens()).toEqual([]);
    mockMemoria.set(CLAVE_TOKENS, JSON.stringify({ a: 1 }));
    expect(await leerTokens()).toEqual([]);
    mockMemoria.set(
      CLAVE_TOKENS,
      JSON.stringify([tk(1), 3, 'malo', tk(1), null]),
    );
    expect(await leerTokens()).toEqual([tk(1)]);
  });

  it('con JSON corrupto se puede volver a agregar', async () => {
    mockMemoria.set(CLAVE_TOKENS, '{no es json');
    await agregarToken(tk(1));
    expect(guardado()).toEqual([tk(1)]);
  });

  it('si falla la lectura del almacenamiento no pisa lo guardado', async () => {
    await agregarToken(tk(1));
    (SecureStore.getItemAsync as jest.Mock).mockRejectedValueOnce(
      new Error('fallo'),
    );
    await expect(agregarToken(tk(2))).rejects.toThrow();
    expect(guardado()).toEqual([tk(1)]);
  });

  it('si falla la escritura lanza un error sin el token', async () => {
    (SecureStore.setItemAsync as jest.Mock).mockRejectedValueOnce(
      new Error(`fallo ${tk(1)}`),
    );
    await expect(agregarToken(tk(1))).rejects.toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining(tk(1)),
      }),
    );
  });

  it('dos agregados simultáneos no se pisan', async () => {
    await Promise.all([agregarToken(tk(1)), agregarToken(tk(2))]);
    expect((await leerTokens()).sort()).toEqual([tk(1), tk(2)]);
  });

  it('quita un token', async () => {
    await agregarToken(tk(1));
    await agregarToken(tk(2));
    expect(await quitarToken(tk(1))).toEqual([tk(2)]);
    expect(guardado()).toEqual([tk(2)]);
  });

  it('en iOS y Android usa SecureStore', async () => {
    Platform.OS = 'android';
    await agregarToken(tk(1));
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      CLAVE_TOKENS,
      JSON.stringify([tk(1)]),
    );
  });

  describe('en la web', () => {
    const local = new Map<string, string>();
    const original = globalThis.localStorage;

    beforeEach(() => {
      local.clear();
      Platform.OS = 'web';
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: {
          getItem: (k: string) => local.get(k) ?? null,
          setItem: (k: string, v: string) => local.set(k, v),
        },
      });
    });

    afterAll(() => {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: original,
      });
    });

    it('usa localStorage y no SecureStore', async () => {
      await agregarToken(tk(1));
      expect(JSON.parse(local.get(CLAVE_TOKENS)!)).toEqual([tk(1)]);
      expect(await leerTokens()).toEqual([tk(1)]);
      expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
      expect(SecureStore.getItemAsync).not.toHaveBeenCalled();
    });
  });

  describe('huellaTokens', () => {
    it('no contiene ningún token y es corta', () => {
      const h = huellaTokens([tk(1), tk(2)]);
      expect(h).toMatch(/^[0-9a-f]{8}$/);
      expect(h).not.toContain(tk(1));
      expect(h).not.toContain(tk(1).slice(0, 8));
    });

    it('no cambia con el orden ni con duplicados', () => {
      expect(huellaTokens([tk(1), tk(2)])).toBe(huellaTokens([tk(2), tk(1)]));
      expect(huellaTokens([tk(1), tk(1)])).toBe(huellaTokens([tk(1)]));
    });

    it('distingue conjuntos distintos', () => {
      expect(huellaTokens([tk(1)])).not.toBe(huellaTokens([tk(2)]));
      expect(huellaTokens([tk(1)])).not.toBe(huellaTokens([tk(1), tk(2)]));
    });
  });
});
