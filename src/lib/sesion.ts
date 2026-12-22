// Sesión del dueño (paso 14). Vive fuera de React para que haya un solo oyente de Supabase
// Auth y de AppState en toda la app. `instalarSesion` se llama una vez, desde app/_layout.tsx.
//
// La sesión guardada en el teléfono decide qué se muestra; los permisos los hace cumplir RLS
// en el servidor. Por eso, al abrir la app sin conexión con el token vencido, el dueño sigue
// viendo su agenda guardada. La sesión termina solo con "Cerrar sesión" o si el servidor
// rechaza la renovación.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { borrarDatosOperador, queryClient } from '@/lib/query';
import {
  claveSesion,
  type ClienteSupabase,
  obtenerSupabase,
} from '@/lib/supabase';
import { loginSchema } from '@/lib/validaciones';

export type UsuarioDueno = { id: string; email: string };

export type EstadoSesion = {
  estado: 'cargando' | 'sin-sesion' | 'con-sesion';
  usuario: UsuarioDueno | null;
  avisoSesion: 'expirada' | null;
};

export type ResultadoLogin =
  | { ok: true }
  | { ok: false; error: 'CREDENCIALES' | 'SIN_CONEXION' | 'DESCONOCIDO' };

/** Lo máximo que "Cerrar sesión" espera a la red antes de borrar la sesión por su cuenta. */
export const ESPERA_CIERRE_MS = 3000;

let actual: EstadoSesion = {
  estado: 'cargando',
  usuario: null,
  avisoSesion: null,
};
const oyentes = new Set<() => void>();
/** Cierre en curso: hasta que `signOut` termina se ignoran los eventos de la sesión vieja. */
let cierre: Promise<void> | null = null;

export function leerEstadoSesion(): EstadoSesion {
  return actual;
}

export function suscribirSesion(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

/**
 * Borra de la caché los datos de operador que no son de la sesión actual. Se llama también
 * al restaurar la caché guardada, que puede terminar después de saberse la sesión.
 */
export function borrarDatosAjenos(): void {
  if (actual.estado !== 'cargando')
    borrarDatosOperador(queryClient, actual.usuario?.id ?? null);
}

function fijar(
  usuario: UsuarioDueno | null,
  avisoSesion: EstadoSesion['avisoSesion'] = null,
): void {
  const estado = usuario ? 'con-sesion' : 'sin-sesion';
  if (
    actual.estado === estado &&
    actual.usuario?.id === usuario?.id &&
    actual.usuario?.email === usuario?.email &&
    actual.avisoSesion === avisoSesion
  )
    return;
  actual = { estado, usuario, avisoSesion };
  // Primero la caché y después el aviso: ninguna pantalla se dibuja con datos ajenos.
  borrarDatosAjenos();
  oyentes.forEach((oyente) => oyente());
}

const aUsuario = (u: { id: string; email?: string }): UsuarioDueno => ({
  id: u.id,
  email: u.email ?? '',
});

function claveGuardada(): string {
  return claveSesion(process.env.EXPO_PUBLIC_SUPABASE_URL ?? '');
}

/** Usuario de la sesión guardada en el teléfono, aunque su token esté vencido. */
async function usuarioGuardado(): Promise<UsuarioDueno | null> {
  try {
    const texto = await AsyncStorage.getItem(claveGuardada());
    const sesion = texto ? JSON.parse(texto) : null;
    return typeof sesion?.user?.id === 'string' && sesion.refresh_token
      ? aUsuario(sesion.user)
      : null;
  } catch {
    return null;
  }
}

async function borrarSesionGuardada(): Promise<void> {
  try {
    await AsyncStorage.removeItem(claveGuardada());
  } catch {
    // Sin acceso al almacenamiento no hay nada más que hacer; la pantalla ya está sin sesión.
  }
}

/**
 * Escucha los cambios de sesión y renueva el token solo con la app en primer plano (patrón
 * de Supabase para React Native; en la web supabase-js ya lo hace con la visibilidad de la
 * pestaña). Devuelve la función que quita los oyentes.
 */
export function instalarSesion(): () => void {
  let supabase: ClienteSupabase;
  try {
    supabase = obtenerSupabase();
  } catch {
    // Faltan las variables de entorno: cada pantalla ya muestra su error de carga.
    fijar(null);
    return () => undefined;
  }

  const { data } = supabase.auth.onAuthStateChange((evento, sesion) => {
    if (cierre) return;
    if (sesion) {
      fijar(aUsuario(sesion.user));
    } else if (evento === 'SIGNED_OUT' && actual.estado !== 'sin-sesion') {
      // No lo pidió el usuario: el servidor rechazó la renovación del token.
      fijar(null, 'expirada');
    }
    // INITIAL_SESSION sin sesión no alcanza para cerrar: también llega sin conexión con el
    // token vencido. Si la sesión se perdió de verdad, llega SIGNED_OUT.
  });

  void usuarioGuardado().then((usuario) => {
    if (actual.estado === 'cargando') fijar(usuario);
  });

  const appState =
    Platform.OS === 'web'
      ? null
      : AppState.addEventListener('change', (estado) => {
          if (estado === 'active') void supabase.auth.startAutoRefresh();
          else void supabase.auth.stopAutoRefresh();
        });

  return () => {
    data.subscription.unsubscribe();
    appState?.remove();
  };
}

export async function iniciarSesion(
  email: string,
  password: string,
): Promise<ResultadoLogin> {
  const datos = loginSchema.safeParse({ email: email.trim(), password });
  if (!datos.success) return { ok: false, error: 'CREDENCIALES' };
  try {
    // Un cierre anterior que siga esperando a la red podría borrar la sesión nueva.
    if (cierre) await cierre;
    const { data, error } = await obtenerSupabase().auth.signInWithPassword(
      datos.data,
    );
    if (error) {
      if (error.code === 'invalid_credentials')
        return { ok: false, error: 'CREDENCIALES' };
      // status 0: no hubo respuesta. Un 5xx también es "reintentable", pero hay conexión.
      return {
        ok: false,
        error:
          isAuthRetryableFetchError(error) && !error.status
            ? 'SIN_CONEXION'
            : 'DESCONOCIDO',
      };
    }
    fijar(aUsuario(data.user));
    return { ok: true };
  } catch {
    return { ok: false, error: 'DESCONOCIDO' };
  }
}

/**
 * Cierra la sesión de este teléfono. La pantalla y la caché cambian enseguida; avisarle al
 * servidor es lo único que necesita red y nunca impide cerrar. Nunca rechaza.
 */
export async function cerrarSesion(): Promise<void> {
  if (cierre) return;

  const salida = (async () => {
    try {
      await obtenerSupabase().auth.signOut({ scope: 'local' });
    } catch {
      // Sin red o con error del servidor: la sesión local se borra igual, abajo.
    }
    await borrarSesionGuardada();
  })();
  cierre = salida.finally(() => {
    cierre = null;
  });
  fijar(null);

  // Sin conexión y con el token vencido, signOut reintenta la renovación hasta 30 s antes
  // de borrar la sesión: se la borra acá sin esperar tanto.
  let reloj: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    salida,
    new Promise<void>((listo) => {
      reloj = setTimeout(listo, ESPERA_CIERRE_MS);
    }),
  ]);
  clearTimeout(reloj);
  await borrarSesionGuardada();
}

/**
 * Corre una consulta del operador solo si la sesión es la de `userId`, antes y después.
 * - Sin token válido, supabase-js consulta como anon: RLS devolvería una lista vacía que
 *   parecería "no hay reservas". Acá es un error, y se conserva lo que ya se veía.
 * - Si la sesión cambió mientras tanto, la respuesta se descarta.
 */
export async function consultarComoDueno<T>(
  userId: string,
  consulta: (supabase: ClienteSupabase) => Promise<T>,
): Promise<T> {
  const supabase = obtenerSupabase();
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (data.session?.user.id !== userId) throw new Error('SESION_CAMBIADA');
  const resultado = await consulta(supabase);
  if (actual.usuario?.id !== userId) throw new Error('SESION_CAMBIADA');
  return resultado;
}
