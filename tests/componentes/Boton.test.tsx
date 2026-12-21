import { render, screen, userEvent } from '@testing-library/react-native';

import { Boton } from '@/components/ui';

jest.useFakeTimers();

describe('Boton', () => {
  it('tiene rol de botón y se nombra por su título', async () => {
    await render(<Boton titulo="Reservar" onPress={() => {}} />);

    expect(screen.getByRole('button', { name: 'Reservar' })).toBeOnTheScreen();
  });

  it('usa accessibilityLabel cuando se da, en lugar del título', async () => {
    await render(
      <Boton
        titulo="Reservar"
        accessibilityLabel="Reservar Canopy en el Rincón"
        onPress={() => {}}
      />,
    );

    expect(
      screen.getByRole('button', { name: 'Reservar Canopy en el Rincón' }),
    ).toBeOnTheScreen();
  });

  it('llama a onPress al presionarlo', async () => {
    const onPress = jest.fn();
    const user = userEvent.setup();
    await render(<Boton titulo="Reservar" onPress={onPress} />);

    await user.press(screen.getByRole('button', { name: 'Reservar' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('deshabilitado no llama a onPress y se anuncia como deshabilitado', async () => {
    const onPress = jest.fn();
    const user = userEvent.setup();
    await render(<Boton titulo="Reservar" deshabilitado onPress={onPress} />);

    const boton = screen.getByRole('button', { name: 'Reservar' });
    await user.press(boton);

    expect(boton).toBeDisabled();
    expect(onPress).not.toHaveBeenCalled();
  });

  it('cargando no llama a onPress y se anuncia como ocupado', async () => {
    const onPress = jest.fn();
    const user = userEvent.setup();
    await render(<Boton titulo="Pagar depósito" cargando onPress={onPress} />);

    const boton = screen.getByRole('button', { name: 'Pagar depósito' });
    await user.press(boton);

    expect(boton).toBeBusy();
    expect(onPress).not.toHaveBeenCalled();
  });
});
