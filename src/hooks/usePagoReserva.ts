// Flujo de pago (sección 8.6 del plano, con las reglas de Frander del paso 9).
//
// Seguridad:
// - El token y la URL de pago viven solo en memoria (un ref) mientras la pantalla esté
//   abierta, y el token se guarda en SecureStore (`almacen.ts`) ANTES de abrir el pago.
// - La consulta de estado cada 3 s NO usa TanStack Query: su respuesta trae el token y la
//   caché se guarda en el teléfono (`pr.query`).
// - Nunca se registra el token en la consola.
// - La precarga de Mis reservas (`precargarMisReservas`) lee los tokens de SecureStore y
//   escribe en la caché solo `ReservaGuardada` (sin token), igual que la pantalla.
import { type QueryClient, useQueryClient } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { precargarMisReservas } from '@/hooks/useMisReservas';
import { agregarToken, type EsFinal, huellaToken } from '@/lib/almacen';
import { ApiError, consultarReservas, crearReserva } from '@/lib/api';
import {
  alConfirmarReserva,
  alGuardarReserva,
  marcarPagoEnCurso,
} from '@/lib/notificaciones';
import { prepararLugar } from '@/lib/reservar';
import type { ReservaInput } from '@/lib/validaciones';

/** Cada cuánto y durante cuánto se consulta el estado al volver del pago. */
export const INTERVALO_CONSULTA = 3_000;
export const DURACION_CONSULTA = 60_000;

export type FasePago =
  /** Formulario editable; todavía no hay reserva creada en esta pantalla. */
  | 'formulario'
  | 'enviando'
  /** Ya hay 20 reservas guardadas y ninguna es final: no se creó la reserva. */
  | 'lleno'
  /** No se pudo revisar el almacenamiento o el estado de las 20: no se creó la reserva. */
  | 'errorLugar'
  /** Falló la red o la respuesta: la reserva pudo haberse creado. Reintento solo manual. */
  | 'incierto'
  /**
   * Error definitivo del servidor (p. ej. STRIPE_ERROR o LIMITE): no quedó ninguna reserva
   * por pagar y se puede volver a intentar.
   */
  | 'error'
  /** La reserva se creó pero no se pudo guardar el token: el pago no se abrió. */
  | 'sinGuardar'
  /** Web: el navegador bloqueó la ventana del pago. */
  | 'bloqueado'
  /** El pago está abierto (navegador dentro de la app o pestaña nueva en la web). */
  | 'pagando'
  /** Consultando el estado cada 3 s. */
  | 'esperando'
  /** Pasaron 60 s y sigue pendiente: se puede volver a abrir el mismo pago. */
  | 'sinConfirmar'
  /** La reserva se creó y se guardó, pero la URL de pago no es de Stripe: no se abre. */
  | 'pagoInvalido'
  /** La reserva venció o se canceló sin pagar: hay que empezar de nuevo. */
  | 'vencida'
  | 'confirmada';

/** Con estas fases ya hay una reserva creada en esta pantalla: el formulario no se edita. */
export const FASES_CON_RESERVA: ReadonlySet<FasePago> = new Set([
  'sinGuardar',
  'bloqueado',
  'pagando',
  'esperando',
  'sinConfirmar',
  'pagoInvalido',
  'vencida',
  'confirmada',
]);

type Pago = {
  token: string;
  /** null si el servidor no devolvió una URL de Stripe Checkout: no se abre. */
  url: string | null;
  expiraEn: string;
  esFinal: EsFinal;
};

type Opciones = {
  /** SIN_CUPO, SALIDA_NO_DISPONIBLE o SALIDA_NO_EXISTE: la pantalla lleva al tour. */
  onSalidaNoDisponible: (codigo: string) => void;
  /**
   * Errores por campo que devolvió el servidor (VALIDACION). Devuelve false si ninguno
   * es un campo de la pantalla: entonces se muestra el error general.
   */
  onCampos: (campos: Record<string, string>) => boolean;
};

/**
 * Precarga Mis reservas sin esperar. `precargarMisReservas` ya no rechaza nunca; el `catch`
 * es una segunda red para que una falla de la precarga jamás afecte el pago.
 */
function precargarSinErrores(queryClient: QueryClient) {
  precargarMisReservas(queryClient).catch(() => undefined);
}

const NO_DISPONIBLE = new Set([
  'SIN_CUPO',
  'SALIDA_NO_DISPONIBLE',
  'SALIDA_NO_EXISTE',
]);

export function usePagoReserva({ onSalidaNoDisponible, onCampos }: Opciones) {
  const queryClient = useQueryClient();
  const [fase, setFase] = useState<FasePago>('formulario');
  const [mensajeError, setMensajeError] = useState<string | null>(null);

  // Guardas síncronas: dos toques seguidos no crean dos reservas ni guardan dos veces.
  const enCurso = useRef(false);
  const guardando = useRef(false);
  const pago = useRef<Pago | null>(null);

  const vivo = useRef(true);
  // Cada consulta o espera nueva sube la generación: las anteriores dejan de actuar, así
  // nunca hay dos bucles de consulta activos.
  const generacion = useRef(0);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const limite = useRef<ReturnType<typeof setTimeout> | null>(null);
  const quitarOyentes = useRef<(() => void) | null>(null);

  const callbacks = useRef({ onSalidaNoDisponible, onCampos });
  useEffect(() => {
    callbacks.current = { onSalidaNoDisponible, onCampos };
  });

  const detenerConsulta = useCallback(() => {
    generacion.current++;
    if (temporizador.current) clearTimeout(temporizador.current);
    if (limite.current) clearTimeout(limite.current);
    temporizador.current = null;
    limite.current = null;
    quitarOyentes.current?.();
    quitarOyentes.current = null;
  }, []);

  // Marca de "navegador de pago abierto" para no pedir el permiso de notificaciones
  // encima de Stripe Checkout. Se limpia al volver del pago y siempre al desmontar.
  const marca = useRef({});
  const pagoAbierto = useCallback((abierto: boolean) => {
    marcarPagoEnCurso(marca.current, abierto);
  }, []);

  useEffect(() => {
    vivo.current = true;
    const dueno = marca.current;
    return () => {
      vivo.current = false;
      detenerConsulta();
      marcarPagoEnCurso(dueno, false);
    };
  }, [detenerConsulta]);

  /**
   * Consulta el estado cada 3 s mientras siga en pendiente_pago. A los 60 s (por reloj,
   * aunque una consulta siga en curso) se corta y se muestra el aviso. Una consulta que
   * falla o se corta a los 20 s cuenta como un intento más.
   */
  const consultarEstado = useCallback(() => {
    const actual = pago.current;
    if (!actual) return;
    detenerConsulta();
    // Volvió del pago (en todas las plataformas la consulta empieza al volver).
    pagoAbierto(false);
    const gen = generacion.current;
    setFase('esperando');

    limite.current = setTimeout(() => {
      if (!vivo.current || gen !== generacion.current) return;
      detenerConsulta();
      setFase('sinConfirmar');
    }, DURACION_CONSULTA);

    const paso = async () => {
      let reserva;
      try {
        [reserva] = await consultarReservas([actual.token]);
      } catch {
        // Sin red, error del servidor o corte por tiempo: se sigue intentando.
      }
      if (!vivo.current || gen !== generacion.current) return;
      if (reserva?.estado === 'confirmada') {
        detenerConsulta();
        setFase('confirmada');
        // Permiso (la primera vez), aviso y recordatorio. Nunca rechaza ni afecta el pago.
        void alConfirmarReserva(reserva);
        // Mis reservas queda cargada con el estado nuevo (si falla, no pasa nada).
        precargarSinErrores(queryClient);
        return;
      }
      if (reserva && reserva.estado !== 'pendiente_pago') {
        detenerConsulta();
        setFase('vencida');
        return;
      }
      temporizador.current = setTimeout(() => void paso(), INTERVALO_CONSULTA);
    };
    void paso();
  }, [detenerConsulta, pagoAbierto, queryClient]);

  /**
   * La consulta empieza cuando el usuario vuelve a la app:
   * - web: al volver a enfocar la pestaña;
   * - Android: cuando AppState vuelve a 'active' después de haber salido.
   *   `openBrowserAsync` resuelve al abrir el navegador (no al cerrarlo), así que esta es
   *   la señal de regreso.
   * - iOS no usa esta función: la señal es que `openBrowserAsync` resuelve al cerrar el
   *   navegador (ver `abrirPago`). AppState puede cambiar con el navegador abierto (Face ID,
   *   Centro de control, una llamada) y no debe empezar la consulta.
   */
  const esperarRegreso = useCallback(() => {
    quitarOyentes.current?.();
    if (Platform.OS === 'web') {
      const doc = typeof document === 'undefined' ? undefined : document;
      const alVolver = () => {
        if (doc?.visibilityState === 'hidden') return;
        consultarEstado();
      };
      window.addEventListener('focus', alVolver);
      doc?.addEventListener('visibilitychange', alVolver);
      quitarOyentes.current = () => {
        window.removeEventListener('focus', alVolver);
        doc?.removeEventListener('visibilitychange', alVolver);
      };
      return;
    }
    let salio = AppState.currentState !== 'active';
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado !== 'active') {
        salio = true;
      } else if (salio) {
        consultarEstado();
      }
    });
    quitarOyentes.current = () => sub.remove();
  }, [consultarEstado]);

  /** Abre el mismo pago (nunca crea otra reserva). */
  const abrirPago = useCallback(async () => {
    const actual = pago.current;
    if (!actual) return;
    detenerConsulta();
    if (!actual.url) {
      setFase('pagoInvalido');
      return;
    }
    if (Date.parse(actual.expiraEn) <= Date.now()) {
      setFase('vencida');
      return;
    }

    if (Platform.OS === 'web') {
      const ventana = window.open(actual.url, '_blank');
      if (!ventana) {
        setFase('bloqueado');
        return;
      }
      try {
        ventana.opener = null;
      } catch {
        // Algunos navegadores no dejan tocar `opener`: no es necesario para pagar.
      }
      setFase('pagando');
      esperarRegreso();
      return;
    }

    const esIOS = Platform.OS === 'ios';
    setFase('pagando');
    if (!esIOS) esperarRegreso();
    const gen = generacion.current;
    let resultado: { type: string } | null = null;
    pagoAbierto(true);
    try {
      resultado = await WebBrowser.openBrowserAsync(actual.url);
    } catch {
      // No se pudo abrir: se consulta igual y la pantalla deja reabrirlo.
    } finally {
      // iOS: resolvió porque el navegador se cerró. Android: si se abrió sigue abierto y
      // la marca se limpia al volver (consultarEstado); si no se abrió, también.
      if (esIOS || resultado?.type !== 'opened') pagoAbierto(false);
    }
    if (!vivo.current || gen !== generacion.current) return;
    // iOS: el navegador ya se cerró ('cancel' o 'dismiss'): siempre se consulta, con 60 s
    // nuevos (consultarEstado corta cualquier consulta anterior: un solo bucle).
    // Android ('opened'): espera a AppState. Si no se pudo abrir, se consulta ahora.
    if (esIOS || resultado?.type !== 'opened') consultarEstado();
  }, [consultarEstado, detenerConsulta, esperarRegreso, pagoAbierto]);

  /** Guarda el token. true si quedó guardado. */
  const guardarToken = useCallback(async () => {
    const actual = pago.current;
    if (!actual) return false;
    try {
      await agregarToken(actual.token, actual.esFinal);
    } catch {
      if (vivo.current) setFase('sinGuardar');
      return false;
    }
    // Anota (por huella, sin token) que la confirmación todavía no se avisó: si llega
    // cuando esta pantalla ya no está abierta, la avisa la reconciliación. Nunca rechaza.
    void alGuardarReserva(huellaToken(actual.token));
    // Sin esperar: el pago se abre enseguida y un error de la precarga no lo afecta.
    precargarSinErrores(queryClient);
    return true;
  }, [queryClient]);

  /**
   * Después de no poder guardar: vuelve a calcular el lugar (las reservas guardadas pueden
   * haber cambiado), guarda el mismo token y abre el mismo pago. No crea otra reserva.
   */
  const reintentarGuardar = useCallback(async () => {
    if (!pago.current || guardando.current) return;
    guardando.current = true;
    let guardado = false;
    try {
      const lugar = await prepararLugar();
      if (lugar.ok && pago.current) pago.current.esFinal = lugar.esFinal;
      guardado = await guardarToken();
    } finally {
      guardando.current = false;
    }
    if (guardado && vivo.current) await abrirPago();
  }, [abrirPago, guardarToken]);

  const pagar = useCallback(
    async (datos: ReservaInput) => {
      if (enCurso.current) return;
      enCurso.current = true;
      setMensajeError(null);
      setFase('enviando');

      const lugar = await prepararLugar();
      if (!vivo.current) return;
      if (!lugar.ok) {
        enCurso.current = false;
        setFase(lugar.motivo === 'lleno' ? 'lleno' : 'errorLugar');
        return;
      }

      let creada;
      try {
        creada = await crearReserva(datos);
      } catch (e) {
        if (!vivo.current) return;
        enCurso.current = false;
        const codigo = e instanceof ApiError ? e.codigo : 'DESCONOCIDO';
        if (codigo === 'SIN_CONEXION' || codigo === 'DESCONOCIDO') {
          // Falló la red, se cortó a los 20 s o la respuesta vino rota: la reserva pudo
          // haberse creado. No se reintenta solo.
          setFase('incierto');
        } else if (NO_DISPONIBLE.has(codigo)) {
          setFase('formulario');
          callbacks.current.onSalidaNoDisponible(codigo);
        } else if (
          codigo === 'VALIDACION' &&
          e instanceof ApiError &&
          e.campos &&
          callbacks.current.onCampos(e.campos)
        ) {
          setFase('formulario');
        } else {
          setMensajeError(e instanceof ApiError ? e.mensaje : null);
          setFase('error');
        }
        return;
      }

      // Aunque el usuario ya haya salido de la pantalla, el token se guarda igual (así la
      // reserva aparece en Mis reservas); solo el pago deja de abrirse.
      // Queda `enCurso` en true: esta pantalla ya tiene su reserva y no crea otra.
      pago.current = {
        token: creada.token,
        url: creada.url_pago,
        expiraEn: creada.expira_en,
        esFinal: lugar.esFinal,
      };
      guardando.current = true;
      let guardado = false;
      try {
        guardado = await guardarToken();
      } finally {
        guardando.current = false;
      }
      if (guardado && vivo.current) await abrirPago();
    },
    [abrirPago, guardarToken],
  );

  /** Después de una reserva vencida: se vuelve al formulario para crear otra. */
  const empezarDeNuevo = useCallback(() => {
    detenerConsulta();
    pago.current = null;
    enCurso.current = false;
    setMensajeError(null);
    setFase('formulario');
  }, [detenerConsulta]);

  return {
    fase,
    mensajeError,
    pagar,
    abrirPago,
    reintentarGuardar,
    empezarDeNuevo,
  };
}
