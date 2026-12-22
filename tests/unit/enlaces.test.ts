import { rutaDesdeEnlaceWeb } from '@/lib/enlaces';

const UUID = '3f2a9c1e-5b7d-4e8a-9c01-2d4f6a8b0c1e';
const SITIO = 'https://purareserva.vercel.app';

describe('rutaDesdeEnlaceWeb', () => {
  it('convierte el enlace del asistente en es y en, con salida y personas', () => {
    expect(
      rutaDesdeEnlaceWeb(
        `/es/aventuras-rincon/canopy-rincon?salida=${UUID}&personas=2`,
      ),
    ).toBe(`/tour/aventuras-rincon/canopy-rincon?salida=${UUID}&personas=2`);
    expect(
      rutaDesdeEnlaceWeb(
        `/en/mar-y-sol/catamaran-atardecer?salida=${UUID}&personas=4`,
      ),
    ).toBe(`/tour/mar-y-sol/catamaran-atardecer?salida=${UUID}&personas=4`);
  });

  it('sin parámetros', () => {
    expect(rutaDesdeEnlaceWeb('/es/aventuras-rincon/canopy-rincon')).toBe(
      '/tour/aventuras-rincon/canopy-rincon',
    );
    expect(rutaDesdeEnlaceWeb('/en/aventuras-rincon/canopy-rincon?')).toBe(
      '/tour/aventuras-rincon/canopy-rincon',
    );
  });

  it('solo salida o solo personas', () => {
    expect(rutaDesdeEnlaceWeb(`/es/a/b?salida=${UUID}`)).toBe(
      `/tour/a/b?salida=${UUID}`,
    );
    expect(rutaDesdeEnlaceWeb('/es/a/b?personas=3')).toBe(
      '/tour/a/b?personas=3',
    );
  });

  it('descarta parámetros inválidos y conserva los válidos', () => {
    expect(rutaDesdeEnlaceWeb('/es/a/b?salida=abc&personas=2')).toBe(
      '/tour/a/b?personas=2',
    );
    expect(rutaDesdeEnlaceWeb(`/es/a/b?salida=${UUID}&personas=0`)).toBe(
      `/tour/a/b?salida=${UUID}`,
    );
    for (const malo of ['51', '-1', '1.5', 'abc', '', '2abc', '1e1', '%20']) {
      expect(rutaDesdeEnlaceWeb(`/es/a/b?personas=${malo}`)).toBe('/tour/a/b');
    }
    expect(rutaDesdeEnlaceWeb('/es/a/b?personas=50')).toBe(
      '/tour/a/b?personas=50',
    );
    expect(rutaDesdeEnlaceWeb('/es/a/b?x=1&otro=<script>')).toBe('/tour/a/b');
  });

  it('no deja pasar parámetros con inyección ni repetidos', () => {
    expect(
      rutaDesdeEnlaceWeb(
        `/es/a/b?salida=${UUID}&salida=otra&personas=2&personas=3`,
      ),
    ).toBe(`/tour/a/b?salida=${UUID}&personas=2`);
    expect(rutaDesdeEnlaceWeb(`/es/a/b?salida=${UUID}/../x`)).toBe('/tour/a/b');
  });

  it('acepta la URL absoluta del sitio', () => {
    expect(
      rutaDesdeEnlaceWeb(
        `${SITIO}/es/aventuras-rincon/canopy-rincon?salida=${UUID}&personas=2#x`,
        SITIO,
      ),
    ).toBe(`/tour/aventuras-rincon/canopy-rincon?salida=${UUID}&personas=2`);
    expect(rutaDesdeEnlaceWeb(`${SITIO}/en/a/b`, '')).toBe('/tour/a/b');
    // Host del sitio configurado (por ejemplo, la web local en e2e).
    expect(
      rutaDesdeEnlaceWeb('http://10.0.2.2:3000/es/a/b', 'http://10.0.2.2:3000'),
    ).toBe('/tour/a/b');
  });

  it('otro host devuelve "/"', () => {
    for (const url of [
      'https://evil.com/es/a/b',
      'https://purareserva.vercel.app.evil.com/es/a/b',
      'https://evil.com@purareserva.vercel.app/es/a/b',
      'https://purareserva.vercel.app@evil.com/es/a/b',
      'https://purareserva.vercel.app:8080/es/a/b',
      '//evil.com/es/a/b',
      'ftp://purareserva.vercel.app/es/a/b',
    ]) {
      expect(rutaDesdeEnlaceWeb(url, SITIO)).toBe('/');
    }
  });

  it('esquemas peligrosos, vacío y texto suelto devuelven "/"', () => {
    for (const url of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)//es/a/b',
      'data:text/html,hola',
      'purareserva://tour/a/b',
      '',
      '   ',
      'es/a/b',
      'hola',
    ]) {
      expect(rutaDesdeEnlaceWeb(url, SITIO)).toBe('/');
    }
  });

  it('locale, segmentos y slugs que no encajan devuelven "/"', () => {
    for (const url of [
      '/fr/a/b',
      '/ES/a/b',
      '/es/a',
      '/es',
      '/',
      '/es/a/b/c',
      '/es//b',
      '/es/a/',
      '/a/b',
      '/es/A/b',
      '/es/a_b/c',
      '/es/a b/c',
      '/es/a%2Fb/c',
    ]) {
      // "/es/a/" no es un tour: tiene solo dos segmentos.
      expect(rutaDesdeEnlaceWeb(url, SITIO)).toBe('/');
    }
  });

  it('path traversal devuelve "/"', () => {
    for (const url of [
      '/es/../b',
      '/es/a/..',
      '/es/../../etc/passwd',
      '/es/%2e%2e/b',
      '/es/./b',
      '/es/a/b/..',
      '/es\\a\\b',
    ]) {
      expect(rutaDesdeEnlaceWeb(url, SITIO)).toBe('/');
    }
  });

  it('una barra final tras el tour es válida', () => {
    expect(rutaDesdeEnlaceWeb('/es/a/b/')).toBe('/tour/a/b');
  });
});
