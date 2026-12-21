import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import 'react-native-url-polyfill/auto';
import type { Database } from '@/types/database';

/**
 * Cliente con la anon key (pública por diseño) y la sesión del dueño en AsyncStorage.
 * SecureStore tiene un límite de tamaño por valor que la sesión puede pasar.
 */
export function crearCliente(url: string, anonKey: string) {
  return createClient<Database>(url, anonKey, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
}

let cliente: SupabaseClient<Database> | undefined;

/** Cliente de la app. Falla con un mensaje claro si faltan las variables de entorno. */
export function obtenerSupabase(): SupabaseClient<Database> {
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
