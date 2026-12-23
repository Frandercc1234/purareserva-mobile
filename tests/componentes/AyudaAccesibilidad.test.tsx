// Pruebas negativas del helper `expectAccesible`: demuestran que falla cuando debe.
import { render, screen } from '@testing-library/react-native';
import { Image, Pressable, Text, View } from 'react-native';
import { expectAccesible, revisarAccesibilidad } from '../ayudas/accesibilidad';

const OCULTA = {
  accessible: false,
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const;

describe('expectAccesible', () => {
  it('pasa con un botón con rol y etiqueta y una imagen decorativa oculta', async () => {
    await render(
      <View>
        <Pressable accessibilityRole="button" accessibilityLabel="Reservar">
          <Text>Reservar</Text>
        </Pressable>
        <Image source={{ uri: 'x' }} {...OCULTA} />
      </View>,
    );

    expectAccesible(screen);
    expect(revisarAccesibilidad(screen).revisados).toBe(2);
  });

  it('falla con un botón sin accessibilityLabel (aunque tenga texto)', async () => {
    await render(
      <Pressable accessibilityRole="button" testID="sin-etiqueta">
        <Text>Reservar</Text>
      </Pressable>,
    );

    expect(() => expectAccesible(screen)).toThrow(/sin accessibilityLabel/);
  });

  it('falla con un tocable sin rol', async () => {
    await render(
      <Pressable accessibilityRole="button" accessibilityLabel="A">
        <Pressable onPress={() => undefined} accessibilityLabel="B" />
      </Pressable>,
    );

    expect(() => expectAccesible(screen)).toThrow(/sin accessibilityRole/);
  });

  it('falla con una imagen sin etiqueta que no está oculta al lector', async () => {
    await render(<Image source={{ uri: 'x' }} accessible={false} />);

    expect(() => expectAccesible(screen)).toThrow(
      /imagen sin accessibilityLabel/,
    );
  });

  it('falla con una imagen con etiqueta que el lector no puede alcanzar', async () => {
    await render(
      <Image
        source={{ uri: 'x' }}
        accessibilityLabel="Canopy"
        accessible={false}
      />,
    );

    expect(() => expectAccesible(screen)).toThrow(
      /imagen con etiqueta no accesible/,
    );
  });

  it('falla con un control con rol sacado del lector (accessible={false})', async () => {
    await render(
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cerrar"
        accessible={false}
      />,
    );

    expect(() => expectAccesible(screen)).toThrow(/fuera del lector/);
  });

  it('no se queja de un nodo sin rol y sin accessible (el fondo que cierra una hoja)', async () => {
    await render(
      <View>
        <Pressable accessible={false} onPress={() => undefined} />
        <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" />
      </View>,
    );

    expectAccesible(screen);
  });

  it('falla si no había nada que revisar (pantalla vacía o solo esqueleto)', async () => {
    await render(
      <View>
        <Text>Cargando</Text>
      </View>,
    );

    expect(() => expectAccesible(screen)).toThrow();
  });
});
