import en from '@/i18n/en.json';
import es from '@/i18n/es.json';
import { t } from '@/lib/i18n';

/** Todas las claves hoja de un JSON anidado ("Tour.cupos"). */
function claves(nodo: unknown, prefijo = ''): string[] {
  if (typeof nodo !== 'object' || nodo === null) return [prefijo];
  return Object.entries(nodo).flatMap(([k, v]) =>
    claves(v, prefijo ? `${prefijo}.${k}` : k),
  );
}

describe('textos es y en', () => {
  it('tienen exactamente las mismas claves', () => {
    expect(claves(en).sort()).toEqual(claves(es).sort());
  });

  it('ningún texto está vacío', () => {
    for (const k of claves(es)) {
      expect(t(k, {}, 'es')).not.toBe('');
      expect(t(k, {}, 'en')).not.toBe('');
    }
  });

  it('las opciones de filtros usan los textos aprobados', () => {
    expect(t('Filtros.duracionCorta', {}, 'es')).toBe('Hasta 2 h');
    expect(t('Filtros.duracionMedia', {}, 'es')).toBe('De 2 a 4 h');
    expect(t('Filtros.duracionLarga', {}, 'es')).toBe('Más de 4 h');
    expect(t('Filtros.duracionLarga', {}, 'en')).toBe('More than 4 h');
  });

  it('"Filtros (n)" con el número de filtros activos', () => {
    expect(t('Explorar.filtrosActivos', { n: 2 }, 'es')).toBe('Filtros (2)');
    expect(t('Explorar.filtrosActivos', { n: 2 }, 'en')).toBe('Filters (2)');
  });
});
