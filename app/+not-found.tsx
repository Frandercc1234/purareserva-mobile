import { Stack } from 'expo-router';
import { NoEncontrado } from '@/components/ui';

export default function PantallaNoEncontrada() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <NoEncontrado />
    </>
  );
}
