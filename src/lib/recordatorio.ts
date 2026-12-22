// Hora del recordatorio de una reserva (sección 8.7 del plano). Función pura.
//
// El recordatorio va el día anterior a la salida, a las 18:00 hora de Costa Rica. Costa
// Rica está en UTC-6 todo el año (no tiene horario de verano), así que se calcula con
// aritmética de UTC, sin depender de la zona horaria del teléfono ni de Intl.

const DESFASE_CR_MS = 6 * 60 * 60 * 1000;

/**
 * Instante del recordatorio: el día anterior a la salida (día calendario de Costa Rica) a
 * las 18:00 de Costa Rica. Devuelve null si esa hora ya pasó (o es exactamente ahora) o si
 * `iniciaEn` no es una fecha válida.
 *
 * Las 18:00 de Costa Rica del día D-1 son las 00:00 UTC del día D, donde D es el día de la
 * salida visto en Costa Rica. Por ejemplo, una salida a las 02:00 UTC del 10 de enero es
 * a las 20:00 del 9 de enero en Costa Rica: D es el 9 y el recordatorio va el 8 a las
 * 18:00 (00:00 UTC del 9). `Date.UTC` resuelve solo los cambios de mes y de año.
 */
export function horaRecordatorio(
  iniciaEn: string,
  ahora: Date = new Date(),
): Date | null {
  const inicio = Date.parse(iniciaEn);
  if (Number.isNaN(inicio)) return null;
  // Mismo instante corrido a la hora local de Costa Rica: sus campos UTC son los de CR.
  const enCR = new Date(inicio - DESFASE_CR_MS);
  const recordatorio = new Date(
    Date.UTC(enCR.getUTCFullYear(), enCR.getUTCMonth(), enCR.getUTCDate()),
  );
  return recordatorio.getTime() > ahora.getTime() ? recordatorio : null;
}
