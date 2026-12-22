// Variables de las pruebas de integración. Sin dependencias de la app: lo usan el
// globalSetup de Jest (Node puro) y las pruebas.
import { existsSync, readFileSync } from 'node:fs';
// El URL de Node, no el de React Native: este decide si se puede tocar la red.
import { URL } from 'node:url';

export type EntornoPruebas = {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
};

const HOSTS_LOCALES = ['localhost', '127.0.0.1'];

/**
 * Devuelve el origen de `valor` o lanza si no es `localhost` ni `127.0.0.1`. Estas pruebas
 * escriben y borran con service role: nunca pueden apuntar a producción.
 */
export function validarUrlLocal(valor: string | undefined): string {
  const negar = (motivo: string): never => {
    throw new Error(
      `Las pruebas de integración no corren: ${motivo}. SUPABASE_TEST_URL tiene que ser ` +
        'http://127.0.0.1:54321 o http://localhost:54321 (Supabase local, ver .env.example).',
    );
  };
  if (!valor?.trim()) return negar('falta SUPABASE_TEST_URL');
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    return negar('SUPABASE_TEST_URL no es una URL válida');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:')
    return negar('SUPABASE_TEST_URL no es http ni https');
  if (url.username || url.password)
    return negar('SUPABASE_TEST_URL no puede llevar usuario ni contraseña');
  if (!HOSTS_LOCALES.includes(url.hostname))
    return negar('SUPABASE_TEST_URL no es de esta computadora');
  return url.origin;
}

/** Lector mínimo de archivos .env: `CLAVE=valor`, comentarios con # y comillas opcionales. */
export function leerArchivoEnv(texto: string): Record<string, string> {
  const variables: Record<string, string> = {};
  for (const linea of texto.split(/\r?\n/)) {
    const partes = /^\s*([A-Za-z_]\w*)\s*=\s*(.*?)\s*$/.exec(linea);
    if (partes)
      variables[partes[1]] = partes[2].replace(/^(["'])(.*)\1$/, '$2');
  }
  return variables;
}

/** Completa `process.env` con el archivo. Lo que ya estaba en el entorno tiene prioridad. */
export function cargarArchivoEnv(ruta: string): void {
  if (!existsSync(ruta)) return;
  const variables = leerArchivoEnv(readFileSync(ruta, 'utf8'));
  for (const [clave, valor] of Object.entries(variables))
    process.env[clave] ??= valor;
}

/** Valida y devuelve el entorno. Los errores nombran la variable, nunca su valor. */
export function leerEntorno(
  env: Record<string, string | undefined> = process.env,
): EntornoPruebas {
  const url = validarUrlLocal(env.SUPABASE_TEST_URL);
  const anonKey = env.SUPABASE_TEST_ANON_KEY;
  const serviceRoleKey = env.SUPABASE_TEST_SERVICE_ROLE_KEY;
  if (!anonKey || !serviceRoleKey)
    throw new Error(
      'Las pruebas de integración no corren: falta SUPABASE_TEST_ANON_KEY o ' +
        'SUPABASE_TEST_SERVICE_ROLE_KEY (ver .env.example).',
    );
  return { url, anonKey, serviceRoleKey };
}
