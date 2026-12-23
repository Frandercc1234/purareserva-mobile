import {
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native';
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
    // El texto visible existe pero está oculto al lector: el campo ya se nombra solo.
    expect(
      screen.getByText('Nombre', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Nombre')).toBeNull();
  });

  describe('anillo de foco', () => {
    it('sin foco el borde es de 1 px; al enfocar pasa a 2 px y el relleno baja 1 px', async () => {
      await render(<Campo etiqueta="Nombre" />);
      const campo = screen.getByLabelText('Nombre');

      expect(campo).toHaveStyle({
        borderWidth: 1,
        paddingHorizontal: 12,
        paddingVertical: 8,
      });

      await fireEvent(campo, 'focus');
      expect(screen.getByLabelText('Nombre')).toHaveStyle({
        borderWidth: 2,
        paddingHorizontal: 11,
        paddingVertical: 7,
      });

      await fireEvent(campo, 'blur');
      expect(screen.getByLabelText('Nombre')).toHaveStyle({ borderWidth: 1 });
    });

    it('el contenido no salta: borde más relleno suman lo mismo con y sin foco', async () => {
      await render(<Campo etiqueta="Nombre" />);
      const suma = () => {
        const e = screen.getByLabelText('Nombre').props.style as {
          borderWidth: number;
          paddingHorizontal: number;
          paddingVertical: number;
        };
        return [
          e.borderWidth + e.paddingHorizontal,
          e.borderWidth + e.paddingVertical,
        ];
      };
      const antes = suma();
      await fireEvent(screen.getByLabelText('Nombre'), 'focus');

      expect(suma()).toEqual(antes);
    });

    it('con foco usa el borde carbón (token existente); con error, el borde de error', async () => {
      const { rerender } = await render(<Campo etiqueta="Nombre" />);
      await fireEvent(screen.getByLabelText('Nombre'), 'focus');
      expect(screen.getByLabelText('Nombre')).toHaveProp(
        'className',
        expect.stringContaining('border-carbon'),
      );

      await rerender(<Campo etiqueta="Nombre" error="Falta el nombre." />);
      expect(screen.getByLabelText('Nombre')).toHaveProp(
        'className',
        expect.stringContaining('border-error'),
      );
      expect(screen.getByLabelText('Nombre')).toHaveStyle({ borderWidth: 2 });
    });

    it('deshabilitado no muestra el anillo y onFocus/onBlur del padre se siguen llamando', async () => {
      const onFocus = jest.fn();
      const onBlur = jest.fn();
      const { rerender } = await render(
        <Campo etiqueta="Nombre" onFocus={onFocus} onBlur={onBlur} />,
      );
      await fireEvent(screen.getByLabelText('Nombre'), 'focus');
      await fireEvent(screen.getByLabelText('Nombre'), 'blur');
      expect(onFocus).toHaveBeenCalledTimes(1);
      expect(onBlur).toHaveBeenCalledTimes(1);

      await rerender(<Campo etiqueta="Nombre" deshabilitado />);
      await fireEvent(screen.getByLabelText('Nombre'), 'focus');
      expect(screen.getByLabelText('Nombre')).toHaveStyle({ borderWidth: 1 });
    });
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
