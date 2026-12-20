import { adelantarTienda, abrirTienda } from '../src/abrirTienda';
import { getCatalogo } from '../src/api';
import { leerPaginas } from '../src/refrescarPaginas';

jest.mock('../src/api', () => ({ getCatalogo: jest.fn(async () => ({})) }));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => {
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
});

const opciones = { seccion: 'productos', paginas: 1 } as const;

test('el toque y el montaje comparten una petición pero un refresco pide datos nuevos', async () => {
  adelantarTienda('a', 1, 'productos');
  await abrirTienda('a', 1, opciones);
  expect(getCatalogo).toHaveBeenCalledTimes(1);
  await abrirTienda('a', 1, opciones);
  expect(getCatalogo).toHaveBeenCalledTimes(2);
});

test('no comparte datos entre sesiones, negocios, secciones, búsquedas ni toques antiguos', async () => {
  adelantarTienda('a', 1, 'productos');
  await abrirTienda('b', 1, opciones);
  await abrirTienda('a', 2, opciones);
  await abrirTienda('a', 1, { ...opciones, seccion: 'servicios' });
  await abrirTienda('a', 1, { ...opciones, productoId: 7 });
  jest.advanceTimersByTime(1600);
  await abrirTienda('a', 1, opciones);
  expect(getCatalogo).toHaveBeenCalledTimes(6);
});

test('el refresco mantiene el orden con dos solicitudes simultáneas como máximo', async () => {
  let simultaneas = 0;
  let maximo = 0;
  const paginas = await leerPaginas(7, async n => {
    maximo = Math.max(maximo, ++simultaneas);
    await Promise.resolve();
    simultaneas--;
    return n;
  }, () => true);
  expect(maximo).toBe(2);
  expect(paginas).toEqual([1, 2, 3, 4, 5, 6, 7]);
});

test('si el usuario cambia de filtro o de módulo, no sigue pidiendo páginas', async () => {
  let activa = true;
  const pedir = jest.fn(async () => { activa = false; });
  expect(await leerPaginas(20, pedir, () => activa)).toBeNull();
  expect(pedir).toHaveBeenCalledTimes(2);
});
