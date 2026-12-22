import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { t } from '@/lib/i18n';

type Props = {
  rol: 'user' | 'assistant';
  texto: string;
  testID?: string;
};

/** Texto con **negrita**. No hay HTML ni enlaces: todo se arma con elementos de React. */
function conNegrita(texto: string): ReactNode[] {
  return texto.split(/(\*\*[^*]+\*\*)/g).map((parte, i) =>
    parte.startsWith('**') && parte.endsWith('**') && parte.length > 4 ? (
      <Text key={i} className="font-label">
        {parte.slice(2, -2)}
      </Text>
    ) : (
      parte
    ),
  );
}

/** Una línea del texto: los ítems de lista ("- x", "* x", "1. x") se muestran con su marca. */
function lineaVisible(linea: string): string {
  const item = /^\s*(?:([-*•])|(\d+)[.)])\s+(.*)$/.exec(linea);
  if (!item) return linea.trim();
  return `${item[1] ? '•' : `${item[2]}.`} ${item[3]}`;
}

/** Sin los asteriscos de la negrita, para el lector de pantalla. */
const sinNegrita = (texto: string) => texto.replace(/\*\*([^*]+)\*\*/g, '$1');

/**
 * Burbuja del chat. El asistente va a la izquierda sobre superficie; el usuario, a la
 * derecha con borde carbón (la brasa es solo del botón de acción principal). Es una sola
 * unidad para el lector de pantalla: "<quién>: <texto>".
 */
export function Mensaje({ rol, texto, testID }: Props) {
  const delUsuario = rol === 'user';
  const lineas = texto.split('\n').filter((l) => l.trim() !== '');
  const quien = delUsuario ? t('Asistente.vos') : t('Tabs.asistente');

  return (
    <View
      accessible
      accessibilityLabel={`${quien}: ${sinNegrita(lineas.map(lineaVisible).join('. '))}`}
      testID={testID}
      className={`max-w-[88%] gap-1 rounded-tarjeta border px-3 py-2 ${
        delUsuario
          ? 'self-end border-carbon bg-hueso'
          : 'self-start border-borde bg-superficie'
      }`}
    >
      {lineas.map((linea, i) => (
        <Text key={i} className="font-body text-chat text-carbon">
          {delUsuario ? linea : conNegrita(lineaVisible(linea))}
        </Text>
      ))}
    </View>
  );
}
