import { Text, View } from 'react-native';

import { Boton } from './Boton';

type Props = {
  mensaje: string;
  onReintentar: () => void;
  etiquetaReintentar?: string;
  testID?: string;
};

export function ErrorCarga({
  mensaje,
  onReintentar,
  etiquetaReintentar = 'Reintentar',
  testID,
}: Props) {
  return (
    <View testID={testID} className="items-start gap-md p-lg">
      <Text
        accessibilityRole="alert"
        className="font-body text-cuerpo text-error"
      >
        {mensaje}
      </Text>
      <Boton
        titulo={etiquetaReintentar}
        variante="secundario"
        onPress={onReintentar}
      />
    </View>
  );
}
