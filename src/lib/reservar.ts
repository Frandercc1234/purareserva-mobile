// Regla de los 20 tokens antes de crear una reserva (paso 9, decidida por Frander el 21-dic).
// Nunca se registran tokens en la consola ni se ponen en mensajes de error.
import {
  type EsFinal,
  leerTokensParaReservar,
  MAX_TOKENS,
} from '@/lib/almacen';
import { consultarReservas } from '@/lib/api';
import type { ReservaMovil } from '@/types/reserva';

const ESTADOS_FINALES: ReadonlySet<ReservaMovil['estado']> = new Set([
  'cancelada',
  'reembolsada',
  'expirada',
]);

/** Final: cancelada, reembolsada, expirada o con la salida ya empezada. */
export function reservaEsFinal(
  reserva: Pick<ReservaMovil, 'estado' | 'inicia_en'>,
  ahora = Date.now(),
): boolean {
  return (
    ESTADOS_FINALES.has(reserva.estado) ||
    Date.parse(reserva.inicia_en) <= ahora
  );
}

export type Lugar =
  | {
      ok: true;
      /** Para `agregarToken`: qué tokens se pueden borrar al guardar el nuevo. */
      esFinal: EsFinal;
    }
  | { ok: false; motivo: 'lleno' | 'error' };

type Dependencias = {
  leer: () => Promise<string[]>;
  consultar: (tokens: string[]) => Promise<ReservaMovil[]>;
  ahora: () => number;
};

const porDefecto: Dependencias = {
  leer: leerTokensParaReservar,
  consultar: consultarReservas,
  ahora: Date.now,
};

const nada: EsFinal = () => false;

/**
 * Decide si se puede crear una reserva sin pasar de 20 tokens guardados.
 *
 * - Menos de 20: hay lugar y no se borra nada.
 * - 20: se consulta su estado y solo se pueden liberar los tokens cuya reserva el servidor
 *   devuelve en estado final (cancelada, reembolsada, expirada o con la salida pasada).
 *   Un token que el servidor no devuelve se queda: no sabemos su estado y nunca se borra
 *   un token que no sea final.
 * - Si la respuesta no trae ninguna de las 20 reservas, se trata como un error (es más
 *   probable una falla del servidor que 20 tokens inexistentes).
 * - Si no se pudo leer el almacenamiento o falla la consulta: error, no se crea la reserva.
 * - Si ninguno es final: lleno, no se crea la reserva.
 *
 * No borra nada: devuelve `esFinal` y `agregarToken` borra el más viejo final recién
 * cuando guarda el token nuevo. Así, si la reserva no llega a crearse, no se pierde ningún
 * token.
 */
export async function prepararLugar(
  deps: Dependencias = porDefecto,
): Promise<Lugar> {
  let tokens: string[];
  try {
    tokens = await deps.leer();
  } catch {
    return { ok: false, motivo: 'error' };
  }
  if (tokens.length < MAX_TOKENS) return { ok: true, esFinal: nada };

  let reservas: ReservaMovil[];
  try {
    reservas = await deps.consultar(tokens);
  } catch {
    return { ok: false, motivo: 'error' };
  }
  if (reservas.length === 0) return { ok: false, motivo: 'error' };

  const ahora = deps.ahora();
  const devueltas = new Map(reservas.map((r) => [r.token, r]));
  const finales = tokens.filter((t) => {
    const r = devueltas.get(t);
    return r !== undefined && reservaEsFinal(r, ahora);
  });
  if (finales.length === 0) return { ok: false, motivo: 'lleno' };

  const conjunto = new Set(finales);
  return { ok: true, esFinal: (t) => conjunto.has(t) };
}
