/// <reference types="node" />
// Capturas de la app (pasos 8 y 9) a partir de su versión web de Expo.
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
    // Seguridad: ninguna captura puede crear, consultar ni cancelar reservas. Toda llamada a
    // /api/movil se corta antes de salir y, si hubo alguna, el script falla.
    let llamadasApi = 0;
    await contexto.route('**/api/movil/**', (ruta) => {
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

    // 04 Negocio
    await page.goto(`${base}/negocio/aventuras-rincon`, {
      waitUntil: 'networkidle',
    });
    await page.getByRole('heading', { name: 'Aventuras Rincón' }).waitFor();
    await esperarImagenes(page);
    await foto('04-negocio');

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
