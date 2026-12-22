import { render, screen, userEvent } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { Campo } from '@/components/ui';

jest.useFakeTimers();

describe('Campo', () => {
  let anunciar: jest.SpyInstance;

  beforeEach(() => {
    anunciar = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});
  });

  afterEach(() => {
    anunciar.mockRestore();
  });

  it('se nombra por su etiqueta y muestra la etiqueta', async () => {
    await render(<Campo etiqueta="Nombre" />);

    expect(screen.getByLabelText('Nombre')).toBeOnTheScreen();
    expect(screen.getByText('Nombre')).toBeOnTheScreen();
  });

  it('entrega el texto escrito a onChangeText', async () => {
    const onChangeText = jest.fn();
    const user = userEvent.setup();
    await render(<Campo etiqueta="Nombre" onChangeText={onChangeText} />);

    await user.type(screen.getByLabelText('Nombre'), 'Ana');

    expect(onChangeText).toHaveBeenLastCalledWith('Ana');
  });

  it('muestra el error como alerta y lo anuncia al lector de pantalla', async () => {
    await render(<Campo etiqueta="Email" error="Ingrese un email válido." />);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Ingrese un email válido.',
    );
    expect(anunciar).toHaveBeenCalledWith('Email: Ingrese un email válido.');
  });

  it('con anunciarError={false} muestra el error pero no lo anuncia', async () => {
    await render(
      <Campo
        etiqueta="Email"
        error="Ingrese un email válido."
        anunciarError={false}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Ingrese un email válido.',
    );
    expect(anunciar).not.toHaveBeenCalled();
  });

  it('sin error no muestra alerta ni anuncia nada', async () => {
    await render(
      <Campo etiqueta="Email" ayuda="Le enviamos la confirmación." />,
    );

    expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
    expect(screen.getByText('Le enviamos la confirmación.')).toBeOnTheScreen();
    expect(anunciar).not.toHaveBeenCalled();
  });

  it('deshabilitado no es editable', async () => {
    await render(<Campo etiqueta="Código" deshabilitado value="ABC123" />);

    expect(screen.getByLabelText('Código')).toBeDisabled();
  });
});
