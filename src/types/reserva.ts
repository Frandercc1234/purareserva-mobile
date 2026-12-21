// Copiado de purareserva/src/lib/reservas.ts (commit 82b6c5c)
export type ReservaMovil = {
  token: string;
  estado:
    'pendiente_pago' | 'confirmada' | 'cancelada' | 'reembolsada' | 'expirada';
  nombre: string;
  personas: number;
  idioma: 'es' | 'en';
  total_cents: number;
  deposito_cents: number;
  expira_en: string;
  inicia_en: string;
  tour: {
    slug: string;
    nombre_es: string;
    nombre_en: string;
    punto_encuentro: string;
    punto_encuentro_en: string;
    imagen_url: string | null;
  };
  negocio: {
    slug: string;
    nombre: string;
    whatsapp: string | null;
    email_contacto: string;
    horas_cancelacion: number;
  };
  puede_cancelar: boolean; // confirmada y la salida no empezó
  reembolso_si_cancela: boolean;
};
