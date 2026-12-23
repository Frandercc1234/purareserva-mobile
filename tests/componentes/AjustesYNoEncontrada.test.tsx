// Ajustes y la pantalla "no existe": accesibilidad (paso 15).
import { render, screen } from '@testing-library/react-native';
import { cambiarIdioma } from '@/lib/i18n';
import { expectAccesible } from '../ayudas/accesibilidad';
import Ajustes from '../../app/ajustes';
import PantallaNoEncontrada from '../../app/+not-found';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/hooks/useConexion', () => ({ useConexion: () => true }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  Stack: { Screen: () => null },
}));

beforeEach(async () => {
  await cambiarIdioma('es');
});

describe('Ajustes', () => {
  it('accesibilidad: título como encabezado y controles con nombre accesible', async () => {
    await render(<Ajustes />);

    expect(screen.getByRole('header', { name: 'Ajustes' })).toBeOnTheScreen();
    expectAccesible(screen);
  });
});

describe('No encontrada', () => {
  it('accesibilidad: título como encabezado y botón con nombre accesible', async () => {
    await render(<PantallaNoEncontrada />);

    expect(screen.getByRole('header')).toBeOnTheScreen();
    expectAccesible(screen);
  });
});
