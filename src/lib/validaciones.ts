// Copiado de purareserva/src/lib/validaciones.ts (commit 4343edd).
// Solo lo que usa la app: uuid, loginSchema, reservaSchema, camposDeZod y los tipos de error.
import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

/** UUID por formato (acepta también los ids fijos del seed). */
export const uuid = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

export const reservaSchema = z.object({
  salida_id: uuid,
  nombre: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  telefono: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ]{8,20}$/),
  personas: z.coerce.number().int().min(1).max(50),
  idioma: z.enum(['es', 'en']),
});

export type ReservaInput = z.infer<typeof reservaSchema>;

/** Primer mensaje de error por campo, para mostrarlo junto a cada input. */
export function camposDeZod(error: {
  issues: { path: PropertyKey[]; message: string }[];
}) {
  const campos: Record<string, string> = {};
  for (const i of error.issues) campos[String(i.path[0])] ??= i.message;
  return campos;
}

export type CodigoError =
  | 'VALIDACION'
  | 'NO_AUTORIZADO'
  | 'SLUG_EN_USO'
  | 'SALIDA_NO_EXISTE'
  | 'SALIDA_NO_DISPONIBLE'
  | 'SIN_CUPO'
  | 'RESERVA_NO_EXISTE'
  | 'NO_CANCELABLE'
  | 'STRIPE_ERROR'
  | 'LIMITE'
  | 'DESCONOCIDO';
