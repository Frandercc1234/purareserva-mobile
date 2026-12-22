import { join } from 'node:path';
import { cargarArchivoEnv, leerEntorno } from './entorno';

/** globalSetup de Jest: si lanza, no corre ninguna prueba ni se toca la red. */
export default function preparar(): void {
  cargarArchivoEnv(join(__dirname, '..', '..', '.env.test'));
  const { url, anonKey } = leerEntorno();
  // Aunque una prueba use el cliente de la app, nunca llega a producción.
  process.env.EXPO_PUBLIC_SUPABASE_URL = url;
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = anonKey;
}
