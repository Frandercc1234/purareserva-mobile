// Notificaciones locales (sección 8.7 del plano, paso 11).
//
// Solo notificaciones LOCALES (funcionan en Expo Go). No se usa ninguna API de push remoto:
// ni tokens de dispositivo ni registro en servidores.
//
// Seguridad:
// - `pr.notificaciones` está en AsyncStorage, que NO está cifrado. Sus claves son la huella
//   del token (`huellaToken`, 8 caracteres hex), nunca el token. Al leer se descarta
//   cualquier clave que no tenga formato de huella.
// - El contenido de las notificaciones (título y cuerpo) lleva solo el nombre del tour, la
//   fecha y hora y el punto de encuentro. Sin token, sin nombre ni email del cliente y sin
//   `data`. Los identificadores son `recordatorio-<huella>` y `confirmacion-<huella>`.
// - Si algo falla (permiso, programar, AsyncStorage) se traga el error sin registrar nada:
//   nunca afecta el pago ni la pantalla.
//
// Formato de `pr.notificaciones` (cambia respecto al plano, decisión de Frander del 21-dic):
//   { [huella]: { confirmacionAvisada: boolean, recordatorioId?: string,
//                 recordatorioEn?: string (ISO), final?: true } }
// - `confirmacionAvisada: false`: la reserva se vio pendiente de pago en este teléfono y
//   todavía no se avisó su confirmación. La reconciliación la avisa UNA vez cuando llega
//   confirmada (p. ej. el usuario salió con "Ver mis reservas" y el pago se confirmó
//   después). Una reserva que aparece por primera vez ya confirmada (reservas anteriores al
//   paso 11) no dispara el aviso: solo se le programa el recordatorio.
// - `final: true`: el usuario la canceló desde la app, o el servidor la devolvió cancelada
//   o reembolsada. Evita que una respuesta vieja que todavía la muestra confirmada le
//   vuelva a programar el recordatorio. 'expirada' NO es final: el webhook de Stripe puede
//   confirmarla tarde (`confirmar_reserva_pago`, migración 0002 del repo web).
// - Un `recordatorioId` solo se borra si el sistema confirmó la cancelación; si falla, se
//   guarda para reintentar (el recordatorio seguiría programado).
// - Permiso: se pide solo cuando hay una confirmación real que avisar y no hay un pago con
//   el navegador abierto (`marcarPagoEnCurso`). Los recordatorios de reservas viejas nunca
//   lo piden.
// - Compatibilidad: el formato simple del plano `{ [huella]: idNotificacion }` se lee como
//   `{ recordatorioId: id, confirmacionAvisada: true }`.
//
// Todo acceso de lectura-modificación-escritura a `pr.notificaciones` va en una sola fila
// (en memoria). Así `alConfirmarReserva` y las reconciliaciones de la precarga y de Mis
// reservas, aunque corran a la vez, no duplican recordatorios ni avisos.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { huellaToken, leerTokensParaReservar } from '@/lib/almacen';
import { formatearDia, formatearHora } from '@/lib/fechas';
import { idiomaActual, t } from '@/lib/i18n';
import {
  nombreTour,
  puntoEncuentro,
  type ReservaGuardada,
  sinToken,
} from '@/lib/misReservas';
import { horaRecordatorio } from '@/lib/recordatorio';
import type { ReservaMovil } from '@/types/reserva';

export const CLAVE_NOTIFICACIONES = 'pr.notificaciones';
const CANAL_ANDROID = 'reservas';
const FORMATO_HUELLA = /^[0-9a-f]{8}$/;
// Valores de los enums de expo-notifications (`AndroidImportance.DEFAULT` e
// `IosAuthorizationStatus.PROVISIONAL`). El lint (import/namespace) no ve esos enums
// porque se reexportan con `export *`, así que se escriben con su valor.
const IMPORTANCIA_NORMAL = 5 as Notifications.AndroidImportance;
const IOS_PROVISIONAL = 3 as Notifications.IosAuthorizationStatus;

export type EntradaNotificaciones = {
  confirmacionAvisada: boolean;
  recordatorioId?: string;
  recordatorioEn?: string;
  final?: true;
};
type Registro = Record<string, EntradaNotificaciones>;

const esWeb = () => Platform.OS === 'web';

// ---------------------------------------------------------------------------------------
// Fila y almacenamiento

let fila: Promise<unknown> = Promise.resolve();
function enFila<T>(tarea: () => Promise<T>): Promise<T> {
  const resultado = fila.then(tarea, tarea);
  fila = resultado.catch(() => undefined);
  return resultado;
}

// Avisa a las pantallas (estado del recordatorio en el detalle) cuando algo cambió.
const oyentes = new Set<() => void>();
export function alCambiarNotificaciones(oyente: () => void): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}
function avisarCambio() {
  oyentes.forEach((o) => o());
}

function interpretarEntrada(valor: unknown): EntradaNotificaciones | null {
  if (typeof valor === 'string' && valor) {
    return { confirmacionAvisada: true, recordatorioId: valor };
  }
  if (typeof valor !== 'object' || valor === null) return null;
  const v = valor as Record<string, unknown>;
  const entrada: EntradaNotificaciones = {
    confirmacionAvisada: v.confirmacionAvisada !== false,
  };
  if (typeof v.recordatorioId === 'string' && v.recordatorioId) {
    entrada.recordatorioId = v.recordatorioId;
    // Solo una fecha válida: un valor roto en AsyncStorage no debe llegar al detalle
    // (formatear una fecha inválida rompe). Sin fecha, se reprograma con la hora real.
    if (
      typeof v.recordatorioEn === 'string' &&
      !Number.isNaN(Date.parse(v.recordatorioEn))
    ) {
      entrada.recordatorioEn = v.recordatorioEn;
    }
  }
  if (v.final === true) entrada.final = true;
  return entrada;
}

function interpretar(crudo: string | null): Registro {
  if (!crudo) return {};
  let datos: unknown;
  try {
    datos = JSON.parse(crudo);
  } catch {
    return {};
  }
  if (typeof datos !== 'object' || datos === null || Array.isArray(datos)) {
    return {};
  }
  const registro: Registro = {};
  for (const [clave, valor] of Object.entries(datos)) {
    if (!FORMATO_HUELLA.test(clave)) continue; // nunca algo con formato de token
    const entrada = interpretarEntrada(valor);
    if (entrada) registro[clave] = entrada;
  }
  return registro;
}

/** Lee el registro. Si AsyncStorage falla, lanza (para no pisar lo guardado). */
async function leerRegistro(): Promise<Registro> {
  return interpretar(await AsyncStorage.getItem(CLAVE_NOTIFICACIONES));
}

async function escribirRegistro(registro: Registro): Promise<void> {
  await AsyncStorage.setItem(CLAVE_NOTIFICACIONES, JSON.stringify(registro));
}

// ---------------------------------------------------------------------------------------
// Pago en curso (lo marca usePagoReserva)
//
// Mientras el navegador de Stripe Checkout está abierto no se pide el permiso de
// notificaciones: el diálogo del sistema aparecería encima del pago. La pantalla de pago
// marca el pago al abrir el navegador y lo desmarca al volver (iOS: al cerrarse; Android:
// al volver la app a primer plano; web: al volver a la pestaña) y siempre al desmontarse.

const pagosEnCurso = new Set<object>();

/** La pantalla de pago marca (o desmarca) que su navegador de pago está abierto. */
export function marcarPagoEnCurso(dueno: object, abierto: boolean): void {
  if (abierto) pagosEnCurso.add(dueno);
  else pagosEnCurso.delete(dueno);
}

// ---------------------------------------------------------------------------------------
// Permiso y programación (expo-notifications)

/**
 * - 'si': se pueden mostrar notificaciones.
 * - 'no': el usuario las negó (o el sistema no deja volver a preguntar).
 * - 'sinPreguntar': nunca respondió y esta vez no se le preguntó.
 * - 'desconocido': no se pudo saber (falló expo-notifications). No se cancela nada.
 */
type Permiso = 'si' | 'no' | 'sinPreguntar' | 'desconocido';

function concedido(p: Notifications.NotificationPermissionsStatus): boolean {
  return p.granted || p.ios?.status === IOS_PROVISIONAL;
}

function interpretarPermiso(
  p: Notifications.NotificationPermissionsStatus,
): Permiso {
  if (concedido(p)) return 'si';
  return p.status === 'undetermined' && p.canAskAgain ? 'sinPreguntar' : 'no';
}

let canalListo = false;
async function prepararCanal() {
  if (Platform.OS !== 'android' || canalListo) return;
  // Android 13+ necesita un canal antes de pedir el permiso.
  await Notifications.setNotificationChannelAsync(CANAL_ANDROID, {
    name: t('Notificaciones.canal'),
    importance: IMPORTANCIA_NORMAL,
  });
  canalListo = true;
}

/**
 * Estado del permiso. Con `pedir`, si el usuario nunca respondió se le pregunta (una sola
 * vez: si ya dijo que no, no se vuelve a preguntar).
 */
async function consultarPermiso(pedir: boolean): Promise<Permiso> {
  let actual: Permiso;
  try {
    actual = interpretarPermiso(await Notifications.getPermissionsAsync());
  } catch {
    return 'desconocido';
  }
  if (actual !== 'sinPreguntar' || !pedir) return actual;
  try {
    await prepararCanal();
    return interpretarPermiso(
      await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowSound: true, allowBadge: false },
      }),
    );
  } catch {
    return 'desconocido';
  }
}

function fechaYHora(iso: string | Date): string {
  const idioma = idiomaActual();
  return `${formatearDia(iso, idioma)}, ${formatearHora(iso, idioma)}`;
}

async function avisarConfirmacion(r: ReservaGuardada): Promise<void> {
  await prepararCanal();
  await Notifications.scheduleNotificationAsync({
    identifier: `confirmacion-${r.huella}`,
    content: {
      title: t('Notificaciones.confirmada', {
        tour: nombreTour(r, idiomaActual()),
        fecha: fechaYHora(r.inicia_en),
      }),
    },
    trigger: Platform.OS === 'android' ? { channelId: CANAL_ANDROID } : null,
  });
}

function contenidoRecordatorio(
  r: Pick<ReservaGuardada, 'tour' | 'inicia_en'>,
): Notifications.NotificationContentInput {
  const idioma = idiomaActual();
  return {
    title: t('Notificaciones.recordatorioTitulo', {
      tour: nombreTour(r, idioma),
    }),
    body: t('Notificaciones.recordatorioCuerpo', {
      hora: formatearHora(r.inicia_en, idioma),
      punto: puntoEncuentro(r, idioma),
    }),
  };
}

const idRecordatorio = (huella: string) => `recordatorio-${huella}`;

/**
 * Programa el recordatorio. Nunca con una fecha pasada: se vuelve a mirar el reloj justo
 * antes de programar (entre el cálculo y este punto hay esperas: permiso, AsyncStorage) y,
 * si la hora ya llegó, no programa nada y devuelve null. Un disparador DATE en el pasado
 * podría mostrarse enseguida, como un recordatorio atrasado.
 */
async function programarRecordatorio(
  r: ReservaGuardada,
  hora: Date,
): Promise<string | null> {
  if (hora.getTime() <= Date.now()) return null;
  await prepararCanal();
  if (hora.getTime() <= Date.now()) return null;
  return Notifications.scheduleNotificationAsync({
    identifier: idRecordatorio(r.huella),
    content: contenidoRecordatorio(r),
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: hora,
      ...(Platform.OS === 'android' ? { channelId: CANAL_ANDROID } : {}),
    },
  });
}

/**
 * Cancela el recordatorio de la entrada. Solo si el sistema lo canceló se olvida su id: si
 * falla, el recordatorio sigue programado (se dispararía a su hora), así que el id queda
 * guardado para reintentar en la próxima reconciliación. true si ya no queda ninguno.
 */
async function cancelarRecordatorio(
  entrada: EntradaNotificaciones,
): Promise<boolean> {
  if (!entrada.recordatorioId) return true;
  try {
    await Notifications.cancelScheduledNotificationAsync(
      entrada.recordatorioId,
    );
  } catch {
    return false;
  }
  delete entrada.recordatorioId;
  delete entrada.recordatorioEn;
  return true;
}

/** Entrada final (cancelada o reembolsada), conservando un recordatorio que no se pudo cancelar. */
function entradaFinal(e: EntradaNotificaciones): EntradaNotificaciones {
  return {
    confirmacionAvisada: true,
    ...(e.recordatorioId
      ? { recordatorioId: e.recordatorioId, recordatorioEn: e.recordatorioEn }
      : {}),
    final: true,
  };
}

const igual = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

// ---------------------------------------------------------------------------------------
// Reconciliación (siempre dentro de la fila)

type Opciones = {
  /** Huella de la reserva que la pantalla de pago acaba de ver confirmada. */
  confirmadaAhora?: string;
  /** Borrar lo de tokens que ya no están guardados en el teléfono. */
  podar?: boolean;
};

async function aplicar(
  reservas: readonly ReservaGuardada[],
  { confirmadaAhora, podar = false }: Opciones,
): Promise<void> {
  const registro = await leerRegistro();
  const ahora = new Date();
  let cambio = false;

  const debeAvisar = (r: ReservaGuardada) => {
    const e = registro[r.huella];
    if (e?.final || e?.confirmacionAvisada) return false;
    return Boolean(e) || r.huella === confirmadaAhora;
  };
  const confirmadas = reservas.filter(
    (r) => r.estado === 'confirmada' && !registro[r.huella]?.final,
  );
  // El permiso se PIDE solo si hay una confirmación real que avisar y no hay un pago con
  // el navegador abierto. Los recordatorios de reservas viejas nunca lo piden: si ya está
  // concedido se programan; si nunca se respondió, se programan cuando la próxima
  // confirmación dispare el pedido.
  const pedir = confirmadas.some(debeAvisar) && pagosEnCurso.size === 0;
  const permiso: Permiso =
    confirmadas.length > 0 ? await consultarPermiso(pedir) : 'desconocido';

  for (const r of reservas) {
    const anterior = registro[r.huella];
    const e: EntradaNotificaciones = anterior
      ? { ...anterior }
      : { confirmacionAvisada: true };

    if (r.estado === 'pendiente_pago' || r.estado === 'expirada') {
      // Nunca se "baja" una entrada: una respuesta vieja pendiente no borra nada.
      // 'expirada' no es final: el webhook de Stripe puede confirmarla tarde
      // (`confirmar_reserva_pago` pasa expirada a confirmada si hay cupo). Si llega a
      // confirmarse, se avisa como cualquier pendiente.
      if (!anterior) {
        registro[r.huella] = { confirmacionAvisada: false };
        cambio = true;
      }
      continue;
    }

    if (r.estado !== 'confirmada' || e.final) {
      // Cancelada o reembolsada (confirmado por el servidor), o ya marcada final por una
      // cancelación del usuario: sin recordatorio.
      await cancelarRecordatorio(e);
      const final = entradaFinal(e);
      if (!igual(anterior, final)) {
        registro[r.huella] = final;
        cambio = true;
      }
      continue;
    }

    // Confirmada.
    if (debeAvisar(r)) {
      if (permiso === 'no') {
        e.confirmacionAvisada = true; // negado: no se avisa, ni ahora ni después
      } else if (permiso === 'si') {
        try {
          await avisarConfirmacion(r);
          e.confirmacionAvisada = true;
        } catch {
          // Queda pendiente: la próxima reconciliación lo vuelve a intentar.
        }
      }
      // 'sinPreguntar' (p. ej. con el pago abierto) o 'desconocido': queda pendiente.
    }

    const hora = horaRecordatorio(r.inicia_en, ahora);
    if (!hora || permiso === 'no') {
      // La hora ya pasó o el usuario negó el permiso.
      await cancelarRecordatorio(e);
    } else if (
      permiso === 'si' &&
      (!e.recordatorioId || e.recordatorioEn !== hora.toISOString())
    ) {
      // Falta o cambió la hora de la salida. Programar con el mismo identificador
      // reemplaza al anterior; si el anterior tenía otro id y no se pudo cancelar, se
      // deja para la próxima vez (no quedan dos).
      const cancelado = await cancelarRecordatorio(e);
      if (cancelado || e.recordatorioId === idRecordatorio(r.huella)) {
        try {
          const id = await programarRecordatorio(r, hora);
          if (id) {
            e.recordatorioId = id;
            e.recordatorioEn = hora.toISOString();
          }
          // null: la hora llegó mientras tanto; queda sin recordatorio.
        } catch {
          // No se pudo programar: el detalle lo muestra como pendiente y se reintenta.
        }
      }
    }
    // 'sinPreguntar' o 'desconocido': no se toca el recordatorio.

    if (!igual(anterior, e)) {
      registro[r.huella] = e;
      cambio = true;
    }
  }

  if (podar) {
    let guardadas: Set<string> | null = null;
    try {
      guardadas = new Set((await leerTokensParaReservar()).map(huellaToken));
    } catch {
      // Si no se pudieron leer los tokens, no se borra nada.
    }
    if (guardadas) {
      for (const huella of Object.keys(registro)) {
        if (guardadas.has(huella)) continue;
        // Solo se olvida si no quedó un recordatorio programado.
        const e = { ...registro[huella] };
        if (await cancelarRecordatorio(e)) delete registro[huella];
        else registro[huella] = e;
        cambio = true;
      }
    }
  }

  if (cambio) {
    await escribirRegistro(registro);
    avisarCambio();
  }
}

/** Corre una tarea en la fila y se traga cualquier error. Nunca rechaza. */
function enFilaSinErrores(tarea: () => Promise<void>): Promise<void> {
  return enFila(tarea).catch(() => undefined);
}

/**
 * Resuelve cuando terminó todo lo que estaba en la fila (incluido lo que se agregue
 * mientras tanto). Lo usan las pruebas para esperar el estado final sin tiempos fijos.
 */
export async function esperarNotificaciones(): Promise<void> {
  let actual: Promise<unknown>;
  do {
    actual = fila;
    await actual;
  } while (actual !== fila);
}

// ---------------------------------------------------------------------------------------
// API pública. Ninguna función rechaza ni registra nada. En la web no hacen nada.

/** Configura cómo se muestran las notificaciones con la app abierta. Se llama una vez. */
export function configurarNotificaciones(): void {
  if (esWeb()) return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Sin el manejador, la notificación igual llega con la app cerrada.
  }
}

/**
 * Se llama al guardar el token de una reserva nueva (pantalla de pago). Deja anotado que
 * su confirmación todavía no se avisó, para que la reconciliación la avise si se confirma
 * cuando la pantalla de pago ya no está abierta.
 */
export function alGuardarReserva(huella: string): Promise<void> {
  if (esWeb() || !FORMATO_HUELLA.test(huella)) return Promise.resolve();
  return enFilaSinErrores(async () => {
    const registro = await leerRegistro();
    if (registro[huella]) return;
    registro[huella] = { confirmacionAvisada: false };
    await escribirRegistro(registro);
    avisarCambio();
  });
}

/**
 * La pantalla de pago vio la reserva confirmada (ya con el navegador cerrado): pide el
 * permiso la primera vez, avisa la confirmación (si no se avisó antes) y programa el
 * recordatorio. El token no sale de acá: se pasa a `ReservaGuardada` (con huella) antes de
 * cualquier otra cosa.
 */
export function alConfirmarReserva(reserva: ReservaMovil): Promise<void> {
  if (esWeb()) return Promise.resolve();
  let r: ReservaGuardada;
  try {
    r = sinToken(reserva);
  } catch {
    return Promise.resolve();
  }
  return enFilaSinErrores(() => aplicar([r], { confirmadaAhora: r.huella }));
}

/**
 * Después de que el usuario canceló una reserva desde la app: cancela su recordatorio y la
 * marca final. Si el sistema no pudo cancelarlo, el id queda para reintentar.
 */
export function alCancelarReserva(huella: string): Promise<void> {
  if (esWeb() || !FORMATO_HUELLA.test(huella)) return Promise.resolve();
  return enFilaSinErrores(async () => {
    const registro = await leerRegistro();
    const e: EntradaNotificaciones = registro[huella]
      ? { ...registro[huella] }
      : { confirmacionAvisada: true };
    await cancelarRecordatorio(e);
    registro[huella] = entradaFinal(e);
    await escribirRegistro(registro);
    avisarCambio();
  });
}

/**
 * Reconciliación (la llama `useMisReservas` después de cada respuesta exitosa del
 * servidor, nunca con datos de la caché): avisa las confirmaciones pendientes (una vez),
 * programa los recordatorios que faltan de las confirmadas con la hora por delante y
 * cancela los de reservas canceladas o reembolsadas, cuya hora pasó o cuyo token ya no
 * está guardado.
 */
export function reconciliarRecordatorios(
  reservas: readonly ReservaGuardada[],
): Promise<void> {
  if (esWeb()) return Promise.resolve();
  return enFilaSinErrores(() => aplicar(reservas, { podar: true }));
}

export type EstadoRecordatorio =
  /** La reserva no está confirmada: el detalle no muestra nada. */
  | { tipo: 'noAplica' }
  | { tipo: 'web' }
  /** La hora del recordatorio (el día antes a las 18:00) ya pasó. */
  | { tipo: 'paso' }
  | { tipo: 'sinPermiso' }
  | { tipo: 'programado'; fecha: Date }
  /** Confirmada y con la hora por delante, pero todavía no quedó programado. */
  | { tipo: 'pendiente'; fecha: Date };

/** Estado real del recordatorio de una reserva, para el detalle. Nunca rechaza. */
export async function estadoRecordatorio(
  reserva: Pick<ReservaGuardada, 'huella' | 'estado' | 'inicia_en'>,
  ahora: Date = new Date(),
): Promise<EstadoRecordatorio> {
  if (reserva.estado !== 'confirmada') return { tipo: 'noAplica' };
  if (esWeb()) return { tipo: 'web' };
  const hora = horaRecordatorio(reserva.inicia_en, ahora);
  if (!hora) return { tipo: 'paso' };
  let entrada: EntradaNotificaciones | undefined;
  try {
    entrada = (await leerRegistro())[reserva.huella];
  } catch {
    entrada = undefined;
  }
  let permiso: Permiso;
  try {
    permiso = interpretarPermiso(await Notifications.getPermissionsAsync());
  } catch {
    permiso = 'desconocido';
  }
  if (permiso === 'no') return { tipo: 'sinPermiso' };
  if (permiso === 'si' && entrada?.recordatorioId) {
    const fecha = entrada.recordatorioEn
      ? new Date(entrada.recordatorioEn)
      : hora;
    return { tipo: 'programado', fecha };
  }
  return { tipo: 'pendiente', fecha: hora };
}

/** Texto del estado del recordatorio (null si no se muestra nada). */
export function textoRecordatorio(estado: EstadoRecordatorio): string | null {
  switch (estado.tipo) {
    case 'noAplica':
      return null;
    case 'web':
      return t('MisReservas.recordatorioWeb');
    case 'sinPermiso':
      return t('MisReservas.recordatorioSinPermiso');
    case 'programado':
      return t('MisReservas.recordatorioProgramado', {
        fecha: fechaYHora(estado.fecha),
      });
    // La hora ya pasó o todavía no quedó programado: no se promete nada (texto pedido
    // por Frander).
    case 'paso':
    case 'pendiente':
      return t('MisReservas.sinRecordatorioProgramado');
  }
}

/**
 * Solo para depurar (botón de Ajustes con `__DEV__`): programa un recordatorio de prueba a
 * 1 minuto con el mismo formato que el real. No toca `pr.notificaciones`.
 * Devuelve 'programado', 'sinPermiso' o 'error'.
 */
export async function programarRecordatorioDePrueba(): Promise<
  'programado' | 'sinPermiso' | 'error' | 'web'
> {
  if (esWeb()) return 'web';
  try {
    if ((await consultarPermiso(true)) !== 'si') return 'sinPermiso';
    await prepararCanal();
    await Notifications.scheduleNotificationAsync({
      identifier: 'recordatorio-prueba',
      content: contenidoRecordatorio({
        tour: {
          slug: 'prueba',
          nombre_es: 'Canopy en el Rincón',
          nombre_en: 'Rincón Canopy',
          punto_encuentro: 'Entrada principal del parque',
          punto_encuentro_en: 'Main park entrance',
          imagen_url: null,
        },
        inicia_en: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      }),
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 60,
        ...(Platform.OS === 'android' ? { channelId: CANAL_ANDROID } : {}),
      },
    });
    return 'programado';
  } catch {
    return 'error';
  }
}
