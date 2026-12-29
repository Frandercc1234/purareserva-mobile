import { anunciar } from '@/lib/anuncios';
import { useChat } from '@ai-sdk/react';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import {
  type ComponentRef,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  AppState,
  KeyboardAvoidingView,
  Linking,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BotonReservaChat } from '@/components/asistente/BotonReservaChat';
import { Escribiendo } from '@/components/asistente/Escribiendo';
import {
  RespaldoReserva,
  useRespaldoReserva,
} from '@/components/asistente/RespaldoReserva';
import { Mensaje } from '@/components/asistente/Mensaje';
import { TarjetaTourChat } from '@/components/asistente/TarjetaTourChat';
import { Aviso, Boton } from '@/components/ui';
import { useConexion } from '@/hooks/useConexion';
import { useInsetSuperior } from '@/hooks/useZonaSegura';
import {
  bloquesDelMensaje,
  crearTransporte,
  interpretarError,
  MAX_CARACTERES,
  textoCrudoDelMensaje,
  textoDelMensaje,
  tieneReservaLista,
} from '@/lib/asistente';
import { rutaDesdeEnlaceWeb } from '@/lib/enlaces';
import { t, useIdioma } from '@/lib/i18n';
import { reservaEscrita } from '@/lib/reservaEscrita';
import { enlaceWhatsApp } from '@/lib/texto';

/** Distancia al final (px) hasta la que la lista sigue sola los mensajes nuevos. */
const UMBRAL_FINAL = 80;

export default function Asistente() {
  useIdioma(); // re-renderiza al cambiar el idioma
  const router = useRouter();
  const top = useInsetSuperior();
  const conectado = useConexion();
  const [transporte] = useState(() => crearTransporte());
  const { messages, sendMessage, status, error, regenerate, clearError } =
    useChat({ transport: transporte });
  const [texto, setTexto] = useState('');
  const [limiteLimpiado, setLimiteLimpiado] = useState(false);
  const lista = useRef<ComponentRef<typeof ScrollView>>(null);

  const ocupado = status === 'submitted' || status === 'streaming';
  const errorChat = interpretarError(error);
  const limite = errorChat?.tipo === 'limite';
  const ultimo = messages[messages.length - 1];
  const puedeEscribir = conectado && !limite;
  const puedeEnviar = puedeEscribir && !ocupado && texto.trim() !== '';

  // Respaldo de reserva escrita del último mensaje (cada mensaje tiene el suyo en
  // `RespaldoReserva`; la consulta es la misma). Acá solo hace falta saber si hay algo que ver.
  const ultimoAsistente = ultimo?.role === 'assistant' ? ultimo : undefined;
  const { respaldo, consultando, fallo } = useRespaldoReserva(
    ultimoAsistente,
    !ocupado,
  );
  // La respuesta terminó y no hay nada que ver: ni texto, ni tarjeta, ni botón, ni respaldo.
  // Sin ningún mensaje del asistente (el stream llegó vacío) también cuenta, salvo que el
  // usuario acabe de limpiar el aviso de límite (ahí no hubo respuesta que esperar).
  const sinRespuesta =
    status === 'ready' &&
    !limiteLimpiado &&
    ultimo !== undefined &&
    (ultimoAsistente === undefined ||
      (bloquesDelMensaje(ultimoAsistente).length === 0 &&
        !respaldo &&
        !consultando &&
        !fallo));

  // Límite diario: al volver a la pestaña o a la app se limpia el aviso para poder probar de
  // nuevo. No se reenvía nada; si el servidor vuelve a responder 429, el aviso reaparece.
  const limiteRef = useRef(limite);
  useEffect(() => {
    limiteRef.current = limite;
  }, [limite]);
  const limpiarLimite = useCallback(() => {
    if (!limiteRef.current) return;
    clearError();
    setLimiteLimpiado(true);
  }, [clearError]);
  useFocusEffect(limpiarLimite);
  useEffect(() => {
    const suscripcion = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') limpiarLimite();
    });
    return () => suscripcion.remove();
  }, [limpiarLimite]);

  // Sigue el final solo si la persona ya estaba abajo; si subió a leer, no la mueve.
  const alFinal = useRef(true);
  const alDesplazar = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    alFinal.current =
      contentSize.height - (contentOffset.y + layoutMeasurement.height) <=
      UMBRAL_FINAL;
  };

  // Anuncia al lector de pantalla que está escribiendo y, al terminar, la respuesta.
  const estadoPrevio = useRef(status);
  useEffect(() => {
    const antes = estadoPrevio.current;
    estadoPrevio.current = status;
    const ultimoMensaje = messages[messages.length - 1];
    if (status === 'submitted' && antes !== 'submitted') {
      anunciar(t('Asistente.escribiendo'));
    } else if (status === 'error' && antes !== 'error') {
      const e = interpretarError(error);
      anunciar(
        e?.tipo === 'limite'
          ? `${t('Asistente.limiteTitulo')}. ${t(
              e.whatsapp ? 'Asistente.limite' : 'Asistente.limiteSinOperador',
            )}`
          : tieneReservaLista(ultimoMensaje)
            ? t('Asistente.noPudoTerminar')
            : t('Asistente.noDisponible'),
      );
    } else if (
      status === 'ready' &&
      (antes === 'streaming' || antes === 'submitted')
    ) {
      if (ultimoMensaje?.role !== 'assistant') {
        anunciar(t('Asistente.noPudoTerminar'));
        return;
      }
      const bloques = bloquesDelMensaje(ultimoMensaje);
      const dicho = (tipo: 'texto' | 'tour' | 'reserva') =>
        bloques
          .map((b) =>
            b.tipo !== tipo
              ? ''
              : b.tipo === 'texto'
                ? b.texto
                : b.tipo === 'tour'
                  ? b.tour.tour
                  : b.resumen,
          )
          .filter(Boolean);
      // Solo tarjetas o botón de reserva: se anuncian los nombres o el resumen.
      const plano = (
        dicho('texto').length > 0
          ? dicho('texto')
          : [...dicho('tour'), ...dicho('reserva')]
      )
        .join(' ')
        .replace(/\*\*/g, '')
        .trim();
      if (plano) anunciar(plano);
      else if (
        bloques.length === 0 &&
        !reservaEscrita(textoCrudoDelMensaje(ultimoMensaje))
      )
        // (con una reserva escrita anuncia el resultado `RespaldoReserva`)
        anunciar(t('Asistente.noPudoTerminar'));
    }
  }, [status, messages, error]);

  const enviar = (valor: string) => {
    const limpio = valor.trim();
    if (!limpio || ocupado || !puedeEscribir) return;
    clearError();
    setLimiteLimpiado(false);
    alFinal.current = true; // al enviar un mensaje propio, siempre baja
    void sendMessage({ text: limpio.slice(0, MAX_CARACTERES) });
    setTexto('');
  };

  const abrir = (ruta: string) => {
    if (ruta !== '/') router.push(ruta as Href);
  };

  const sugerencias = [t('Asistente.s1'), t('Asistente.s2')];
  const placeholder = limite
    ? t('Asistente.limiteEntrada')
    : !conectado
      ? t('Asistente.sinConexion')
      : t('Asistente.placeholder');

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={{ paddingTop: top }}
      className="flex-1 bg-hueso"
    >
      <View className="gap-1 px-md pb-sm pt-sm">
        <Text
          accessibilityRole="header"
          maxFontSizeMultiplier={1.5}
          className="font-display text-titulo uppercase text-carbon"
        >
          {t('Tabs.asistente')}
        </Text>
        <Text className="font-body text-etiqueta text-texto-suave">
          {t('Asistente.avisoIa')}
        </Text>
      </View>

      <ScrollView
        ref={lista}
        className="flex-1"
        contentContainerClassName="gap-md px-md pb-md"
        keyboardShouldPersistTaps="handled"
        onScroll={alDesplazar}
        scrollEventThrottle={16}
        onContentSizeChange={() => {
          if (alFinal.current) lista.current?.scrollToEnd({ animated: false });
        }}
        testID="chat-lista"
      >
        {messages.length === 0 ? (
          <>
            <Mensaje rol="assistant" texto={t('Asistente.saludo')} />
            <View className="items-start gap-sm">
              {sugerencias.map((s) => (
                <Pressable
                  key={s}
                  accessibilityRole="button"
                  accessibilityLabel={s}
                  accessibilityState={{ disabled: !puedeEscribir }}
                  disabled={!puedeEscribir}
                  onPress={() => enviar(s)}
                  className={`min-h-[44px] justify-center rounded-control border px-md py-2 active:scale-[0.97] ${
                    puedeEscribir
                      ? 'border-carbon bg-superficie'
                      : 'border-borde-control bg-transparent'
                  }`}
                >
                  <Text
                    className={`font-label text-etiqueta ${
                      puedeEscribir ? 'text-carbon' : 'text-texto-suave'
                    }`}
                  >
                    {s}
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        {messages.map((m) =>
          m.role === 'user' ? (
            <Mensaje key={m.id} rol="user" texto={textoDelMensaje(m)} />
          ) : (
            <View key={m.id} className="gap-md">
              {bloquesDelMensaje(m).map((b, i) => {
                if (b.tipo === 'texto')
                  return (
                    <Mensaje
                      key={`texto-${i}`}
                      rol="assistant"
                      texto={b.texto}
                    />
                  );
                if (b.tipo === 'tour')
                  return (
                    <TarjetaTourChat
                      key={b.clave}
                      tour={b.tour}
                      testID="tarjeta-tour-chat"
                      href={rutaDesdeEnlaceWeb(b.tour.url)}
                      onPress={() => abrir(rutaDesdeEnlaceWeb(b.tour.url))}
                    />
                  );
                return (
                  <BotonReservaChat
                    key={b.clave}
                    resumen={b.resumen}
                    onPress={() => abrir(rutaDesdeEnlaceWeb(b.url))}
                  />
                );
              })}
              <RespaldoReserva
                mensaje={m}
                terminado={m !== ultimoAsistente || !ocupado}
              />
            </View>
          ),
        )}

        {ocupado ? <Escribiendo testID="asistente-escribiendo" /> : null}

        {sinRespuesta && !errorChat ? (
          <View className="items-start gap-sm" testID="asistente-sin-respuesta">
            <Aviso variante="aviso" anunciado>
              {t('Asistente.noPudoTerminar')}
            </Aviso>
            <Boton
              titulo={t('Comun.reintentar')}
              variante="secundario"
              deshabilitado={!conectado}
              onPress={() => {
                clearError();
                void regenerate();
              }}
            />
          </View>
        ) : null}

        {errorChat?.tipo === 'limite' ? (
          <View className="gap-sm" testID="asistente-limite">
            <Aviso
              variante="aviso"
              anunciado
              titulo={t('Asistente.limiteTitulo')}
            >
              {errorChat.whatsapp
                ? t('Asistente.limite')
                : t('Asistente.limiteSinOperador')}
            </Aviso>
            <Boton
              titulo={t('Comun.verTours')}
              variante="secundario"
              onPress={() => router.push('/')}
            />
            {errorChat.whatsapp ? (
              <Boton
                titulo={t('Comun.whatsapp')}
                variante="secundario"
                onPress={() =>
                  void Linking.openURL(enlaceWhatsApp(errorChat.whatsapp!))
                }
              />
            ) : null}
          </View>
        ) : null}

        {errorChat?.tipo === 'no-disponible' ? (
          tieneReservaLista(ultimo) ? (
            // La reserva ya está lista: el botón basta, sin el aviso de error.
            <Text className="font-body text-etiqueta text-texto-suave">
              {t('Asistente.noPudoTerminar')}
            </Text>
          ) : (
            <View
              className="items-start gap-sm"
              testID="asistente-no-disponible"
            >
              <Aviso variante="error" anunciado>
                {t('Asistente.noDisponible')}
              </Aviso>
              <Boton
                titulo={t('Comun.reintentar')}
                variante="secundario"
                deshabilitado={!conectado}
                onPress={() => {
                  clearError();
                  void regenerate();
                }}
              />
            </View>
          )
        ) : null}
      </ScrollView>

      <View className="gap-sm border-t border-borde bg-superficie p-md">
        {!conectado ? (
          <Aviso variante="aviso" testID="asistente-sin-conexion">
            {t('Asistente.sinConexion')}
          </Aviso>
        ) : null}
        <View className="flex-row items-end gap-sm">
          <TextInput
            value={texto}
            onChangeText={setTexto}
            editable={puedeEscribir}
            multiline
            maxLength={MAX_CARACTERES}
            placeholder={placeholder}
            placeholderTextColor="#564A3F"
            accessibilityLabel={t('Asistente.placeholder')}
            accessibilityHint={t('Asistente.ayuda', { max: MAX_CARACTERES })}
            accessibilityState={{ disabled: !puedeEscribir }}
            testID="asistente-entrada"
            className={`max-h-28 min-h-[44px] flex-1 rounded-control border px-3 py-2 font-body text-cuerpo ${
              puedeEscribir
                ? 'border-borde-control bg-superficie text-carbon'
                : 'border-borde bg-hueso text-texto-suave'
            }`}
          />
          <Boton
            titulo={t('Asistente.enviar')}
            deshabilitado={!puedeEnviar}
            onPress={() => enviar(texto)}
            testID="asistente-enviar"
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
