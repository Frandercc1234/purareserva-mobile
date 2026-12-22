import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createClient,
  type SupabaseClient,
  type SupportedStorage,
} from '@supabase/supabase-js';
import 'react-native-url-polyfill/auto';
import type { Database } from '@/types/database';

export type ClienteSupabase = SupabaseClient<Database>;

/** Clave de la sesión en el almacenamiento: la misma que supabase-js usa por defecto. */
export function claveSesion(url: string): string {
  return `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
}

/**
 * Cliente con la anon key (pública por diseño) y la sesión del dueño en AsyncStorage.
 * SecureStore tiene un límite de tamaño por valor que la sesión puede pasar.
 * `almacenamiento` solo lo cambian las pruebas de integración (una sesión por cliente).
 */
export function crearCliente(
  url: string,
  anonKey: string,
  almacenamiento: SupportedStorage = AsyncStorage,
): ClienteSupabase {
  return createClient<Database>(url, anonKey, {
    auth: {
      storage: almacenamiento,
      storageKey: claveSesion(url),
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
}

let cliente: ClienteSupabase | undefined;

/** Cliente de la app. Falla con un mensaje claro si faltan las variables de entorno. */
export function obtenerSupabase(): ClienteSupabase {
  if (!cliente) {
    const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) {
      throw new Error(
        'Faltan EXPO_PUBLIC_SUPABASE_URL o EXPO_PUBLIC_SUPABASE_ANON_KEY (ver .env.example).',
      );
    }
    cliente = crearCliente(url, anonKey);
  }
  return cliente;
}
