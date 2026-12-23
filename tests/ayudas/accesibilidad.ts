// Revisión de accesibilidad de una pantalla renderizada (paso 15).
//
// Recorre el árbol (`screen.toJSON()`) y devuelve los problemas que encuentra. Cada prueba de
// pantalla llama a `expectAccesible(screen)`: falla si algo interactivo no tiene
// `accessibilityRole` y `accessibilityLabel` (o `aria-label`), si una imagen con contenido no
// tiene etiqueta, o si una imagen decorativa no está oculta al lector de pantalla.
//
// Lo que no se puede comprobar en Jest (layout real, lector real) está en
// `design/accesibilidad.md`.
import type { screen as pantalla } from '@testing-library/react-native';

type Nodo = {
  type: string;
  props: Record<string, unknown>;
  children?: (Nodo | string)[] | null;
};

/** Roles que se anuncian como un control: tienen que traer también etiqueta. */
const ROLES_INTERACTIVOS = new Set([
  'button',
  'link',
  'radio',
  'checkbox',
  'switch',
  'tab',
  'menuitem',
  'adjustable',
]);

const oculto = (p: Record<string, unknown>) =>
  p.accessibilityElementsHidden === true ||
  p['aria-hidden'] === true ||
  p.importantForAccessibility === 'no-hide-descendants';

const etiqueta = (p: Record<string, unknown>): string => {
  const valor = p.accessibilityLabel ?? p['aria-label'];
  return typeof valor === 'string' ? valor.trim() : '';
};

/** Una imagen decorativa está fuera del orden de lectura Y oculta con sus hijos. */
const imagenOculta = (p: Record<string, unknown>) =>
  p.accessible === false && oculto(p);

const esNodo = (n: Nodo | string | null | undefined): n is Nodo =>
  typeof n === 'object' && n !== null;

function describir(nodo: Nodo): string {
  const p = nodo.props;
  const id = typeof p.testID === 'string' ? ` testID="${p.testID}"` : '';
  const rol =
    typeof p.accessibilityRole === 'string'
      ? ` role="${p.accessibilityRole}"`
      : '';
  return `<${nodo.type}${rol}${id}>`;
}

type Cuenta = { revisados: number };

function recorrer(nodo: Nodo, problemas: string[], cuenta: Cuenta) {
  const p = nodo.props ?? {};

  if (nodo.type === 'Image') {
    cuenta.revisados++;
    // Con etiqueta es una imagen con contenido (y tiene que ser accesible); sin etiqueta
    // se considera decorativa y tiene que estar oculta.
    if (etiqueta(p)) {
      if (p.accessible === false)
        problemas.push(`${describir(nodo)}: imagen con etiqueta no accesible`);
    } else if (!imagenOculta(p)) {
      problemas.push(
        `${describir(nodo)}: imagen sin accessibilityLabel y sin ocultar al lector (accessible={false} + accessibilityElementsHidden + importantForAccessibility="no-hide-descendants")`,
      );
    }
  }

  // Todo lo que está oculto al lector no se revisa más abajo.
  if (oculto(p)) return;

  const rol = p.accessibilityRole ?? p.role;
  const esControl =
    nodo.type === 'TextInput' ||
    (typeof rol === 'string' && ROLES_INTERACTIVOS.has(rol)) ||
    (typeof p.onClick === 'function' && p.accessible !== false);

  // Un control con rol interactivo que se saca del lector queda inalcanzable para VoiceOver.
  // (Los nodos sin rol, como el fondo que cierra una hoja, pueden ser `accessible={false}`.)
  const rolInteractivo = typeof rol === 'string' && ROLES_INTERACTIVOS.has(rol);
  if (rolInteractivo && p.accessible === false)
    problemas.push(
      `${describir(nodo)}: control con rol fuera del lector (accessible={false})`,
    );

  if (esControl && p.accessible !== false) {
    cuenta.revisados++;
    if (!etiqueta(p))
      problemas.push(`${describir(nodo)}: sin accessibilityLabel`);
    if (nodo.type !== 'TextInput' && !rol)
      problemas.push(`${describir(nodo)}: sin accessibilityRole`);
  }

  for (const hijo of nodo.children ?? [])
    if (esNodo(hijo)) recorrer(hijo, problemas, cuenta);
}

/**
 * Problemas de accesibilidad de lo que hay en pantalla (lista vacía si está todo bien) y
 * cuántos controles e imágenes se revisaron.
 */
export function revisarAccesibilidad(vista: typeof pantalla) {
  const json = vista.toJSON() as Nodo | Nodo[] | null;
  const raices = Array.isArray(json) ? json : json ? [json] : [];
  const problemas: string[] = [];
  const cuenta: Cuenta = { revisados: 0 };
  for (const raiz of raices) recorrer(raiz, problemas, cuenta);
  return { problemas, revisados: cuenta.revisados };
}

export function problemasDeAccesibilidad(vista: typeof pantalla): string[] {
  return revisarAccesibilidad(vista).problemas;
}

/**
 * Falla (con la lista) si la pantalla tiene problemas de accesibilidad, o si no había ningún
 * control ni imagen que revisar (pantalla vacía o esqueleto: la prueba no probaría nada).
 */
export function expectAccesible(vista: typeof pantalla) {
  const { problemas, revisados } = revisarAccesibilidad(vista);
  expect(problemas).toEqual([]);
  expect(revisados).toBeGreaterThan(0);
}
