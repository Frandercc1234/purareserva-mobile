// Sesión del dueño con el supabase-js real: solo se simula la red (`fetch`). Cada prueba
// carga los módulos de nuevo porque la sesión es un estado único de toda la app.
import type { AppStateStatus } from 'react-native';

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

// Cada prueba recarga los módulos: puede tardar en una máquina lenta.
jest.setTimeout(30_000);

const URL_SUPABASE = 'http://supabase.test';
const CLAVE = 'sb-supabase-auth-token';
const HORA = 3600;
const A = { id: 'usuario-a', email: 'a@example.com' };
const B = { id: 'usuario-b', email: 'b@example.com' };

type Red = (
  ruta: string,
  opciones: RequestInit,
) => Response | Promise<Response>;
const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'content-type': 'application/json' },
  });
const sinRed: Red = () => {
  throw new TypeError('Network request failed');
};
const sesionDe = (u: typeof A, segundos = HORA) => ({
  access_token: `acceso-${u.id}`,
  refresh_token: `renovacion-${u.id}`,
  token_type: 'bearer',
  expires_in: segundos,
  expires_at: Math.floor(Date.now() / 1000) + segundos,
  user: { ...u, aud: 'authenticated', app_metadata: {}, user_metadata: {} },
});
/** Red que acepta el login de A y B, y el cierre de sesión. */
const redNormal: Red = (ruta, opciones) => {
  if (ruta.includes('grant_type=password')) {
    const { email } = JSON.parse(String(opciones.body));
    return json(sesionDe(email === B.email ? B : A));
  }
  return new Response(null, { status: 204 });
};
const rechazaRenovacion: Red = () =>
  json({ error_code: 'refresh_token_not_found', msg: 'x' }, 400);

let quitar: (() => void) | undefined;
let cerrarCliente: (() => Promise<void>) | undefined;

async function cargar(red: Red, guardada?: object) {
  jest.resetModules();
  process.env.EXPO_PUBLIC_SUPABASE_URL = URL_SUPABASE;
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'anon-inventada';
  const estadoRed = { red };
  const fetchSimulado = jest.fn(async (url: unknown, opciones: RequestInit) =>
    estadoRed.red(String(url), opciones),
  );

  // El simulado exporta el almacenamiento directo, sin `default`.
  const almacen =
    require('@react-native-async-storage/async-storage') as typeof import('@react-native-async-storage/async-storage').default;
  await almacen.clear();
  if (guardada) await almacen.setItem(CLAVE, JSON.stringify(guardada));

  const { AppState } = require('react-native') as typeof import('react-native');
  const quitarAppState = jest.fn();
  let cambiarAppState: (estado: AppStateStatus) => void = () => undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((
    _: string,
    oyente: typeof cambiarAppState,
  ) => {
    cambiarAppState = oyente;
    return { remove: quitarAppState };
  }) as never);

  const sesion = require('@/lib/sesion') as typeof import('@/lib/sesion');
  const query = require('@/lib/query') as typeof import('@/lib/query');
  const { obtenerSupabase } =
    require('@/lib/supabase') as typeof import('@/lib/supabase');
  // Después de los require: al recargarse, el entorno de Expo vuelve a instalar su `fetch`.
  Object.defineProperty(globalThis, 'fetch', {
    value: fetchSimulado,
    configurable: true,
    writable: true,
  });
  const supabase = obtenerSupabase();
  const escuchar = jest.spyOn(supabase.auth, 'onAuthStateChange');
  const iniciar = jest.spyOn(supabase.auth, 'startAutoRefresh');
  const parar = jest.spyOn(supabase.auth, 'stopAutoRefresh');
  quitar = sesion.instalarSesion();
  cerrarCliente = async () => {
    await supabase.auth.dispose();
    query.queryClient.clear(); // corta sus temporizadores de 7 días
  };

  return {
    ...sesion,
    ...query,
    supabase,
    almacen,
    escuchar,
    iniciar,
    parar,
    quitarAppState,
    fetchSimulado,
    appState: (e: AppStateStatus) => cambiarAppState(e),
    cambiarRed: (nueva: Red) => {
      estadoRed.red = nueva;
    },
  };
}

type App = Awaited<ReturnType<typeof cargar>>;

async function hasta(condicion: () => boolean) {
  for (let i = 0; i < 200 && !condicion(); i++)
    await new Promise((r) => setTimeout(r, 10));
  expect(condicion()).toBe(true);
}

/** Datos de operador de un usuario, más uno público que nunca se tiene que borrar. */
function llenarCache({ queryClient }: App, userId: string) {
  queryClient.setQueryData(['tours'], []);
  queryClient.setQueryData(['negocio-propio', userId], { id: 'n' });
  queryClient.setQueryData(['agenda', userId, 'n'], []);
  queryClient.setQueryData(['reservas-operador', userId, 'n', 'todas'], []);
}
const claves = ({ queryClient }: App) =>
  queryClient
    .getQueryCache()
    .getAll()
    .map((q) => q.queryKey[0]);

let advertencias: jest.SpyInstance[];
beforeEach(() => {
  // supabase-js informa por consola las fallas de red simuladas.
  advertencias = (['warn', 'error'] as const).map((m) =>
    jest.spyOn(console, m).mockImplementation(() => undefined),
  );
});
afterEach(async () => {
  quitar?.();
  await cerrarCliente?.();
  quitar = cerrarCliente = undefined;
  advertencias.forEach((a) => a.mockRestore());
});

describe('iniciarSesion', () => {
  it('con credenciales válidas queda con sesión, sin guardar la contraseña', async () => {
    const app = await cargar(redNormal);
    await hasta(() => app.leerEstadoSesion().estado === 'sin-sesion');
    expect(app.leerEstadoSesion().avisoSesion).toBeNull();

    expect(await app.iniciarSesion(` ${A.email} `, 'clave-inventada')).toEqual({
      ok: true,
    });
    expect(app.leerEstadoSesion()).toEqual({
      estado: 'con-sesion',
      usuario: A,
      avisoSesion: null,
    });
    const guardado = await app.almacen.getItem(CLAVE);
    expect(guardado).toContain(A.id);
    expect(guardado).not.toContain('clave-inventada');
  });

  it('rechaza un email inválido o una contraseña vacía sin llamar a la red', async () => {
    const app = await cargar(redNormal);
    const error = { ok: false, error: 'CREDENCIALES' };
    expect(await app.iniciarSesion('no-es-email', 'x')).toEqual(error);
    expect(await app.iniciarSesion(A.email, '')).toEqual(error);
    expect(app.fetchSimulado).not.toHaveBeenCalled();
  });

  it.each<[string, Red]>([
    [
      'CREDENCIALES',
      () => json({ error_code: 'invalid_credentials', msg: 'x' }, 400),
    ],
    ['SIN_CONEXION', sinRed],
    [
      'DESCONOCIDO',
      () => json({ error_code: 'over_request_rate_limit', msg: 'x' }, 429),
    ],
    ['DESCONOCIDO', () => json({}, 503)],
  ])('devuelve %s según la respuesta', async (error, red) => {
    const app = await cargar(red);
    expect(await app.iniciarSesion(A.email, 'x')).toEqual({ ok: false, error });
    expect(app.leerEstadoSesion().usuario).toBeNull();
  });

  it('entrar con otro usuario borra de la caché lo del anterior', async () => {
    const app = await cargar(redNormal, sesionDe(A));
    await hasta(() => app.leerEstadoSesion().usuario?.id === A.id);
    llenarCache(app, A.id);
    app.queryClient.setQueryData(['agenda', B.id, 'n2'], []);

    await app.iniciarSesion(B.email, 'x');

    expect(app.leerEstadoSesion().usuario).toEqual(B);
    expect(
      app.queryClient
        .getQueryCache()
        .getAll()
        .map((q) => q.queryKey),
    ).toEqual([['tours'], ['agenda', B.id, 'n2']]);
  });
});

describe('cerrarSesion', () => {
  it('cierra solo este teléfono, borra la caché del operador y no avisa "expirada"', async () => {
    const app = await cargar(redNormal, sesionDe(A));
    await hasta(() => app.leerEstadoSesion().estado === 'con-sesion');
    llenarCache(app, A.id);

    await app.cerrarSesion();

    expect(app.leerEstadoSesion()).toEqual({
      estado: 'sin-sesion',
      usuario: null,
      avisoSesion: null,
    });
    expect(claves(app)).toEqual(['tours']);
    expect(await app.almacen.getItem(CLAVE)).toBeNull();
    const salida = app.fetchSimulado.mock.calls.find(([u]) =>
      String(u).includes('/logout'),
    );
    expect(String(salida?.[0])).toContain('scope=local');
  });

  it('funciona sin conexión', async () => {
    const app = await cargar(sinRed, sesionDe(A));
    await hasta(() => app.leerEstadoSesion().estado === 'con-sesion');
    llenarCache(app, A.id);

    await app.cerrarSesion();

    expect(app.leerEstadoSesion().estado).toBe('sin-sesion');
    expect(app.leerEstadoSesion().avisoSesion).toBeNull();
    expect(claves(app)).toEqual(['tours']);
    expect(await app.almacen.getItem(CLAVE)).toBeNull();
  });

  it('funciona sin conexión y con el token vencido, sin esperar los reintentos', async () => {
    const app = await cargar(sinRed, sesionDe(A, -HORA));
    await hasta(() => app.leerEstadoSesion().estado === 'con-sesion');

    const inicio = Date.now();
    const cierre = app.cerrarSesion();
    expect(app.leerEstadoSesion().estado).toBe('sin-sesion'); // enseguida
    await cierre;

    expect(Date.now() - inicio).toBeLessThan(app.ESPERA_CIERRE_MS + 1500);
    expect(await app.almacen.getItem(CLAVE)).toBeNull();
  });

  it('borra la sesión guardada aunque signOut rechace', async () => {
    const app = await cargar(redNormal, sesionDe(A));
    await hasta(() => app.leerEstadoSesion().estado === 'con-sesion');
    jest.spyOn(app.supabase.auth, 'signOut').mockRejectedValue(new Error('x'));

    await expect(app.cerrarSesion()).resolves.toBeUndefined();
    expect(await app.almacen.getItem(CLAVE)).toBeNull();
  });

  it('una consulta en vuelo que termina después no vuelve a la caché', async () => {
    const app = await cargar(redNormal, sesionDe(A));
    await hasta(() => app.leerEstadoSesion().estado === 'con-sesion');
    let responder: (filas: string[]) => void = () => undefined;
    const enVuelo = new Promise<string[]>((r) => (responder = r));
    const queryKey = ['reservas-operador', A.id, 'n', 'todas'];
    const consulta = app.consultarComoDueno(A.id, () => enVuelo);
    const pedido = app.queryClient
      .fetchQuery({ queryKey, queryFn: () => consulta })
      .catch(() => undefined);
    await new Promise((r) => setTimeout(r, 20));

    await app.cerrarSesion();
    responder(['cliente']);

    // Dos barreras: la consulta descarta la respuesta y la caché ya no tiene la entrada.
    await expect(consulta).rejects.toThrow('SESION_CAMBIADA');
    await pedido;
    expect(app.queryClient.getQueryCache().find({ queryKey })).toBeUndefined();
  });

  it('pr.query se reescribe sin nada del operador', async () => {
    const app = await cargar(redNormal, sesionDe(A));
    await hasta(() => app.leerEstadoSesion().estado === 'con-sesion');
    const { persistQueryClientSubscribe } =
      require('@tanstack/react-query-persist-client') as typeof import('@tanstack/react-query-persist-client');
    const dejar = persistQueryClientSubscribe({
      queryClient: app.queryClient,
      persister: app.persister,
      dehydrateOptions: app.opcionesDeshidratar,
    });
    llenarCache(app, A.id);
    const leer = async () => (await app.almacen.getItem(app.CLAVE_QUERY)) ?? '';
    await new Promise((r) => setTimeout(r, 1200)); // el persister escribe cada 1 s
    expect(await leer()).toContain('agenda');
    expect(await leer()).not.toContain('reservas-operador');

    await app.cerrarSesion();
    await new Promise((r) => setTimeout(r, 1200));
    dejar();

    expect(await leer()).toContain('tours');
    expect(await leer()).not.toMatch(/agenda|negocio-propio|usuario-a/);
  });
});

describe('sesión guardada y vencimiento', () => {
  it('sin conexión y con el token vencido, sigue con sesión (agenda guardada)', async () => {
    const app = await cargar(sinRed, sesionDe(A, -HORA));
    await hasta(() => app.leerEstadoSesion().estado === 'con-sesion');
    expect(app.leerEstadoSesion().usuario).toEqual(A);
    // Tras 30 s de reintentos, supabase-js avisa INITIAL_SESSION sin sesión: no es un cierre.
    app.escuchar.mock.calls[0][0]('INITIAL_SESSION', null);
    expect(app.leerEstadoSesion().usuario).toEqual(A);
  });

  it('si el servidor rechaza la renovación, vuelve al login con aviso y sin caché', async () => {
    const app = await cargar(redNormal, sesionDe(A));
    await hasta(() => app.leerEstadoSesion().estado === 'con-sesion');
    llenarCache(app, A.id);
    // El token venció mientras la app estaba en segundo plano.
    await app.almacen.setItem(CLAVE, JSON.stringify(sesionDe(A, -HORA)));
    app.cambiarRed(rechazaRenovacion);
    app.appState('active');

    await hasta(() => app.leerEstadoSesion().estado === 'sin-sesion');
    expect(app.leerEstadoSesion()).toEqual({
      estado: 'sin-sesion',
      usuario: null,
      avisoSesion: 'expirada',
    });
    expect(claves(app)).toEqual(['tours']);

    app.cambiarRed(redNormal);
    await app.iniciarSesion(A.email, 'x');
    expect(app.leerEstadoSesion().avisoSesion).toBeNull();
  });

  it('si ya estaba vencida al abrir la app, también avisa', async () => {
    const app = await cargar(rechazaRenovacion, sesionDe(A, -HORA));
    await hasta(() => app.leerEstadoSesion().estado === 'sin-sesion');
    expect(app.leerEstadoSesion().avisoSesion).toBe('expirada');
  });

  it('borra lo ajeno que traiga la caché restaurada, y nada mientras carga', async () => {
    const app = await cargar(redNormal);
    llenarCache(app, A.id);
    app.borrarDatosAjenos();
    expect(claves(app)).toContain('agenda');

    await hasta(() => app.leerEstadoSesion().estado === 'sin-sesion');
    llenarCache(app, A.id); // la caché guardada terminó de restaurarse después
    app.borrarDatosAjenos();
    expect(claves(app)).toEqual(['tours']);
  });
});

describe('consultarComoDueno', () => {
  it('no consulta como anon si no hay sesión o es de otro usuario', async () => {
    const app = await cargar(redNormal, sesionDe(A));
    await hasta(() => app.leerEstadoSesion().estado === 'con-sesion');
    const consulta = jest.fn(async () => 'datos');

    await expect(app.consultarComoDueno(B.id, consulta)).rejects.toThrow();
    expect(consulta).not.toHaveBeenCalled();
    expect(await app.consultarComoDueno(A.id, consulta)).toBe('datos');

    await app.almacen.removeItem(CLAVE);
    await expect(app.consultarComoDueno(A.id, consulta)).rejects.toThrow();
    expect(consulta).toHaveBeenCalledTimes(1);
  });
});

describe('AppState', () => {
  it('renueva solo con la app activa y quita el oyente al desinstalar', async () => {
    const app = await cargar(redNormal);
    await hasta(() => app.leerEstadoSesion().estado === 'sin-sesion');
    app.iniciar.mockClear();
    app.parar.mockClear();

    app.appState('background');
    expect(app.parar).toHaveBeenCalledTimes(1);
    expect(app.iniciar).not.toHaveBeenCalled();
    app.appState('active');
    expect(app.iniciar).toHaveBeenCalledTimes(1);
    expect(app.parar).toHaveBeenCalledTimes(1);

    quitar?.();
    quitar = undefined;
    expect(app.quitarAppState).toHaveBeenCalledTimes(1);
    await app.iniciarSesion(A.email, 'x');
  });
});
