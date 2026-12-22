/// <reference types="node" />
// Capturas del chat del asistente (paso 13) a partir de la versión web de Expo.
//
//   npm run capturas:asistente              capturas al 100 %
//   CAPTURA_TEXTO_GRANDE=1 npm run ...      "texto grande" (ver más abajo)
//
// El asistente NUNCA se llama de verdad: Playwright intercepta POST /api/asistente y responde
// un stream de mentira (mismo formato SSE que la web). Cualquier otra llamada a /api/asistente
// o /api/movil se corta y el script falla. Solo lee los datos públicos de la base, como las
// demás capturas (scripts/capturas-app.ts). No carga nada a la app: es solo un script.
//
// Texto grande: la versión web no tiene el tamaño de texto del sistema (fontScale es 1). Con
// CAPTURA_TEXTO_GRANDE=1 el script escala a 1,6 las fuentes de la página (como "Tamaños más
// grandes" de iOS). La tarjeta se apila con `useTextoGrande`, que en la web siempre da false:
// para ver el apilado hay que exportar con ese hook en true (cambio temporal, NO se commitea).
// Limitación: en la web la barra de pestañas tiene alto fijo, así que "Mis reservas" (que pasa a
// dos líneas con 1,2x) queda cortada en la captura; en la app real la barra crece con el texto.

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
const SALIDA = join(RAIZ, 'design', 'capturas', 'app', 'asistente');
const TEXTO_GRANDE = process.env.CAPTURA_TEXTO_GRANDE === '1';
const SUFIJO = TEXTO_GRANDE ? '-texto-grande' : '';
const ESCALA_TEXTO = 1.6;
const ESCALA_PESTANAS = 1.2; // maxFontSizeMultiplier de las pestañas

const CORS = {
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

// Datos de mentira con la forma que devuelve la herramienta buscar_tours / preparar_reserva.
const SALIDA_ID = '3f2b8c1e-9a4d-4e6b-8f10-2c7d5a9b1e44';
const TOUR = {
  tour: 'Canopy en el Rincón',
  negocio: 'Aventuras Rincón',
  precio_texto: 'US$65',
  duracion_texto: '2 h 30 min',
  url: '/es/aventuras-rincon/canopy-rincon',
  imagen_url: '/tours/canopy.jpg',
  salidas: [
    {
      id: SALIDA_ID,
      fecha: '2026-12-23',
      fecha_hora_texto: 'mié 23 dic, 8:00',
      cupos: 5,
    },
  ],
};

type Fragmento = Record<string, unknown>;
const texto = (id: string, delta: string): Fragmento[] => [
  { type: 'text-start', id },
  { type: 'text-delta', id, delta },
  { type: 'text-end', id },
];
const herramienta = (
  nombre: string,
  input: object,
  output: object,
): Fragmento[] => [
  { type: 'tool-input-available', toolCallId: nombre, toolName: nombre, input },
  { type: 'tool-output-available', toolCallId: nombre, output },
];
const stream = (...partes: Fragmento[][]) =>
  [
    [{ type: 'start' }, { type: 'start-step' }],
    ...partes,
    [{ type: 'finish-step' }, { type: 'finish' }],
  ]
    .flat()
    .map((f) => `data: ${JSON.stringify(f)}\n\n`)
    .join('') + 'data: [DONE]\n\n';

type Respuesta = { status: number; cuerpo: string; tipo: string };
const ok = (cuerpo: string): Respuesta => ({
  status: 200,
  cuerpo,
  tipo: 'text/event-stream',
});

function exportarWeb(destino: string) {
  console.log('Exportando la versión web de Expo…');
  const r = spawnSync(
    'npx',
    ['expo', 'export', '-p', 'web', '--output-dir', destino],
    { cwd: RAIZ, stdio: 'inherit', shell: true },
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

async function main() {
  const temporal = mkdtempSync(join(tmpdir(), 'purareserva-asistente-'));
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
      viewport: { width: 375, height: 812 },
      deviceScaleFactor: 2,
      hasTouch: true,
      locale: 'es-CR',
    });

    // Lo que responde el "asistente" en cada escenario.
    let siguiente: Respuesta = ok(stream());
    let llamadasAsistente = 0;
    let llamadasCortadas = 0;
    await contexto.route('**/api/asistente', (ruta) => {
      const pedido = ruta.request();
      if (pedido.method() === 'OPTIONS')
        return ruta.fulfill({ status: 204, headers: CORS });
      llamadasAsistente++;
      return ruta.fulfill({
        status: siguiente.status,
        headers: CORS,
        contentType: siguiente.tipo,
        body: siguiente.cuerpo,
      });
    });
    await contexto.route('**/api/movil/**', (ruta) => {
      llamadasCortadas++;
      return ruta.abort();
    });

    if (TEXTO_GRANDE) {
      // Como texto (no como función): esbuild le agrega ayudas que no existen en el navegador.
      await contexto.addInitScript(`(() => {
        const escala = ${ESCALA_TEXTO};
        const escalaTabs = ${ESCALA_PESTANAS};
        const aplicar = () => {
          for (const el of document.querySelectorAll('div, span, input, textarea')) {
            if (el.hasAttribute('data-escala')) continue;
            const estilo = getComputedStyle(el);
            const px = parseFloat(estilo.fontSize);
            if (!px) continue;
            el.setAttribute('data-escala', '1');
            // Texto anidado que hereda el tamaño de su padre (ya escalado): no se escala dos veces.
            const padre = el.parentElement;
            if (padre && padre.hasAttribute('data-escala') && padre.style.fontSize &&
                px === parseFloat(getComputedStyle(padre).fontSize)) continue;
            // Las pestañas tienen maxFontSizeMultiplier 1,2 en la app.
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

    const page = await contexto.newPage();
    const errores: string[] = [];
    page.on('pageerror', (e) => errores.push(e.message));
    const foto = async (nombre: string) => {
      await page.waitForTimeout(500);
      await page.screenshot({ path: join(SALIDA, `${nombre}${SUFIJO}.png`) });
      console.log(`  ${nombre}${SUFIJO}.png`);
    };
    const abrir = async () => {
      await page.goto(`${base}/asistente`, { waitUntil: 'networkidle' });
      await page.getByText(/Te ayudo con tours/).waitFor();
    };
    const enviar = async (mensaje: string) => {
      await page.getByLabel('Escribí tu pregunta…').fill(mensaje);
      await page.getByRole('button', { name: 'Enviar', exact: true }).click();
    };

    // 1. Vacío: saludo y sugerencias.
    await abrir();
    await foto('asistente-vacio');

    // 2. Tarjeta de tour.
    siguiente = ok(
      stream(
        texto('a', 'Mañana hay salidas con cupo en este tour:'),
        herramienta('buscar_tours', { personas: 2 }, { tours: [TOUR] }),
      ),
    );
    await page.getByRole('button', { name: '¿Qué tours hay mañana?' }).click();
    await page.getByRole('link', { name: /Canopy en el Rincón/ }).waitFor();
    await esperarImagenes(page);
    await foto('asistente-tarjeta');

    // 3. Reserva preparada.
    await abrir();
    siguiente = ok(
      stream(
        herramienta(
          'preparar_reserva',
          { salida_id: SALIDA_ID, personas: 2, fecha: '2026-12-23' },
          {
            ok: true,
            url: `/es/aventuras-rincon/canopy-rincon?salida=${SALIDA_ID}&personas=2`,
            resumen:
              'Canopy en el Rincón · mié 23 dic, 8:00 · 2 personas · depósito US$39',
          },
        ),
        texto('b', 'Listo: tocá Reservar para elegir tus datos.'),
      ),
    );
    await enviar('Quiero reservar el de las 8:00 para 2 personas');
    await page.getByRole('button', { name: /^Reservar:/ }).waitFor();
    await foto('asistente-reserva');

    // 4. Límite diario (429 LIMITE, con WhatsApp).
    await abrir();
    siguiente = {
      status: 429,
      tipo: 'application/json',
      cuerpo: JSON.stringify({ error: 'LIMITE', whatsapp: '+506 8888 0000' }),
    };
    await enviar('¿Cómo llego a Tamarindo?');
    await page.getByText('Llegaste al límite de hoy').waitFor();
    await foto('asistente-limite');

    if (llamadasCortadas > 0)
      throw new Error(`Se cortaron ${llamadasCortadas} llamadas a /api/movil.`);
    console.log(
      `  /api/asistente: ${llamadasAsistente} llamadas, todas respondidas con datos de mentira`,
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
