import { render, screen } from '@testing-library/react-native';
import { AvisoPrueba } from '@/components/reserva/AvisoPrueba';

describe('AvisoPrueba', () => {
  it('en español avisa que es una demo pública y que conviene usar datos inventados', async () => {
    await render(<AvisoPrueba idioma="es" />);
    const aviso = screen.getByTestId('aviso-prueba');
    expect(aviso).toHaveAccessibleName(/Es una demo pública/);
    expect(aviso).toHaveAccessibleName(
      /un nombre, un email y un teléfono inventados/,
    );
    // La tarjeta de prueba sigue en el aviso.
    expect(aviso).toHaveAccessibleName(/4242 4242 4242 4242/);
  });

  it('en inglés dice lo mismo', async () => {
    await render(<AvisoPrueba idioma="en" />);
    expect(screen.getByTestId('aviso-prueba')).toHaveAccessibleName(
      /This is a public demo: it's best to use a made-up name, email and phone number\./,
    );
  });

  it('la parte antes de los dos puntos queda en negrita (texto aparte)', async () => {
    await render(<AvisoPrueba idioma="es" />);
    expect(screen.getByText('Modo de prueba:')).toBeOnTheScreen();
  });
});
