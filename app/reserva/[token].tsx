import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Linking, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CancelarReserva } from '@/components/reserva/CancelarReserva';
import { ResumenReserva } from '@/components/reserva/ResumenReserva';
import {
  Aviso,
  Badge,
  Boton,
  Cargando,
  ErrorCarga,
  FilaVolver,
} from '@/components/ui';
import { estadoCarga } from '@/hooks/estadoCarga';
import { useConexion } from '@/hooks/useConexion';
import { useEstadoRecordatorio } from '@/hooks/useEstadoRecordatorio';
import { invalidarReservas, useReserva } from '@/hooks/useMisReservas';
import { useInsetSuperior } from '@/hooks/useZonaSegura';
import { t, useIdioma } from '@/lib/i18n';
import {
  etiquetaDeposito,
  nombreTour,
  notaEstado,
  puntoEncuentro,
  textoEstado,
  varianteEstado,
} from '@/lib/misReservas';
import { textoRecordatorio } from '@/lib/notificaciones';
import { enlaceWhatsApp } from '@/lib/texto';

export default function PantallaReserva() {
  const params = useLocalSearchParams<{ token: string }>();
  const token = typeof params.token === 'string' ? params.token : '';
  const router = useRouter();
  const queryClient = useQueryClient();
  const idioma = useIdioma();
  const top = useInsetSuperior();
  const { bottom } = useSafeAreaInsets();
  const conectado = useConexion();
  const { reserva, consulta, refrescar } = useReserva(token);
  // Antes de los return tempranos (regla de hooks). Sin reserva no muestra nada.
  const recordatorio = useEstadoRecordatorio(
    reserva ?? { huella: '', estado: 'expirada', inicia_en: '' },
  );

  const estado = estadoCarga({ ...consulta, data: reserva });

  if (estado !== 'datos') {
    return (
      <View style={{ paddingTop: top }} className="flex-1 bg-hueso">
        <FilaVolver idioma={idioma} />
        {estado === 'cargando' ? (
          <Cargando lineas={5} etiqueta={t('Comun.cargando')} />
        ) : (
          <ErrorCarga
            mensaje={
              estado === 'sinConexion'
                ? t('Red.sinConexionCorto')
                : t('MisReservas.errorCarga')
            }
            etiquetaReintentar={t('Comun.reintentar')}
            onReintentar={() => void refrescar()}
          />
        )}
      </View>
    );
  }

  if (!reserva) {
    return (
      <View style={{ paddingTop: top }} className="flex-1 bg-hueso">
        <FilaVolver idioma={idioma} />
        <View
          className="items-start gap-md p-md"
          testID="reserva-no-encontrada"
        >
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.5}
            className="font-display text-subtitulo uppercase text-carbon"
          >
            {t('MisReservas.noEncontrada')}
          </Text>
          <Boton
            titulo={t('Reserva.verMisReservas')}
            variante="secundario"
            onPress={() => router.replace('/reservas')}
          />
        </View>
      </View>
    );
  }

  const nota = notaEstado(reserva.estado, idioma);
  const textoAviso = recordatorio ? textoRecordatorio(recordatorio) : null;
  const whatsapp = reserva.negocio.whatsapp;

  return (
    <View style={{ paddingTop: top }} className="flex-1 bg-hueso">
      <FilaVolver idioma={idioma} />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          padding: 16,
          paddingBottom: 24 + bottom,
          gap: 16,
        }}
      >
        {consulta.isError ? (
          <Aviso variante="aviso" testID="aviso-no-actualizo">
            {t('MisReservas.noSeActualizo')}
          </Aviso>
        ) : null}
        <Badge
          texto={textoEstado(reserva.estado, idioma)}
          variante={varianteEstado(reserva.estado)}
          testID="estado-reserva"
        />
        <ResumenReserva
          tour={nombreTour(reserva, idioma)}
          negocio={reserva.negocio.nombre}
          iniciaEn={reserva.inicia_en}
          personas={reserva.personas}
          totalCents={reserva.total_cents}
          depositoCents={reserva.deposito_cents}
          idioma={idioma}
          etiquetaDeposito={etiquetaDeposito(reserva.estado, idioma)}
        />
        {nota ? (
          <Text
            className="font-body text-cuerpo text-carbon"
            testID="nota-estado"
          >
            {nota}
          </Text>
        ) : null}

        <View accessible className="gap-1">
          <Text className="font-label text-etiqueta text-texto-suave">
            {t('ReservaPagina.punto', {}, idioma)}
          </Text>
          <Text className="font-body text-cuerpo text-carbon">
            {puntoEncuentro(reserva, idioma)}
          </Text>
        </View>

        {reserva.estado === 'confirmada' && textoAviso ? (
          <Text
            className="font-body text-cuerpo text-texto-suave"
            testID="estado-recordatorio"
          >
            {textoAviso}
          </Text>
        ) : null}

        {whatsapp ? (
          <Boton
            titulo={t('Comun.whatsapp', {}, idioma)}
            variante="secundario"
            onPress={() =>
              // Si no se puede abrir (sin WhatsApp ni navegador), no pasa nada.
              void Linking.openURL(enlaceWhatsApp(whatsapp)).catch(
                () => undefined,
              )
            }
          />
        ) : null}

        <CancelarReserva
          token={token}
          reserva={reserva}
          conectado={conectado}
          idioma={idioma}
          onActualizar={(opciones) => invalidarReservas(queryClient, opciones)}
        />
      </ScrollView>
    </View>
  );
}
