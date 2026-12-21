import { Text, View } from 'react-native';

import { Boton } from './Boton';

type Props = {
  mensaje: string;
  accion?: { titulo: string; onPress: () => void };
  testID?: string;
};

// Estado vacío: una frase útil y, si hace falta, una acción. Sin ilustración.
export function Vacio({ mensaje, accion, testID }: Props) {
  return (
    <View testID={testID} className="items-start gap-md p-lg">
      <Text className="font-body text-cuerpo text-texto-suave">{mensaje}</Text>
      {accion ? (
        <Boton
          titulo={accion.titulo}
          variante="secundario"
          onPress={accion.onPress}
        />
      ) : null}
    </View>
  );
}
