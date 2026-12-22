// useConexion empieza con el estado real y no con "conectado".
import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { act, render } from '@testing-library/react-native';
import { useConexion } from '@/hooks/useConexion';

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

const mockNetInfo = NetInfo as unknown as {
  fetch: jest.Mock;
  addEventListener: jest.Mock;
};

function Sonda({ valores }: { valores: boolean[] }) {
  valores.push(useConexion());
  return null;
}

afterEach(() => onlineManager.setOnline(true));

describe('useConexion', () => {
  it('sin red, el primer render ya dice desconectado', async () => {
    onlineManager.setOnline(false);
    mockNetInfo.fetch.mockResolvedValueOnce({ isConnected: false });
    const valores: boolean[] = [];
    await render(<Sonda valores={valores} />);
    await act(async () => undefined);
    expect(valores[0]).toBe(false);
    expect(valores.every((v) => v === false)).toBe(true);
  });

  it('si NetInfo.fetch dice que no hay red, pasa a desconectado', async () => {
    mockNetInfo.fetch.mockResolvedValueOnce({ isConnected: false });
    const valores: boolean[] = [];
    await render(<Sonda valores={valores} />);
    await act(async () => undefined);
    expect(valores.at(-1)).toBe(false);
  });

  it('un evento de NetInfo gana sobre una respuesta de fetch más vieja', async () => {
    let responder: (v: unknown) => void = () => undefined;
    mockNetInfo.fetch.mockReturnValueOnce(
      new Promise((ok) => (responder = ok)),
    );
    let avisar: (e: { isConnected: boolean }) => void = () => undefined;
    mockNetInfo.addEventListener.mockImplementationOnce((cb) => {
      avisar = cb;
      return jest.fn();
    });
    const valores: boolean[] = [];
    await render(<Sonda valores={valores} />);
    await act(async () => avisar({ isConnected: false }));
    await act(async () => responder({ isConnected: true }));
    expect(valores.at(-1)).toBe(false);
  });
});
