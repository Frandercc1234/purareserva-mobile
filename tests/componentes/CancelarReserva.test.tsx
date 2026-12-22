// CancelarReserva con fetch simulado: nunca sale a la red ni cancela reservas reales.
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Alert, type AlertButton } from 'react-native';
import { CancelarReserva } from '@/components/reserva/CancelarReserva';
import { huellaToken } from '@/lib/almacen';
import { cambiarIdioma } from '@/lib/i18n';
import { sinToken } from '@/lib/misReservas';
import * as notificaciones from '@/lib/notificaciones';
import { reservaMovil, responder, SITIO, TOKEN } from './pago';

const URL_CANCELAR = `${SITIO}/api/movil/reservas/cancelar`;

let respuesta: () => Promise<unknown>;
const fetchMock = jest.fn(async (url: string) => {
  if (url !== URL_CANCELAR) throw new Error(`Ruta no simulada: ${url}`);
  return respuesta();
});

let botonesDialogo: AlertButton[] = [];
let mensajeDialogo = '';
const onActualizar = jest.fn(async (): Promise<unknown> => undefined);

beforeEach(async () => {
  jest.clearAllMocks();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  process.env.EXPO_PUBLIC_SITIO_URL = SITIO;
  respuesta = async () =>
    responder(200, { estado: 'reembolsada', reembolso: true });
  jest.spyOn(Alert, 'alert').mockImplementation((_titulo, mensaje, botones) => {
    mensajeDialogo = mensaje ?? '';
    botonesDialogo = botones ?? [];
  });
  jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation(() => undefined);
  await cambiarIdioma('es');
});

async function mostrar(
  opciones: { reembolso?: boolean; conectado?: boolean } = {},
) {
  const base = sinToken(reservaMovil('confirmada'));
  await render(
    <CancelarReserva
      token={TOKEN}
      reserva={{
        ...base,
        reembolso_si_cancela: opciones.reembolso ?? true,
      }}
      conectado={opciones.conectado ?? true}
      idioma="es"
      onActualizar={onActualizar}
    />,
  );
}

async function abrirDialogo() {
  await fireEvent.press(
    screen.getByRole('button', { name: 'Cancelar reserva' }),
  );
}

async function confirmar(veces = 1) {
  const si = botonesDialogo.find((b) => b.text === 'Sí, cancelar');
  await act(async () => {
    for (let i = 0; i < veces; i++) si?.onPress?.();
  });
}

describe('CancelarReserva', () => {
  it('el diálogo dice que hay reembolso cuando reembolso_si_cancela', async () => {
    await mostrar({ reembolso: true });
    await abrirDialogo();
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(mensajeDialogo).toBe(
      'Cancelás dentro del plazo: te reembolsamos el depósito de US$39 automáticamente.',
    );
    expect(botonesDialogo.map((b) => b.text)).toEqual([
      'No, volver',
      'Sí, cancelar',
    ]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('el diálogo dice que no hay reembolso fuera de plazo', async () => {
    await mostrar({ reembolso: false });
    await abrirDialogo();
    expect(mensajeDialogo).toBe(
      'El plazo para cancelar con reembolso era hasta 24 horas antes de la salida. Si cancelás ahora, el depósito de US$39 no se reembolsa.',
    );
  });

  it('"No, volver" no llama a la API', async () => {
    await mostrar();
    await abrirDialogo();
    const no = botonesDialogo.find((b) => b.text === 'No, volver');
    await act(async () => no?.onPress?.());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('confirmar dos veces llama a la API una sola vez y avisa el reembolso', async () => {
    const espia = jest.spyOn(notificaciones, 'alCancelarReserva');
    await mostrar();
    await abrirDialogo();
    await confirmar(2);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(JSON.parse(init.body as string)).toEqual({ token: TOKEN });
    expect(
      await screen.findByText(
        'Reserva cancelada. Te reembolsamos el depósito; lo vas a ver en tu tarjeta en unos días.',
      ),
    ).toBeOnTheScreen();
    expect(espia).toHaveBeenCalledWith(huellaToken(TOKEN));
    expect(onActualizar).toHaveBeenCalledTimes(1);
    // Ya cancelada: no se ofrece de nuevo.
    expect(
      screen.queryByRole('button', { name: 'Cancelar reserva' }),
    ).toBeNull();
  });

  it('cancelada sin reembolso muestra su texto', async () => {
    respuesta = async () =>
      responder(200, { estado: 'cancelada', reembolso: false });
    await mostrar({ reembolso: false });
    await abrirDialogo();
    await confirmar();
    expect(
      await screen.findByText(
        'Reserva cancelada. El depósito no se reembolsa por estar fuera de plazo.',
      ),
    ).toBeOnTheScreen();
  });

  it('sin conexión el botón está deshabilitado, dice por qué y no abre el diálogo', async () => {
    await mostrar({ conectado: false });
    const boton = screen.getByRole('button', { name: 'Cancelar reserva' });
    expect(boton).toBeDisabled();
    expect(
      screen.getByText(
        'Sin conexión: conectate a internet para cancelar la reserva.',
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(boton);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it.each([
    ['NO_CANCELABLE', 409, 'Esta reserva ya no se puede cancelar.', true],
    ['RESERVA_NO_EXISTE', 404, 'No encontramos la reserva.', true],
    [
      'STRIPE_ERROR',
      502,
      'No pudimos procesar el reembolso. Tu reserva sigue activa; intentá de nuevo en unos minutos.',
      false,
    ],
  ])('%s muestra su texto', async (codigo, status, texto, refresca) => {
    respuesta = async () => responder(status, { error: codigo });
    await mostrar();
    await abrirDialogo();
    await confirmar();
    expect(await screen.findByText(texto)).toBeOnTheScreen();
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(
      texto,
    );
    expect(onActualizar).toHaveBeenCalledTimes(refresca ? 1 : 0);
    // Solo tras STRIPE_ERROR se puede volver a intentar.
    const boton = screen.queryByRole('button', { name: 'Cancelar reserva' });
    if (refresca) expect(boton).toBeNull();
    else expect(boton).toBeEnabled();
  });

  it('tras un fallo de red no reintenta solo: pide consultar el estado', async () => {
    respuesta = async () => {
      throw new TypeError('Network request failed');
    };
    let terminarRefresco: () => void = () => undefined;
    onActualizar.mockImplementation(
      () => new Promise<void>((ok) => (terminarRefresco = ok)),
    );
    await mostrar();
    await abrirDialogo();
    await confirmar();

    expect(
      await screen.findByText(
        'No pudimos confirmar si se canceló la reserva. Consultá el estado antes de volver a intentar.',
      ),
    ).toBeOnTheScreen();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByRole('button', { name: 'Cancelar reserva' }),
    ).toBeNull();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Consultar el estado' }),
    );
    expect(onActualizar).toHaveBeenCalledTimes(1);
    // Solo "Consultar el estado" pide que la recarga rechace si falla.
    expect(onActualizar).toHaveBeenCalledWith({ throwOnError: true });
    // Mientras no termina la consulta, el botón de cancelar no reaparece (datos viejos).
    expect(
      screen.queryByRole('button', { name: 'Cancelar reserva' }),
    ).toBeNull();
    await act(async () => terminarRefresco());
    expect(fetchMock).toHaveBeenCalledTimes(1); // consultar no vuelve a cancelar
    expect(
      screen.getByRole('button', { name: 'Cancelar reserva' }),
    ).toBeOnTheScreen();
  });

  it('un código sin texto propio muestra el error genérico y deja reintentar', async () => {
    respuesta = async () => responder(400, { error: 'VALIDACION' });
    await mostrar();
    await abrirDialogo();
    await confirmar();
    expect(
      await screen.findByText('Algo salió mal. Intentá de nuevo.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/ReservaPagina\./)).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Cancelar reserva' }),
    ).toBeEnabled();
  });

  it('si la reserva no se puede cancelar no muestra el botón', async () => {
    await render(
      <CancelarReserva
        token={TOKEN}
        reserva={sinToken(reservaMovil('pendiente_pago'))}
        conectado
        idioma="es"
        onActualizar={onActualizar}
      />,
    );
    expect(
      screen.queryByRole('button', { name: 'Cancelar reserva' }),
    ).toBeNull();
  });
});
