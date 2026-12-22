/**
 * La foto de la tienda viaja de su tarjeta en Explorar a la cabecera y regresa.
 * @format
 */

import React, { useState } from 'react';
import { Platform, Text, View } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import FotoViajera from '../src/components/FotoViajera';
import {
  avisarPortada,
  avisarTiendaAparece,
  CapaVueloPortada,
  EscenaTienda,
  olvidarPortada,
  regresarPortada,
  useFotoFuera,
  usePortadaEnVuelo,
  volarPortada,
} from '../src/components/VueloPortada';

const tarjeta = { x: 20, y: 500, ancho: 360, alto: 180 };
const cerrar = jest.fn();
let raiz: ReactTestRenderer.ReactTestRenderer;

let abrirTienda = (_abierta: boolean) => {};
/** La tienda se monta al abrirla, como en la navegación. */
function Tienda() {
  const [abierta, setAbierta] = useState(false);
  abrirTienda = setAbierta;
  return abierta ? <EscenaTienda id={3}><View /></EscenaTienda> : null;
}
const abrir = jest.fn((_conVuelo: boolean) => abrirTienda(true));

/** Lo que ven la tarjeta y la cabecera de la tienda 3. */
function Testigo() {
  const fuera = useFotoFuera(3);
  const enVuelo = usePortadaEnVuelo(3);
  return <Text>{`${fuera ? 'fuera' : 'en tarjeta'}, ${enVuelo ? 'en vuelo' : 'quieta'}`}</Text>;
}

const estado = () => raiz.root.findByType(Text).props.children;
/** La foto por encima de las dos pantallas y la que va por detrás de los detalles. */
const enCapa = () => raiz.root.findByType(CapaVueloPortada).findAllByType(FotoViajera);
const enTienda = () => raiz.root.findByType(EscenaTienda).findByType(FotoViajera).props;
const pasar = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });

function tocar({ aspecto = 1.5 as number | null, medir = (listo: (r: typeof tarjeta) => void) => listo(tarjeta) } = {}) {
  act(() => volarPortada({ id: 3, uri: 'http://x/foto.webp', foto: { medir, aspecto, opacidad: 1 }, altoBarra: 80, abrir }));
}

/** La tienda ya abierta, con su foto en la cabecera. */
function llegar() {
  tocar();
  act(() => enCapa()[0].props.onLista());
  act(() => enTienda().onLista());
  act(() => avisarTiendaAparece(3));
  act(() => avisarPortada(3));
  pasar(600);
  pasar(300);
}

beforeEach(() => {
  jest.useFakeTimers();
  abrir.mockClear();
  cerrar.mockClear();
  act(() => {
    raiz = ReactTestRenderer.create(<><Tienda /><CapaVueloPortada /><Testigo /></>);
  });
  // En Jest no hay pantalla que medir.
  const capa = raiz.root.findByType(CapaVueloPortada).findAllByType(View)[0];
  const nodo = capa.instance ?? capa.findAll(n => !!n.instance?.measureInWindow)[0].instance;
  nodo.measureInWindow = (listo: (...r: number[]) => void) => listo(0, 0, 400, 800);
  act(() => capa.props.onLayout());
});

afterEach(() => {
  act(() => raiz.unmount());
  jest.useRealTimers();
});

test('la tienda abre con la foto lista, que sube por detrás de los detalles y baja al volver', () => {
  tocar();
  expect(abrir).not.toHaveBeenCalled();
  expect(estado()).toBe('en tarjeta, quieta');

  act(() => enCapa()[0].props.onLista());
  expect(abrir).toHaveBeenCalledWith(true);
  expect(enTienda().ruta.destino).toEqual({ x: 0, y: 0, ancho: 400, alto: 290 });
  expect(enTienda().visible).toBe(true);
  expect(estado()).toBe('fuera, en vuelo');

  act(() => enTienda().onLista());
  act(() => avisarTiendaAparece(3));
  act(() => avisarPortada(3));
  // La cabecera muestra la suya y la de atrás se guarda para el regreso.
  pasar(600);
  expect(estado()).toBe('fuera, quieta');
  pasar(300);
  expect(enTienda().visible).toBe(false);

  act(() => { expect(regresarPortada(3, 40, cerrar)).toBe(true); });
  expect(enTienda().ruta.tapado).toBe(40);
  pasar(50);
  expect(enTienda().visible).toBe(true);
  expect(cerrar).not.toHaveBeenCalled();
  // La capa la recibe y ahí se cierra la tienda.
  pasar(150);
  expect(enTienda().visible).toBe(false);
  pasar(50);
  expect(cerrar).toHaveBeenCalledTimes(1);
  act(() => { abrirTienda(false); olvidarPortada(3); });
  expect(estado()).toBe('fuera, en vuelo');
  pasar(500);
  expect(estado()).toBe('en tarjeta, quieta');
  pasar(300);
  expect(enCapa()).toHaveLength(0);
});

test('si la lista se movió con la tienda abierta, la foto regresa adonde quedó su tarjeta', () => {
  let ahora = tarjeta;
  act(() => volarPortada({
    id: 3, uri: 'http://x/foto.webp', altoBarra: 80, tapaLista: 120, radio: 14, remedir: true, abrir,
    foto: { medir: listo => listo(ahora), aspecto: 1.5, opacidad: 1 },
  }));
  act(() => enCapa()[0].props.onLista());
  expect(enTienda().ruta).toEqual(expect.objectContaining({ origen: tarjeta, tapadoOrigen: 0, radios: { origen: [14, 14], destino: [0, 0] } }));
  act(() => enTienda().onLista());
  act(() => avisarTiendaAparece(3));
  act(() => avisarPortada(3));
  pasar(600);
  pasar(300);

  // Quedó en parte debajo de la cabecera de la lista.
  ahora = { ...tarjeta, y: 100 };
  act(() => { expect(regresarPortada(3, 0, cerrar)).toBe(true); });
  expect(enTienda().ruta).toEqual(expect.objectContaining({ origen: ahora, tapadoOrigen: 20, tapado: 0 }));
});

test('en Android la tienda se cierra cuando los detalles ya salieron de la pantalla', () => {
  const antes = Platform.OS;
  Platform.OS = 'android';
  try {
    llegar();
    act(() => { expect(regresarPortada(3, 0, cerrar)).toBe(true); });
    pasar(50);
    pasar(220);
    pasar(230);
    expect(cerrar).not.toHaveBeenCalled();
    pasar(200);
    expect(cerrar).toHaveBeenCalledTimes(1);
    act(() => { abrirTienda(false); olvidarPortada(3); });
    pasar(50);
    expect(estado()).toBe('en tarjeta, quieta');
    pasar(300);
    expect(enCapa()).toHaveLength(0);
  } finally {
    Platform.OS = antes;
  }
});

test('si la foto no ha cargado o no se puede medir, abre sin vuelo', () => {
  tocar({ aspecto: null });
  expect(abrir).toHaveBeenLastCalledWith(false);

  tocar({ medir: () => {} });
  expect(abrir).toHaveBeenCalledTimes(1);
  pasar(500);
  expect(abrir).toHaveBeenCalledTimes(2);
  expect(abrir).toHaveBeenLastCalledWith(false);
  expect(estado()).toBe('en tarjeta, quieta');
});

test('sin foto vuela el recuadro con su ícono', () => {
  const foto = { medir: (listo: (r: typeof tarjeta) => void) => listo(tarjeta), aspecto: null, opacidad: 1 };
  act(() => volarPortada({ id: 3, icono: { nombre: 'casa', tarjeta: 40, ficha: 48 }, foto, altoBarra: 80, alto: 250, abrir }));
  pasar(20);
  expect(abrir).toHaveBeenCalledWith(true);
  expect(enTienda().ruta.destino.alto).toBe(330);
  act(() => avisarTiendaAparece(3));
  act(() => avisarPortada(3));
  pasar(600);
  expect(estado()).toBe('fuera, quieta');
});

test('si la foto no ha cargado vuela el ícono, y al volver ya regresa la foto', () => {
  const foto = { medir: (listo: (r: typeof tarjeta) => void) => listo(tarjeta), aspecto: null, opacidad: 1 };
  act(() => volarPortada({ id: 3, uri: 'http://x/foto.webp', icono: { nombre: 'tienda', tarjeta: 38, ficha: 48 }, foto, altoBarra: 80, abrir }));
  pasar(20);
  expect(abrir).toHaveBeenCalledWith(true);
  expect(enTienda().uri).toBeUndefined();
  act(() => avisarTiendaAparece(3));
  act(() => avisarPortada(3, 1.5));
  pasar(600);
  pasar(300);
  expect(enTienda()).toEqual(expect.objectContaining({ uri: 'http://x/foto.webp', aspecto: 1.5 }));
  expect(estado()).toBe('fuera, quieta');
});

test('si la foto tarda en pintarse, igual sale volando', () => {
  tocar();
  pasar(500);
  expect(abrir).toHaveBeenCalledTimes(1);
  expect(abrir).toHaveBeenCalledWith(true);
});

test('con la foto de la tienda ya fuera de la vista, no regresa volando', () => {
  llegar();
  act(() => { expect(regresarPortada(3, 600, cerrar)).toBe(false); });
  expect(estado()).toBe('en tarjeta, quieta');
  expect(enCapa()).toHaveLength(0);
});

test('si la tienda se cierra de otra forma, la tarjeta recupera su foto', () => {
  llegar();
  act(() => olvidarPortada(3));
  expect(estado()).toBe('en tarjeta, quieta');
});
