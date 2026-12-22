/// <reference types="node" />
// Capturas de la app (pasos 8 a 10) a partir de su versión web de Expo.
//
//   1. `npx expo export -p web` a una carpeta temporal (usa el .env: claves públicas).
//   2. Sirve esa carpeta en un puerto libre (nunca 8081 ni 8099), solo en 127.0.0.1.
//   3. Con Playwright saca 375 x 812 a factor 2 en design/capturas/app/ y apaga el servidor.
//
// Solo detiene lo que inicia: el servidor estático de este script. No toca `expo start`.
// La versión web no tiene zona segura de iPhone ni el texto grande del sistema: ver
// design/capturas/app/DIFERENCIAS.md.
import { chromium, type Browser, type Page } from 'playwright';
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
const SALIDA = join(RAIZ, 'design', 'capturas', 'app');
const ANCHO = 375;
const ALTO = 812;

// Mis reservas (paso 10): tokens INVENTADOS (43 caracteres con el formato real) y reservas
// de mentira. Solo la consulta de estas reservas se responde con datos falsos; cualquier otra
// llamada a /api/movil se corta y el script falla.
const TOKENS_CAPTURA = [
  'capturaInventadaNoEsUnTokenReal_A'.padEnd(43, 'A'),
  'capturaInventadaNoEsUnTokenReal_B'.padEnd(43, 'B'),
];
const RESERVAS_FALSAS = [
  {
    token: TOKENS_CAPTURA[0],
    estado: 'confirmada',
    nombre: 'Laura Jiménez',
    personas: 2,
    idioma: 'es',
    total_cents: 13000,
    deposito_cents: 3900,
    expira_en: '2026-12-21T16:00:00Z',
    // Miércoles 23 de diciembre de 2026, 8:00 en Costa Rica.
    inicia_en: '2026-12-23T14:00:00Z',
    tour: {
      slug: 'canopy-rincon',
      nombre_es: 'Canopy en el Rincón',
      nombre_en: 'Rincón Canopy',
      punto_encuentro: 'Entrada principal del parque',
      punto_encuentro_en: 'Main park entrance',
      imagen_url: null,
    },
    negocio: {
      slug: 'aventuras-rincon',
      nombre: 'Aventuras Rincón',
      whatsapp: null,
      email_contacto: 'contacto@ejemplo.test',
      horas_cancelacion: 24,
    },
    puede_cancelar: true,
    reembolso_si_cancela: true,
  },
  {
    token: TOKENS_CAPTURA[1],
    estado: 'pendiente_pago',
    nombre: 'Laura Jiménez',
    personas: 3,
    idioma: 'es',
    total_cents: 25500,
    deposito_cents: 6375,
    expira_en: '2026-12-21T16:00:00Z',
    // Jueves 24 de diciembre de 2026, 16:30 en Costa Rica.
    inicia_en: '2026-12-24T22:30:00Z',
    tour: {
      slug: 'catamaran-atardecer',
      nombre_es: 'Catamarán al atardecer',
      nombre_en: 'Sunset catamaran',
      punto_encuentro: 'Playa Tamarindo, frente al puesto de salvavidas',
      punto_encuentro_en: 'Tamarindo Beach, in front of the lifeguard tower',
      imagen_url: null,
    },
    negocio: {
      slug: 'mar-y-sol',
      nombre: 'Mar y Sol Tamarindo',
      whatsapp: null,
      email_contacto: 'contacto@ejemplo.test',
      horas_cancelacion: 24,
    },
    puede_cancelar: false,
    reembolso_si_cancela: false,
  },
];
const CORS_SIMULADO = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type',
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

function exportarWeb(destino: string) {
  console.log('Exportando la versión web de Expo…');
  const r = spawnSync(
    'npx',
    ['expo', 'export', '-p', 'web', '--output-dir', destino],
    { cwd: RAIZ, stdio: 'inherit', shell: true },
  );
  if (r.status !== 0) throw new Error('`expo export -p web` falló.');
}

/** Servidor estático con salida a index.html (la app web es de una sola página). */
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
    // Puerto 0: el sistema elige uno libre (no choca con `expo start` en 8081 u 8099).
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

/** Espera a que terminen de cargar las imágenes (fotos del sitio de producción). */
async function esperarImagenes(page: Page) {
  await page
    .waitForFunction(
      () =>
        Array.from(document.images).every(
          (i) => i.complete && i.naturalWidth > 0,
        ),
      undefined,
      { timeout: 15_000 },
    )
    .catch(() => undefined);
  await page.waitForTimeout(400);
}

/** Vuelve al comienzo todos los scrolls de la página (el clic en un botón puede haberlos movido). */
async function arriba(page: Page) {
  await page.evaluate(() => {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('*'))) {
      if (el.scrollTop > 0) el.scrollTop = 0;
    }
  });
  await page.waitForTimeout(200);
}

async function main() {
  const temporal = mkdtempSync(join(tmpdir(), 'purareserva-web-'));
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
    const contexto = await browser.newContext({
      viewport: { width: ANCHO, height: ALTO },
      deviceScaleFactor: 2,
      hasTouch: true,
      locale: 'es-CR',
    });
    // Seguridad: ninguna captura puede crear, consultar ni cancelar reservas reales. Ninguna
    // llamada a /api/movil sale a la red: solo mientras `simularMisReservas` está activo se
    // responde con datos falsos la consulta de los tokens inventados; todo lo demás se corta
    // y, si hubo alguna llamada cortada, el script falla.
    let llamadasApi = 0;
    let llamadasSimuladas = 0;
    let simularMisReservas = false;
    await contexto.route('**/api/movil/**', (ruta) => {
      const pedido = ruta.request();
      const esConsultar =
        new URL(pedido.url()).pathname === '/api/movil/reservas/consultar';
      if (simularMisReservas && esConsultar) {
        if (pedido.method() === 'OPTIONS') {
          return ruta.fulfill({ status: 204, headers: CORS_SIMULADO });
        }
        let pedidos: unknown;
        try {
          pedidos = (pedido.postDataJSON() as { tokens?: unknown })?.tokens;
        } catch {
          pedidos = undefined;
        }
        if (
          pedido.method() === 'POST' &&
          Array.isArray(pedidos) &&
          pedidos.length > 0 &&
          pedidos.every((t) => TOKENS_CAPTURA.includes(t as string))
        ) {
          llamadasSimuladas++;
          return ruta.fulfill({
            status: 200,
            headers: CORS_SIMULADO,
            contentType: 'application/json',
            body: JSON.stringify({
              reservas: RESERVAS_FALSAS.filter((r) =>
                pedidos.includes(r.token),
              ),
            }),
          });
        }
      }
      llamadasApi++;
      return ruta.abort();
    });
    const page = await contexto.newPage();
    const errores: string[] = [];
    page.on('pageerror', (e) => errores.push(e.message));

    const foto = async (nombre: string) => {
      await page.screenshot({ path: join(SALIDA, `${nombre}.png`) });
      console.log(`  ${nombre}.png`);
    };

    // 01 Explorar
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.getByText('Canopy en el Rincón').first().waitFor();
    await esperarImagenes(page);
    await foto('01-explorar');

    // 02 Hoja de filtros: cerrada la hoja, con un campo desplegado y con filtros aplicados.
    await page.getByRole('button', { name: 'Filtros', exact: true }).click();
    await page.getByRole('button', { name: /^Negocio,/ }).waitFor();
    // La hoja entra con una animación de deslizamiento: se espera a que termine.
    await page.waitForTimeout(800);
    await foto('02-explorar-filtros');
    await page.getByRole('button', { name: /^Precio máximo,/ }).click();
    await page.getByRole('radio', { name: 'Hasta US$75' }).waitFor();
    await foto('02b-explorar-filtros-precio');
    await page.getByRole('radio', { name: 'Hasta US$75' }).click();
    await page.getByRole('button', { name: /^Duración,/ }).click();
    await page.getByRole('radio', { name: 'De 2 a 4 h' }).click();
    await page.getByRole('button', { name: 'Aplicar filtros' }).click();
    await page.getByRole('button', { name: 'Filtros (2)' }).waitFor();
    await esperarImagenes(page);
    await foto('02c-explorar-filtrado');

    // 03 Tour: Canopy en el Rincón, con una salida elegida y 2 personas.
    await page.goto(`${base}/tour/aventuras-rincon/canopy-rincon`, {
      waitUntil: 'networkidle',
    });
    await page.getByRole('heading', { name: 'Canopy en el Rincón' }).waitFor();
    await esperarImagenes(page);
    const salida = page
      .getByRole('radio')
      .filter({ hasText: /cupos? libres?/ });
    if (await salida.count()) {
      await salida.first().click();
      await page.getByRole('button', { name: 'Sumar una persona' }).click();
    }
    await arriba(page);
    await foto('03-tour');
    // Las salidas con una elegida y el selector de personas (scroll de la pantalla).
    await page.getByText('Elegí una salida').scrollIntoViewIfNeeded();
    await foto('03b-tour-salidas');
    await page
      .getByText(/^Máximo/)
      .scrollIntoViewIfNeeded()
      .catch(() => undefined);
    await foto('03c-tour-personas');

    // 05 Reservar: se llega desde el tour con la salida elegida y 2 personas.
    // Solo se envía el formulario VACÍO: la validación es local y no llama a la API.
    await page.getByRole('button', { name: 'Reservar', exact: true }).click();
    await page.getByRole('heading', { name: 'Tus datos' }).waitFor();
    await page.waitForTimeout(400);
    await foto('05-reservar');
    await page.getByRole('button', { name: /^Pagar depósito/ }).click();
    await page.getByText('Ingresá tu nombre (mínimo 2 letras)').waitFor();
    await page.waitForTimeout(400);
    await foto('05b-reservar-errores');
    // Formulario lleno, SIN enviar.
    await page.getByLabel('Nombre completo').fill('Laura Jiménez');
    await page.getByLabel('Correo electrónico').fill('laura@example.com');
    await page
      .getByLabel('Teléfono (con código de país)')
      .fill('+1 555 123 4567');
    await page.getByTestId('aviso-prueba').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await foto('05c-reservar-lleno');
    if (llamadasApi > 0) {
      throw new Error(
        `Las capturas intentaron ${llamadasApi} llamada(s) a /api/movil.`,
      );
    }

    // 06 Mis reservas con dos reservas FALSAS (tokens inventados en el almacenamiento de
    // esta página; la consulta la responde la intercepción de arriba).
    await page.evaluate(
      (tokens) => localStorage.setItem('pr.tokens', JSON.stringify(tokens)),
      TOKENS_CAPTURA,
    );
    simularMisReservas = true;
    await page.goto(`${base}/reservas`, { waitUntil: 'networkidle' });
    await page.getByText('Catamarán al atardecer').waitFor();
    await page.waitForTimeout(400);
    await foto('06-mis-reservas');

    // Seguridad: la caché guardada (pr.query) no tiene los tokens. El persister escribe con
    // hasta 1 s de demora.
    await page.waitForTimeout(1_500);
    const cache = await page.evaluate(() => localStorage.getItem('pr.query'));
    if (!cache || !cache.includes('Catamarán al atardecer')) {
      throw new Error('La caché de Mis reservas no se guardó en pr.query.');
    }
    if (TOKENS_CAPTURA.some((t) => cache.includes(t))) {
      throw new Error('pr.query contiene un token de reserva.');
    }
    console.log('  pr.query sin tokens: OK');

    // 07 Detalle de la reserva confirmada.
    await page.getByRole('button', { name: /^Confirmada\./ }).click();
    await page.getByText('Punto de encuentro').waitFor();
    await page.waitForTimeout(400);
    await foto('07-detalle-reserva');

    // 07b Sin conexión: banner y botón de cancelar deshabilitado (sin tocar la red).
    try {
      await contexto.setOffline(true);
      await page
        .getByText(
          'Sin conexión: conectate a internet para cancelar la reserva.',
        )
        .waitFor({ timeout: 5_000 });
      await page.waitForTimeout(300);
      await foto('07b-detalle-sin-conexion');
    } catch {
      console.warn('  (no se pudo simular sin conexión en la web: sin 07b)');
    } finally {
      await contexto.setOffline(false);
    }

    // 06b Mis reservas vacía.
    await page.evaluate(() => localStorage.setItem('pr.tokens', '[]'));
    await page.goto(`${base}/reservas`, { waitUntil: 'networkidle' });
    await page.getByText(/^Todavía no tenés reservas/).waitFor();
    await foto('06b-mis-reservas-vacio');
    await page.evaluate(() => localStorage.removeItem('pr.tokens'));
    simularMisReservas = false;

    if (llamadasApi > 0) {
      throw new Error(
        `Las capturas intentaron ${llamadasApi} llamada(s) reales a /api/movil.`,
      );
    }
    if (llamadasSimuladas === 0) {
      throw new Error('Mis reservas no consultó la API simulada.');
    }
    console.log(
      `  /api/movil: 0 llamadas reales, ${llamadasSimuladas} respondidas con datos falsos`,
    );

    // 04 Negocio
    await page.goto(`${base}/negocio/aventuras-rincon`, {
      waitUntil: 'networkidle',
    });
    await page.getByRole('heading', { name: 'Aventuras Rincón' }).waitFor();
    await esperarImagenes(page);
    await foto('04-negocio');
    if (llamadasApi > 0) {
      throw new Error(
        `Las capturas intentaron ${llamadasApi} llamada(s) reales a /api/movil.`,
      );
    }

    if (errores.length) {
      console.warn(`Errores de página (${errores.length}):`);
      for (const e of errores.slice(0, 5)) console.warn(`  ${e}`);
    }
  } finally {
    await browser?.close();
    if (server) await new Promise((ok) => server!.close(ok));
    rmSync(temporal, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
