/** Primera letra en mayúscula ("martes, 22 de diciembre" -> "Martes, 22 de diciembre"). */
export function capitalizar(texto: string): string {
  return texto.charAt(0).toLocaleUpperCase() + texto.slice(1);
}

/** Enlace de WhatsApp (wa.me) a partir del número guardado, solo con dígitos. */
export function enlaceWhatsApp(numero: string): string {
  return `https://wa.me/${numero.replace(/\D/g, '')}`;
}
