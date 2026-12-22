// Mis reservas (paso 10): lo que se guarda en la caché y cómo se ordena y se muestra.
//
// Seguridad: la caché de TanStack Query se guarda en el teléfono (`pr.query`, AsyncStorage,
// sin cifrar). Por eso la respuesta de /api/movil/reservas/consultar se convierte a
// `ReservaGuardada` ANTES de entrar a la caché: sin `token`, con una huella corta en su
// lugar. El token solo vive en SecureStore (`almacen.ts`) y en memoria.
import type { VarianteBadge } from '@/components/ui/Badge';
import { huellaToken } from '@/lib/almacen';
import { formatearDia, formatearHora } from '@/lib/fechas';
import { type Idioma, t } from '@/lib/i18n';
import type { ReservaMovil } from '@/types/reserva';

/** Reserva sin token, tal como queda en la caché. `huella` = `huellaToken(token)`. */
export type ReservaGuardada = Omit<ReservaMovil, 'token'> & { huella: string };

export function sinToken(reserva: ReservaMovil): ReservaGuardada {
  const { token, ...resto } = reserva;
  return { ...resto, huella: huellaToken(token) };
}

/**
 * Próximas primero (la más cercana arriba) y después las que ya empezaron, de la más
 * reciente a la más vieja. No cambia el arreglo original.
 */
export function ordenarReservas(
  reservas: readonly ReservaGuardada[],
  ahora = Date.now(),
): ReservaGuardada[] {
  const inicio = (r: ReservaGuardada) => Date.parse(r.inicia_en);
  const proximas = reservas
    .filter((r) => inicio(r) > ahora)
    .sort((a, b) => inicio(a) - inicio(b));
  const pasadas = reservas
    .filter((r) => !(inicio(r) > ahora))
    .sort((a, b) => inicio(b) - inicio(a));
  return [...proximas, ...pasadas];
}

const VARIANTE: Record<ReservaMovil['estado'], VarianteBadge> = {
  confirmada: 'exito',
  pendiente_pago: 'aviso',
  cancelada: 'neutro',
  reembolsada: 'neutro',
  expirada: 'neutro',
};

export function varianteEstado(estado: ReservaMovil['estado']): VarianteBadge {
  return VARIANTE[estado];
}

export function textoEstado(
  estado: ReservaMovil['estado'],
  idioma: Idioma,
): string {
  return t(`ReservaPagina.estados.${estado}`, {}, idioma);
}

const NOTA: Partial<Record<ReservaMovil['estado'], string>> = {
  pendiente_pago: 'ReservaPagina.notaPendiente',
  cancelada: 'ReservaPagina.notaCancelada',
  reembolsada: 'ReservaPagina.notaReembolsada',
  expirada: 'ReservaPagina.notaExpirada',
};

/** Nota por estado (textos de `ReservaPagina` de la web). La confirmada no lleva nota. */
export function notaEstado(
  estado: ReservaMovil['estado'],
  idioma: Idioma,
): string | null {
  const clave = NOTA[estado];
  return clave ? t(clave, {}, idioma) : null;
}

/** Etiqueta del depósito: pagado si la reserva llegó a confirmarse, a pagar si no. */
export function etiquetaDeposito(
  estado: ReservaMovil['estado'],
  idioma: Idioma,
): string {
  return estado === 'pendiente_pago' || estado === 'expirada'
    ? t('Reserva.depositoCorto', {}, idioma)
    : t('ReservaPagina.deposito', {}, idioma);
}

export function nombreTour(
  r: Pick<ReservaGuardada, 'tour'>,
  idioma: Idioma,
): string {
  return idioma === 'en' ? r.tour.nombre_en : r.tour.nombre_es;
}

export function puntoEncuentro(
  r: Pick<ReservaGuardada, 'tour'>,
  idioma: Idioma,
): string {
  return idioma === 'en' && r.tour.punto_encuentro_en
    ? r.tour.punto_encuentro_en
    : r.tour.punto_encuentro;
}

/**
 * Lo que lee el lector de pantalla de la tarjeta, como una sola unidad:
 * "Confirmada. Canopy en el Rincón, Aventuras Rincón, miércoles, 23 de diciembre, 8:00, 2 personas".
 */
export function etiquetaReserva(r: ReservaGuardada, idioma: Idioma): string {
  const fecha = `${formatearDia(r.inicia_en, idioma)}, ${formatearHora(r.inicia_en, idioma)}`;
  const personas = t('Reserva.cantPersonas', { n: r.personas }, idioma);
  return `${textoEstado(r.estado, idioma)}. ${nombreTour(r, idioma)}, ${r.negocio.nombre}, ${fecha}, ${personas}`;
}
