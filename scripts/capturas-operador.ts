/// <reference types="node" />
// Capturas del modo operador (paso 14) y del aviso nuevo de Reservar, a partir de la versión
// web de Expo.
//
//   npm run capturas:operador
//
// Cada pantalla se saca dos veces: al 100 % y con "texto grande" (sufijo `-texto-grande`).
// Salen en design/capturas/app/operador/.
//
// Seguridad: NUNCA se llama a producción ni a ningún Supabase real.
//   - La web se exporta con URL y claves de MENTIRA (127.0.0.1:54399, sin servicio detrás) que
//     pisan al .env, así que aunque fallara la intercepción no hay a dónde conectarse.
//   - Playwright intercepta Supabase Auth (/auth/v1/*) y REST (/rest/v1/*) de esa URL falsa y
//     responde con datos INVENTADOS (el negocio, los clientes y las reservas no existen).
//   - Cualquier otra salida a la red (otro host, /api/...) se corta y el script falla.
//
// Limitaciones de las capturas del navegador (son aproximadas, igual que las del asistente):
//   - La web no tiene zona segura de iPhone ni el tamaño de texto del sistema (fontScale es 1).
//     Con "texto grande" el script escala a 1,6 las fuentes de la página (como "Tamaños más
//     grandes" de iOS); `maxFontSizeMultiplier` de la app no se aplica en esta aproximación.
//   - En la web la barra de pestañas tiene alto fijo: con texto grande "Mis reservas" queda
//     cortada en la captura; en la app real la barra crece con el texto.
//   - La captura de "sesión vencida" fuerza un rechazo del token de renovación (400) sobre una
//     sesión guardada ya vencida.

import {
  chromium,
  type Browser,
  type BrowserContext,
  type Page,
} from 'playwright';
import { spawnSync } from 'node:child_process';
import {
  createReadStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  statSync,
} from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';

const RAIZ = resolve(__dirname, '..');
const SALIDA = join(RAIZ, 'design', 'capturas', 'app', 'operador');
const ESCALA_TEXTO = 1.6;
const ESCALA_PESTANAS = 1.2; // maxFontSizeMultiplier de las pestañas

// Backend de mentira: nada escucha ahí.
const SUPABASE_FALSO = 'http://127.0.0.1:54399';
const ANON_FALSA = 'anon-key-inventada-solo-para-capturas';
const SITIO_FALSO = 'http://127.0.0.1:54398';
const CLAVE_SESION = 'sb-127-auth-token'; // claveSesion(SUPABASE_FALSO) en src/lib/supabase.ts

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  'access-control-allow-headers': '*',
  'access-control-expose-headers': '*',
};

const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
  '.map': 'application/json',
};

// ---------- Datos inventados ----------
const USUARIO = {
  id: '11111111-2222-4333-8444-555555555555',
  email: 'dueno@ejemplo.test',
};
const NEGOCIO = {
  id: 'aaaaaaaa-0000-4000-8000-000000000001',
  slug: 'aventuras-rincon',
  nombre: 'Aventuras Rincón',
};
const SALIDA_RESERVAR = '3f2b8c1e-9a4d-4e6b-8f10-2c7d5a9b1e44';

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwtFalso = (exp: number) =>
  `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USUARIO.id, exp, role: 'authenticated' })}.firma-inventada`;

function sesion(expiraEnSeg: number) {
  const expires_at = Math.floor(Date.now() / 1000) + expiraEnSeg;
  return {
    access_token: jwtFalso(expires_at),
    token_type: 'bearer',
    expires_in: expiraEnSeg,
    expires_at,
    refresh_token: 'refresh-inventado',
    user: {
      id: USUARIO.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: USUARIO.email,
      app_metadata: {},
      user_metadata: {},
      created_at: '2026-01-01T00:00:00Z',
    },
  };
}

/** Instante UTC de `hora:min` de Costa Rica (UTC-6) a `dias` días de hoy. */
function salidaCR(dias: number, hora: number, min = 0): Date {
  const ahora = new Date();
  const cr = new Date(ahora.getTime() - 6 * 3600_000);
  return new Date(
    Date.UTC(
      cr.getUTCFullYear(),
      cr.getUTCMonth(),
      cr.getUTCDate() + dias,
      hora + 6,
      min,
    ),
  );
}

const TOURS_AGENDA = [
  { h: 8, m: 0, tour: 'Canopy en el Rincón', cupo: 12 },
  { h: 9, m: 0, tour: 'Aguas termales y barro', cupo: 20 },
  { h: 10, m: 30, tour: 'Canopy en el Rincón', cupo: 12 },
  { h: 13, m: 0, tour: 'Canopy en el Rincón', cupo: 12 },
  { h: 14, m: 0, tour: 'Aguas termales y barro', cupo: 20 },
];
const OCUPADOS = [
  7, 11, 2, 12, 6, 12, 4, 9, 0, 15, 3, 8, 12, 5, 20, 10, 13, 6, 12, 9,
];

function agendaFalsa() {
  const filas = [];
  let n = 0;
  for (let d = 0; d < 7; d++) {
    for (const s of TOURS_AGENDA) {
      const inicia = salidaCR(d, s.h, s.m);
      if (inicia.getTime() <= Date.now()) continue;
      filas.push({
        id: `bbbbbbbb-0000-4000-8000-${String(++n).padStart(12, '0')}`,
        tour_nombre: s.tour,
        inicia_en: inicia.toISOString(),
        cupo: s.cupo,
        ocupados: Math.min(s.cupo, OCUPADOS[n % OCUPADOS.length]),
      });
    }
  }
  return filas;
}

const RESERVAS_FALSAS = [
  ['Laura Jiménez', 2, 'confirmada', 3900, 1, 8, 0, 'Canopy en el Rincón'],
  ['Marco Soto', 1, 'pendiente_pago', 1950, 1, 9, 0, 'Aguas termales y barro'],
  ['Ana Vargas', 4, 'confirmada', 7800, 2, 10, 30, 'Canopy en el Rincón'],
  ['Pedro Rojas', 3, 'cancelada', 5850, 3, 13, 0, 'Canopy en el Rincón'],
  ['Sofía Mora', 2, 'reembolsada', 3900, 3, 14, 0, 'Aguas termales y barro'],
  ['Diego Castro', 2, 'expirada', 3900, 4, 8, 0, 'Canopy en el Rincón'],
  ['Elena Núñez', 5, 'confirmada', 9750, 5, 9, 0, 'Aguas termales y barro'],
].map(([nombre, personas, estado, deposito_cents, d, h, m, tour], i) => ({
  id: `cccccccc-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
  nombre,
  personas,
  estado,
  deposito_cents,
  salidas: {
    inicia_en: salidaCR(d as number, h as number, m as number).toISOString(),
    tours: { nombre_es: tour },
  },
}));

// ---------- Servidor de la web exportada ----------
function exportarWeb(destino: string) {
  console.log('Exportando la versión web de Expo (con backend de mentira)…');
  const r = spawnSync(
    'npx',
    ['expo', 'export', '-p', 'web', '--output-dir', destino],
    {
      cwd: RAIZ,
      stdio: 'inherit',
      shell: true,
      env: {
        ...process.env,
        EXPO_PUBLIC_SUPABASE_URL: SUPABASE_FALSO,
        EXPO_PUBLIC_SUPABASE_ANON_KEY: ANON_FALSA,
        EXPO_PUBLIC_SITIO_URL: SITIO_FALSO,
      },
    },
  );
  if (r.status !== 0) throw new Error('`expo export -p web` falló.');
}

function servir(carpeta: string): Promise<{ server: Server; puerto: number }> {
  const server = createServer((req, res) => {
    const ruta = decodeURIComponent((req.url ?? '/').split('?')[0]);
    let archivo = normalize(join(carpeta, ruta));
    if (!archivo.startsWith(carpeta)) {
      res.writeHead(403).end();
      return;
    }
    if (!existsSync(archivo) || statSync(archivo).isDirectory()) {
      archivo = join(carpeta, 'index.html');
    }
    res.writeHead(200, {
      'content-type': TIPOS[extname(archivo)] ?? 'application/octet-stream',
    });
    createReadStream(archivo).pipe(res);
  });
  return new Promise((ok, fallo) => {
    server.once('error', fallo);
    server.listen(0, '127.0.0.1', () => {
      const dir = server.address();
      if (typeof dir === 'object' && dir) ok({ server, puerto: dir.port });
      else fallo(new Error('No se pudo obtener el puerto.'));
    });
  });
}

async function abrirNavegador() {
  const intentos: Array<Parameters<typeof chromium.launch>[0]> = [
    {},
    { channel: 'chrome' },
    { channel: 'msedge' },
  ];
  let ultimo: unknown;
  for (const opciones of intentos) {
    try {
      return await chromium.launch(opciones);
    } catch (e) {
      ultimo = e;
    }
  }
  throw ultimo;
}

// ---------- Escenarios ----------
type Escenario = {
  /** El negocio del usuario (null: cuenta sin negocio). */
  negocio: typeof NEGOCIO | null;
  /** El servidor rechaza renovar el token (sesión vencida). */
  rechazarRenovacion: boolean;
};

/** Intercepta todo lo que sale de la página. Cuenta (y luego falla) lo que no se simula. */
async function simularRed(
  contexto: BrowserContext,
  base: string,
  esc: Escenario,
  cortadas: string[],
) {
  const json = (cuerpo: unknown, status = 200) => ({
    status,
    headers: CORS,
    contentType: 'application/json',
    body: JSON.stringify(cuerpo),
  });
  const origenBase = new URL(base).origin;

  // Lo que no es la web ni el Supabase falso se corta (la ruta registrada al final gana).
  await contexto.route(
    (url) => url.origin !== origenBase && url.origin !== SUPABASE_FALSO,
    (ruta) => {
      cortadas.push(ruta.request().url());
      return ruta.abort();
    },
  );

  await contexto.route(`${SUPABASE_FALSO}/**`, async (ruta) => {
    const pedido = ruta.request();
    const url = new URL(pedido.url());
    if (pedido.method() === 'OPTIONS')
      return ruta.fulfill({ status: 204, headers: CORS });
    const p = url.pathname;

    if (p === '/auth/v1/token') {
      const tipo = url.searchParams.get('grant_type');
      if (tipo === 'password') return ruta.fulfill(json(sesion(3600)));
      if (tipo === 'refresh_token') {
        if (esc.rechazarRenovacion)
          return ruta.fulfill(
            json(
              {
                code: 'refresh_token_not_found',
                error_code: 'refresh_token_not_found',
                msg: 'Invalid Refresh Token: Refresh Token Not Found',
              },
              400,
            ),
          );
        return ruta.fulfill(json(sesion(3600)));
      }
    }
    if (p === '/auth/v1/user') return ruta.fulfill(json(sesion(3600).user));
    if (p === '/auth/v1/logout')
      return ruta.fulfill({ status: 204, headers: CORS });

    const unico = (pedido.headers()['accept'] ?? '').includes('pgrst.object');
    const filas = (datos: unknown[]) =>
      ruta.fulfill(
        unico
          ? datos.length === 1
            ? json(datos[0])
            : json({ message: 'sin filas' }, 406)
          : json(datos),
      );

    if (p === '/rest/v1/negocios') {
      if (url.searchParams.has('owner_id'))
        return filas(esc.negocio ? [esc.negocio] : []);
      // Pantalla de reservar (negocio público de la salida).
      return filas([
        { slug: NEGOCIO.slug, nombre: NEGOCIO.nombre, deposito_pct: 30 },
      ]);
    }
    if (p === '/rest/v1/salidas_ocupacion') {
      if (url.searchParams.has('negocio_id')) return filas(agendaFalsa());
      return filas([
        {
          id: SALIDA_RESERVAR,
          tour_id: 'dddddddd-0000-4000-8000-000000000001',
          negocio_id: NEGOCIO.id,
          inicia_en: salidaCR(2, 8).toISOString(),
          cupo: 12,
          ocupados: 5,
          estado: 'programada',
        },
      ]);
    }
    if (p === '/rest/v1/tours')
      return filas([
        {
          slug: 'canopy-rincon',
          nombre_es: 'Canopy en el Rincón',
          nombre_en: 'Rincón Canopy',
          precio_cents: 6500,
        },
      ]);
    if (p === '/rest/v1/reservas') {
      const estado = url.searchParams.get('estado')?.replace('eq.', '');
      return filas(
        RESERVAS_FALSAS.filter((r) => !estado || r.estado === estado),
      );
    }
    cortadas.push(pedido.url());
    return ruta.abort();
  });

  // Ni una sola llamada a la API de la web (reservas, asistente).
  await contexto.route(`${origenBase}/api/**`, (ruta) => {
    cortadas.push(ruta.request().url());
    return ruta.abort();
  });
}

function textoGrande(contexto: BrowserContext) {
  // Como texto (no como función): esbuild le agrega ayudas que no existen en el navegador.
  return contexto.addInitScript(`(() => {
    const escala = ${ESCALA_TEXTO};
    const escalaTabs = ${ESCALA_PESTANAS};
    const aplicar = () => {
      for (const el of document.querySelectorAll('div, span, input, textarea')) {
        if (el.hasAttribute('data-escala')) continue;
        const estilo = getComputedStyle(el);
        const px = parseFloat(estilo.fontSize);
        if (!px) continue;
        el.setAttribute('data-escala', '1');
        const padre = el.parentElement;
        if (padre && padre.hasAttribute('data-escala') && padre.style.fontSize &&
            px === parseFloat(getComputedStyle(padre).fontSize)) continue;
        const factor = el.closest('[role="tablist"]') ? escalaTabs : escala;
        el.style.fontSize = px * factor + 'px';
        const alto = parseFloat(estilo.lineHeight);
        if (alto) el.style.lineHeight = alto * factor + 'px';
      }
    };
    new MutationObserver(aplicar).observe(document, { childList: true, subtree: true });
    window.addEventListener('load', aplicar);
  })();`);
}

async function main() {
  const temporal = mkdtempSync(join(tmpdir(), 'purareserva-operador-'));
  let server: Server | undefined;
  let browser: Browser | undefined;
  try {
    exportarWeb(temporal);
    const servido = await servir(temporal);
    server = servido.server;
    const base = `http://127.0.0.1:${servido.puerto}`;
    console.log(`Sirviendo la versión web en ${base}`);

    mkdirSync(SALIDA, { recursive: true });
    browser = await abrirNavegador();
    const errores: string[] = [];
    const cortadas: string[] = [];

    for (const grande of [false, true]) {
      const sufijo = grande ? '-texto-grande' : '';

      /** Un contexto nuevo (almacenamiento vacío) por escenario. */
      const abrir = async (esc: Escenario) => {
        const contexto = await browser!.newContext({
          viewport: { width: 375, height: 812 },
          deviceScaleFactor: 2,
          hasTouch: true,
          locale: 'es-CR',
        });
        await simularRed(contexto, base, esc, cortadas);
        if (grande) await textoGrande(contexto);
        const page = await contexto.newPage();
        page.on('pageerror', (e) => errores.push(e.message));
        return { contexto, page };
      };
      const foto = async (page: Page, nombre: string, completa = false) => {
        await page.waitForTimeout(500);
        await page.screenshot({
          path: join(SALIDA, `${nombre}${sufijo}.png`),
          fullPage: completa,
        });
        console.log(`  ${nombre}${sufijo}.png`);
      };
      /** Guarda una sesión (vigente o vencida) antes de abrir la app. */
      const conSesionGuardada = async (page: Page, vigente: boolean) => {
        await page.goto(`${base}/`, { waitUntil: 'domcontentloaded' });
        const s = sesion(vigente ? 3600 : -3600);
        await page.evaluate(
          ([clave, valor]) => localStorage.setItem(clave, valor),
          [CLAVE_SESION, JSON.stringify(s)],
        );
      };

      // 1. Login sin aviso.
      let { contexto, page } = await abrir({
        negocio: NEGOCIO,
        rechazarRenovacion: false,
      });
      await page.goto(`${base}/operador`, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: /Entrá a tu panel/i }).waitFor();
      await foto(page, '01-login');
      await contexto.close();

      // 2. Login con el aviso de sesión vencida.
      ({ contexto, page } = await abrir({
        negocio: NEGOCIO,
        rechazarRenovacion: true,
      }));
      await conSesionGuardada(page, false);
      await page.goto(`${base}/operador`, { waitUntil: 'networkidle' });
      await page.getByText('Tu sesión venció. Entrá de nuevo.').waitFor();
      await foto(page, '02-login-sesion-vencida');
      await contexto.close();

      // 3. Agenda: se entra por el formulario de verdad (con datos inventados).
      ({ contexto, page } = await abrir({
        negocio: NEGOCIO,
        rechazarRenovacion: false,
      }));
      await page.goto(`${base}/operador`, { waitUntil: 'networkidle' });
      await page.getByLabel('Correo electrónico').fill(USUARIO.email);
      await page
        .getByLabel('Contraseña', { exact: true })
        .fill('clave-inventada');
      await page.getByRole('button', { name: 'Entrar' }).click();
      await page.getByRole('heading', { name: 'Aventuras Rincón' }).waitFor();
      await page
        .getByText(/de \d+ ocupados/)
        .first()
        .waitFor();
      await foto(page, '03-agenda');

      // 4. Reservas del operador (misma sesión): todas y con un filtro.
      await page.getByRole('button', { name: 'Ver reservas' }).click();
      await page
        .getByRole('heading', { name: /Reservas del negocio/i })
        .waitFor();
      await page.getByText('Laura Jiménez').waitFor();
      await foto(page, '04-reservas');
      await page.getByRole('radio', { name: 'Confirmadas' }).click();
      await page.getByText('Marco Soto').waitFor({ state: 'detached' });
      await foto(page, '04b-reservas-filtro-confirmadas');
      await contexto.close();

      // 5. Cuenta sin negocio.
      ({ contexto, page } = await abrir({
        negocio: null,
        rechazarRenovacion: false,
      }));
      await conSesionGuardada(page, true);
      await page.goto(`${base}/operador`, { waitUntil: 'networkidle' });
      await page.getByText(/todavía no tiene un negocio/).waitFor();
      await foto(page, '05-sin-negocio');
      await contexto.close();

      // 6. Reservar con el aviso nuevo (demo pública). Solo se mira: no se envía nada.
      ({ contexto, page } = await abrir({
        negocio: NEGOCIO,
        rechazarRenovacion: false,
      }));
      await page.goto(`${base}/reservar/${SALIDA_RESERVAR}?personas=2`, {
        waitUntil: 'networkidle',
      });
      await page.getByRole('heading', { name: 'Tus datos' }).waitFor();
      await page.getByTestId('aviso-prueba').scrollIntoViewIfNeeded();
      await foto(page, '06-reservar-aviso');
      await contexto.close();
    }

    if (cortadas.length > 0)
      throw new Error(
        `Se cortaron ${cortadas.length} llamadas no simuladas:\n  ${[...new Set(cortadas)].join('\n  ')}`,
      );
    if (errores.length) {
      console.warn(`Errores de página (${errores.length}):`);
      for (const e of errores.slice(0, 5)) console.warn(`  ${e}`);
    }
  } finally {
    await browser?.close();
    server?.close();
    rmSync(temporal, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
