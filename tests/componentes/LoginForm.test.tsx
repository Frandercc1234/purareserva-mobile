import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';
import { LoginForm } from '@/components/operador/LoginForm';
import { textoAnunciadoWeb } from '@/lib/anuncios';
import type { ResultadoLogin } from '@/lib/sesion';

let mockConectado = true;
jest.mock('@/hooks/useConexion', () => ({
  useConexion: () => mockConectado,
}));

let anunciar: jest.SpyInstance;
let anunciarEnCola: jest.SpyInstance;
const ENTRAR = { name: 'Entrar' };

async function mostrar(
  iniciarSesion: jest.Mock = jest.fn(async () => ({ ok: true })),
  avisoSesion: 'expirada' | null = null,
) {
  await render(
    <LoginForm
      idioma="es"
      iniciarSesion={iniciarSesion}
      avisoSesion={avisoSesion}
    />,
  );
  return iniciarSesion;
}

beforeEach(() => {
  mockConectado = true;
  Platform.OS = 'ios';
  anunciar = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => {});
  anunciarEnCola = jest
    .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
    .mockImplementation(() => {});
});
afterEach(() => {
  anunciar.mockRestore();
  anunciarEnCola.mockRestore();
});

describe('LoginForm', () => {
  it('vacío muestra los errores, los anuncia una vez y no llama a iniciarSesion', async () => {
    const iniciar = await mostrar();
    await fireEvent.press(screen.getByRole('button', ENTRAR));

    expect(screen.getByText('Ingresá un correo válido')).toBeOnTheScreen();
    expect(screen.getByText('Ingresá tu contraseña')).toBeOnTheScreen();
    expect(iniciar).not.toHaveBeenCalled();
    expect(anunciarEnCola).toHaveBeenCalledTimes(1);
    expect(anunciarEnCola).toHaveBeenCalledWith(
      'Revisá: Correo electrónico, Contraseña',
      { queue: true },
    );
  });

  it('el primer campo con error recibe el foco', async () => {
    const foco = jest.spyOn(
      require('react-native').TextInput.prototype,
      'focus',
    );
    await mostrar();
    await fireEvent.press(screen.getByRole('button', ENTRAR));
    expect(foco).toHaveBeenCalled();
    foco.mockRestore();
  });

  it('con datos válidos llama a iniciarSesion con el correo sin espacios', async () => {
    const iniciar = await mostrar();
    await fireEvent.changeText(
      screen.getByLabelText('Correo electrónico'),
      ' dueno1@test.com ',
    );
    await fireEvent.changeText(
      screen.getByLabelText('Contraseña'),
      'Prueba123!',
    );
    await fireEvent.press(screen.getByRole('button', ENTRAR));

    await waitFor(() =>
      expect(iniciar).toHaveBeenCalledWith('dueno1@test.com', 'Prueba123!'),
    );
  });

  it('en la web el error de credenciales se anuncia por la región aria-live y no lleva además role=alert', async () => {
    Platform.OS = 'web';
    await mostrar(
      jest.fn(async () => ({ ok: false, error: 'CREDENCIALES' as const })),
    );
    await fireEvent.changeText(
      screen.getByLabelText('Correo electrónico'),
      'dueno1@test.com',
    );
    await fireEvent.changeText(screen.getByLabelText('Contraseña'), 'mala');
    await fireEvent.press(screen.getByRole('button', ENTRAR));

    expect(
      await screen.findByText('Email o contraseña incorrectos'),
    ).toBeOnTheScreen();
    expect(textoAnunciadoWeb().trim()).toBe('Email o contraseña incorrectos');
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    expect(anunciar).not.toHaveBeenCalled();
  });

  it('credenciales inválidas muestran "Email o contraseña incorrectos" y se anuncia', async () => {
    const iniciar = await mostrar(
      jest.fn(async () => ({ ok: false, error: 'CREDENCIALES' as const })),
    );
    await fireEvent.changeText(
      screen.getByLabelText('Correo electrónico'),
      'dueno1@test.com',
    );
    await fireEvent.changeText(screen.getByLabelText('Contraseña'), 'mala');
    await fireEvent.press(screen.getByRole('button', ENTRAR));

    expect(
      await screen.findByText('Email o contraseña incorrectos'),
    ).toBeOnTheScreen();
    expect(iniciar).toHaveBeenCalledTimes(1);
    expect(anunciarEnCola).toHaveBeenCalledWith(
      'Email o contraseña incorrectos',
      { queue: true },
    );
  });

  it('un error de red usa su propio texto', async () => {
    await mostrar(
      jest.fn(async () => ({ ok: false, error: 'SIN_CONEXION' as const })),
    );
    await fireEvent.changeText(
      screen.getByLabelText('Correo electrónico'),
      'dueno1@test.com',
    );
    await fireEvent.changeText(screen.getByLabelText('Contraseña'), 'x');
    await fireEvent.press(screen.getByRole('button', ENTRAR));
    expect(
      await screen.findByText(
        'Sin conexión. Revisá tu internet e intentá de nuevo.',
      ),
    ).toBeOnTheScreen();
  });

  it('muestra los usuarios de prueba y la contraseña', async () => {
    await mostrar();
    expect(
      screen.getByText('dueno1@test.com · Aventuras Rincón'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('dueno2@test.com · Mar y Sol Tamarindo'),
    ).toBeOnTheScreen();
    expect(
      screen.getByText('Contraseña de las dos: Prueba123!'),
    ).toBeOnTheScreen();
  });

  it('sin conexión el botón queda deshabilitado con el motivo', async () => {
    mockConectado = false;
    const iniciar = await mostrar();
    const boton = screen.getByRole('button', ENTRAR);
    expect(boton).toBeDisabled();
    expect(boton.props.accessibilityHint).toBe(
      'Sin conexión: conectate a internet para entrar.',
    );
    expect(
      screen.getByText('Sin conexión: conectate a internet para entrar.'),
    ).toBeOnTheScreen();
    await fireEvent.press(boton);
    expect(iniciar).not.toHaveBeenCalled();
  });

  it('mientras envía el botón está deshabilitado', async () => {
    let resolver: (r: ResultadoLogin) => void = () => undefined;
    await mostrar(
      jest.fn(() => new Promise<ResultadoLogin>((r) => (resolver = r))),
    );
    await fireEvent.changeText(
      screen.getByLabelText('Correo electrónico'),
      'dueno1@test.com',
    );
    await fireEvent.changeText(screen.getByLabelText('Contraseña'), 'x');
    await fireEvent.press(screen.getByRole('button', ENTRAR));

    await waitFor(() =>
      expect(screen.getByRole('button', ENTRAR)).toBeDisabled(),
    );
    resolver({ ok: true });
    await waitFor(() =>
      expect(screen.getByRole('button', ENTRAR)).toBeEnabled(),
    );
  });

  it('la contraseña se oculta y se puede mostrar con un botón accesible', async () => {
    await mostrar();
    const campo = screen.getByLabelText('Contraseña');
    expect(campo.props.secureTextEntry).toBe(true);

    await fireEvent.press(
      screen.getByRole('button', { name: 'Mostrar contraseña' }),
    );
    expect(screen.getByLabelText('Contraseña').props.secureTextEntry).toBe(
      false,
    );
    expect(
      screen.getByRole('button', { name: 'Ocultar contraseña' }),
    ).toBeOnTheScreen();
  });

  it('muestra el aviso de sesión vencida solo cuando corresponde', async () => {
    await mostrar(undefined, 'expirada');
    expect(
      screen.getByText('Tu sesión venció. Entrá de nuevo.'),
    ).toBeOnTheScreen();
  });

  it('sin aviso de sesión no muestra nada de sesión vencida', async () => {
    await mostrar();
    expect(screen.queryByTestId('aviso-sesion-vencida')).not.toBeOnTheScreen();
  });

  it('el botón Entrar no es brasa (variante secundaria)', async () => {
    await mostrar();
    expect(screen.getByTestId('login-entrar').props.className).not.toContain(
      'bg-brasa',
    );
  });
});
