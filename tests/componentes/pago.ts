// Datos y simulaciones compartidas por las pruebas del paso 9 (reservar y pagar).
// El token es inventado: 43 caracteres con el formato de los reales, nunca uno de verdad.
import type { SalidaReserva } from '@/hooks/useSalida';
import type { ReservaMovil } from '@/types/reserva';

export const SITIO = 'https://sitio.test';
export const TOKEN = 'tokenDePruebaInventadoNoEsReal_'.padEnd(43, 'Z');
export const URL_PAGO = 'https://checkout.stripe.com/c/pay/cs_test_inventado';
export const ID_SALIDA = '11111111-1111-4111-8111-111111111111';

export const salidaCanopy: SalidaReserva = {
  id: ID_SALIDA,
  // 22 de diciembre de 2026, 10:30 en Costa Rica.
  inicia_en: '2037-12-22T16:30:00Z',
  estado: 'programada',
  libres: 10,
  tour: {
    slug: 'canopy-rincon',
    nombre_es: 'Canopy en el Rincón',
    nombre_en: 'Rincón Canopy',
    precio_cents: 6500,
  },
  negocio: {
    slug: 'aventuras-rincon',
    nombre: 'Aventuras Rincón',
    deposito_pct: 30,
  },
};

export function reservaMovil(
  estado: ReservaMovil['estado'],
  token = TOKEN,
): ReservaMovil {
  return {
    token,
    estado,
    nombre: 'Laura Jiménez',
    personas: 2,
    idioma: 'es',
    total_cents: 13000,
    deposito_cents: 3900,
    expira_en: '2099-01-01T00:00:00Z',
    inicia_en: salidaCanopy.inicia_en,
    tour: {
      slug: 'canopy-rincon',
      nombre_es: 'Canopy en el Rincón',
      nombre_en: 'Rincón Canopy',
      punto_encuentro: 'Entrada principal del parque',
      punto_encuentro_en: 'Main park entrance',
      imagen_url: null,
    },
    negocio: {
      slug: 'aventuras-rincon',
      nombre: 'Aventuras Rincón',
      whatsapp: null,
      email_contacto: 'contacto@ejemplo.test',
      horas_cancelacion: 24,
    },
    puede_cancelar: estado === 'confirmada',
    reembolso_si_cancela: estado === 'confirmada',
  };
}

type Respuesta = { ok: boolean; status: number; json: () => Promise<unknown> };

export const responder = (status: number, cuerpo: unknown): Respuesta => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => cuerpo,
});

/**
 * `fetch` simulado de las rutas /api/movil. Nunca sale a la red: ninguna prueba crea
 * reservas reales.
 */
export function servidorSimulado() {
  const estado = {
    crear: async (): Promise<Respuesta> =>
      responder(200, {
        token: TOKEN,
        url_pago: URL_PAGO,
        expira_en: '2099-01-01T00:00:00Z',
      }),
    estadoReserva: 'pendiente_pago' as ReservaMovil['estado'],
  };
  const fetchMock = jest.fn(async (url: string) => {
    if (url === `${SITIO}/api/movil/reservas`) return estado.crear();
    if (url === `${SITIO}/api/movil/reservas/consultar`) {
      return responder(200, { reservas: [reservaMovil(estado.estadoReserva)] });
    }
    throw new Error(`Ruta no simulada: ${url}`);
  });
  const llamadas = (ruta: string) =>
    fetchMock.mock.calls.filter(([u]) => u === `${SITIO}${ruta}`).length;
  return {
    estado,
    fetchMock,
    crearLlamadas: () => llamadas('/api/movil/reservas'),
    consultarLlamadas: () => llamadas('/api/movil/reservas/consultar'),
  };
}
