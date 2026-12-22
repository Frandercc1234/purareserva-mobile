import { render, screen } from '@testing-library/react-native';
import { AvisoPrueba } from '@/components/reserva/AvisoPrueba';

describe('AvisoPrueba', () => {
  it('en español avisa de la tarjeta de prueba y ya no lleva la frase de la demo', async () => {
    await render(<AvisoPrueba idioma="es" />);
    const aviso = screen.getByTestId('aviso-prueba');
    expect(aviso).toHaveAccessibleName(/4242 4242 4242 4242/);
    expect(aviso).not.toHaveAccessibleName(/demo pública/);
  });

  it('en inglés dice lo mismo', async () => {
    await render(<AvisoPrueba idioma="en" />);
    const aviso = screen.getByTestId('aviso-prueba');
    expect(aviso).toHaveAccessibleName(/card 4242 4242 4242 4242/);
    expect(aviso).not.toHaveAccessibleName(/public demo/);
  });

  it('la parte antes de los dos puntos queda en negrita (texto aparte)', async () => {
    await render(<AvisoPrueba idioma="es" />);
    expect(screen.getByText('Modo de prueba:')).toBeOnTheScreen();
  });
});
