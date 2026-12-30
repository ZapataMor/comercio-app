/**
 * Pedido para recoger ya listo: dónde es y «Cómo llegar». Si es la casa del
 * vendedor, lo dice; sin dirección ni punto (aún no está listo) no sale nada.
 * @format
 */
import React from 'react';
import { Text } from 'react-native';
import Renderer, { act } from 'react-test-renderer';
import { SeguimientoPedido } from '../src/api';
import { comoLlegar } from '../src/comoLlegar';
import { PressableScale } from '../src/components/anim';
import DondeRecoger from '../src/components/DondeRecoger';
import { fraseDelEstado } from '../src/screens/PedidoDetalleScreen';

jest.mock('../src/comoLlegar', () => ({ comoLlegar: jest.fn() }));

const PUNTO = { lat: 11.38, lng: -72.24 };
const PEDIDO = {
  id: 1, estado: 'listo', tipo_entrega: 'recoger', negocio: 'Tortas de Ana', desde_casa: true,
  negocio_direccion: 'Calle 77 #8-91', negocio_ubicacion: PUNTO,
} as unknown as SeguimientoPedido;

async function montar(cambios: Partial<SeguimientoPedido> = {}) {
  let raiz!: Renderer.ReactTestRenderer;
  await act(async () => { raiz = Renderer.create(<DondeRecoger pedido={{ ...PEDIDO, ...cambios }} />); });
  return raiz;
}
const textos = (raiz: Renderer.ReactTestRenderer) => raiz.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join('')).join('\n');

test('muestra la casa del vendedor y la ruta hasta ella', async () => {
  const raiz = await montar();
  expect(textos(raiz)).toContain('Calle 77 #8-91');
  expect(textos(raiz)).toContain('Es la casa del vendedor');
  await act(async () => { raiz.root.findByType(PressableScale).props.onPress(); });
  expect(comoLlegar).toHaveBeenCalledWith(expect.objectContaining({ punto: PUNTO, detalle: 'Calle 77 #8-91' }), { elegirModo: true });
  await act(async () => raiz.unmount());
});

test('en un local no habla de la casa, y sin dirección no sale', async () => {
  const local = await montar({ desde_casa: false });
  expect(textos(local)).not.toContain('casa');
  await act(async () => local.unmount());
  const nada = await montar({ negocio_direccion: null, negocio_ubicacion: null });
  expect(nada.toJSON()).toBeNull();
  await act(async () => nada.unmount());
});

test('antes de estar listo dice que ahí verá la dirección', () => {
  expect(fraseDelEstado({ ...PEDIDO, estado: 'aceptado', metodo_pago: 'efectivo' }).detalle).toContain('Ahí te mostramos la dirección.');
  expect(fraseDelEstado(PEDIDO).detalle).toContain('a la casa del vendedor');
});
