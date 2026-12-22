// expo-notifications simulado para Jest (paso 11). Guarda en memoria lo programado, como
// el sistema: programar con el mismo identificador reemplaza. Nunca toca nada nativo.
// `jest.setup.ts` lo usa en todas las pruebas; `__simulado` permite revisarlo y cambiarlo.
type Solicitud = {
  identifier?: string;
  content: { title?: string; body?: string; data?: unknown };
  trigger: unknown;
};

type Permiso = {
  status: 'granted' | 'denied' | 'undetermined';
  granted: boolean;
  canAskAgain: boolean;
  expires: 'never';
  ios?: { status: number };
};

const permisoDe = (status: Permiso['status']): Permiso => ({
  status,
  granted: status === 'granted',
  canAskAgain: status === 'undetermined',
  expires: 'never',
});

const estado = {
  programadas: new Map<string, Solicitud>(),
  /** Todo lo que se mostró al instante (trigger null o solo canal). */
  inmediatas: [] as Solicitud[],
  permiso: permisoDe('granted'),
  /** Respuesta del usuario si se le pide el permiso. */
  respuesta: 'granted' as Permiso['status'],
  fallarProgramar: false,
  fallarCancelar: false,
  fallarPermiso: false,
  contador: 0,
};

export const __simulado = {
  estado,
  reiniciar() {
    estado.programadas.clear();
    estado.inmediatas = [];
    estado.permiso = permisoDe('granted');
    estado.respuesta = 'granted';
    estado.fallarProgramar = false;
    estado.fallarCancelar = false;
    estado.fallarPermiso = false;
    estado.contador = 0;
  },
  fijarPermiso(status: Permiso['status'], respuesta = status) {
    estado.permiso = permisoDe(status);
    estado.respuesta = respuesta;
  },
};

export const SchedulableTriggerInputTypes = {
  CALENDAR: 'calendar',
  DAILY: 'daily',
  WEEKLY: 'weekly',
  MONTHLY: 'monthly',
  YEARLY: 'yearly',
  DATE: 'date',
  TIME_INTERVAL: 'timeInterval',
} as const;
export const AndroidImportance = { DEFAULT: 5, HIGH: 6 } as const;
export const IosAuthorizationStatus = {
  NOT_DETERMINED: 0,
  DENIED: 1,
  AUTHORIZED: 2,
  PROVISIONAL: 3,
  EPHEMERAL: 4,
} as const;

export const getPermissionsAsync = jest.fn(async () => {
  if (estado.fallarPermiso) throw new Error('No se pudo leer el permiso');
  return { ...estado.permiso };
});
export const requestPermissionsAsync = jest.fn(async () => {
  if (estado.permiso.status === 'undetermined') {
    estado.permiso = permisoDe(estado.respuesta);
  }
  return { ...estado.permiso };
});
export const scheduleNotificationAsync = jest.fn(
  async (solicitud: Solicitud) => {
    if (estado.fallarProgramar) throw new Error('No se pudo programar');
    const id = solicitud.identifier ?? `id-${++estado.contador}`;
    const t = solicitud.trigger as Record<string, unknown> | null;
    if (t === null || (t && !('type' in t))) estado.inmediatas.push(solicitud);
    else estado.programadas.set(id, solicitud);
    return id;
  },
);
export const cancelScheduledNotificationAsync = jest.fn(async (id: string) => {
  if (estado.fallarCancelar) throw new Error('No se pudo cancelar');
  estado.programadas.delete(id);
});
export const getAllScheduledNotificationsAsync = jest.fn(async () =>
  [...estado.programadas.entries()].map(([identifier, s]) => ({
    identifier,
    ...s,
  })),
);
export const setNotificationHandler = jest.fn();
export const setNotificationChannelAsync = jest.fn(async () => null);
