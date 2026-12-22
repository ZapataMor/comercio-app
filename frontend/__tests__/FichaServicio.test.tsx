/**
 * El servicio se abre como el modal de los productos: su primera foto viaja
 * desde la tarjeta y regresa, salvo que se esté viendo otra.
 * @format
 */
import React from 'react';
import { ScrollView, Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Servicio } from '../src/api';
import FichaServicio from '../src/components/FichaServicio';
import FotoViajera from '../src/components/FotoViajera';

jest.mock('../src/Toast', () => ({ useToast: () => ({ exito: jest.fn(), error: jest.fn(), info: jest.fn() }) }));

const servicio: Servicio = {
  id: 8, nombre: 'Corte clásico', descripcion: 'Con tijera y máquina.', precio: 15000, duracion_minutos: 30,
  galeria: ['/storage/a.jpg', '/storage/b.jpg'],
};
const onCerrar = jest.fn();
const onCita = jest.fn();
const onFotoFuera = jest.fn();
let raiz: ReactTestRenderer.ReactTestRenderer;

const montar = (extra: Partial<Servicio> = {}, telefono: string | null = '3001234567') => act(() => {
  const foto = { medir: (listo: (r: any) => void) => listo({ x: 20, y: 500, ancho: 160, alto: 160 }), aspecto: 1.5, opacidad: 1 };
  raiz = ReactTestRenderer.create(
    <FichaServicio servicio={{ ...servicio, ...extra }} telefono={telefono} foto={foto} onFotoFuera={onFotoFuera} onCerrar={onCerrar} onSolicitarCita={onCita} />,
  );
});
const textos = () => raiz.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));
const boton = (etiqueta: string) => raiz.root.findAll(n => n.props.accessibilityLabel === etiqueta && n.props.onPress)[0];
const esperar = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });

/** Mide, despega y llega: la foto queda puesta en la ficha. */
function llegar() {
  // En Jest no hay pantalla: la capa se deja medir a mano.
  const capa = raiz.root.findAll(n => n.props.accessibilityViewIsModal && !!n.props.onLayout)[0];
  const nodo = capa.instance ?? capa.findAll(n => !!n.instance?.measureInWindow)[0]?.instance;
  nodo.measureInWindow = (listo: (...r: number[]) => void) => listo(0, 0, 400, 800);
  act(() => capa.props.onLayout());
  esperar(300);
  esperar(2000);
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => {
  act(() => raiz.unmount());
  jest.useRealTimers();
});

test('la foto despega de su tarjeta y al cerrar regresa a ella', () => {
  montar();
  llegar();
  expect(onFotoFuera).toHaveBeenLastCalledWith(true);
  expect(raiz.root.findByType(FotoViajera).props.visible).toBe(false);
  expect(textos()).toEqual(expect.arrayContaining(['Corte clásico', '$15.000', '30 min', 'Con tijera y máquina.', '1/2', 'Solicitar cita', 'WhatsApp']));

  act(() => boton('Cerrar detalle del servicio').props.onPress());
  expect(raiz.root.findByType(FotoViajera).props.visible).toBe(true);
  esperar(400);
  expect(onCerrar).toHaveBeenCalledTimes(1);
});

test('viendo otra foto se cierra sin vuelo', () => {
  montar();
  llegar();
  const galeria = raiz.root.findAllByType(ScrollView).find(v => v.props.horizontal)!;
  act(() => galeria.props.onScroll({ nativeEvent: { contentOffset: { x: 5000 } } }));
  expect(textos()).toContain('2/2');
  act(() => boton('Cerrar detalle del servicio').props.onPress());
  expect(raiz.root.findAllByType(FotoViajera).some(f => f.props.visible)).toBe(false);
  expect(onFotoFuera).toHaveBeenLastCalledWith(false);
  esperar(400);
  expect(onCerrar).toHaveBeenCalledTimes(1);
});

test('sin fotos ni citas vuela su ícono y queda solo el contacto', () => {
  montar({ galeria: null, permite_citas: false, precio: null });
  llegar();
  expect(raiz.root.findByType(FotoViajera).props.icono.nombre).toBe('tienda');
  expect(textos()).toEqual(expect.arrayContaining(['Consultar precio', 'Llamar']));
  expect(textos()).not.toContain('Solicitar cita');
});
