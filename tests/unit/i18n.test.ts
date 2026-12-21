import AsyncStorage from '@react-native-async-storage/async-storage';
import { cambiarIdioma, cargarIdioma, idiomaActual, t } from '@/lib/i18n';

describe('i18n', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    await cambiarIdioma('es');
  });

  it('traduce por clave en español e inglés', () => {
    expect(t('Reserva.errores.SIN_CUPO')).toBe(
      'Ya no quedan suficientes cupos en esta salida',
    );
    expect(t('Reserva.errores.SIN_CUPO', {}, 'en')).toContain('enough spots');
  });

  it('reemplaza parámetros', () => {
    expect(t('Reserva.personasAyuda', { max: 8 })).toBe('Máximo 8');
  });

  it('resuelve plurales como los textos de la web', () => {
    const base = { monto: 'US$20' };
    expect(t('ReservaPagina.sinReembolso', { ...base, horas: 0 })).toContain(
      'el momento de la salida',
    );
    expect(t('ReservaPagina.sinReembolso', { ...base, horas: 1 })).toContain(
      '1 hora antes',
    );
    expect(t('ReservaPagina.sinReembolso', { ...base, horas: 24 })).toContain(
      '24 horas antes',
    );
  });

  it('devuelve la clave si no existe', () => {
    expect(t('No.existe')).toBe('No.existe');
  });

  it('guarda y recupera el idioma elegido', async () => {
    await cambiarIdioma('en');
    expect(idiomaActual()).toBe('en');
    expect(await AsyncStorage.getItem('pr.idioma')).toBe('en');
    await cambiarIdioma('es');
    await AsyncStorage.setItem('pr.idioma', 'en');
    expect(await cargarIdioma()).toBe('en');
  });

  it('ignora un idioma guardado inválido', async () => {
    await AsyncStorage.setItem('pr.idioma', 'fr');
    expect(await cargarIdioma()).toBe('es');
  });
});
