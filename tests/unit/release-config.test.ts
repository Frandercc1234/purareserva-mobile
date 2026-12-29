import { readFileSync } from 'fs';
import { join } from 'path';
import type { ConfigContext, ExpoConfig } from 'expo/config';

const raiz = join(__dirname, '../..');
const leer = (ruta: string) => readFileSync(join(raiz, ruta), 'utf8');

function cargarConfig(variante?: string): ExpoConfig {
  const anterior = process.env.APP_VARIANT;
  if (variante) process.env.APP_VARIANT = variante;
  else delete process.env.APP_VARIANT;
  let config!: ExpoConfig;
  try {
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
  } finally {
    if (anterior === undefined) delete process.env.APP_VARIANT;
    else process.env.APP_VARIANT = anterior;
  }
  return config;
}

describe('APK de release: configuración', () => {
  it('version es X.Y.Z y versionCode un entero positivo', () => {
    const config = cargarConfig();
    expect(config.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(Number.isInteger(config.android?.versionCode)).toBe(true);
    expect(config.android?.versionCode).toBeGreaterThan(0);
  });

  it('la variante de producción no permite HTTP sin cifrar', () => {
    const plugins = JSON.stringify(cargarConfig().plugins);
    expect(plugins).not.toContain('usesCleartextTraffic');
    expect(plugins).not.toContain('expo-build-properties');
  });

  it('app-release.env es de producción: variante produccion y todo por https', () => {
    const env = Object.fromEntries(
      leer('.github/scripts/app-release.env')
        .split(/\r?\n/)
        .filter((l) => /^[A-Z_0-9]+=/.test(l))
        .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
    );
    expect(env.APP_VARIANT).toBe('produccion');
    expect(env.EXPO_PUBLIC_SUPABASE_URL).toMatch(/^https:\/\//);
    expect(env.EXPO_PUBLIC_SITIO_URL).toMatch(/^https:\/\//);
    const todo = Object.values(env).join('\n');
    expect(todo).not.toMatch(/10\.0\.2\.2|localhost|127\.0\.0\.1/);
    // Solo la anon key (pública): nunca una service role.
    const cuerpo = env.EXPO_PUBLIC_SUPABASE_ANON_KEY.split('.')[1];
    const payload = JSON.parse(Buffer.from(cuerpo, 'base64url').toString());
    expect(payload.role).toBe('anon');
  });
});

describe('release.yml: reglas de seguridad', () => {
  const yml = leer('.github/workflows/release.yml');

  it('contents: write solo en el job que publica', () => {
    expect(yml.match(/contents: write/g)).toHaveLength(1);
    const publicar = yml.slice(yml.indexOf('  publicar:'));
    expect(publicar).toContain('contents: write');
    expect(yml.match(/^permissions:\n {2}contents: read/m)).not.toBeNull();
  });

  it('los secretos ANDROID_* solo se leen al comprobar el keystore (antes de npm ci) y al firmar', () => {
    const usos = yml.match(/secrets\.ANDROID_[A-Z_]+/g) ?? [];
    expect(usos).toHaveLength(8);
    const comprobar = yml.slice(
      yml.indexOf('- name: Comprobar el keystore y sus secretos'),
      yml.indexOf('- uses: actions/setup-node'),
    );
    const firmar = yml.slice(
      yml.indexOf('- name: Firmar el APK'),
      yml.indexOf('# Red de seguridad'),
    );
    expect(comprobar.match(/secrets\.ANDROID_/g)).toHaveLength(4);
    expect(firmar.match(/secrets\.ANDROID_/g)).toHaveLength(4);
    // La comprobación va antes de instalar dependencias.
    expect(yml.indexOf('Comprobar el keystore')).toBeLessThan(
      yml.indexOf('- run: npm ci'),
    );
  });

  it('no usa cachés ni actualiza nada con `latest`', () => {
    expect(yml).not.toMatch(/actions\/cache|cache: npm|restore-keys/);
    expect(yml).not.toMatch(/@latest|:latest/);
  });

  it('solo publica con una etiqueta y después de la prueba', () => {
    const publicar = yml.slice(yml.indexOf('  publicar:'));
    expect(publicar).toContain("github.ref_type == 'tag'");
    expect(publicar).toMatch(/needs: \[compilar, probar\]/);
  });
});
