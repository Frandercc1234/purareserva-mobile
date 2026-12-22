import type { ConfigContext, ExpoConfig } from 'expo/config';

function cargarConfig(variante?: string): ExpoConfig {
  const anterior = process.env.APP_VARIANT;
  if (variante === undefined) delete process.env.APP_VARIANT;
  else process.env.APP_VARIANT = variante;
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
  if (anterior === undefined) delete process.env.APP_VARIANT;
  else process.env.APP_VARIANT = anterior;
  return config;
}

const nombresDePlugins = (c: ExpoConfig) =>
  (c.plugins ?? []).map((p) => (Array.isArray(p) ? p[0] : p));

describe('app.config', () => {
  it('usa el esquema purareserva y el paquete com.frandercc.purareserva', () => {
    const c = cargarConfig();
    expect(c.scheme).toBe('purareserva');
    expect(c.android?.package).toBe('com.frandercc.purareserva');
    expect(c.ios?.bundleIdentifier).toBe('com.frandercc.purareserva');
  });

  it('en producción no permite tráfico HTTP sin cifrar', () => {
    expect(nombresDePlugins(cargarConfig('produccion'))).not.toContain(
      'expo-build-properties',
    );
    expect(nombresDePlugins(cargarConfig())).not.toContain(
      'expo-build-properties',
    );
  });

  it('en e2e permite tráfico HTTP sin cifrar', () => {
    const c = cargarConfig('e2e');
    const plugin = (c.plugins ?? []).find(
      (p) => Array.isArray(p) && p[0] === 'expo-build-properties',
    ) as [string, { android: { usesCleartextTraffic: boolean } }];
    expect(plugin[1].android.usesCleartextTraffic).toBe(true);
  });

  it('notificaciones solo locales: sin push remoto', () => {
    const plugin = (cargarConfig().plugins ?? []).find(
      (p) => Array.isArray(p) && p[0] === 'expo-notifications',
    ) as [string, { enableRemoteNotifications: boolean }];
    expect(plugin[1].enableRemoteNotifications).toBe(false);
  });
});
