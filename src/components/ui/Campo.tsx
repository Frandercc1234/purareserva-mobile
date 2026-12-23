import { type ComponentRef, type Ref, useEffect, useState } from 'react';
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
  /**
   * Anunciar el error al lector de pantalla cuando aparece (por defecto, sí). Un
   * formulario que anuncia todos sus errores en un solo mensaje lo pone en false para
   * que no haya anuncios dobles.
   */
  anunciarError?: boolean;
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

// Ocultar un texto al lector sin sacarlo de la pantalla (iOS y Android).
const SOLO_VISUAL = {
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const;

export function Campo({
  etiqueta,
  error,
  ayuda,
  deshabilitado = false,
  anunciarError = true,
  ref,
  onFocus,
  onBlur,
  ...resto
}: Props) {
  const [enfocado, setEnfocado] = useState(false);
  const conFoco = enfocado && !deshabilitado;

  // Los errores de formulario se anuncian al lector de pantalla.
  useEffect(() => {
    if (error && anunciarError)
      AccessibilityInfo.announceForAccessibility(`${etiqueta}: ${error}`);
  }, [error, etiqueta, anunciarError]);

  // Color del borde (tokens existentes): error, foco y reposo.
  const borde = error
    ? 'border-error'
    : deshabilitado
      ? 'border-borde'
      : conFoco
        ? 'border-carbon'
        : 'border-borde-control';

  return (
    <View className="gap-1">
      {/* El campo ya se nombra con su etiqueta: el texto visible no se lee dos veces. */}
      <Text {...SOLO_VISUAL} className="font-label text-etiqueta text-carbon">
        {etiqueta}
      </Text>
      <TextInput
        {...resto}
        ref={ref}
        onFocus={(e) => {
          setEnfocado(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setEnfocado(false);
          onBlur?.(e);
        }}
        accessibilityLabel={etiqueta}
        accessibilityState={{ disabled: deshabilitado }}
        aria-invalid={error ? true : undefined}
        editable={!deshabilitado}
        placeholderTextColor="#564A3F"
        // Anillo de foco de 2 px: el borde pasa de 1 a 2 px y el relleno baja 1 px para que
        // el texto no se mueva. El ancho va en `style` (no en className) para no cambiar
        // clases de NativeWind con el campo enfocado.
        style={
          conFoco
            ? { borderWidth: 2, paddingHorizontal: 11, paddingVertical: 7 }
            : { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 }
        }
        className={`min-h-[44px] rounded-control font-body text-cuerpo ${borde} ${
          deshabilitado
            ? 'bg-hueso text-texto-suave'
            : 'bg-superficie text-carbon'
        }`}
      />
      {error ? (
        // El error y la ayuda se leen como texto, justo después del campo: una sola vez.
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
