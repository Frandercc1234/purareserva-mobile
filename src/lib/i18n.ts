import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import { useSyncExternalStore } from 'react';
import en from '@/i18n/en.json';
import es from '@/i18n/es.json';

export type Idioma = 'es' | 'en';
type Parametros = Record<string, string | number>;

export const CLAVE_IDIOMA = 'pr.idioma';

const textos: Record<Idioma, unknown> = { es, en };

const esIdioma = (v: unknown): v is Idioma => v === 'es' || v === 'en';

function idiomaDelTelefono(): Idioma {
  const codigo = getLocales()[0]?.languageCode;
  return codigo === 'en' ? 'en' : 'es';
}

let actual: Idioma = idiomaDelTelefono();
const oyentes = new Set<() => void>();

export function idiomaActual(): Idioma {
  return actual;
}

function fijar(idioma: Idioma) {
  if (idioma === actual) return;
  actual = idioma;
  oyentes.forEach((o) => o());
}

/** Lee el idioma guardado. Si no hay, queda el del teléfono. */
export async function cargarIdioma(): Promise<Idioma> {
  const guardado = await AsyncStorage.getItem(CLAVE_IDIOMA);
  if (esIdioma(guardado)) fijar(guardado);
  return actual;
}

export async function cambiarIdioma(idioma: Idioma): Promise<void> {
  fijar(idioma);
  await AsyncStorage.setItem(CLAVE_IDIOMA, idioma);
}

/** Re-renderiza el componente cuando cambia el idioma. */
export function useIdioma(): Idioma {
  return useSyncExternalStore(
    (cb) => {
      oyentes.add(cb);
      return () => oyentes.delete(cb);
    },
    () => actual,
  );
}

function buscar(idioma: Idioma, clave: string): string | undefined {
  let nodo: unknown = textos[idioma];
  for (const parte of clave.split('.')) {
    if (typeof nodo !== 'object' || nodo === null) return undefined;
    nodo = (nodo as Record<string, unknown>)[parte];
  }
  return typeof nodo === 'string' ? nodo : undefined;
}

// Plurales como en los textos de la web: {n, plural, =0 {..} one {# ..} other {# ..}}
const PLURAL =
  /\{(\w+), plural,((?:\s*(?:=\d+|zero|one|other)\s*\{[^{}]*\})+)\s*\}/g;
const OPCION = /(=\d+|zero|one|other)\s*\{([^{}]*)\}/g;

function plural(texto: string, params: Parametros): string {
  return texto.replace(PLURAL, (_, nombre: string, opciones: string) => {
    const n = Number(params[nombre]);
    const mapa = new Map<string, string>();
    for (const [, tipo, cuerpo] of opciones.matchAll(OPCION)) {
      mapa.set(tipo, cuerpo);
    }
    const elegido =
      mapa.get(`=${n}`) ??
      (n === 1 ? mapa.get('one') : undefined) ??
      mapa.get('other') ??
      '';
    return elegido.replace(/#/g, String(n));
  });
}

/** Texto traducido por clave ("Reserva.errores.SIN_CUPO"). Si falta, devuelve la clave. */
export function t(
  clave: string,
  params: Parametros = {},
  idioma: Idioma = actual,
): string {
  const base = buscar(idioma, clave) ?? buscar('es', clave) ?? clave;
  return plural(base, params).replace(/\{(\w+)\}/g, (m, nombre: string) =>
    nombre in params ? String(params[nombre]) : m,
  );
}
