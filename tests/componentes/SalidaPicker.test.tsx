import { render, screen, userEvent } from '@testing-library/react-native';
import { SalidaPicker } from '@/components/tour/SalidaPicker';
import { salidas } from './fixtures';

jest.useFakeTimers();

describe('SalidaPicker', () => {
  it('agrupa las salidas por día', async () => {
    await render(
      <SalidaPicker
        salidas={salidas}
        seleccionadaId={null}
        onChange={() => {}}
        idioma="es"
      />,
    );

    expect(screen.getAllByRole('header')).toHaveLength(2);
    expect(screen.getByText(/^Martes, 22 de diciembre/)).toBeOnTheScreen();
    expect(screen.getByText(/^Miércoles, 23 de diciembre/)).toBeOnTheScreen();
  });

  it('muestra los cupos libres de cada salida', async () => {
    await render(
      <SalidaPicker
        salidas={salidas}
        seleccionadaId={null}
        onChange={() => {}}
        idioma="es"
      />,
    );

    expect(
      screen.getByRole('radio', { name: '8:00, 5 cupos libres' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('radio', { name: '10:30, 1 cupo libre' }),
    ).toBeOnTheScreen();
  });

  it('la salida sin cupo queda deshabilitada y no llama a onChange', async () => {
    const onChange = jest.fn();
    const user = userEvent.setup();
    await render(
      <SalidaPicker
        salidas={salidas}
        seleccionadaId={null}
        onChange={onChange}
        idioma="es"
      />,
    );

    const agotada = screen.getByRole('radio', { name: '13:00, Agotada' });
    await user.press(agotada);

    expect(agotada).toBeDisabled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('elegir una salida llama a onChange con su id', async () => {
    const onChange = jest.fn();
    const user = userEvent.setup();
    await render(
      <SalidaPicker
        salidas={salidas}
        seleccionadaId={null}
        onChange={onChange}
        idioma="es"
      />,
    );

    await user.press(
      screen.getByRole('radio', { name: '8:00, 5 cupos libres' }),
    );

    expect(onChange).toHaveBeenCalledWith('s1');
  });

  it('la salida elegida se anuncia como seleccionada y dice "Elegida"', async () => {
    await render(
      <SalidaPicker
        salidas={salidas}
        seleccionadaId="s2"
        onChange={() => {}}
        idioma="es"
      />,
    );

    const elegida = screen.getByRole('radio', {
      name: '10:30, 10 cupos libres · Elegida',
    });
    expect(elegida).toBeSelected();
  });

  it('una salida agotada no puede quedar elegida', async () => {
    await render(
      <SalidaPicker
        salidas={salidas}
        seleccionadaId="s3"
        onChange={() => {}}
        idioma="es"
      />,
    );

    expect(
      screen.getByRole('radio', { name: '13:00, Agotada' }),
    ).not.toBeSelected();
  });
});
