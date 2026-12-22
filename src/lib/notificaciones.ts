// Notificaciones locales (sección 8.7 del plano). Se construyen en el paso 11.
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
