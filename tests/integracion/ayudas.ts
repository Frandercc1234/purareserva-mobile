// Clientes y datos de las pruebas de RLS. El service role se usa solo acá, contra la base
// local, para preparar los datos, comprobar el resultado real y limpiar.
import { randomBytes, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { type ClienteSupabase, crearCliente } from '@/lib/supabase';
import type { Database } from '@/types/database';
import { leerEntorno } from './entorno';

const HORA = 60 * 60 * 1000;
export const enHoras = (horas: number) =>
  new Date(Date.now() + horas * HORA).toISOString();

/** Falla con el error de la base en vez de seguir con datos incompletos. */
export function exigir<R extends { data: unknown; error: unknown }>(
  res: R,
): NonNullable<Extract<R, { error: null }>['data']> {
  if (res.error) throw new Error(JSON.stringify(res.error));
  if (res.data === null || res.data === undefined) throw new Error('Sin datos');
  return res.data as NonNullable<Extract<R, { error: null }>['data']>;
}

const abiertos: ClienteSupabase[] = [];

/** Cliente de la app (mismo `crearCliente`) con la sesión en memoria. */
export function clienteApp(): ClienteSupabase {
  const { url, anonKey } = leerEntorno();
  const memoria = new Map<string, string>();
  const cliente = crearCliente(url, anonKey, {
    getItem: (clave) => memoria.get(clave) ?? null,
    setItem: (clave, valor) => void memoria.set(clave, valor),
    removeItem: (clave) => void memoria.delete(clave),
  });
  abiertos.push(cliente);
  return cliente;
}

export async function clienteDueno(email: string, password: string) {
  const cliente = clienteApp();
  const { user } = exigir(
    await cliente.auth.signInWithPassword({ email, password }),
  );
  return { cliente, userId: user.id };
}

export function clienteAdmin(): ClienteSupabase {
  const { url, serviceRoleKey } = leerEntorno();
  return createClient<Database>(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function cerrarClientes() {
  await Promise.all(abiertos.map((c) => c.auth.dispose()));
}

/** Crea datos con service role, anota cada id y borra solo eso con `limpiar`. */
export function crearDatos(admin: ClienteSupabase) {
  const sufijo = randomBytes(4).toString('hex');
  const ids = {
    reservas: [] as string[],
    salidas: [] as string[],
    tours: [] as string[],
    negocios: [] as string[],
    usuarios: [] as string[],
  };

  return {
    sufijo,

    /** Dueño nuevo con su negocio, para no tocar los del seed. */
    async dueno(activo: boolean) {
      const email = `prueba-rls-${sufijo}@example.com`;
      const password = randomBytes(18).toString('base64url');
      const { user } = exigir(
        await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
        }),
      );
      ids.usuarios.push(user.id);
      const negocio = exigir(
        await admin
          .from('negocios')
          .insert({
            owner_id: user.id,
            slug: `prueba-rls-${sufijo}`,
            nombre: 'Negocio de prueba RLS',
            email_contacto: email,
            activo,
          })
          .select('id')
          .single(),
      );
      ids.negocios.push(negocio.id);
      return { email, password, userId: user.id, negocioId: negocio.id };
    },

    async tour(negocioId: string, activo = true) {
      const tour = exigir(
        await admin
          .from('tours')
          .insert({
            negocio_id: negocioId,
            slug: `prueba-rls-${sufijo}-${ids.tours.length}`,
            nombre_es: 'Tour de prueba RLS',
            nombre_en: 'RLS test tour',
            precio_cents: 5000,
            duracion_min: 60,
            cupo_default: 10,
            activo,
          })
          .select('id')
          .single(),
      );
      ids.tours.push(tour.id);
      return tour.id;
    },

    async salida(
      negocioId: string,
      tourId: string,
      horas: number,
      estado: 'programada' | 'cancelada' = 'programada',
    ) {
      const salida = exigir(
        await admin
          .from('salidas')
          .insert({
            negocio_id: negocioId,
            tour_id: tourId,
            inicia_en: enHoras(horas),
            cupo: 10,
            estado,
          })
          .select('id')
          .single(),
      );
      ids.salidas.push(salida.id);
      return salida.id;
    },

    async reserva(
      negocioId: string,
      salidaId: string,
      estado: Database['public']['Enums']['estado_reserva'] = 'confirmada',
    ) {
      const reserva = exigir(
        await admin
          .from('reservas')
          .insert(filaReserva(negocioId, salidaId, estado))
          .select('id')
          .single(),
      );
      ids.reservas.push(reserva.id);
      return reserva.id;
    },

    /** Intenta borrar todo aunque algo falle, y al final informa los errores. */
    async limpiar() {
      const errores: unknown[] = [];
      for (const tabla of [
        'reservas',
        'salidas',
        'tours',
        'negocios',
      ] as const) {
        if (ids[tabla].length === 0) continue;
        const { error } = await admin.from(tabla).delete().in('id', ids[tabla]);
        if (error) errores.push(error);
      }
      for (const id of ids.usuarios) {
        const { error } = await admin.auth.admin.deleteUser(id);
        if (error) errores.push(error);
      }
      if (errores.length > 0)
        throw new Error(`Limpieza incompleta: ${JSON.stringify(errores)}`);
    },
  };
}

/** Reserva inventada. El hash es aleatorio: ningún token real le corresponde. */
export function filaReserva(
  negocioId: string,
  salidaId: string,
  estado: Database['public']['Enums']['estado_reserva'] = 'confirmada',
) {
  return {
    negocio_id: negocioId,
    salida_id: salidaId,
    nombre: 'Persona Inventada',
    email: 'persona.inventada@example.com',
    telefono: '+50600000000',
    personas: 2,
    total_cents: 10000,
    deposito_cents: 3000,
    estado,
    token_hash: `prueba-rls-${randomUUID()}`,
    expira_en: enHoras(1),
  };
}
