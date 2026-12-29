import { AccessibilityInfo, Platform } from 'react-native';
import {
  anunciar,
  rolAlertaSiNoSeAnuncia,
  suscribirAnuncios,
  textoAnunciadoWeb,
} from '@/lib/anuncios';

describe('anunciar', () => {
  afterEach(() => {
    Platform.OS = 'ios';
    jest.restoreAllMocks();
  });

  it('en iOS usa la cola si se pide y en Android el anuncio simple', () => {
    const simple = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});
    const conCola = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockImplementation(() => {});

    Platform.OS = 'ios';
    anunciar('Hola', { enCola: true });
    expect(conCola).toHaveBeenCalledWith('Hola', { queue: true });
    expect(simple).not.toHaveBeenCalled();

    anunciar('Sin cola');
    expect(simple).toHaveBeenCalledWith('Sin cola');

    Platform.OS = 'android';
    anunciar('Android', { enCola: true });
    expect(simple).toHaveBeenCalledWith('Android');
    expect(conCola).toHaveBeenCalledTimes(1);
  });

  it('en la web no toca AccessibilityInfo (react-native-web lo deja vacío) y publica el texto', () => {
    const simple = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const conCola = jest.spyOn(
      AccessibilityInfo,
      'announceForAccessibilityWithOptions',
    );
    simple.mockClear();
    conCola.mockClear();
    const oyente = jest.fn();
    const quitar = suscribirAnuncios(oyente);

    Platform.OS = 'web';
    anunciar('Revisá: nombre', { enCola: true });

    expect(simple).not.toHaveBeenCalled();
    expect(conCola).not.toHaveBeenCalled();
    expect(textoAnunciadoWeb().trim()).toBe('Revisá: nombre');
    expect(oyente).toHaveBeenCalledTimes(1);
    quitar();
  });

  it('el mismo mensaje dos veces seguidas cambia el texto, para que el lector lo repita', () => {
    Platform.OS = 'web';
    anunciar('Reserva confirmada');
    const primero = textoAnunciadoWeb();
    anunciar('Reserva confirmada');
    const segundo = textoAnunciadoWeb();

    expect(segundo).not.toBe(primero);
    expect(segundo.trim()).toBe(primero.trim());
  });

  it('dejar de escuchar quita el oyente', () => {
    Platform.OS = 'web';
    const oyente = jest.fn();
    suscribirAnuncios(oyente)();
    anunciar('Nada');
    expect(oyente).not.toHaveBeenCalled();
  });
});

describe('anunciar en la web: vaciado', () => {
  afterEach(() => {
    Platform.OS = 'ios';
    jest.useRealTimers();
  });

  it('vacía la región pasados unos segundos y el último anuncio reinicia la cuenta', () => {
    jest.useFakeTimers();
    Platform.OS = 'web';
    anunciar('Uno');
    jest.advanceTimersByTime(4000);
    anunciar('Dos');
    jest.advanceTimersByTime(4000);
    expect(textoAnunciadoWeb().trim()).toBe('Dos');
    jest.advanceTimersByTime(3000);
    expect(textoAnunciadoWeb()).toBe('');
  });
});

describe('rolAlertaSiNoSeAnuncia', () => {
  afterEach(() => {
    Platform.OS = 'ios';
  });

  it('es "alert" en iOS y Android y se quita en la web (la región aria-live ya anuncia)', () => {
    Platform.OS = 'ios';
    expect(rolAlertaSiNoSeAnuncia()).toBe('alert');
    Platform.OS = 'android';
    expect(rolAlertaSiNoSeAnuncia()).toBe('alert');
    Platform.OS = 'web';
    expect(rolAlertaSiNoSeAnuncia()).toBeUndefined();
  });
});
