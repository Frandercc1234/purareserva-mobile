import { Tabs, type BottomTabBarButtonProps } from 'expo-router/js-tabs';
import { Pressable, Text } from 'react-native';
import { type Idioma, t, useIdioma } from '@/lib/i18n';

// Colores de design/tokens.md (carbon, hueso, texto-suave, borde).
const CARBON = '#1B1410';
const HUESO = '#F2EADB';
const TEXTO_SUAVE = '#564A3F';
const BORDE = '#D8CBB4';

/** Pestaña con solo texto y una línea de 3 px arriba cuando está activa. */
function BotonPestana({
  href: _href,
  ref: _ref,
  style,
  children,
  ...props
}: BottomTabBarButtonProps) {
  return (
    <Pressable
      {...props}
      style={[
        style,
        {
          borderTopWidth: 3,
          borderTopColor: props['aria-selected'] ? CARBON : 'transparent',
        },
      ]}
    >
      {children}
    </Pressable>
  );
}

const pestana = (clave: string, idioma: Idioma, testID: string) => ({
  title: t(clave, {}, idioma),
  tabBarButtonTestID: testID,
  // La etiqueta tiene tope de 1,2: con más no entra en el ancho de cada pestaña.
  tabBarLabel: ({ focused }: { focused: boolean }) => (
    <Text
      maxFontSizeMultiplier={1.2}
      numberOfLines={2}
      className={`text-center font-label text-etiqueta ${
        focused ? 'text-carbon' : 'text-texto-suave'
      }`}
    >
      {t(clave, {}, idioma)}
    </Text>
  ),
  tabBarIcon: () => null,
  tabBarIconStyle: { display: 'none' as const },
  tabBarButton: BotonPestana,
});

export default function TabsLayout() {
  const idioma = useIdioma();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: CARBON,
        tabBarInactiveTintColor: TEXTO_SUAVE,
        tabBarStyle: {
          backgroundColor: HUESO,
          borderTopColor: BORDE,
          borderTopWidth: 1,
        },
        sceneStyle: { backgroundColor: HUESO },
      }}
    >
      <Tabs.Screen
        name="index"
        options={pestana('Tabs.explorar', idioma, 'pestana-explorar')}
      />
      <Tabs.Screen
        name="reservas"
        options={pestana('Tabs.reservas', idioma, 'pestana-reservas')}
      />
      <Tabs.Screen
        name="asistente"
        options={pestana('Tabs.asistente', idioma, 'pestana-asistente')}
      />
      <Tabs.Screen
        name="operador"
        options={pestana('Tabs.operador', idioma, 'pestana-operador')}
      />
    </Tabs>
  );
}
