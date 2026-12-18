import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import MenuDesplegable, { CapaMenus, OpcionMenu } from '../src/components/MenuDesplegable';
import VidrioLiquido from '../src/components/VidrioLiquido';
import { PressableScale } from '../src/components/anim';

test.each([true, false])('botón, panel y opciones con vidrio=%s', async vidrio => {
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(
      <CapaMenus>
        <MenuDesplegable
          vidrio={vidrio}
          icono="usuario"
          etiqueta="Mi perfil"
          renglones={() => [
            <OpcionMenu icono="refrescar" titulo="Cancelaciones y devoluciones" onPress={jest.fn()} />,
            <OpcionMenu icono="salir" titulo="Cerrar sesión" variante="peligro" onPress={jest.fn()} />,
          ]}
        />
      </CapaMenus>,
    );
  });
  const vidrios = () => raiz.root.findAllByType(VidrioLiquido);
  expect(vidrios()).toHaveLength(vidrio ? 1 : 0);
  const disparador = raiz.root.findByType(PressableScale);
  if (vidrio) {
    expect(disparador.props.pointerEvents).toBe('box-only');
    expect(StyleSheet.flatten(disparador.props.style)).toMatchObject({ width: 48, height: 48 });
  }
  const boton = raiz.root.findByType(MenuDesplegable).findByType(View).instance;
  boton.measureInWindow = (cb: (...n: number[]) => void) => cb(320, 20, 34, 34);
  await act(async () => { disparador.props.onPress(); });
  expect(raiz.root.findAllByType(OpcionMenu)).toHaveLength(2);
  const titulo = raiz.root.findAllByType(Text).find(n => n.props.children === 'Cancelaciones y devoluciones');
  expect(titulo).toBeDefined();
  expect(titulo!.props.numberOfLines).toBe(vidrio ? undefined : 1);
  if (vidrio) {
    const copia = raiz.root.findAllByType(PressableScale).find(n => n.props.accessibilityState?.expanded);
    expect(copia?.props.pointerEvents).toBe('box-only');
  }
  // Botón original y copia nítida, panel y dos renglones.
  expect(vidrios()).toHaveLength(vidrio ? 5 : 0);
  await act(async () => raiz.unmount());
});
