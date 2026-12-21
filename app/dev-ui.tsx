// Pantalla temporal del paso 5 para ver los componentes base en el iPhone.
// Se borra en el paso 8.
import { Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import {
  Aviso,
  Badge,
  Boton,
  Campo,
  Cargando,
  ErrorCarga,
  Tarjeta,
  Vacio,
} from '@/components/ui';

function Seccion({
  titulo,
  children,
}: {
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <View className="gap-sm">
      <Text
        accessibilityRole="header"
        className="font-label text-etiqueta text-texto-suave"
      >
        {titulo}
      </Text>
      {children}
    </View>
  );
}

export default function DevUi() {
  const [nombre, setNombre] = useState('');

  return (
    <>
      <Stack.Screen options={{ title: 'Componentes base' }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-lg p-md"
      >
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.5}
          className="font-display text-display-movil uppercase text-carbon"
        >
          Canopy en el Rincón
        </Text>
        <Text
          maxFontSizeMultiplier={1.5}
          className="font-display text-titulo uppercase text-carbon"
        >
          Aguas termales y barro
        </Text>
        <Text className="font-body text-cuerpo text-carbon">
          Cuerpo en Hanken Grotesk 16 px. Pagás un depósito en línea y el resto
          en el lugar.
        </Text>
        <Text className="font-body text-chat text-carbon">
          Texto del chat, 15 px.
        </Text>

        <Seccion titulo="Botones">
          <Boton titulo="Reservar" onPress={() => {}} />
          <Boton titulo="Reservar (cargando)" cargando onPress={() => {}} />
          <Boton
            titulo="Reservar (deshabilitado)"
            deshabilitado
            onPress={() => {}}
          />
          <Boton
            titulo="Ver reservas"
            variante="secundario"
            onPress={() => {}}
          />
          <View className="bg-carbon p-md">
            <Boton
              titulo="Ver tours"
              variante="sobre-oscuro"
              onPress={() => {}}
            />
          </View>
        </Seccion>

        <Seccion titulo="Campos">
          <Campo
            etiqueta="Nombre"
            value={nombre}
            onChangeText={setNombre}
            placeholder="Su nombre"
          />
          <Campo
            etiqueta="Email"
            keyboardType="email-address"
            autoCapitalize="none"
            ayuda="Le enviamos la confirmación."
          />
          <Campo
            etiqueta="Teléfono"
            keyboardType="phone-pad"
            error="Ingrese un teléfono válido."
          />
          <Campo etiqueta="Código" deshabilitado value="ABC123" />
        </Seccion>

        <Seccion titulo="Badges">
          <View className="flex-row flex-wrap gap-sm">
            <Badge texto="Confirmada" variante="exito" />
            <Badge texto="Pendiente de pago" variante="aviso" />
            <Badge texto="Cancelada" variante="error" />
            <Badge texto="Pocos cupos" variante="destacado" />
            <Badge texto="Expirada" />
          </View>
        </Seccion>

        <Seccion titulo="Tarjetas">
          <Tarjeta>
            <Text className="font-label text-etiqueta text-carbon">
              Tarjeta simple
            </Text>
            <Text className="font-body text-cuerpo text-texto-suave">
              Borde de 1 px, sin sombras difusas.
            </Text>
          </Tarjeta>
          <Tarjeta onPress={() => {}} accessibilityLabel="Tarjeta pulsable">
            <Text className="font-label text-etiqueta text-carbon">
              Tarjeta pulsable
            </Text>
          </Tarjeta>
        </Seccion>

        <Seccion titulo="Avisos">
          <Aviso titulo="Modo de prueba" variante="aviso">
            No se cobra dinero real. Use la tarjeta 4242 4242 4242 4242.
          </Aviso>
          <Aviso variante="error">No se pudo reservar. Intente de nuevo.</Aviso>
          <Aviso variante="exito">Reserva confirmada.</Aviso>
          <Aviso>Sin conexión. Mostrando datos guardados.</Aviso>
        </Seccion>

        <Seccion titulo="Estados de lista">
          <Cargando />
          <Vacio
            mensaje="No hay tours con esos filtros."
            accion={{ titulo: 'Quitar filtros', onPress: () => {} }}
          />
          <ErrorCarga
            mensaje="No se pudo cargar la lista."
            onReintentar={() => {}}
          />
        </Seccion>
      </ScrollView>
    </>
  );
}
