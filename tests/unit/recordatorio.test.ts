import { horaRecordatorio } from '@/lib/recordatorio';

// Costa Rica es UTC-6 todo el año: las 18:00 de CR son las 00:00 UTC del día siguiente.
const cr = (fechaHora: string) => new Date(`${fechaHora}-06:00`);

describe('horaRecordatorio', () => {
  it('salida en 3 días: el día anterior a las 18:00 de Costa Rica', () => {
    const ahora = cr('2026-12-21T10:00:00');
    const r = horaRecordatorio('2026-12-24T14:00:00Z', ahora); // 24-dic 08:00 CR
    expect(r?.toISOString()).toBe(cr('2026-12-23T18:00:00').toISOString());
    expect(r?.toISOString()).toBe('2026-12-24T00:00:00.000Z');
  });

  it('salida mañana a las 08:00 consultada hoy a las 19:00: null (ya pasó)', () => {
    const ahora = cr('2026-12-21T19:00:00');
    expect(
      horaRecordatorio(cr('2026-12-22T08:00:00').toISOString(), ahora),
    ).toBeNull();
  });

  it('salida mañana consultada hoy a las 17:59: todavía hay recordatorio a las 18:00', () => {
    const ahora = cr('2026-12-21T17:59:00');
    expect(
      horaRecordatorio(cr('2026-12-22T08:00:00').toISOString(), ahora),
    ).toEqual(cr('2026-12-21T18:00:00'));
  });

  it('exactamente a la hora del recordatorio cuenta como pasada', () => {
    const ahora = cr('2026-12-21T18:00:00');
    expect(
      horaRecordatorio(cr('2026-12-22T08:00:00').toISOString(), ahora),
    ).toBeNull();
  });

  it('cambio de mes', () => {
    const ahora = cr('2027-02-20T12:00:00');
    expect(
      horaRecordatorio(cr('2027-03-01T08:00:00').toISOString(), ahora),
    ).toEqual(cr('2027-02-28T18:00:00'));
  });

  it('cambio de mes en año bisiesto', () => {
    const ahora = cr('2028-02-20T12:00:00');
    expect(
      horaRecordatorio(cr('2028-03-01T08:00:00').toISOString(), ahora),
    ).toEqual(cr('2028-02-29T18:00:00'));
  });

  it('cambio de año', () => {
    const ahora = cr('2026-12-21T12:00:00');
    expect(
      horaRecordatorio(cr('2027-01-01T08:00:00').toISOString(), ahora),
    ).toEqual(cr('2026-12-31T18:00:00'));
  });

  it('salida de madrugada UTC (noche del día anterior en Costa Rica)', () => {
    // 10-ene 02:00 UTC = 9-ene 20:00 en CR: el recordatorio va el 8 a las 18:00 de CR,
    // no el 9 (que sería si se usara el día UTC).
    const ahora = cr('2027-01-01T12:00:00');
    expect(horaRecordatorio('2027-01-10T02:00:00Z', ahora)).toEqual(
      cr('2027-01-08T18:00:00'),
    );
  });

  it('salida a las 00:30 de Costa Rica: el día anterior a las 18:00', () => {
    const ahora = cr('2027-01-01T12:00:00');
    expect(
      horaRecordatorio(cr('2027-01-10T00:30:00').toISOString(), ahora),
    ).toEqual(cr('2027-01-09T18:00:00'));
  });

  it('fecha inválida: null', () => {
    expect(horaRecordatorio('no es una fecha', new Date())).toBeNull();
  });
});
