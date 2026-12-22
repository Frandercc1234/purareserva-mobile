import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const RAIZ = join(__dirname, '..', '..');

function archivos(carpeta: string): string[] {
  return readdirSync(join(RAIZ, carpeta), { withFileTypes: true }).flatMap(
    (e) => {
      const ruta = join(carpeta, e.name);
      return e.isDirectory() ? archivos(ruta) : [ruta];
    },
  );
}

// Todo lo de src/ y app/ termina en el teléfono de cualquiera.
it('la service role y las variables de prueba nunca entran en src/ ni en app/', () => {
  const todos = [...archivos('src'), ...archivos('app')];
  expect(todos.length).toBeGreaterThan(50);
  const conSecretos = todos.filter((ruta) =>
    /service_?role|SUPABASE_TEST_|sb_secret_/i.test(
      readFileSync(join(RAIZ, ruta), 'utf8'),
    ),
  );
  expect(conSecretos).toEqual([]);
});

it('.env.test está en .gitignore', () => {
  const lineas = readFileSync(join(RAIZ, '.gitignore'), 'utf8').split(/\r?\n/);
  expect(lineas).toContain('.env.test');
});
