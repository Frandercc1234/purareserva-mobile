// Cancelar una reserva desde su detalle (paso 10).
//
// - Diálogo nativo (Alert; en la web, window.confirm) que dice si habrá reembolso según
//   `reembolso_si_cancela`.
// - Un ref bloquea el doble toque: confirmar dos veces llama a la API una sola vez.
// - Sin conexión el botón queda deshabilitado y se dice por qué.
// - Si falla la red (o la respuesta), NO se reintenta solo: el servidor pudo haber
//   cancelado. Se pide consultar el estado antes de volver a intentar.
// - El token solo se usa para la llamada: nunca se muestra ni se registra.
import { useRef, useState } from 'react';
import { onlineManager } from '@tanstack/react-query';
import { Alert, Platform, Text, View } from 'react-native';
import { Aviso, type VarianteAviso } from '@/components/ui/Aviso';
import { Boton } from '@/components/ui/Boton';
import { ApiError, cancelarReserva, type CodigoApi } from '@/lib/api';
import { formatearUSD } from '@/lib/dinero';
import { type Idioma, t } from '@/lib/i18n';
import type { ReservaGuardada } from '@/lib/misReservas';
import { alCancelarReserva } from '@/lib/notificaciones';
import { anunciar } from '@/lib/anuncios';

type Props = {
  token: string;
  reserva: Pick<
    ReservaGuardada,
    | 'huella'
    | 'puede_cancelar'
    | 'reembolso_si_cancela'
    | 'deposito_cents'
    | 'negocio'
  >;
  conectado: boolean;
  idioma: Idioma;
  /**
   * Vuelve a consultar el estado (lista y detalle). Resuelve cuando terminó. Con
   * `{ throwOnError: true }` debe rechazar si la recarga falla (`invalidarReservas` lo hace):
   * solo lo pide "Consultar el estado".
   */
  onActualizar: (opciones?: { throwOnError?: boolean }) => Promise<unknown>;
};

type Resultado = { texto: string; variante: VarianteAviso };

/** Códigos tras los cuales la reserva puede haber cambiado: se vuelve a consultar. */
const REFRESCAN: ReadonlySet<CodigoApi> = new Set([
  'NO_CANCELABLE',
  'RESERVA_NO_EXISTE',
]);

function confirmar(
  titulo: string,
  mensaje: string,
  idioma: Idioma,
  si: () => void,
) {
  if (Platform.OS === 'web') {
    // react-native-web no implementa Alert con botones.
    if (
      typeof window !== 'undefined' &&
      window.confirm(`${titulo}\n\n${mensaje}`)
    )
      si();
    return;
  }
  Alert.alert(titulo, mensaje, [
    { text: t('ReservaPagina.volver', {}, idioma), style: 'cancel' },
    {
      text: t('ReservaPagina.confirmarCancelar', {}, idioma),
      style: 'destructive',
      onPress: si,
    },
  ]);
}

export function CancelarReserva({
  token,
  reserva,
  conectado,
  idioma,
  onActualizar,
}: Props) {
  const enCurso = useRef(false);
  // listo: se puede cancelar. hecho: cancelada, o el servidor dijo que ya no se puede.
  // incierto: falló la red y no se sabe si se canceló; se bloquea hasta consultar el estado.
  const [fase, setFase] = useState<
    'listo' | 'cancelando' | 'hecho' | 'incierto' | 'consultando'
  >('listo');
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const mostrar = (r: Resultado) => {
    setResultado(r);
    anunciar(r.texto);
  };

  const ejecutar = async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    setFase('cancelando');
    setResultado(null);
    try {
      const r = await cancelarReserva(token);
      // Cancela el recordatorio. Nunca rechaza ni afecta la cancelación.
      void alCancelarReserva(reserva.huella);
      mostrar({
        texto: t(
          r.reembolso
            ? 'ReservaPagina.okReembolso'
            : 'ReservaPagina.okSinReembolso',
          {},
          idioma,
        ),
        variante: 'exito',
      });
      setFase('hecho'); // queda bloqueado: ya no se puede volver a cancelar
      void onActualizar();
    } catch (e) {
      const codigo: CodigoApi =
        e instanceof ApiError ? e.codigo : 'DESCONOCIDO';
      if (codigo === 'SIN_CONEXION' || codigo === 'DESCONOCIDO') {
        setFase('incierto');
        mostrar({
          texto: t('MisReservas.cancelarIncierto', {}, idioma),
          variante: 'aviso',
        });
        return; // sigue bloqueado hasta "Consultar el estado"
      }
      // ApiError ya trae el texto de `ReservaPagina.errores` (con respaldo a DESCONOCIDO).
      mostrar({
        texto:
          e instanceof ApiError
            ? e.mensaje
            : t('ReservaPagina.errores.DESCONOCIDO', {}, idioma),
        variante: 'error',
      });
      if (REFRESCAN.has(codigo)) {
        setFase('hecho'); // ya no se puede cancelar: sigue bloqueado
        void onActualizar();
        return;
      }
      // STRIPE_ERROR y otros: la reserva sigue activa y se puede volver a intentar.
      enCurso.current = false;
      setFase('listo');
    }
  };

  // Recién cuando terminó la consulta se vuelve a 'listo': así el botón de cancelar no
  // reaparece con los datos viejos (si se canceló, `puede_cancelar` ya llega en false).
  const consultarEstado = async () => {
    if (fase !== 'incierto' || !onlineManager.isOnline()) return;
    setFase('consultando');
    try {
      // Sin throwOnError, invalidateQueries resuelve aunque falle la recarga y se volvería a
      // 'listo' con datos viejos.
      await onActualizar({ throwOnError: true });
    } catch {
      // Si falla, la pantalla ya muestra "No se pudo actualizar": se deja volver a consultar.
      setFase('incierto');
      return;
    }
    setResultado(null);
    enCurso.current = false;
    setFase('listo');
  };

  const abrirDialogo = () => {
    if (enCurso.current || !conectado) return;
    const monto = formatearUSD(reserva.deposito_cents, idioma);
    const mensaje = reserva.reembolso_si_cancela
      ? t('ReservaPagina.conReembolso', { monto }, idioma)
      : t(
          'ReservaPagina.sinReembolso',
          { monto, horas: reserva.negocio.horas_cancelacion },
          idioma,
        );
    confirmar(
      t('ReservaPagina.dialogoTitulo', {}, idioma),
      mensaje,
      idioma,
      () => {
        void ejecutar();
      },
    );
  };

  const cancelando = fase === 'cancelando';
  const mostrarBoton =
    cancelando || (fase === 'listo' && reserva.puede_cancelar);

  return (
    <View className="gap-sm" testID="cancelar-reserva">
      {resultado ? (
        <Aviso
          variante={resultado.variante}
          anunciado
          testID="resultado-cancelar"
        >
          {resultado.texto}
        </Aviso>
      ) : null}
      {fase === 'incierto' || fase === 'consultando' ? (
        <Boton
          titulo={t('MisReservas.consultarEstado', {}, idioma)}
          variante="secundario"
          deshabilitado={!conectado}
          cargando={fase === 'consultando'}
          onPress={() => void consultarEstado()}
        />
      ) : null}
      {mostrarBoton ? (
        <>
          <Boton
            titulo={
              cancelando
                ? t('ReservaPagina.cancelando', {}, idioma)
                : t('ReservaPagina.cancelar', {}, idioma)
            }
            variante="secundario"
            deshabilitado={!conectado}
            cargando={cancelando}
            accessibilityHint={
              conectado
                ? undefined
                : t('MisReservas.sinConexionCancelar', {}, idioma)
            }
            onPress={abrirDialogo}
            testID="boton-cancelar"
          />
          {!conectado ? (
            <Text className="font-body text-etiqueta text-texto-suave">
              {t('MisReservas.sinConexionCancelar', {}, idioma)}
            </Text>
          ) : null}
        </>
      ) : null}
    </View>
  );
}
