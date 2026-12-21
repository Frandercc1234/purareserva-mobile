import { Tabs } from 'expo-router';

export default function TabsLayout() {
  return (
    <Tabs>
      <Tabs.Screen name="index" options={{ title: 'Explorar' }} />
      <Tabs.Screen name="reservas" options={{ title: 'Mis reservas' }} />
      <Tabs.Screen name="asistente" options={{ title: 'Asistente' }} />
      <Tabs.Screen name="operador" options={{ title: 'Operador' }} />
    </Tabs>
  );
}
