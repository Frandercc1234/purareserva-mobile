import { render, screen } from '@testing-library/react-native';
import { OcupacionBar } from '@/components/operador/OcupacionBar';

describe('OcupacionBar', () => {
  it('es una barra de progreso con valores y texto accesibles', async () => {
    await render(<OcupacionBar ocupados={7} cupo={12} idioma="es" />);
    const barra = screen.getByRole('progressbar', { name: 'Ocupación' });
    expect(barra).toHaveAccessibilityValue({
      min: 0,
      max: 12,
      now: 7,
      text: '7 de 12 ocupados',
    });
  });

  it('el ancho del relleno es la fracción ocupada, sin pasarse del 100 %', async () => {
    await render(<OcupacionBar ocupados={15} cupo={12} idioma="es" />);
    const relleno = screen.getByTestId('ocupacion-bar').children[0] as never;
    expect(relleno).toHaveStyle({ width: '100%' });
  });

  it('en inglés se lee en inglés', async () => {
    await render(<OcupacionBar ocupados={3} cupo={20} idioma="en" />);
    expect(
      screen.getByRole('progressbar', { name: 'Occupancy' }),
    ).toHaveAccessibilityValue({ text: '3 of 20 booked' });
  });
});
