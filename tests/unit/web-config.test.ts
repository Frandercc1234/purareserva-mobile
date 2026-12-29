import { readFileSync } from 'fs';
import { join } from 'path';
import type { ConfigContext, ExpoConfig } from 'expo/config';

function cargarConfig(): ExpoConfig {
  let config!: ExpoConfig;
  jest.isolateModules(() => {
    const crear = require('../../app.config').default as (
      c: ConfigContext,
    ) => ExpoConfig;
    config = crear({
      config: {} as ExpoConfig,
      projectRoot: '',
      staticConfigPath: null,
      packageJsonPath: null,
    });
  });
  return config;
}

describe('versión web: app.config.ts y vercel.json', () => {
  const vercel = JSON.parse(
    readFileSync(join(__dirname, '../../vercel.json'), 'utf8'),
  ) as {
    buildCommand: string;
    outputDirectory: string;
    rewrites: { source: string; destination: string }[];
    headers: {
      source: string;
      headers: { key: string; value: string }[];
    }[];
  };

  it('exporta una sola página con Metro', () => {
    const web = cargarConfig().web as { output?: string; bundler?: string };
    expect(web.output).toBe('single');
    expect(web.bundler).toBe('metro');
  });

  it('vercel.json construye con expo export, sirve dist y reescribe a /index.html', () => {
    expect(vercel.buildCommand).toBe('npx expo export -p web');
    expect(vercel.outputDirectory).toBe('dist');
    expect(vercel.rewrites).toEqual([
      { source: '/((?!_expo/|assets/).*)', destination: '/index.html' },
    ]);
  });

  it('la reescritura manda las rutas de la app a /index.html y deja pasar /_expo y /assets', () => {
    const regla = new RegExp('^' + vercel.rewrites[0].source + '$');
    for (const ruta of [
      '/',
      '/ajustes',
      '/reserva/abc',
      '/tour/aventuras-rincon/canopy-rincon',
    ])
      expect(regla.test(ruta)).toBe(true);
    for (const ruta of [
      '/_expo/static/js/web/entry-1.js',
      '/assets/node_modules/x/y.ttf',
    ])
      expect(regla.test(ruta)).toBe(false);
  });

  it('manda las cabeceras de seguridad en todas las rutas', () => {
    expect(vercel.headers).toEqual([
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'none'",
          },
        ],
      },
    ]);
  });

  it('no trae ninguna clave ni dirección de producción', () => {
    expect(JSON.stringify(vercel)).not.toMatch(
      /supabase\.co|sk_live|sk_test|eyJ/,
    );
  });
});
