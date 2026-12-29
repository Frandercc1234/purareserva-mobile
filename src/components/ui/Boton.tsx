import { ActivityIndicator, Pressable, Text } from 'react-native';
import { OCULTO_AL_LECTOR } from '@/lib/ocultarAlLector';

export type VarianteBoton = 'primario' | 'secundario' | 'sobre-oscuro';

type Props = {
  titulo: string;
  onPress: () => void;
  variante?: VarianteBoton;
  deshabilitado?: boolean;
  cargando?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
};

// Clases completas y literales para que Tailwind las detecte. Todas las
// variantes (también la deshabilitada) llevan `active:scale-[0.97]`: si el botón
// pasa de deshabilitado a habilitado, NativeWind no debe agregar variables CSS
// después del primer render (remonta el componente y falla en el iPhone).
const contenedor: Record<VarianteBoton, string> = {
  primario: 'bg-brasa active:bg-brasa-hover active:scale-[0.97]',
  secundario:
    'bg-superficie border border-carbon active:bg-carbon active:scale-[0.97]',
  'sobre-oscuro': 'border border-hueso active:bg-hueso active:scale-[0.97]',
};

const texto: Record<VarianteBoton, string> = {
  primario: 'text-carbon',
  secundario: 'text-carbon group-active:text-superficie',
  'sobre-oscuro': 'text-hueso group-active:text-carbon',
};

const colorIndicador: Record<VarianteBoton, string> = {
  primario: '#1B1410',
  secundario: '#1B1410',
  'sobre-oscuro': '#F2EADB',
};

export function Boton({
  titulo,
  onPress,
  variante = 'primario',
  deshabilitado = false,
  cargando = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: Props) {
  const inactivo = deshabilitado || cargando;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? titulo}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactivo, busy: cargando }}
      disabled={inactivo}
      hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
      onPress={onPress}
      testID={testID}
      className={`group min-h-[44px] flex-row items-center justify-center gap-sm rounded-control px-5 py-2 ${
        deshabilitado
          ? variante === 'sobre-oscuro'
            ? 'border border-lena bg-transparent active:scale-[0.97]'
            : 'border border-borde-control bg-transparent active:scale-[0.97]'
          : contenedor[variante]
      }`}
    >
      {cargando ? (
        <ActivityIndicator
          color={colorIndicador[variante]}
          {...OCULTO_AL_LECTOR}
        />
      ) : null}
      <Text
        className={`font-label text-etiqueta ${
          deshabilitado
            ? variante === 'sobre-oscuro'
              ? 'text-hueso-suave'
              : 'text-texto-suave'
            : texto[variante]
        }`}
      >
        {titulo}
      </Text>
    </Pressable>
  );
}
