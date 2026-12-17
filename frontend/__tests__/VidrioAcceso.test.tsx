import React from 'react';
import { LayoutChangeEvent, Text, View } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import CarruselFondo from '../src/components/login/CarruselFondo';
import EscenaAcceso from '../src/components/login/EscenaAcceso';
import PedirClaveModal from '../src/components/PedirClave';
import RecuperarClaveModal from '../src/components/RecuperarClaveModal';
import VidrioNativo, { coloresVidrio } from '../src/components/VidrioNativo';
import { paletas } from '../src/theme';

jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../src/components/VidrioNativo', () => ({
  ...jest.requireActual('../src/components/VidrioNativo'),
  __esModule: true,
  vidrioNativoDisponible: true,
  default: () => null,
}));

test('el formulario y sus diálogos refractan la misma foto sin incluir los campos', async () => {
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  const clave = <PedirClaveModal visible accion={jest.fn()} onCerrar={jest.fn()} />;
  const recuperar = <RecuperarClaveModal visible telefonoInicial="" onCerrar={jest.fn()} onListo={jest.fn()} />;
  const escena = (modal: React.ReactNode) => (
    <EscenaAcceso fuera={modal}>
      <Text>Entrar</Text>
    </EscenaAcceso>
  );
  await act(async () => {
    raiz = ReactTestRenderer.create(escena(clave));
  });
  const contenedor = raiz.root.findAllByType(View).find(v => v.props.onLayout)!;
  await act(async () => {
    contenedor.props.onLayout!({ nativeEvent: { layout: { width: 400, height: 800 } } } as LayoutChangeEvent);
  });
  const fondo = raiz.root.findByType(CarruselFondo).props.nativeID;
  expect(fondo).toBeTruthy();
  for (const modal of [clave, recuperar]) {
    await act(async () => {
      raiz.update(escena(modal));
    });
    const vidrios = raiz.root.findAllByType(VidrioNativo);
    expect(vidrios).toHaveLength(2);
    for (const vidrio of vidrios) {
      expect(vidrio.props.fuente).toBe(fondo);
      expect(vidrio.props.colores).toEqual(coloresVidrio(paletas.dia));
    }
  }
  await act(async () => {
    raiz.update(clave);
  });
  expect(raiz.root.findAllByType(VidrioNativo)).toHaveLength(0);
  act(() => raiz.unmount());
});
