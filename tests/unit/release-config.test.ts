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
  const yml = leer('.github/workflows/release.yml').replace(/\r\n/g, '\n');

  // Texto de cada job: desde "  nombre:" (dos espacios) hasta el siguiente job.
  const jobs: Record<string, string> = {};
  const cuerpo = yml.slice(yml.indexOf('\njobs:\n'));
  for (const m of cuerpo.matchAll(
    /^ {2}([a-z-]+):\n([\s\S]*?)(?=^ {2}[a-z-]+:\n|(?![\s\S]))/gm,
  )) {
    jobs[m[1]] = m[2];
  }

  const sinComentarios = (t: string) =>
    t
      .split('\n')
      .filter((l) => !l.trim().startsWith('#'))
      .join('\n');

  it('la cadena de jobs es comprobar-keystore, compilar, firmar, probar y publicar', () => {
    expect(Object.keys(jobs)).toEqual([
      'comprobar-keystore',
      'compilar',
      'firmar',
      'probar',
      'publicar',
    ]);
    expect(jobs.compilar).toMatch(/needs: comprobar-keystore/);
    expect(jobs.firmar).toMatch(/needs: \[comprobar-keystore, compilar\]/);
    expect(jobs.probar).toMatch(/needs: \[compilar, firmar\]/);
    expect(jobs.publicar).toMatch(/needs: \[compilar, firmar, probar\]/);
  });

  it('contents: write solo en el job que publica', () => {
    expect(yml.match(/contents: write/g)).toHaveLength(1);
    expect(jobs.publicar).toContain('contents: write');
    expect(yml.match(/^permissions:\n {2}contents: read/m)).not.toBeNull();
  });

  it('compilar no tiene ningún secreto, ni propio ni heredado del env global', () => {
    const cabecera = sinComentarios(yml.slice(0, yml.indexOf('\njobs:\n')));
    expect(cabecera).not.toMatch(/\bsecrets\b|ANDROID_|github\.token/);
    expect(sinComentarios(jobs.compilar)).not.toMatch(
      /\bsecrets\b|ANDROID_|github\.token/,
    );
    // En todo el archivo, `secrets` solo como secrets.ANDROID_* (4 + 4) y nada más.
    expect(sinComentarios(yml).match(/\bsecrets\b/g)).toHaveLength(8);
  });

  it('los secretos ANDROID_* solo están en comprobar-keystore y en el paso que firma', () => {
    const permitidos = ['comprobar-keystore', 'firmar'];
    for (const [nombre, texto] of Object.entries(jobs)) {
      const usos = texto.match(/secrets\.ANDROID_[A-Z_]+/g) ?? [];
      expect(usos).toHaveLength(permitidos.includes(nombre) ? 4 : 0);
    }
    const paso = jobs.firmar.slice(
      jobs.firmar.indexOf('- name: Firmar el APK'),
      jobs.firmar.indexOf('# En un PR no hay secretos'),
    );
    expect(paso.match(/secrets\.ANDROID_/g)).toHaveLength(4);
  });

  it('comprobar-keystore y firmar no instalan ni compilan nada', () => {
    for (const nombre of ['comprobar-keystore', 'firmar']) {
      expect(sinComentarios(jobs[nombre])).not.toMatch(
        /npm |npx |gradlew|setup-node|setup-java|expo /,
      );
    }
  });

  it('firmar comprueba el SHA-256 del artefacto sin firmar antes de firmar', () => {
    const j = jobs.firmar;
    expect(j.indexOf('sha256sum -c')).toBeGreaterThan(-1);
    expect(j.indexOf('sha256sum -c')).toBeLessThan(j.indexOf('Firmar el APK'));
    expect(j).toContain('needs.compilar.outputs.sha256');
    expect(jobs.compilar).toContain('sha256: ${{ steps.sha.outputs.sha256 }}');
  });

  it('probar y publicar comparan el APK con el SHA-256 que dio firmar, no con el del artefacto', () => {
    expect(jobs.firmar).toContain('sha256: \${{ steps.final.outputs.sha256 }}');
    for (const j of [jobs.probar, jobs.publicar]) {
      expect(j).toContain('needs.firmar.outputs.sha256');
    }
  });

  it('el APK sin firmar tiene un nombre inconfundible y dura un día', () => {
    expect(jobs.compilar).toMatch(/name: apk-SIN-FIRMAR-no-publicar/);
    expect(jobs.compilar).toMatch(/retention-days: 1\b/);
    expect(jobs.compilar).not.toMatch(/name: apk-release/);
  });

  it('en los PR el ensayo con keystore descartable pasa por el job firmar', () => {
    expect(jobs.firmar).toContain(
      'Ensayo de firma con un keystore descartable',
    );
    expect(jobs.firmar).toContain("github.event_name == 'pull_request'");
    expect(jobs.compilar).not.toContain('Ensayo de firma');
  });

  it('el pull_request incluye todos los scripts de firma', () => {
    for (const ruta of [
      '.github/workflows/release.yml',
      '.github/scripts/comprobar-keystore.sh',
      '.github/scripts/firmar-apk.sh',
      '.github/scripts/verificar-firma.sh',
      '.github/scripts/comprobar-version.sh',
      '.maestro-release/**',
    ]) {
      expect(yml).toContain(`- '${ruta}'`);
    }
    // Los scripts de compilar entran por el patrón *release*.
    expect(yml).toContain('.github/scripts/*release*');
  });

  it('no usa cachés ni actualiza nada con `latest`', () => {
    expect(yml).not.toMatch(/actions\/cache|cache: npm|restore-keys/);
    expect(yml).not.toMatch(/@latest|:latest/);
  });

  it('solo publica con una etiqueta y después de la firma y la prueba', () => {
    expect(jobs.publicar).toContain("github.ref_type == 'tag'");
  });
});
