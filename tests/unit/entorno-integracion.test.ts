import {
  leerArchivoEnv,
  leerEntorno,
  validarUrlLocal,
} from '../integracion/entorno';

describe('validarUrlLocal (las pruebas de RLS nunca tocan producción)', () => {
  it.each([
    ['http://127.0.0.1:54321', 'http://127.0.0.1:54321'],
    ['http://localhost:54321/', 'http://localhost:54321'],
    ['https://LOCALHOST:54321/rest/v1', 'https://localhost:54321'],
  ])('acepta %s', (valor, origen) => {
    expect(validarUrlLocal(valor)).toBe(origen);
  });

  it.each([
    undefined,
    '',
    '   ',
    'localhost',
    'localhost:54321',
    '127.0.0.1:54321',
    'https://abcdefghij.supabase.co',
    'http://localhost.evil.com',
    'http://127.0.0.1.evil.com',
    'http://evil-localhost',
    'http://127.0.0.1@evil.com',
    'http://localhost:54321@evil.com',
    'http://evil.com/?u=http://localhost',
    'http://evil.com#127.0.0.1',
    'http://evil.com\\@localhost',
    'http://usuario:clave@localhost:54321',
    'http://0.0.0.0:54321',
    'http://10.0.2.2:54321',
    'http://[::1]:54321',
    'ftp://localhost',
    'file://localhost/etc',
  ])('rechaza %s', (valor) => {
    expect(() => validarUrlLocal(valor)).toThrow(/no corren/);
  });
});

describe('leerEntorno', () => {
  const env = {
    SUPABASE_TEST_URL: 'http://127.0.0.1:54321',
    SUPABASE_TEST_ANON_KEY: 'anon-inventada',
    SUPABASE_TEST_SERVICE_ROLE_KEY: 'service-inventada',
  };

  it('devuelve las tres variables', () => {
    expect(leerEntorno(env)).toEqual({
      url: 'http://127.0.0.1:54321',
      anonKey: 'anon-inventada',
      serviceRoleKey: 'service-inventada',
    });
  });

  it('falla si falta una clave, sin mostrar la otra', () => {
    const faltante = { ...env, SUPABASE_TEST_ANON_KEY: '' };
    expect(() => leerEntorno(faltante)).toThrow(/SUPABASE_TEST_ANON_KEY/);
    expect(() => leerEntorno(faltante)).not.toThrow(/service-inventada/);
  });
});

it('leerArchivoEnv lee claves, comillas y comentarios', () => {
  expect(leerArchivoEnv('# nota\r\nA=1\r\n B = "dos=2" \n#C=3\nD=\n')).toEqual({
    A: '1',
    B: 'dos=2',
    D: '',
  });
});
