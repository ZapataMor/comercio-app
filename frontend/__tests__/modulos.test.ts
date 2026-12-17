/**
 * Módulos que el administrador enciende o apaga en el panel web: la app los
 * lee de /api/ajustes y, con uno apagado, Explorar cae al primero encendido.
 * @format
 */
import { escucharModuloApagado, getModulos } from '../src/api';
import { leerModulos, MODULOS, refrescarModulos, reiniciarModulos, seccionVisible } from '../src/modulos';

jest.mock('../src/api', () => ({ getModulos: jest.fn(), escucharModuloApagado: jest.fn() }));
jest.mock('../src/usePolling', () => ({ useEnVivo: () => {} }));
jest.mock('../src/AuthContext', () => ({ useAuth: () => ({ auth: null }) }));

const todos = () => Object.fromEntries(MODULOS.map(m => [m, true])) as any;

beforeEach(() => reiniciarModulos());

test('la sección pedida se ve si está encendida; si no, la primera encendida', () => {
  const modulos = { ...todos(), productos: false, servicios: false };
  expect(seccionVisible('transporte', modulos)).toBe('transporte');
  expect(seccionVisible('productos', modulos)).toBe('propiedades');
});

test('lo que llega del servidor se comparte; sin conexión queda lo último', async () => {
  expect(leerModulos()).toEqual(todos());
  (getModulos as jest.Mock).mockResolvedValueOnce({ transporte: false });
  await refrescarModulos('');
  expect(leerModulos()).toEqual({ ...todos(), transporte: false });
  (getModulos as jest.Mock).mockRejectedValueOnce(new Error('sin red'));
  await refrescarModulos('');
  expect(leerModulos().transporte).toBe(false);
  // Un servidor viejo no manda «modulos»: todos encendidos.
  (getModulos as jest.Mock).mockResolvedValueOnce({});
  await refrescarModulos('');
  expect(leerModulos()).toEqual(todos());
});

test('si llegaran todos apagados, se ignora (la app no queda vacía)', async () => {
  (getModulos as jest.Mock).mockResolvedValueOnce(Object.fromEntries(MODULOS.map(m => [m, false])));
  await refrescarModulos('');
  expect(leerModulos()).toEqual(todos());
});

test('si el servidor responde que un módulo está apagado, la app lo esconde al instante', () => {
  // Lo que modulos.ts registró al cargarse.
  const apagado = (escucharModuloApagado as jest.Mock).mock.calls[0][0] as (modulo: string) => void;
  apagado('transporte');
  expect(leerModulos()).toEqual({ ...todos(), transporte: false });
  apagado('casino');
  expect(leerModulos()).toEqual({ ...todos(), transporte: false });
});
