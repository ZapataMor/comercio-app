import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import MenuDesplegable, { CapaMenus, OpcionesUnaSola, OpcionMenu } from '../src/components/MenuDesplegable';
import FondoVidrio from '../src/components/FondoVidrio';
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
  // Botón original y copia nítida y el panel; los dos renglones, con el vidrio ligero.
  expect(vidrios()).toHaveLength(vidrio ? 3 : 0);
  const ligeros = raiz.root.findAllByType(FondoVidrio).filter(n => n.props.ligero);
  expect(ligeros).toHaveLength(vidrio ? 2 : 0);
  await act(async () => raiz.unmount());
});

/** Espera hasta que se cumpla `listo` (las animaciones corren con tiempo real). */
async function hasta(listo: () => boolean, maximo = 4000) {
  const inicio = Date.now();
  while (!listo() && Date.now() - inicio < maximo) {
    await act(async () => {
      await new Promise<void>(r => setTimeout(() => r(), 50));
    });
  }
}

test('una sola opción: la píldora va hasta la tocada y luego se recoge el menú y se aplica', async () => {
  const onElegir = jest.fn();
  const recoger = jest.fn((accion: () => void) => accion());
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(
      <OpcionesUnaSola
        opciones={[{ valor: null, titulo: 'Todas' }, { valor: 4, titulo: 'Bebidas' }, { valor: 9, titulo: 'Carnes' }]}
        elegida={null}
        onElegir={onElegir}
        elegir={recoger}
      />,
    );
  });
  const opcion = (titulo: string) => raiz.root.findAll(n => n.props.accessibilityLabel === titulo && !!n.props.onPress)[0];
  expect(opcion('Todas').props.accessibilityState).toEqual({ selected: true });

  await act(async () => opcion('Carnes').props.onPress());
  // Marcada de una vez, pero el menú no se recoge hasta que la píldora llega.
  expect(opcion('Carnes').props.accessibilityState).toEqual({ selected: true });
  expect(recoger).not.toHaveBeenCalled();
  // Mientras se mueve, otro toque no cuenta.
  await act(async () => opcion('Bebidas').props.onPress());
  await hasta(() => onElegir.mock.calls.length > 0);
  expect(recoger).toHaveBeenCalledTimes(1);
  expect(onElegir).toHaveBeenCalledWith(9);

  // Tocar la que ya está marcada solo recoge el menú.
  await act(async () => opcion('Carnes').props.onPress());
  expect(recoger).toHaveBeenCalledTimes(2);
  expect(onElegir).toHaveBeenCalledTimes(1);
  await act(async () => raiz.unmount());
});
