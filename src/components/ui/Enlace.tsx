import { Link, type Href } from 'expo-router';
import {
  Platform,
  Pressable,
  type GestureResponderEvent,
  type PressableProps,
} from 'react-native';

type Props = Omit<PressableProps, 'onPress' | 'role' | 'accessibilityRole'> & {
  /** Destino. En la web es el `href` del <a>: Enter lo activa y se puede abrir en otra pestaña. */
  href: Href | string;
  /** Lo que hace la app al tocarlo (navegar). */
  onPress: () => void;
};

/**
 * Todo lo que tiene rol "link" pasa por acá. En iOS y Android es un `Pressable` como antes.
 * En la web `href` hace que react-native-web dibuje un <a> real: foco con Tab, Enter lo
 * activa (un <div role="link"> no lo hace) y el clic con Ctrl, Cmd o Mayús lo abre en otra
 * pestaña sin que la app navegue.
 */
export function Enlace({ href, onPress, ...resto }: Props) {
  const alPresionar = (evento: GestureResponderEvent) => {
    if (Platform.OS === 'web') {
      const clic = evento as unknown as MouseEvent;
      if (clic.metaKey || clic.ctrlKey || clic.shiftKey) return;
      // Navega la app, no el navegador: sin recargar la página.
      clic.preventDefault?.();
    }
    onPress();
  };
  // `href` no está en los tipos de Pressable de React Native; react-native-web sí lo entiende.
  const web =
    Platform.OS === 'web'
      ? ({ href: Link.resolveHref(href) } as object)
      : undefined;

  return (
    <Pressable
      accessibilityRole="link"
      onPress={alPresionar}
      {...web}
      {...resto}
    />
  );
}
