import { type ComponentRef, type Ref, useEffect } from 'react';
import {
  AccessibilityInfo,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';

type Props = Omit<TextInputProps, 'style' | 'className'> & {
  etiqueta: string;
  error?: string;
  ayuda?: string;
  deshabilitado?: boolean;
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

export function Campo({
  etiqueta,
  error,
  ayuda,
  deshabilitado = false,
  ref,
  ...resto
}: Props) {
  // Los errores de formulario se anuncian al lector de pantalla.
  useEffect(() => {
    if (error)
      AccessibilityInfo.announceForAccessibility(`${etiqueta}: ${error}`);
  }, [error, etiqueta]);

  const borde = error
    ? 'border-error'
    : deshabilitado
      ? 'border-borde'
      : 'border-borde-control focus:border-carbon';

  return (
    <View className="gap-1">
      <Text className="font-label text-etiqueta text-carbon">{etiqueta}</Text>
      <TextInput
        {...resto}
        ref={ref}
        accessibilityLabel={etiqueta}
        accessibilityHint={error ?? ayuda}
        accessibilityState={{ disabled: deshabilitado }}
        aria-invalid={error ? true : undefined}
        editable={!deshabilitado}
        placeholderTextColor="#564A3F"
        className={`min-h-[44px] rounded-control border px-3 py-2 font-body text-cuerpo ${borde} ${
          deshabilitado
            ? 'bg-hueso text-texto-suave'
            : 'bg-superficie text-carbon'
        }`}
      />
      {error ? (
        <Text
          accessibilityRole="alert"
          className="font-label text-etiqueta text-error"
        >
          {error}
        </Text>
      ) : ayuda ? (
        <Text className="font-body text-etiqueta text-texto-suave">
          {ayuda}
        </Text>
      ) : null}
    </View>
  );
}
