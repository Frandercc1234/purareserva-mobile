// RLS vista desde el cliente de la app, contra Supabase local (paso 14). Cada "no puede"
// se compara con lo que hay de verdad en la base (service role), para no pasar en vacío.
import { consultarAgenda } from '@/hooks/useAgenda';
import { consultarNegocioPropio } from '@/hooks/useNegocioPropio';
import { consultarReservasOperador } from '@/hooks/useReservasOperador';
import { consultarSalidasProximas, consultarTours } from '@/hooks/useTours';
import type { ClienteSupabase } from '@/lib/supabase';
import {
  cerrarClientes,
  clienteAdmin,
  clienteApp,
  clienteDueno,
  crearDatos,
  enHoras,
  exigir,
  filaReserva,
} from './ayudas';

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

const SIN_PERMISO = '42501';
// Usuarios de prueba del seed del repo web.
const DUENO1 = 'dueno1@test.com';
const DUENO2 = 'dueno2@test.com';
const CLAVE_SEED = 'Prueba123!';

const admin = clienteAdmin();
const datos = crearDatos(admin);
const anon = clienteApp();
let dueno1: ClienteSupabase;
let duenoInactivo: ClienteSupabase;
let userId1: string;
let negocio1: string;
let negocio2: string;
let inactivo: { userId: string; negocioId: string };
const tour = { uno: '', dos: '', apagado: '', deInactivo: '' };
const salida = {
  uno: '',
  dos: '',
  pasada: '',
  cancelada: '',
  deApagado: '',
  deInactivo: '',
};
const reserva = { uno: '', pendiente: '', dos: '' };

async function negocioDe(cliente: { userId: string }) {
  return exigir(
    await admin
      .from('negocios')
      .select('id')
      .eq('owner_id', cliente.userId)
      .single(),
  ).id;
}

const filaReal = async (id: string) =>
  exigir(await admin.from('reservas').select('*').eq('id', id).single());

/** Sin filas o sin permiso. Cualquier otro error (red, columna mal escrita) es una falla. */
function esperarSinFilas(res: {
  data: unknown[] | null;
  error: { code: string } | null;
}) {
  if (res.error) expect(res.error.code).toBe(SIN_PERMISO);
  else expect(res.data).toEqual([]);
}

beforeAll(async () => {
  const d1 = await clienteDueno(DUENO1, CLAVE_SEED);
  const d2 = await clienteDueno(DUENO2, CLAVE_SEED);
  dueno1 = d1.cliente;
  userId1 = d1.userId;
  negocio1 = await negocioDe(d1);
  negocio2 = await negocioDe(d2);

  tour.uno = await datos.tour(negocio1);
  tour.dos = await datos.tour(negocio2);
  tour.apagado = await datos.tour(negocio1, false);
  salida.uno = await datos.salida(negocio1, tour.uno, 48);
  salida.dos = await datos.salida(negocio2, tour.dos, 48);
  salida.pasada = await datos.salida(negocio1, tour.uno, -48);
  salida.cancelada = await datos.salida(negocio1, tour.uno, 72, 'cancelada');
  salida.deApagado = await datos.salida(negocio1, tour.apagado, 48);
  reserva.uno = await datos.reserva(negocio1, salida.uno);
  reserva.pendiente = await datos.reserva(
    negocio1,
    salida.uno,
    'pendiente_pago',
  );
  reserva.dos = await datos.reserva(negocio2, salida.dos);

  const nuevo = await datos.dueno(false);
  inactivo = nuevo;
  tour.deInactivo = await datos.tour(nuevo.negocioId);
  salida.deInactivo = await datos.salida(nuevo.negocioId, tour.deInactivo, 48);
  duenoInactivo = (await clienteDueno(nuevo.email, nuevo.password)).cliente;
});

afterAll(async () => {
  try {
    await datos.limpiar();
  } finally {
    await cerrarClientes();
  }
});

describe('anon', () => {
  it('1. no lee ninguna fila de reservas', async () => {
    const { count } = await admin
      .from('reservas')
      .select('id', { count: 'exact', head: true });
    expect(count).toBeGreaterThanOrEqual(3);
    esperarSinFilas(await anon.from('reservas').select('id'));
  });

  it('2. no puede ejecutar crear_reserva', async () => {
    const hash = `prueba-rls-rpc-${datos.sufijo}`;
    const { data, error } = await anon.rpc('crear_reserva', {
      p_salida_id: salida.uno,
      p_nombre: 'Persona Inventada',
      p_email: 'persona.inventada@example.com',
      p_telefono: '+50600000000',
      p_personas: 1,
      p_idioma: 'es',
      p_token_hash: hash,
    });
    expect(data).toBeNull();
    expect(error?.code).toBe(SIN_PERMISO);
    expect(
      exigir(await admin.from('reservas').select('id').eq('token_hash', hash)),
    ).toEqual([]);
  });

  it('3. no ve un tour inactivo ni una salida pasada o cancelada', async () => {
    const tours = exigir(
      await anon.from('tours').select('id').in('id', [tour.uno, tour.apagado]),
    );
    expect(tours).toEqual([{ id: tour.uno }]);

    const ids = [salida.uno, salida.pasada, salida.cancelada];
    expect(
      exigir(await admin.from('salidas').select('id').in('id', ids)),
    ).toHaveLength(3);
    expect(
      exigir(await anon.from('salidas').select('id').in('id', ids)),
    ).toEqual([{ id: salida.uno }]);
    expect(
      exigir(await anon.from('salidas_ocupacion').select('id').in('id', ids)),
    ).toEqual([{ id: salida.uno }]);
  });

  it('8. no lee email ni teléfono de ninguna reserva', async () => {
    const real = await filaReal(reserva.uno);
    expect(real.email).toBe('persona.inventada@example.com');
    expect(real.telefono).toBe('+50600000000');

    esperarSinFilas(await anon.from('reservas').select('email, telefono'));
    esperarSinFilas(await anon.from('reservas').select('*'));
    esperarSinFilas(
      await anon.from('reservas').select('email').eq('id', reserva.uno),
    );
    // Tampoco a través de una salida que sí es pública.
    const { data, error } = await anon
      .from('salidas')
      .select('id, reservas(email, telefono)')
      .eq('id', salida.uno);
    if (error) expect(error.code).toBe(SIN_PERMISO);
    else expect(data).toEqual([{ id: salida.uno, reservas: [] }]);
  });
});

describe('dueño', () => {
  it('4. dueño1 ve sus reservas y todas son del negocio 1', async () => {
    const filas = exigir(
      await dueno1.from('reservas').select('id, negocio_id').limit(1000),
    );
    const ids = filas.map((f) => f.id);
    expect(ids).toEqual(
      expect.arrayContaining([reserva.uno, reserva.pendiente]),
    );
    expect(ids).not.toContain(reserva.dos);
    expect(new Set(filas.map((f) => f.negocio_id))).toEqual(
      new Set([negocio1]),
    );
  });

  it('5. dueño1 pidiendo las reservas del negocio 2 recibe []', async () => {
    expect((await filaReal(reserva.dos)).negocio_id).toBe(negocio2);
    expect(
      exigir(
        await dueno1.from('reservas').select('id').eq('negocio_id', negocio2),
      ),
    ).toEqual([]);
  });

  it('6. dueño1 no puede modificar una reserva propia', async () => {
    const antes = await filaReal(reserva.uno);
    esperarSinFilas(
      await dueno1
        .from('reservas')
        .update({ estado: 'cancelada', nombre: 'Cambiado' })
        .eq('id', reserva.uno)
        .select('id'),
    );
    expect(await filaReal(reserva.uno)).toEqual(antes);
  });

  it('7. no lee otro negocio inactivo, y sí el propio aunque esté inactivo', async () => {
    const ajeno = await dueno1
      .from('negocios')
      .select('id')
      .eq('id', inactivo.negocioId);
    expect(exigir(ajeno)).toEqual([]);

    const propio = await duenoInactivo
      .from('negocios')
      .select('id, activo')
      .eq('id', inactivo.negocioId);
    expect(exigir(propio)).toEqual([{ id: inactivo.negocioId, activo: false }]);
  });

  it('9. dueño1 no puede insertar ni borrar reservas', async () => {
    const fila = filaReserva(negocio1, salida.uno);
    const { error } = await dueno1.from('reservas').insert(fila);
    expect(error?.code).toBe(SIN_PERMISO);
    expect(
      exigir(
        await admin
          .from('reservas')
          .select('id')
          .eq('token_hash', fila.token_hash),
      ),
    ).toEqual([]);

    esperarSinFilas(
      await dueno1.from('reservas').delete().eq('id', reserva.uno).select('id'),
    );
    expect((await filaReal(reserva.uno)).id).toBe(reserva.uno);
  });
});

describe('consultas de la app', () => {
  it('Explorar no muestra lo de un negocio inactivo, ni con la sesión de su dueño', async () => {
    // RLS sí se lo deja leer: sin los filtros de la consulta, aparecería.
    expect(
      exigir(
        await duenoInactivo
          .from('tours')
          .select('id')
          .eq('id', tour.deInactivo),
      ),
    ).toHaveLength(1);
    expect(
      exigir(
        await duenoInactivo
          .from('salidas_ocupacion')
          .select('id')
          .eq('id', salida.deInactivo),
      ),
    ).toHaveLength(1);

    const tours = (await consultarTours(duenoInactivo)).map((t) => t.id);
    expect(tours).toContain(tour.uno);
    expect(tours).not.toContain(tour.deInactivo);

    const conSalida = (await consultarSalidasProximas(duenoInactivo)).map(
      (s) => s.tour_id,
    );
    expect(conSalida).toContain(tour.uno);
    expect(conSalida).not.toContain(tour.deInactivo);
  });

  it('Explorar muestra exactamente lo mismo con sesión que sin ella', async () => {
    const ids = async (c: ClienteSupabase) =>
      (await consultarTours(c)).map((t) => t.id).sort();
    const salidas = async (c: ClienteSupabase) =>
      (await consultarSalidasProximas(c))
        .map((s) => `${s.tour_id} ${s.inicia_en} ${s.libres}`)
        .sort();
    // dueño1 tiene un tour inactivo con una salida programada (tour.apagado).
    for (const cliente of [dueno1, duenoInactivo]) {
      expect(await ids(cliente)).toEqual(await ids(anon));
      expect(await salidas(cliente)).toEqual(await salidas(anon));
    }
  });

  it('el negocio propio es solo el de owner_id', async () => {
    const visibles = exigir(await dueno1.from('negocios').select('id'));
    expect(visibles.length).toBeGreaterThan(1); // RLS deja ver los demás activos
    expect((await consultarNegocioPropio(dueno1, userId1))?.id).toBe(negocio1);
    expect(
      (await consultarNegocioPropio(duenoInactivo, inactivo.userId))?.id,
    ).toBe(inactivo.negocioId);
  });

  it('la agenda trae solo salidas programadas del negocio en 7 días', async () => {
    const lejana = await datos.salida(negocio1, tour.uno, 24 * 8);
    const agenda = await consultarAgenda(dueno1, negocio1);
    const ids = agenda.map((s) => s.id);
    expect(ids).toContain(salida.uno);
    for (const id of [salida.dos, salida.pasada, salida.cancelada, lejana])
      expect(ids).not.toContain(id);
    // Confirmada + pendiente vigente, de 2 personas cada una.
    expect(agenda.find((s) => s.id === salida.uno)).toMatchObject({
      tour_nombre: 'Tour de prueba RLS',
      cupo: 10,
      ocupados: 4,
    });
    expect(agenda.every((s) => s.inicia_en < enHoras(24 * 7))).toBe(true);
  });

  it('las reservas del operador son del negocio, sin datos de contacto y con filtro', async () => {
    const todas = await consultarReservasOperador(dueno1, negocio1);
    const mia = todas.find((r) => r.id === reserva.uno);
    expect(Object.keys(mia ?? {}).sort()).toEqual([
      'deposito_cents',
      'estado',
      'id',
      'inicia_en',
      'nombre',
      'personas',
      'tour_nombre',
    ]);
    expect(todas.map((r) => r.id)).not.toContain(reserva.dos);

    const pendientes = await consultarReservasOperador(
      dueno1,
      negocio1,
      'pendiente_pago',
    );
    expect(pendientes.map((r) => r.id)).toContain(reserva.pendiente);
    expect(pendientes.map((r) => r.id)).not.toContain(reserva.uno);
    expect(await consultarReservasOperador(dueno1, negocio2)).toEqual([]);
  });
});
