// Ajustes y la pantalla "no existe": accesibilidad (paso 15).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { CLAVE_IDIOMA, cambiarIdioma, t, useIdioma } from '@/lib/i18n';
import { expectAccesible } from '../ayudas/accesibilidad';
import Ajustes from '../../app/ajustes';
import PantallaNoEncontrada from '../../app/+not-found';

const mockOpcionesStack: unknown[] = [];

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.2.3' } },
}));
jest.mock('@/hooks/useConexion', () => ({ useConexion: () => true }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  Stack: {
    Screen: (props: { options?: unknown }) => {
      mockOpcionesStack.push(props.options);
      return null;
    },
  },
}));

beforeEach(async () => {
  mockOpcionesStack.length = 0;
  await cambiarIdioma('es');
});

/** Otra "pantalla" que lee el idioma como las pestañas y los títulos de la app. */
function OtraPantalla() {
  useIdioma();
  return <Text testID="otra">{t('Tabs.explorar')}</Text>;
}

describe('Ajustes', () => {
  it('muestra un solo título, el idioma, el aviso de prueba y la versión', async () => {
    await render(<Ajustes />);

    // Un solo encabezado: el del Stack nativo está apagado y el título no se repite.
    expect(mockOpcionesStack).toContainEqual({ headerShown: false });
    expect(screen.getAllByRole('header')).toHaveLength(1);
    expect(screen.getByRole('header', { name: 'Ajustes' })).toBeOnTheScreen();
    expect(screen.getByTestId('aviso-prueba')).toBeOnTheScreen();
    expect(screen.getByTestId('version-app')).toHaveTextContent(
      'Versión 1.2.3',
    );
  });

  it('accesibilidad: título como encabezado y controles con nombre accesible', async () => {
    await render(<Ajustes />);

    expect(screen.getByRole('header', { name: 'Ajustes' })).toBeOnTheScreen();
    expectAccesible(screen);
  });

  it('el selector de idioma es un grupo de radios con el estado seleccionado', async () => {
    await render(<Ajustes />);

    const grupo = screen.getByTestId('selector-idioma');
    expect(grupo.props.accessibilityRole).toBe('radiogroup');
    expect(grupo.props.accessibilityLabel).toBe('Idioma');
    expect(screen.getByRole('radio', { name: 'Español' })).toBeSelected();
    expect(screen.getByRole('radio', { name: 'English' })).not.toBeSelected();
  });

  it('cambiar el idioma se ve al instante en Ajustes y en el resto de la app, y se guarda', async () => {
    await render(
      <>
        <Ajustes />
        <OtraPantalla />
      </>,
    );
    expect(screen.getByTestId('otra')).toHaveTextContent('Explorar');

    await fireEvent.press(screen.getByRole('radio', { name: 'English' }));

    expect(screen.getByRole('header', { name: 'Settings' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'English' })).toBeSelected();
    expect(screen.getByRole('radio', { name: 'Español' })).not.toBeSelected();
    expect(screen.getByTestId('version-app')).toHaveTextContent(
      'Version 1.2.3',
    );
    expect(screen.getByTestId('aviso-prueba')).toHaveTextContent(/Test mode/);
    expect(screen.getByTestId('otra')).toHaveTextContent('Explore');
    expect(await AsyncStorage.getItem(CLAVE_IDIOMA)).toBe('en');
    expectAccesible(screen);

    // Y de vuelta a español.
    await fireEvent.press(screen.getByRole('radio', { name: 'Español' }));
    expect(screen.getByRole('header', { name: 'Ajustes' })).toBeOnTheScreen();
    expect(screen.getByTestId('otra')).toHaveTextContent('Explorar');
    expect(await AsyncStorage.getItem(CLAVE_IDIOMA)).toBe('es');
  });

  it('si no se puede guardar el idioma, igual cambia y no rompe', async () => {
    const guardar = jest
      .spyOn(AsyncStorage, 'setItem')
      .mockRejectedValueOnce(new Error('sin espacio'));
    await render(<Ajustes />);

    await fireEvent.press(screen.getByRole('radio', { name: 'English' }));

    expect(screen.getByRole('header', { name: 'Settings' })).toBeOnTheScreen();
    guardar.mockRestore();
  });
});

describe('No encontrada', () => {
  it('accesibilidad: título como encabezado y botón con nombre accesible', async () => {
    await render(<PantallaNoEncontrada />);

    expect(screen.getByRole('header')).toBeOnTheScreen();
    expectAccesible(screen);
  });
});

// Al final: con `__DEV__` apagado el resto de la suite se comportaría distinto.
describe('Ajustes, depuración', () => {
  it('el botón de depuración existe con __DEV__ y no existe sin él', async () => {
    const original = __DEV__;
    try {
      (globalThis as { __DEV__?: boolean }).__DEV__ = true;
      await render(<Ajustes />);
      expect(screen.getByTestId('depuracion-recordatorio')).toBeOnTheScreen();
      screen.unmount();

      (globalThis as { __DEV__?: boolean }).__DEV__ = false;
      await render(<Ajustes />);
      expect(screen.queryByTestId('depuracion-recordatorio')).toBeNull();
    } finally {
      (globalThis as { __DEV__?: boolean }).__DEV__ = original;
    }
  });
});
