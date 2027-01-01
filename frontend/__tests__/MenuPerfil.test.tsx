/** El menú de Mi perfil: la ayuda, lo legal y las cuentas van en grupos que se abren ahí mismo. */
import React from 'react';
import { Linking, Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { useOpcionesPerfil } from '../src/components/HeaderPerfil';

const mockAuth: any = {
  agregarCuenta: jest.fn(), cambiarCuenta: jest.fn(), salir: jest.fn(), salirDeTodas: jest.fn(),
};
jest.mock('../src/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../src/NegocioContext', () => ({ useNegocio: () => ({ negocios: [] }) }));
jest.mock('../src/RootNavigation', () => ({ navigationRef: { isReady: () => false, navigate: jest.fn() } }));
jest.mock('../src/Toast', () => ({ useToast: () => ({ info: jest.fn() }) }));
jest.mock('../src/components/Confirmacion', () => ({ useConfirmar: () => jest.fn() }));
jest.mock('../src/components/HeaderConfiabilidad', () => () => null);
jest.mock('../src/components/HeaderTurno', () => () => null);
jest.mock('../src/components/ReembolsosPerfil', () => () => null);
jest.mock('../src/useSoporte', () => ({ useSoporte: () => ({ disponible: true, abrir: jest.fn() }) }));

const ana = { user: { id: 1, name: 'Ana', roles: ['usuario'], telefono: '300' }, token: 'a' };
const luis = { user: { id: 2, name: 'Luis', roles: ['usuario'], telefono: '301' }, token: 'b' };

function Menu() {
  return <>{useOpcionesPerfil()(accion => accion()).map((r, i) => <React.Fragment key={i}>{r}</React.Fragment>)}</>;
}
let r: ReactTestRenderer.ReactTestRenderer;
async function abrir(cuentas: any[]) {
  mockAuth.auth = cuentas[0];
  mockAuth.cuentas = cuentas;
  await act(async () => { r = ReactTestRenderer.create(<Menu />); });
}
const textos = () => r.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));
const tocar = (txt: string) =>
  act(async () => r.root.findAll(n => typeof n.props.onPress === 'function' && n.findAllByType(Text).some(t => t.props.children === txt)).pop()!.props.onPress());
afterEach(async () => { await act(async () => r.unmount()); });

test('lo legal y la ayuda salen al abrir su grupo', async () => {
  await abrir([ana]);
  expect(textos()).not.toContain('Privacidad');
  await tocar('Ayuda y legal');
  expect(textos()).toEqual(expect.arrayContaining(['¿Cómo se usa?', 'Soporte', 'Términos y condiciones', 'Privacidad', 'Cancelaciones y devoluciones']));
  const url = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await tocar('Privacidad');
  expect(url).toHaveBeenCalledWith(expect.stringMatching(/\/privacidad$/));
});

test('con una sola cuenta no hay grupo de cuentas', async () => {
  await abrir([ana]);
  expect(textos()).toContain('Agregar cuenta');
  expect(textos()).not.toContain('Cambiar de cuenta');
});

test('con varias, se cambia desde su grupo', async () => {
  await abrir([ana, luis]);
  expect(textos()).not.toContain('Luis');
  await tocar('Cambiar de cuenta');
  expect(textos()).toEqual(expect.arrayContaining(['Agregar cuenta', 'Cerrar todas las sesiones']));
  await tocar('Luis');
  expect(mockAuth.cambiarCuenta).toHaveBeenCalledWith(2);
});
