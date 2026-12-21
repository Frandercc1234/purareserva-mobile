import { urlImagen } from '@/lib/imagenes';

const SITIO = 'https://purareserva.vercel.app';

describe('urlImagen', () => {
  it('antepone el sitio a las rutas que empiezan con /', () => {
    expect(urlImagen('/tours/canopy.jpg', SITIO)).toBe(
      'https://purareserva.vercel.app/tours/canopy.jpg',
    );
  });

  it('no duplica la barra si el sitio termina en /', () => {
    expect(urlImagen('/tours/canopy.jpg', `${SITIO}/`)).toBe(
      'https://purareserva.vercel.app/tours/canopy.jpg',
    );
  });

  it('deja intacta una URL absoluta', () => {
    expect(urlImagen('https://cdn.ejemplo.com/a.jpg', SITIO)).toBe(
      'https://cdn.ejemplo.com/a.jpg',
    );
  });

  it('usa la imagen de respaldo del sitio si es null', () => {
    expect(urlImagen(null, SITIO)).toBe(`${SITIO}/placeholder-tour.jpg`);
  });
});
