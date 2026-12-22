// Notificaciones locales (sección 8.7 del plano). Se construyen en el paso 11.
//
// Nota para el paso 11: el plano guarda `pr.notificaciones` como `{ [token]: id }` en
// AsyncStorage, que no está cifrado. Para no sacar tokens de SecureStore conviene usar la
// huella (`huellaToken`) como clave. Por eso estas funciones ya reciben la huella.
import type { ReservaGuardada } from '@/lib/misReservas';
import type { ReservaMovil } from '@/types/reserva';

/**
 * Único punto donde se avisa que una reserva quedó confirmada (lo llama la pantalla de
 * reservar cuando la consulta de estado pasa a 'confirmada').
 *
 * Paso 11: pedir el permiso la primera vez, disparar la notificación de confirmación y
 * programar el recordatorio. Hoy no hace nada.
 */
export function alConfirmarReserva(reserva: ReservaMovil): void {
  void reserva;
}

/**
 * Se llama después de cancelar una reserva desde la app (detalle, `CancelarReserva`).
 *
 * Paso 11: cancelar el recordatorio programado de esa reserva y borrarlo de
 * `pr.notificaciones`. Hoy no hace nada.
 */
export function alCancelarReserva(huella: string): void {
  void huella;
}

/**
 * Reconciliación al abrir Mis reservas (lo llama `useMisReservas` cada vez que llegan datos
 * nuevos del servidor, nunca con los de la caché sin conexión).
 *
 * Paso 11: programar los recordatorios que falten de reservas confirmadas y cancelar los de
 * reservas que ya no están confirmadas o que ya no están guardadas. Hoy no hace nada.
 */
export function reconciliarRecordatorios(
  reservas: readonly ReservaGuardada[],
): void {
  void reservas;
}

export type EstadoRecordatorio = 'seProgramara' | 'sin';

/**
 * Texto de recordatorio del detalle. Provisorio hasta el paso 11: dice que se programará
 * para las confirmadas con la salida por delante y "sin recordatorio" para el resto. En el
 * paso 11 debe mirar si el recordatorio de verdad quedó programado (y si hay permiso).
 */
export function estadoRecordatorio(
  reserva: Pick<ReservaGuardada, 'estado' | 'inicia_en'>,
  ahora = Date.now(),
): EstadoRecordatorio {
  return reserva.estado === 'confirmada' &&
    Date.parse(reserva.inicia_en) > ahora
    ? 'seProgramara'
    : 'sin';
}
