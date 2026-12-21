/// <reference types="node" />
// Saca las capturas de design/maqueta (paso 7) y verifica cada pantalla.
//
// Por cada vista genera, en design/capturas/maqueta/:
//   NN-nombre.png      375 x 812, factor 2, solo el viewport
//   NN-nombre-completa.png  texto al 100 %, página completa (no en la hoja de filtros)
//   NN-nombre-200.png  texto al 200 %, página completa
// Las vistas son las 6 pantallas más la hoja de filtros abierta de Explorar (01b).
// Además compara los cupos de Canopy entre tour.html y operador.html.
// Sale con código 1 si falla alguna verificación (ver el README de la maqueta).
import { chromium, type Page } from 'playwright';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const RAIZ = resolve(__dirname, '..');
const MAQUETA = join(RAIZ, 'design', 'maqueta');
const SALIDA = join(RAIZ, 'design', 'capturas', 'maqueta');

const ANCHO = 375;
const ALTO = 812;
const SAFE_TOP = 47;
const SAFE_BOTTOM = 34;

const PANTALLAS = [
  'explorar',
  'tour',
  'reservar',
  'mis-reservas',
  'asistente',
  'operador',
] as const;

// Vistas: una por pantalla y una con la hoja de filtros abierta (clic en #abrir-filtros).
const VISTAS: Array<{ archivo: string; prefijo: string; abrir?: string }> = [
  ...PANTALLAS.map((nombre, i) => ({
    archivo: nombre,
    prefijo: `${String(i + 1).padStart(2, '0')}-${nombre}`,
  })),
  {
    archivo: 'explorar',
    prefijo: '01b-explorar-filtros',
    abrir: '#abrir-filtros',
  },
];

type Modo = '100' | '200';

type Hallazgo = { regla: string; elemento: string; detalle: string };

type Resultado = {
  hallazgos: Hallazgo[];
  nuevos: string[];
  stats: {
    interactivos: number;
    textos: number;
    fijos: number;
    scrollWidth: number;
  };
};

// Código que corre dentro de la página. Va como texto para que el compilador no le agregue ayudas.
const VERIFICAR = `(args) => {
  const { modo, vw, vh, safeTop, safeBottom } = args;
  const hallazgos = [];
  const marcar = (regla, el, detalle) => {
    let nombre = el.tagName.toLowerCase();
    if (el.id) nombre += '#' + el.id;
    if (el.classList && el.classList.length) nombre += '.' + Array.from(el.classList).join('.');
    const texto = (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 40);
    if (texto) nombre += ' "' + texto + '"';
    hallazgos.push({ regla, elemento: nombre, detalle });
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
  };
  const oculto = (cs) => cs.clipPath !== 'none';
  const todos = Array.from(document.querySelectorAll('body *'));

  // (i) sin desplazamiento horizontal
  const sw = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
  if (sw > vw) marcar('i-scroll-horizontal', document.documentElement, 'scrollWidth ' + sw + ' > ' + vw);

  // (ii) texto cortado o fuera de su caja
  for (const el of todos) {
    const cs = getComputedStyle(el);
    if (oculto(cs)) continue;
    const recorta = cs.overflowX !== 'visible' || cs.textOverflow === 'ellipsis';
    if (recorta && el.scrollWidth > el.clientWidth + 1) {
      marcar('ii-texto-cortado', el, 'scrollWidth ' + el.scrollWidth + ' > clientWidth ' + el.clientWidth);
    }
    // La hoja de filtros se desplaza por dentro cuando el texto es muy grande: es lo esperado.
    if (cs.overflowY !== 'visible' && !el.classList.contains('hoja') && el.scrollHeight > el.clientHeight + 1) {
      marcar('ii-texto-cortado', el, 'scrollHeight ' + el.scrollHeight + ' > clientHeight ' + el.clientHeight);
    }
  }
  let textos = 0;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const nodo = walker.currentNode;
    if (!nodo.textContent.trim()) continue;
    const padre = nodo.parentElement;
    if (!padre || padre.closest('script,style,title') || oculto(getComputedStyle(padre))) continue;
    const rango = document.createRange();
    rango.selectNodeContents(nodo);
    for (const r of Array.from(rango.getClientRects())) {
      if (r.width === 0) continue;
      textos++;
      if (r.right > vw + 0.5 || r.left < -0.5) {
        marcar('ii-texto-fuera', padre, 'x ' + r.left.toFixed(1) + ' a ' + r.right.toFixed(1));
      }
      let anc = padre;
      while (anc && anc !== document.body) {
        const cs = getComputedStyle(anc);
        if ((cs.overflowX !== 'visible' || cs.overflowY !== 'visible') && !anc.classList.contains('hoja')) {
          const a = anc.getBoundingClientRect();
          if (r.right > a.right + 1 || r.left < a.left - 1 || r.bottom > a.bottom + 1 || r.top < a.top - 1) {
            marcar('ii-texto-fuera-de-caja', padre, 'sale de ' + anc.tagName.toLowerCase());
          }
        }
        anc = anc.parentElement;
      }
    }
  }

  // (ii-b) texto de campos (valor o placeholder) que no entra en el ancho útil
  const lienzo = document.createElement('canvas').getContext('2d');
  for (const inp of Array.from(document.querySelectorAll('input')).filter(visible)) {
    const cs = getComputedStyle(inp);
    const texto = inp.value || inp.placeholder || '';
    lienzo.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    const util = inp.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const ancho = lienzo.measureText(texto).width;
    if (ancho > util + 0.5) marcar('ii-texto-cortado-en-campo', inp, ancho.toFixed(0) + ' > ' + util.toFixed(0));
  }

  // (iii) zonas táctiles de 44 px (se mide al 100 %)
  const interactivos = Array.from(
    document.querySelectorAll('a, button, input, select, [role="button"], [role="tab"]')
  ).filter((el) => visible(el) && el.type !== 'hidden');
  if (modo === '100') {
    for (const el of interactivos) {
      const r = el.getBoundingClientRect();
      if (r.width < 43.5 || r.height < 43.5) {
        marcar('iii-zona-tactil', el, r.width.toFixed(1) + ' x ' + r.height.toFixed(1) + ' px');
      }
    }
  }

  // (iv) contenido fijo fuera de la zona segura inferior
  const fijos = todos.filter((el) => {
    const p = getComputedStyle(el).position;
    return p === 'fixed' || p === 'sticky';
  });
  for (const f of fijos) {
    const fr = f.getBoundingClientRect();
    if (fr.bottom > vh + 0.5) marcar('iv-fijo-fuera-del-viewport', f, 'bottom ' + fr.bottom.toFixed(1));
    const esFondo = f.classList.contains('hoja-fondo');
    const hojaEl = f.classList.contains('hoja');
    if (fr.height > vh * 0.5 && !esFondo && !hojaEl) marcar('iv-fijo-demasiado-alto', f, fr.height.toFixed(0) + ' px de ' + vh);
    if (hojaEl) {
      if (!visible(f)) continue;
      // La hoja no pasa del 75 % de la pantalla al 100 % y deja libre la zona segura inferior con su relleno.
      if (modo === '100' && fr.height > vh * 0.75) marcar('iv-hoja-demasiado-alta', f, fr.height.toFixed(0) + ' px de ' + vh);
      if (parseFloat(getComputedStyle(f).paddingBottom) < safeBottom) marcar('iv-hoja-sin-zona-segura', f, 'padding inferior menor a ' + safeBottom);
      if (fr.top < safeTop - 0.5) marcar('iv-hoja-bajo-la-barra-de-estado', f, 'top ' + fr.top.toFixed(1));
      continue;
    }
    if (esFondo) continue;
    const hijos = Array.from(f.querySelectorAll('*')).filter(visible);
    for (const h of hijos) {
      const r = h.getBoundingClientRect();
      const esControl = h.matches('a, button, input, select, [role="button"], [role="tab"]');
      const tieneTexto = Array.from(h.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim());
      if ((esControl || tieneTexto) && r.bottom > vh - safeBottom + 0.5) {
        marcar('iv-solapa-zona-segura', h, 'bottom ' + r.bottom.toFixed(1) + ' > ' + (vh - safeBottom));
      }
      if ((esControl || tieneTexto) && r.top < safeTop - 0.5) {
        marcar('iv-solapa-zona-segura-superior', h, 'top ' + r.top.toFixed(1) + ' < ' + safeTop);
      }
    }
  }
  const estado = document.querySelector('.estado');
  if (!estado || Math.round(estado.getBoundingClientRect().height) !== safeTop) {
    hallazgos.push({ regla: 'iv-barra-de-estado', elemento: '.estado', detalle: 'falta o no mide ' + safeTop + ' px' });
  }
  for (const el of Array.from(document.querySelectorAll('main *')).filter(visible)) {
    if (el.closest('.estado')) continue;
    if (el.getBoundingClientRect().top < safeTop - 0.5 && window.scrollY === 0) {
      marcar('iv-contenido-bajo-la-barra-de-estado', el, 'top ' + el.getBoundingClientRect().top.toFixed(1));
    }
  }

  // (v) reglas de DESIGN.md
  const brasa = 'rgb(232, 98, 42)';
  const carbon = 'rgb(27, 20, 16)';
  const sombraOk = 'rgba(27, 20, 16, 0.08) 0px 1px 0px 0px';
  const carbonOk = '.bloque-carbon, .salida[aria-pressed="true"], .segmentos button[aria-pressed="true"], .ocupacion > span';
  let nBrasa = 0;
  for (const el of todos) {
    const cs = getComputedStyle(el);
    if (cs.backgroundColor === brasa) {
      nBrasa++;
      if (!el.classList.contains('boton-primario')) marcar('v-brasa-fuera-del-boton-primario', el, 'fondo brasa');
    }
    if (cs.backgroundColor === carbon && !el.matches(carbonOk)) marcar('v-carbon-fuera-de-lugar', el, 'fondo carbón');
    if (cs.backgroundImage !== 'none') marcar('v-degradado-o-imagen-de-fondo', el, cs.backgroundImage.slice(0, 50));
    if (cs.filter !== 'none' || (cs.backdropFilter && cs.backdropFilter !== 'none')) marcar('v-blur-o-vidrio', el, 'filter/backdrop-filter');
    if (cs.boxShadow !== 'none' && cs.boxShadow !== sombraOk) marcar('v-sombra', el, cs.boxShadow.slice(0, 60));
    if (cs.textShadow !== 'none') marcar('v-sombra-de-texto', el, cs.textShadow);
    if (parseFloat(cs.borderTopLeftRadius) > 4.01 && !el.classList.contains('insignia')) {
      marcar('v-radio-mayor-a-4', el, cs.borderTopLeftRadius);
    }
    if (cs.animationName !== 'none' || parseFloat(cs.transitionDuration) > 0) marcar('v-animacion', el, 'animation/transition');
  }
  if (nBrasa > 1) marcar('v-mas-de-un-boton-brasa', document.body, nBrasa + ' botones brasa');
  if (/\\p{Extended_Pictographic}/u.test(document.body.innerText)) marcar('v-emoji', document.body, 'hay emojis');
  for (const img of Array.from(document.images)) {
    if (!img.getAttribute('alt')) marcar('v-imagen-sin-alt', img, 'sin alt');
    if (!img.complete || img.naturalWidth === 0) marcar('v-imagen-no-cargo', img, img.getAttribute('src'));
  }
  if (document.documentElement.lang !== 'es') marcar('v-lang', document.documentElement, 'lang distinto de es');

  const nuevos = Array.from(new Set(Array.from(document.querySelectorAll('[data-nuevo]')).map((e) => e.getAttribute('data-nuevo'))));
  return {
    hallazgos,
    nuevos,
    stats: { interactivos: interactivos.length, textos, fijos: fijos.length, scrollWidth: sw },
  };
}`;

async function esperarFuentes(page: Page, pantalla: string) {
  await page.evaluate('document.fonts.ready.then(() => true)');
  const ok = (await page.evaluate(
    `document.fonts.check('800 20px "Big Shoulders"') && document.fonts.check('600 16px "Hanken Grotesk"') && document.fonts.check('400 16px "Hanken Grotesk"')`,
  )) as boolean;
  if (!ok) {
    throw new Error(
      `${pantalla}: las fuentes Big Shoulders y Hanken Grotesk no se cargaron (¿hay internet para Google Fonts?)`,
    );
  }
}

const ARCHIVOS_TEXTOS = ['textos-nuevos.md', 'textos-nuevos-ronda-2.md'];

function clavesDeTextosNuevos(): Map<string, string> {
  const claves = new Map<string, string>();
  for (const nombre of ARCHIVOS_TEXTOS) {
    const ruta = join(MAQUETA, nombre);
    if (!existsSync(ruta)) continue;
    for (const linea of readFileSync(ruta, 'utf8').split('\n')) {
      const m = /^\|\s*`([A-Za-z]+\.[A-Za-z0-9]+)`\s*\|/.exec(linea);
      if (m) claves.set(m[1], nombre);
    }
  }
  return claves;
}

type SalidaTour = {
  tour: string;
  fecha: string;
  hora: string;
  libres: number;
  texto: string;
  deshabilitada: boolean;
};
type SalidaOperador = {
  tour: string;
  fecha: string;
  hora: string;
  ocupados: number;
  cupo: number;
};

const LEER_TOUR = `Array.from(document.querySelectorAll('[data-tour]')).map((e) => ({
  tour: e.dataset.tour, fecha: e.dataset.fecha, hora: e.dataset.hora, libres: Number(e.dataset.libres),
  texto: (e.querySelector('.cupos') || e).textContent.replace(/\\s+/g, ' ').trim(), deshabilitada: !!e.disabled,
}))`;
const LEER_OPERADOR = `Array.from(document.querySelectorAll('[data-tour]')).map((e) => ({
  tour: e.dataset.tour, fecha: e.dataset.fecha, hora: e.dataset.hora,
  ocupados: Number(e.dataset.ocupados), cupo: Number(e.dataset.cupo),
}))`;

// Cupos de Canopy: libres (tour.html) tiene que ser cupo menos ocupados (operador.html).
async function verificarCupos(
  browser: Awaited<ReturnType<typeof abrirNavegador>>,
): Promise<{ filas: string[]; fallos: string[] }> {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(join(MAQUETA, 'tour.html')).href);
  const tour = (await page.evaluate(LEER_TOUR)) as SalidaTour[];
  await page.goto(pathToFileURL(join(MAQUETA, 'operador.html')).href);
  const operador = (await page.evaluate(LEER_OPERADOR)) as SalidaOperador[];
  await page.close();

  const filas: string[] = [];
  const fallos: string[] = [];
  const canopy = tour.filter((t) => t.tour === 'canopy-rincon');
  if (canopy.length === 0)
    fallos.push('tour.html no tiene salidas de Canopy con data-tour');
  for (const t of canopy) {
    const etiqueta = `${t.fecha} ${t.hora}`;
    const o = operador.find(
      (x) => x.tour === t.tour && x.fecha === t.fecha && x.hora === t.hora,
    );
    if (!o) {
      fallos.push(
        `${etiqueta}: está en tour.html y no aparece en operador.html`,
      );
      continue;
    }
    const esperados = o.cupo - o.ocupados;
    const mostrado = /(\d+)\s+cupo/.exec(t.texto);
    const textoOk =
      t.libres === 0
        ? /Agotada/.test(t.texto)
        : mostrado !== null && Number(mostrado[1]) === t.libres;
    const ok =
      t.libres === esperados &&
      textoOk &&
      t.deshabilitada === (esperados === 0);
    filas.push(
      `  ${etiqueta}  operador ${o.ocupados} de ${o.cupo}  tour ${t.libres === 0 ? 'Agotada' : t.libres + ' libres'}  ${ok ? 'ok' : 'NO COINCIDE'}`,
    );
    if (!ok) {
      fallos.push(
        `${etiqueta}: operador ${o.ocupados} de ${o.cupo} (libres ${esperados}) y tour muestra "${t.texto}" (data-libres ${t.libres})`,
      );
    }
  }
  return { filas, fallos };
}

// Usa el Chromium de Playwright; si no está descargado, cae a Chrome o Edge instalados.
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

async function main() {
  mkdirSync(SALIDA, { recursive: true });
  const browser = await abrirNavegador();
  const fallos: Array<{ pantalla: string; modo: Modo } & Hallazgo> = [];
  const nuevosHtml = new Set<string>();
  const resumen: string[] = [];
  let capturas = 0;
  let cupos: { filas: string[]; fallos: string[] } = { filas: [], fallos: [] };

  try {
    for (const vista of VISTAS) {
      const { prefijo } = vista;
      const nombre = vista.archivo;
      const url = pathToFileURL(join(MAQUETA, `${vista.archivo}.html`)).href;

      for (const modo of ['100', '200'] as const) {
        const context = await browser.newContext({
          viewport: { width: ANCHO, height: ALTO },
          deviceScaleFactor: modo === '100' ? 2 : 1,
          reducedMotion: 'reduce',
        });
        const page = await context.newPage();
        await page.goto(url, { waitUntil: 'networkidle' });

        if (modo === '200') {
          // Texto dinámico al 200 %: la raíz sube al doble y los títulos y pestañas tienen tope.
          // data-texto-grande activa las reglas de diseño para texto grande (botones a todo el ancho, etc.).
          await page.addStyleTag({
            content: `:root { font-size: 200%; --tope-titulo: 0.75; --tope-tab: 0.6; }`,
          });
          await page.evaluate(
            `document.documentElement.setAttribute('data-texto-grande', '')`,
          );
        }
        await esperarFuentes(page, nombre);
        if (vista.abrir) await page.click(vista.abrir);

        const res = (await page.evaluate(
          `(${VERIFICAR})(${JSON.stringify({ modo, vw: ANCHO, vh: ALTO, safeTop: SAFE_TOP, safeBottom: SAFE_BOTTOM })})`,
        )) as Resultado;

        for (const h of res.hallazgos)
          fallos.push({ pantalla: prefijo, modo, ...h });
        res.nuevos.forEach((n) => nuevosHtml.add(n));

        if (modo === '200') {
          // En la captura de página completa, lo fijo quedaría a mitad de la imagen y taparía contenido.
          // La hoja de filtros pasa a ocupar todo su alto al final de la página y el fondo atenuado cubre la página.
          await page.addStyleTag({
            content: `.barra-inferior { position: relative !important; }
              body { position: relative; }
              .hoja { position: relative !important; max-height: none !important; overflow: visible !important; }
              .hoja-fondo { position: absolute !important; }`,
          });
        }
        const archivo = join(
          SALIDA,
          modo === '100' ? `${prefijo}.png` : `${prefijo}-200.png`,
        );
        await page.screenshot({ path: archivo, fullPage: modo === '200' });
        capturas++;
        if (modo === '100' && !vista.abrir) {
          // Página completa al 100 %, para ver lo que queda debajo del primer pantallazo.
          await page.addStyleTag({
            content: '.barra-inferior { position: relative !important; }',
          });
          await page.screenshot({
            path: join(SALIDA, `${prefijo}-completa.png`),
            fullPage: true,
          });
          capturas++;
        }

        resumen.push(
          `${prefijo.padEnd(22)} ${modo.padStart(3)} %  interactivos ${String(res.stats.interactivos).padStart(2)}  textos ${String(res.stats.textos).padStart(3)}  fijos ${res.stats.fijos}  scrollWidth ${res.stats.scrollWidth}  hallazgos ${res.hallazgos.length}`,
        );
        await context.close();
      }
    }
    cupos = await verificarCupos(browser);
  } finally {
    await browser.close();
  }

  // Cupos de Canopy entre Tour y Operador.
  for (const f of cupos.fallos) {
    fallos.push({
      pantalla: 'tour/operador',
      modo: '100',
      regla: 'cupos-tour-operador',
      elemento: 'Canopy en el Rincón',
      detalle: f,
    });
  }

  // Los data-nuevo del HTML y las tablas de textos-nuevos*.md tienen que coincidir.
  const enMd = clavesDeTextosNuevos();
  for (const k of nuevosHtml) {
    if (!enMd.has(k))
      fallos.push({
        pantalla: '-',
        modo: '100',
        regla: 'textos-nuevos',
        elemento: k,
        detalle: `está en el HTML y falta en ${ARCHIVOS_TEXTOS.join(' y ')}`,
      });
  }
  for (const [k, archivo] of enMd) {
    if (!nuevosHtml.has(k))
      fallos.push({
        pantalla: '-',
        modo: '100',
        regla: 'textos-nuevos',
        elemento: k,
        detalle: `está en ${archivo} y no se usa en el HTML`,
      });
  }

  console.log('\nResumen de verificación');
  console.log(resumen.join('\n'));
  console.log('\nCupos de Canopy (tour.html contra operador.html)');
  console.log(cupos.filas.join('\n'));
  console.log(
    `\nTextos nuevos (claves distintas): ${nuevosHtml.size} en el HTML y ${enMd.size} en las tablas`,
  );

  if (fallos.length > 0) {
    console.error(`\nFALLÓ: ${fallos.length} hallazgo(s)`);
    for (const f of fallos) {
      console.error(
        `  [${f.pantalla} ${f.modo} %] ${f.regla}: ${f.elemento} (${f.detalle})`,
      );
    }
    process.exit(1);
  }
  console.log(
    `\nOK: ${capturas} capturas en ${SALIDA} y todas las verificaciones pasaron.`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
