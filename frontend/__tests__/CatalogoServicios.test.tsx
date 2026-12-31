/**
 * «Mis servicios»: la lista del comerciante muestra u oculta con un toque,
 * vuelve atrás si falla y señala los servicios que no tienen sección.
 * @format
 */
import React from 'react';
import { Text } from 'react-native';
import Renderer, { act } from 'react-test-renderer';
import * as api from '../src/api';
import CatalogoServicios from '../src/components/CatalogoServicios';

const mockToast = { exito: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('../src/Toast', () => ({ useToast: () => mockToast }));
jest.mock('../src/components/Confirmacion', () => ({ useConfirmar: () => jest.fn() }));
jest.mock('../src/usePolling', () => ({ useEnVivo: jest.fn(), temasDelNegocio: () => [] }));
jest.mock('../src/components/mascota/CargaMascota', () => () => null);
jest.mock('../src/useLectura', () => ({
  useLectura: (leer: () => void, deps: unknown[]) => require('react').useEffect(leer, deps),
}));

const CORTE = { id: 1, nombre: 'Corte', descripcion: 'Con lavado', disponible: true, duracion_minutos: 40, precio: 15000, secciones: [] };
let raiz: Renderer.ReactTestRenderer;
const texto = () => JSON.stringify(raiz.toJSON());
const cambiar = jest.spyOn(api, 'cambiarVisibleServicio');

async function montar(servicio: Partial<api.Servicio> = {}) {
  jest.spyOn(api, 'getServicios').mockResolvedValue([{ ...CORTE, ...servicio }]);
  await act(async () => { raiz = Renderer.create(<CatalogoServicios token="t" negocioId={7} />); });
}
async function tocar(etiqueta: string) {
  const boton = raiz.root.findAll(n => n.props.accessibilityLabel === etiqueta && !!n.props.onPress)[0];
  await act(async () => { await boton.props.onPress(); });
}

beforeEach(() => jest.clearAllMocks());
afterEach(async () => { await act(async () => raiz.unmount()); });

test('un toque oculta el servicio y otro lo vuelve a mostrar', async () => {
  cambiar.mockResolvedValue();
  await montar();
  await tocar('Ocultar Corte a los clientes');
  expect(cambiar).toHaveBeenLastCalledWith('t', 7, expect.objectContaining({ id: 1 }), false);
  expect(texto()).toContain('Oculto');
  await tocar('Mostrar Corte a los clientes');
  expect(cambiar).toHaveBeenLastCalledWith('t', 7, expect.objectContaining({ id: 1 }), true);
  expect(texto()).not.toContain('Oculto');
});

test('si no se pudo cambiar, queda como estaba y avisa', async () => {
  cambiar.mockRejectedValue(new Error('Sin conexión'));
  await montar();
  await tocar('Ocultar Corte a los clientes');
  expect(mockToast.error).toHaveBeenCalled();
  expect(texto()).not.toContain('Oculto');
});

test('señala los que no tienen sección y muestra la de los que sí', async () => {
  await montar();
  expect(raiz.root.findAllByType(Text).some(t => t.props.children === 'Sin sección')).toBe(true);
  expect(texto()).toContain('así te encuentran más fácil');
  await act(async () => raiz.unmount());
  await montar({ secciones: [{ id: 3, nombre: 'Barberías' }] });
  expect(texto()).toContain('Barberías');
  expect(texto()).not.toContain('así te encuentran más fácil');
});
