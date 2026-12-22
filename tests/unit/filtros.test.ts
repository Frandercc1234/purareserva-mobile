import {
  coincideBusqueda,
  contarFiltros,
  diasConCupo,
  enRangoDuracion,
  FILTROS_VACIOS,
  filtrarTours,
  normalizar,
  type FiltrosTour,
} from '@/lib/filtros';
import type { SalidaProxima } from '@/types/tour';

const tour = (
  id: string,
  extra: Partial<{
    negocio_id: string;
    nombre_es: string;
    nombre_en: string;
    precio_cents: number;
    duracion_min: number;
  }> = {},
) => ({
  id,
  negocio_id: 'n1',
  nombre_es: 'Tour',
  nombre_en: 'Tour',
  precio_cents: 6500,
  duracion_min: 150,
  ...extra,
});

const canopy = tour('canopy', {
  nombre_es: 'Canopy en el Rincón',
  nombre_en: 'Rincón Canopy',
  precio_cents: 6500,
  duracion_min: 150,
});
const termales = tour('termales', {
  nombre_es: 'Aguas termales y barro',
  nombre_en: 'Hot springs and mud',
  precio_cents: 4500,
  duracion_min: 180,
});
const catamaran = tour('catamaran', {
  negocio_id: 'n2',
  nombre_es: 'Catamarán al atardecer',
  nombre_en: 'Sunset catamaran',
  precio_cents: 8500,
  duracion_min: 180,
});
const snorkel = tour('snorkel', {
  negocio_id: 'n2',
  nombre_es: 'Snorkel en la bahía',
  nombre_en: 'Bay snorkeling',
  precio_cents: 5500,
  duracion_min: 120,
});
const todos = [canopy, termales, catamaran, snorkel];

// 2037-12-22 08:00 y 2037-12-23 08:00 en Costa Rica (UTC-6) son las 14:00 UTC.
const salidas: SalidaProxima[] = [
  { tour_id: 'canopy', inicia_en: '2037-12-22T14:00:00Z', libres: 5 },
  { tour_id: 'termales', inicia_en: '2037-12-22T14:00:00Z', libres: 0 },
  { tour_id: 'catamaran', inicia_en: '2037-12-23T14:00:00Z', libres: 3 },
  { tour_id: 'snorkel', inicia_en: '2037-12-23T14:00:00Z', libres: 2 },
];

const filtrar = (
  texto: string,
  filtros: Partial<FiltrosTour> = {},
  idioma: 'es' | 'en' = 'es',
) =>
  filtrarTours(todos, {
    texto,
    filtros: { ...FILTROS_VACIOS, ...filtros },
    salidas,
    idioma,
  }).map((t) => t.id);

describe('búsqueda', () => {
  it('normaliza tildes y mayúsculas', () => {
    expect(normalizar('  Rincón ')).toBe('rincon');
  });

  it('"rincon" encuentra "Rincón"', () => {
    expect(filtrar('rincon')).toEqual(['canopy']);
    expect(filtrar('CANOPY')).toEqual(['canopy']);
    expect(filtrar('catamaran')).toEqual(['catamaran']);
  });

  it('un texto vacío o de espacios no filtra', () => {
    expect(filtrar('')).toHaveLength(4);
    expect(filtrar('   ')).toHaveLength(4);
  });

  it('busca también en el nombre del otro idioma', () => {
    expect(coincideBusqueda(canopy, 'rincon canopy', 'es')).toBe(true);
    expect(filtrar('sunset', {}, 'es')).toEqual(['catamaran']);
    expect(filtrar('atardecer', {}, 'en')).toEqual(['catamaran']);
  });

  it('sin coincidencias devuelve vacío', () => {
    expect(filtrar('zzz')).toEqual([]);
  });
});

describe('duración sin solapes (120, 121, 240 y 241 min)', () => {
  it('120 min es "corta" y solo corta', () => {
    expect(enRangoDuracion(120, 'corta')).toBe(true);
    expect(enRangoDuracion(120, 'media')).toBe(false);
    expect(enRangoDuracion(120, 'larga')).toBe(false);
  });

  it('121 min es "media" y solo media', () => {
    expect(enRangoDuracion(121, 'corta')).toBe(false);
    expect(enRangoDuracion(121, 'media')).toBe(true);
    expect(enRangoDuracion(121, 'larga')).toBe(false);
  });

  it('240 min es "media" y solo media', () => {
    expect(enRangoDuracion(240, 'corta')).toBe(false);
    expect(enRangoDuracion(240, 'media')).toBe(true);
    expect(enRangoDuracion(240, 'larga')).toBe(false);
  });

  it('241 min es "larga" y solo larga', () => {
    expect(enRangoDuracion(241, 'corta')).toBe(false);
    expect(enRangoDuracion(241, 'media')).toBe(false);
    expect(enRangoDuracion(241, 'larga')).toBe(true);
  });

  it('filtra la lista por cada rango', () => {
    expect(filtrar('', { duracion: 'corta' })).toEqual(['snorkel']);
    expect(filtrar('', { duracion: 'media' })).toEqual([
      'canopy',
      'termales',
      'catamaran',
    ]);
    expect(filtrar('', { duracion: 'larga' })).toEqual([]);
  });
});

describe('filtros', () => {
  it('por negocio', () => {
    expect(filtrar('', { negocioId: 'n2' })).toEqual(['catamaran', 'snorkel']);
  });

  it('por precio máximo incluye el tope (<=)', () => {
    expect(filtrar('', { precioMaxCents: 5500 })).toEqual([
      'termales',
      'snorkel',
    ]);
    expect(filtrar('', { precioMaxCents: 5000 })).toEqual(['termales']);
    expect(filtrar('', { precioMaxCents: 10000 })).toHaveLength(4);
  });

  it('por fecha con cupo: excluye salidas agotadas', () => {
    expect(filtrar('', { dia: '2037-12-22' })).toEqual(['canopy']);
    expect(filtrar('', { dia: '2037-12-23' })).toEqual([
      'catamaran',
      'snorkel',
    ]);
    expect(filtrar('', { dia: '2037-12-24' })).toEqual([]);
  });

  it('combinados: todos tienen que cumplirse', () => {
    expect(
      filtrar('', {
        negocioId: 'n2',
        dia: '2037-12-23',
        precioMaxCents: 7500,
        duracion: 'corta',
      }),
    ).toEqual(['snorkel']);
    expect(filtrar('catamaran', { precioMaxCents: 7500 })).toEqual([]);
    expect(filtrar('rincon', { duracion: 'media' })).toEqual(['canopy']);
  });
});

describe('días con cupo', () => {
  it('devuelve los días distintos con cupo libre, ordenados', () => {
    expect(diasConCupo(salidas)).toEqual(['2037-12-22', '2037-12-23']);
  });

  it('ignora los días en que todo está agotado', () => {
    expect(
      diasConCupo([
        { tour_id: 'a', inicia_en: '2037-12-22T14:00:00Z', libres: 0 },
        { tour_id: 'a', inicia_en: '2037-12-24T14:00:00Z', libres: 1 },
      ]),
    ).toEqual(['2037-12-24']);
  });

  it('usa el día de Costa Rica, no el de UTC', () => {
    // 02:00 UTC del 23 es las 20:00 del 22 en Costa Rica.
    expect(
      diasConCupo([
        { tour_id: 'a', inicia_en: '2037-12-23T02:00:00Z', libres: 1 },
      ]),
    ).toEqual(['2037-12-22']);
  });
});

describe('contarFiltros', () => {
  it('cuenta solo los 4 filtros', () => {
    expect(contarFiltros(FILTROS_VACIOS)).toBe(0);
    expect(
      contarFiltros({ ...FILTROS_VACIOS, negocioId: 'n1', duracion: 'corta' }),
    ).toBe(2);
    expect(
      contarFiltros({
        negocioId: 'n1',
        dia: '2037-12-22',
        precioMaxCents: 5000,
        duracion: 'larga',
      }),
    ).toBe(4);
  });
});
