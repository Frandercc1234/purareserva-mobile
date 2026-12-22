// Tokens de reserva guardados en el teléfono (sección 6 del plano).
// iOS y Android: expo-secure-store. Web: localStorage (ver Límites en el README).
// Nunca se registran tokens en la consola ni se ponen en mensajes de error.
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export const CLAVE_TOKENS = 'pr.tokens';
export const MAX_TOKENS = 20;

const FORMATO_TOKEN = /^[A-Za-z0-9_-]{43}$/;

/** true si la reserva de ese token ya está en un estado final o su salida pasó. */
export type EsFinal = (token: string) => boolean;

export function esTokenValido(token: unknown): token is string {
  return typeof token === 'string' && FORMATO_TOKEN.test(token);
}

async function leerCrudo(): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(CLAVE_TOKENS);
  }
  return SecureStore.getItemAsync(CLAVE_TOKENS);
}

async function escribirCrudo(valor: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof localStorage === 'undefined') {
      throw new Error('Almacenamiento no disponible');
    }
    localStorage.setItem(CLAVE_TOKENS, valor);
    return;
  }
  await SecureStore.setItemAsync(CLAVE_TOKENS, valor);
}

/** Deja solo tokens con formato válido y sin repetir, en el orden original. */
function limpiar(valor: unknown): string[] {
  if (!Array.isArray(valor)) return [];
  return [...new Set(valor.filter(esTokenValido))];
}

function interpretar(crudo: string | null): string[] {
  if (!crudo) return [];
  try {
    return limpiar(JSON.parse(crudo));
  } catch {
    return [];
  }
}

/** Tokens guardados, del más viejo al más nuevo. Si lo guardado está roto, []. */
export async function leerTokens(): Promise<string[]> {
  try {
    return interpretar(await leerCrudo());
  } catch {
    return [];
  }
}

// Para escribir: un JSON roto cuenta como [], pero si falla la lectura del
// almacenamiento se lanza, para no pisar los tokens que sí estaban guardados.
async function leerParaEscribir(): Promise<string[]> {
  let crudo: string | null;
  try {
    crudo = await leerCrudo();
  } catch {
    throw new Error('No se pudieron leer las reservas guardadas');
  }
  return interpretar(crudo);
}

async function guardar(tokens: string[]): Promise<void> {
  try {
    await escribirCrudo(JSON.stringify(tokens));
  } catch {
    throw new Error('No se pudo guardar la reserva en el teléfono');
  }
}

// Las escrituras van en fila para que dos llamadas seguidas no se pisen.
let fila: Promise<unknown> = Promise.resolve();
function enFila<T>(tarea: () => Promise<T>): Promise<T> {
  const resultado = fila.then(tarea, tarea);
  fila = resultado.catch(() => undefined);
  return resultado;
}

/**
 * Agrega un token al final. Si ya estaba, no cambia nada. Al pasar de 20 se
 * borra el más viejo con estado final según `esFinal` (que da quien llama: el
 * almacén no consulta la red). Nunca se borra un token cuya reserva no sea
 * final: si ninguno lo es, no se guarda nada y lanza. El token recién agregado
 * nunca se borra. También lanza si el token no tiene formato válido o si no se
 * pudo guardar. Los mensajes de error nunca incluyen el token.
 */
export function agregarToken(
  token: string,
  esFinal: EsFinal,
): Promise<string[]> {
  if (!esTokenValido(token)) {
    return Promise.reject(new Error('Token con formato inválido'));
  }
  return enFila(async () => {
    const tokens = await leerParaEscribir();
    if (tokens.includes(token)) return tokens;
    tokens.push(token);
    while (tokens.length > MAX_TOKENS) {
      const candidatos = tokens.slice(0, -1);
      const i = candidatos.findIndex((t) => esFinal(t));
      if (i === -1) {
        throw new Error('No hay lugar para guardar otra reserva');
      }
      tokens.splice(i, 1);
    }
    await guardar(tokens);
    return tokens;
  });
}

/**
 * Tokens guardados para decidir si hay lugar. A diferencia de `leerTokens`,
 * lanza si no se pudo leer el almacenamiento: así, ante la duda, no se crea
 * una reserva que después no se podría guardar.
 */
export function leerTokensParaReservar(): Promise<string[]> {
  return enFila(leerParaEscribir);
}

/** Quita un token. Si no estaba, no cambia nada. */
export function quitarToken(token: string): Promise<string[]> {
  return enFila(async () => {
    const tokens = await leerParaEscribir();
    const restantes = tokens.filter((t) => t !== token);
    if (restantes.length !== tokens.length) await guardar(restantes);
    return restantes;
  });
}

/**
 * Huella corta de un conjunto de tokens, para las queryKey de TanStack Query:
 * la caché persistida (`pr.query`) no debe contener tokens.
 *
 * Es FNV-1a de 32 bits sobre los tokens ordenados y unidos. NO es
 * criptográfica: solo sirve para distinguir conjuntos de tokens en la caché,
 * no para proteger nada. Con 32 bits no se puede reconstruir un token de 256.
 */
export function huellaTokens(tokens: string[]): string {
  const texto = [...new Set(tokens)].sort().join(',');
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * Huella de un solo token: identifica una reserva en la caché sin guardar su token. Misma
 * función que `huellaTokens` (FNV-1a de 32 bits, no criptográfica). Con 20 tokens como
 * máximo, la probabilidad de que dos den la misma huella es de alrededor de 1 en 20
 * millones; aun así, quien la usa compara solo contra reservas de tokens guardados en este
 * teléfono.
 */
export function huellaToken(token: string): string {
  return huellaTokens([token]);
}
