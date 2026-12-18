import { NegocioMapa } from '../src/api';
import { conservarIguales, filtrarNegocios, mismoNegocio, tiposDe } from '../src/filtrosMapa';

const negocio = (id: number, abierto: boolean, tipos?: string[], categoria: string | null = null): NegocioMapa => ({
  id,
  nombre: `N${id}`,
  categoria,
  tipos,
  direccion: null,
  abierto,
  lat: 11.38,
  lng: -72.24,
});

const lista = [
  negocio(1, true, ['Farmacia', 'Tienda']),
  negocio(2, false, ['Farmacia']),
  negocio(3, true, ['Peluquería']),
  negocio(4, false, undefined, 'Restaurante'),
];
const ids = (l: NegocioMapa[]) => l.map(n => n.id);

test('sin filtros se ven todos', () => {
  expect(ids(filtrarNegocios(lista, [], 'todos'))).toEqual([1, 2, 3, 4]);
});

test('un tipo muestra solo los negocios de ese tipo', () => {
  expect(ids(filtrarNegocios(lista, ['Farmacia'], 'todos'))).toEqual([1, 2]);
  expect(ids(filtrarNegocios(lista, ['Peluquería'], 'todos'))).toEqual([3]);
});

test('abiertos y cerrados se combinan con el tipo', () => {
  expect(ids(filtrarNegocios(lista, [], 'abiertos'))).toEqual([1, 3]);
  expect(ids(filtrarNegocios(lista, [], 'cerrados'))).toEqual([2, 4]);
  expect(ids(filtrarNegocios(lista, ['Farmacia'], 'cerrados'))).toEqual([2]);
});

test('sin `tipos` (backend viejo) se usa la categoría', () => {
  expect(tiposDe(lista[3])).toEqual(['Restaurante']);
  expect(ids(filtrarNegocios(lista, ['Restaurante'], 'todos'))).toEqual([4]);
});

test('con varios tipos marcados se ven los negocios de cualquiera de ellos', () => {
  expect(ids(filtrarNegocios(lista, ['Peluquería', 'Restaurante'], 'todos'))).toEqual([3, 4]);
  expect(ids(filtrarNegocios(lista, ['Peluquería', 'Restaurante'], 'abiertos'))).toEqual([3]);
});

describe('conservarIguales', () => {
  test('si nada cambió devuelve la misma lista', () => {
    const copia = lista.map(n => ({ ...n, tipos: n.tipos && [...n.tipos] }));
    expect(conservarIguales(lista, copia)).toBe(lista);
  });

  test('reusa los negocios iguales y toma los que cambiaron', () => {
    const nuevos = lista.map(n => (n.id === 2 ? { ...n, abierto: true } : { ...n }));
    const resultado = conservarIguales(lista, nuevos);
    expect(resultado).not.toBe(lista);
    expect(resultado[0]).toBe(lista[0]);
    expect(resultado[1]).toBe(nuevos[1]);
    expect(resultado[1].abierto).toBe(true);
  });

  test('un negocio nuevo, uno menos o un orden distinto cambian la lista', () => {
    expect(conservarIguales(lista, [...lista, negocio(5, true)])).toHaveLength(5);
    expect(ids(conservarIguales(lista, lista.slice(1)))).toEqual([2, 3, 4]);
    const alReves = conservarIguales(lista, [...lista].reverse());
    expect(ids(alReves)).toEqual([4, 3, 2, 1]);
    expect(alReves[0]).toBe(lista[3]);
  });

  test('un tipo distinto cuenta como cambio', () => {
    expect(mismoNegocio(lista[0], { ...lista[0], tipos: ['Farmacia'] })).toBe(false);
    expect(mismoNegocio(lista[0], { ...lista[0], tipos: ['Farmacia', 'Tienda'] })).toBe(true);
  });
});
