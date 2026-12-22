// Llamadas a las rutas /api/movil de la web (secciones 8.1 y 8.4 del plano).
// El token va solo en el cuerpo del POST: nunca en la URL ni en cabeceras.
// Ningún mensaje de error ni log incluye token, email ni teléfono.
import { z } from 'zod';
import { esTokenValido, MAX_TOKENS } from '@/lib/almacen';
import { t } from '@/lib/i18n';
import type { CodigoError, ReservaInput } from '@/lib/validaciones';
import type { ReservaMovil } from '@/types/reserva';

export type CodigoApi = CodigoError | 'SIN_CONEXION';
type Grupo = 'Reserva' | 'ReservaPagina';

const CODIGOS: readonly CodigoError[] = [
  'VALIDACION',
  'NO_AUTORIZADO',
  'SLUG_EN_USO',
  'SALIDA_NO_EXISTE',
  'SALIDA_NO_DISPONIBLE',
  'SIN_CUPO',
  'RESERVA_NO_EXISTE',
  'NO_CANCELABLE',
  'STRIPE_ERROR',
  'LIMITE',
  'DESCONOCIDO',
];

function mensajeDe(grupo: Grupo, codigo: CodigoApi): string {
  const clave = `${grupo}.errores.${codigo}`;
  const texto = t(clave);
  return texto === clave ? t(`${grupo}.errores.DESCONOCIDO`) : texto;
}

export class ApiError extends Error {
  readonly codigo: CodigoApi;
  readonly mensaje: string;
  readonly campos?: Record<string, string>;

  constructor(
    grupo: Grupo,
    codigo: CodigoApi,
    campos?: Record<string, string>,
  ) {
    const mensaje = mensajeDe(grupo, codigo);
    super(mensaje);
    this.name = 'ApiError';
    this.codigo = codigo;
    this.mensaje = mensaje;
    if (campos) this.campos = campos;
  }
}

function sitio(): string {
  const url = process.env.EXPO_PUBLIC_SITIO_URL;
  if (!url) {
    throw new Error('Falta la variable EXPO_PUBLIC_SITIO_URL');
  }
  return url.replace(/\/+$/, '');
}

const cuerpoError = z.object({
  error: z.string(),
  campos: z.record(z.string(), z.string()).optional(),
});

/** Tiempo máximo de una llamada (respuesta y cuerpo). Al pasarlo cuenta como SIN_CONEXION. */
export const TIEMPO_MAXIMO = 20_000;

/**
 * POST JSON. Devuelve el cuerpo de una respuesta 2xx o lanza ApiError. Si la red falla o
 * pasan 20 s sin respuesta completa, lanza SIN_CONEXION: quien llama no sabe si el
 * servidor llegó a procesar el pedido.
 */
async function post(grupo: Grupo, ruta: string, cuerpo: unknown) {
  const url = `${sitio()}${ruta}`;
  const control = new AbortController();
  const corte = setTimeout(() => control.abort(), TIEMPO_MAXIMO);
  try {
    let res: Response;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cuerpo),
        signal: control.signal,
      });
    } catch {
      throw new ApiError(grupo, 'SIN_CONEXION');
    }

    let datos: unknown;
    try {
      datos = await res.json();
    } catch {
      throw new ApiError(
        grupo,
        control.signal.aborted ? 'SIN_CONEXION' : 'DESCONOCIDO',
      );
    }

    if (!res.ok) {
      const e = cuerpoError.safeParse(datos);
      const codigo =
        e.success && (CODIGOS as readonly string[]).includes(e.data.error)
          ? (e.data.error as CodigoError)
          : 'DESCONOCIDO';
      const campos =
        codigo === 'VALIDACION' && e.success ? e.data.campos : undefined;
      throw new ApiError(grupo, codigo, campos);
    }
    return datos;
  } finally {
    clearTimeout(corte);
  }
}

function validar<T>(grupo: Grupo, esquema: z.ZodType<T>, datos: unknown): T {
  const r = esquema.safeParse(datos);
  if (!r.success) throw new ApiError(grupo, 'DESCONOCIDO');
  return r.data;
}

const token = z.string().refine(esTokenValido);
const estado = z.enum([
  'pendiente_pago',
  'confirmada',
  'cancelada',
  'reembolsada',
  'expirada',
]);
// Solo Stripe Checkout: https, host exacto, sin credenciales ni puerto.
function esUrlCheckout(valor: string): boolean {
  try {
    const u = new URL(valor);
    return (
      u.protocol === 'https:' &&
      u.hostname === 'checkout.stripe.com' &&
      u.port === '' &&
      u.username === '' &&
      u.password === ''
    );
  } catch {
    return false;
  }
}
// La URL se revisa aparte: si no es de Stripe Checkout no se abre, pero el token (que es
// válido) no se descarta, para que la reserva quede guardada en Mis reservas.
const respuestaCrear = z.object({
  token,
  url_pago: z.string(),
  expira_en: z.string(),
});

const reservaMovil: z.ZodType<ReservaMovil> = z.object({
  token,
  estado,
  nombre: z.string(),
  personas: z.number(),
  idioma: z.enum(['es', 'en']),
  total_cents: z.number(),
  deposito_cents: z.number(),
  expira_en: z.string(),
  inicia_en: z.string(),
  tour: z.object({
    slug: z.string(),
    nombre_es: z.string(),
    nombre_en: z.string(),
    punto_encuentro: z.string(),
    punto_encuentro_en: z.string(),
    imagen_url: z.string().nullable(),
  }),
  negocio: z.object({
    slug: z.string(),
    nombre: z.string(),
    whatsapp: z.string().nullable(),
    email_contacto: z.string(),
    horas_cancelacion: z.number(),
  }),
  puede_cancelar: z.boolean(),
  reembolso_si_cancela: z.boolean(),
});

const respuestaConsultar = z.object({ reservas: z.array(reservaMovil) });

const respuestaCancelar = z.object({
  estado: z.enum(['cancelada', 'reembolsada']),
  reembolso: z.boolean(),
});

export type ReservaCreada = {
  token: string;
  /** null si el servidor devolvió una URL que no es de Stripe Checkout: no se abre. */
  url_pago: string | null;
  expira_en: string;
};
export type ReservaCancelada = z.infer<typeof respuestaCancelar>;

/** POST /api/movil/reservas. Errores con textos de `Reserva.errores`. */
export async function crearReserva(
  datos: ReservaInput,
): Promise<ReservaCreada> {
  const r = await post('Reserva', '/api/movil/reservas', datos);
  const creada = validar('Reserva', respuestaCrear, r);
  return {
    ...creada,
    url_pago: esUrlCheckout(creada.url_pago) ? creada.url_pago : null,
  };
}

/**
 * POST /api/movil/reservas/consultar. Sin tokens devuelve [] sin llamar a la
 * red. Solo devuelve reservas de los tokens pedidos. Errores con textos de
 * `ReservaPagina.errores`.
 */
export async function consultarReservas(
  tokens: string[],
): Promise<ReservaMovil[]> {
  if (tokens.length === 0) return [];
  if (tokens.length > MAX_TOKENS || !tokens.every(esTokenValido)) {
    throw new ApiError('ReservaPagina', 'VALIDACION');
  }
  const r = await post('ReservaPagina', '/api/movil/reservas/consultar', {
    tokens,
  });
  const pedidos = new Set(tokens);
  return validar('ReservaPagina', respuestaConsultar, r).reservas.filter((x) =>
    pedidos.has(x.token),
  );
}

/** POST /api/movil/reservas/cancelar. Errores con textos de `ReservaPagina.errores`. */
export async function cancelarReserva(
  tokenReserva: string,
): Promise<ReservaCancelada> {
  if (!esTokenValido(tokenReserva)) {
    throw new ApiError('ReservaPagina', 'VALIDACION');
  }
  const r = await post('ReservaPagina', '/api/movil/reservas/cancelar', {
    token: tokenReserva,
  });
  return validar('ReservaPagina', respuestaCancelar, r);
}
