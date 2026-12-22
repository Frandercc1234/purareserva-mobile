// FlatList sin temporizadores para pruebas de pantallas con listas (ver el comentario en
// tests/componentes/MisReservas.test.tsx). Renderiza todo de una vez dentro de un
// ScrollView y respeta las props que usan las pantallas: encabezado, vacío, separador,
// keyExtractor y RefreshControl (el ScrollView simulado lo renderiza).
import {
  isValidElement,
  type ComponentType,
  Fragment,
  type ReactNode,
} from 'react';
import { ScrollView, type ScrollViewProps } from 'react-native';

type Componente = ComponentType | ReactNode;

type Props<T> = ScrollViewProps & {
  data?: readonly T[] | null;
  renderItem: (info: { item: T; index: number }) => ReactNode;
  keyExtractor: (item: T, index: number) => string;
  ListHeaderComponent?: Componente;
  ListEmptyComponent?: Componente;
  ItemSeparatorComponent?: ComponentType;
};

function elemento(C: Componente | undefined): ReactNode {
  if (C == null || isValidElement(C)) return C ?? null;
  if (typeof C === 'function') {
    const Comp = C as ComponentType;
    return <Comp />;
  }
  return C as ReactNode;
}

function ListaSinTemporizadores<T>({
  data,
  renderItem,
  keyExtractor,
  ListHeaderComponent,
  ListEmptyComponent,
  ItemSeparatorComponent,
  ...resto
}: Props<T>) {
  const items = data ?? [];
  return (
    <ScrollView {...resto}>
      {elemento(ListHeaderComponent)}
      {items.length === 0
        ? elemento(ListEmptyComponent)
        : items.map((item, index) => (
            <Fragment key={keyExtractor(item, index)}>
              {index > 0 ? elemento(ItemSeparatorComponent) : null}
              {renderItem({ item, index })}
            </Fragment>
          ))}
    </ScrollView>
  );
}

export default ListaSinTemporizadores;
