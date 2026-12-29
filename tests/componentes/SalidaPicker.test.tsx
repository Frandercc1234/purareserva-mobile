import {
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native';
import { Platform } from 'react-native';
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

  describe('en la web (teclado)', () => {
    beforeEach(() => {
      Platform.OS = 'web';
    });
    afterEach(() => {
      Platform.OS = 'ios';
    });

    const montar = async (
      seleccionadaId: string | null,
      onChange = jest.fn(),
    ) => {
      await render(
        <SalidaPicker
          salidas={salidas}
          seleccionadaId={seleccionadaId}
          onChange={onChange}
          idioma="es"
        />,
      );
      return onChange;
    };
    const paradas = () =>
      screen
        .getAllByRole('radio')
        .map((r) => r.props.tabIndex as number | undefined);

    it('tiene una sola parada de Tab: la primera con cupo si no hay elegida', async () => {
      await montar(null);
      expect(paradas()).toEqual([0, -1, -1, -1]);
    });

    it('la parada de Tab es la salida elegida', async () => {
      await montar('s4');
      expect(paradas()).toEqual([-1, -1, -1, 0]);
    });

    it('las flechas eligen la siguiente y la anterior con cupo, saltando las agotadas', async () => {
      const onChange = await montar('s2');
      const radios = screen.getAllByRole('radio');
      const preventDefault = jest.fn();

      await fireEvent(radios[1], 'keyDown', {
        key: 'ArrowDown',
        preventDefault,
      });
      expect(onChange).toHaveBeenLastCalledWith('s4'); // s3 está agotada
      expect(preventDefault).toHaveBeenCalledTimes(1);

      await fireEvent(radios[1], 'keyDown', { key: 'ArrowUp', preventDefault });
      expect(onChange).toHaveBeenLastCalledWith('s1');
    });

    it('la barra espaciadora elige la salida enfocada y no desplaza la página', async () => {
      const onChange = await montar(null);
      const preventDefault = jest.fn();
      await fireEvent(screen.getAllByRole('radio')[1], 'keyDown', {
        key: ' ',
        preventDefault,
      });
      expect(onChange).toHaveBeenCalledWith('s2');
      expect(preventDefault).toHaveBeenCalledTimes(1);
    });

    it('con Alt, Ctrl o Cmd las flechas no eligen nada: son del navegador (Alt+← es atrás)', async () => {
      const onChange = await montar('s2');
      const radios = screen.getAllByRole('radio');
      for (const tecla of ['altKey', 'ctrlKey', 'metaKey']) {
        const preventDefault = jest.fn();
        await fireEvent(radios[1], 'keyDown', {
          key: 'ArrowLeft',
          [tecla]: true,
          preventDefault,
        });
        expect(preventDefault).not.toHaveBeenCalled();
      }
      expect(onChange).not.toHaveBeenCalled();
    });

    it('el radio dice si está elegido (aria-checked)', async () => {
      await montar('s2');
      const radios = screen.getAllByRole('radio');
      expect(radios[1]).toBeChecked();
      expect(radios[0]).not.toBeChecked();
      expect(radios[3]).not.toBeChecked();
    });

    it('en los extremos no se sale de la lista y otras teclas no hacen nada', async () => {
      const onChange = await montar('s4');
      const radios = screen.getAllByRole('radio');
      const preventDefault = jest.fn();

      await fireEvent(radios[3], 'keyDown', {
        key: 'ArrowRight',
        preventDefault,
      });
      await fireEvent(radios[3], 'keyDown', { key: 'a', preventDefault });
      expect(onChange).not.toHaveBeenCalled();
    });
  });

  it('en iOS y Android no cambia nada: todas las salidas siguen igual', async () => {
    await render(
      <SalidaPicker
        salidas={salidas}
        seleccionadaId={null}
        onChange={() => {}}
        idioma="es"
      />,
    );
    for (const radio of screen.getAllByRole('radio'))
      expect(radio.props.tabIndex).toBeUndefined();
  });
});
