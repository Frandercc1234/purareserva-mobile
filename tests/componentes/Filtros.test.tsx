import { render, screen, userEvent } from '@testing-library/react-native';
import { Filtros } from '@/components/tour/Filtros';
import { FILTROS_VACIOS, type FiltrosTour } from '@/lib/filtros';

jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

jest.useFakeTimers();

const negocios = [
  { id: 'n1', nombre: 'Aventuras Rincón' },
  { id: 'n2', nombre: 'Mar y Sol Tamarindo' },
];
const dias = ['2037-12-22', '2037-12-23'];

async function abrir(valor: FiltrosTour = FILTROS_VACIOS) {
  const onAplicar = jest.fn();
  const onCerrar = jest.fn();
  const user = userEvent.setup();
  await render(
    <Filtros
      visible
      valor={valor}
      negocios={negocios}
      dias={dias}
      idioma="es"
      onAplicar={onAplicar}
      onCerrar={onCerrar}
    />,
  );
  return { onAplicar, onCerrar, user };
}

describe('Filtros (hoja)', () => {
  it('muestra los 4 campos y los botones de la hoja', async () => {
    await abrir();

    expect(
      screen.getByRole('button', { name: 'Negocio, Todos' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Fecha con cupo, Cualquiera' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Precio máximo, Cualquiera' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Duración, Cualquiera' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Aplicar filtros' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Quitar filtros' }),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeOnTheScreen();
  });

  it('tocar un campo despliega sus opciones en la misma hoja', async () => {
    const { user } = await abrir();

    expect(screen.queryByRole('radio', { name: 'Hasta US$50' })).toBeNull();
    await user.press(
      screen.getByRole('button', { name: 'Precio máximo, Cualquiera' }),
    );

    expect(
      screen.getByRole('radio', { name: 'Hasta US$50' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('radio', { name: 'Hasta US$75' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('radio', { name: 'Hasta US$100' }),
    ).toBeOnTheScreen();
    // Los otros campos siguen en la hoja.
    expect(
      screen.getByRole('button', { name: 'Duración, Cualquiera' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Aplicar filtros' }),
    ).toBeOnTheScreen();
  });

  it('solo hay un campo desplegado a la vez', async () => {
    const { user } = await abrir();

    await user.press(
      screen.getByRole('button', { name: 'Precio máximo, Cualquiera' }),
    );
    await user.press(
      screen.getByRole('button', { name: 'Duración, Cualquiera' }),
    );

    expect(screen.queryByRole('radio', { name: 'Hasta US$50' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Hasta 2 h' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'De 2 a 4 h' })).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: 'Más de 4 h' })).toBeOnTheScreen();
  });

  it('las opciones de fecha son los días con cupo que recibe', async () => {
    const { user } = await abrir();

    await user.press(
      screen.getByRole('button', { name: 'Fecha con cupo, Cualquiera' }),
    );

    expect(
      screen.getByRole('radio', { name: 'Martes, 22 de diciembre' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('radio', { name: 'Miércoles, 23 de diciembre' }),
    ).toBeOnTheScreen();
  });

  it('las opciones de negocio son los negocios recibidos', async () => {
    const { user } = await abrir();

    await user.press(screen.getByRole('button', { name: 'Negocio, Todos' }));

    expect(
      screen.getByRole('radio', { name: 'Aventuras Rincón' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('radio', { name: 'Mar y Sol Tamarindo' }),
    ).toBeOnTheScreen();
  });

  it('aplicar devuelve los valores elegidos', async () => {
    const { user, onAplicar } = await abrir();

    await user.press(screen.getByRole('button', { name: 'Negocio, Todos' }));
    await user.press(
      screen.getByRole('radio', { name: 'Mar y Sol Tamarindo' }),
    );
    await user.press(
      screen.getByRole('button', { name: 'Precio máximo, Cualquiera' }),
    );
    await user.press(screen.getByRole('radio', { name: 'Hasta US$75' }));
    await user.press(
      screen.getByRole('button', { name: 'Duración, Cualquiera' }),
    );
    await user.press(screen.getByRole('radio', { name: 'De 2 a 4 h' }));
    await user.press(
      screen.getByRole('button', { name: 'Fecha con cupo, Cualquiera' }),
    );
    await user.press(
      screen.getByRole('radio', { name: 'Miércoles, 23 de diciembre' }),
    );
    await user.press(screen.getByRole('button', { name: 'Aplicar filtros' }));

    expect(onAplicar).toHaveBeenCalledWith({
      negocioId: 'n2',
      dia: '2037-12-23',
      precioMaxCents: 7500,
      duracion: 'media',
    });
  });

  it('parte de los filtros ya aplicados', async () => {
    await abrir({
      negocioId: 'n1',
      dia: null,
      precioMaxCents: 5000,
      duracion: 'larga',
    });

    expect(
      screen.getByRole('button', { name: 'Negocio, Aventuras Rincón' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Precio máximo, Hasta US$50' }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole('button', { name: 'Duración, Más de 4 h' }),
    ).toBeOnTheScreen();
  });

  it('quitar filtros devuelve todo limpio', async () => {
    const { user, onAplicar } = await abrir({
      negocioId: 'n1',
      dia: '2037-12-22',
      precioMaxCents: 5000,
      duracion: 'corta',
    });

    await user.press(screen.getByRole('button', { name: 'Quitar filtros' }));

    expect(onAplicar).toHaveBeenCalledWith(FILTROS_VACIOS);
  });

  it('cerrar llama a onCerrar sin aplicar', async () => {
    const { user, onAplicar, onCerrar } = await abrir();

    await user.press(screen.getByRole('button', { name: 'Cerrar' }));

    expect(onCerrar).toHaveBeenCalledTimes(1);
    expect(onAplicar).not.toHaveBeenCalled();
  });

  it('la hoja tiene scroll (al 200 % no entra en la pantalla)', async () => {
    await abrir();

    expect(screen.getByTestId('hoja-filtros')).toHaveProp(
      'keyboardShouldPersistTaps',
    );
  });
});
