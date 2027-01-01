/**
 * Lo de «Cotiza tu mercado» que no es pantalla: entender lo que la persona
 * escribe («2 arroz, leche»), sugerirle lo que venden cerca, guardar la lista a
 * medio hacer en el celular y poner las ofertas lado a lado.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Consulta, ItemLista, OfertaConsulta } from './api';

export const MAX_ITEMS = 30;

export const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const limpio = (t: string) => t.trim().replace(/\s+/g, ' ');

/** «2 kg de arroz» es una medida, no dos productos. */
const MEDIDA = /^(kg|kilos?|g|gr|grs|gramos|lb|lbs|libras?|ml|cc|l|lts?|litros?|docenas?|medias?|x)\b/i;

/** «2 arroz» → arroz ×2. Las medidas se dejan en el nombre. */
export function leerItem(texto: string): ItemLista | null {
  const t = limpio(texto).replace(/^[-•*]\s*/, '');
  const m = /^(\d{1,2})\s*(?:x\s+)?(\D.*)$/i.exec(t);
  const conCantidad = !!m && Number(m[1]) > 0 && !MEDIDA.test(m[2]);
  const nombre = (conCantidad ? m[2] : t).slice(0, 80).trim();
  if (nombre.length < 2) return null;
  return { nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1), cantidad: conCantidad ? Number(m[1]) : 1 };
}

/**
 * «2 arroz, leche, 30 huevos» o una lista pegada con renglones, en productos.
 * `ultimo` es lo que va escribiendo, para las sugerencias. «1,5 L» no se parte.
 */
export function partirTexto(texto: string): { items: ItemLista[]; anteriores: ItemLista[]; ultimo: string } {
  const partes = texto.split(/[\n;]|,(?=\D|$)/);
  const leer = (t: string[]) => t.map(leerItem).filter((x): x is ItemLista => x !== null);
  return { items: leer(partes), anteriores: leer(partes.slice(0, -1)), ultimo: partes[partes.length - 1].trim() };
}

/** Suma los nuevos a la lista: el que ya estaba sube su cantidad. `sobraron`: los que no cupieron. */
export function sumarALista(lista: ItemLista[], nuevos: ItemLista[]): { lista: ItemLista[]; sobraron: number } {
  const total = [...lista];
  let sobraron = 0;
  for (const nuevo of nuevos) {
    const i = total.findIndex(x => sinTildes(x.nombre) === sinTildes(nuevo.nombre));
    if (i >= 0) total[i] = { ...total[i], cantidad: Math.min(99, total[i].cantidad + nuevo.cantidad) };
    else if (total.length < MAX_ITEMS) total.push(nuevo);
    else sobraron++;
  }
  return { lista: total, sobraron };
}

/**
 * Lo que venden cerca y se parece a lo que va escribiendo. Con «pan»: primero
 * el pan, luego la panela y al final la miga de pan; entre parecidos, lo que ya
 * ha pedido y después lo que venden más tiendas (así llega del servidor).
 */
export function sugerirProductos(texto: string, productos: string[], lista: ItemLista[], pedidos: string[] = [], max = 5): string[] {
  const buscado = sinTildes(leerItem(texto)?.nombre ?? '');
  if (buscado.length < 2) return [];
  const puestos = new Set(lista.map(x => sinTildes(x.nombre)));
  const yaPedidos = new Set(pedidos.map(sinTildes));
  const puesto = (nombre: string) => {
    const n = ` ${sinTildes(nombre)} `;
    const donde = n.indexOf(` ${buscado}`);
    if (donde < 0) return -1;
    const palabraEntera = [' ', 's ', 'es '].some(fin => n.includes(` ${buscado}${fin}`));
    return (donde > 0 ? 4 : 0) + (palabraEntera ? 0 : 2) + (yaPedidos.has(n.trim()) ? 0 : 1);
  };
  return productos
    .map(nombre => ({ nombre, puesto: puesto(nombre) }))
    .filter(x => x.puesto >= 0 && !puestos.has(sinTildes(x.nombre)))
    .sort((a, b) => a.puesto - b.puesto)
    .slice(0, max)
    .map(x => x.nombre);
}

/** Lo que más se compra en la tienda, de a tres parecidos por fila. */
const FRECUENTES = ['Arroz', 'Aceite', 'Huevos', 'Leche', 'Pan', 'Café', 'Azúcar', 'Pasta', 'Frijoles', 'Gaseosa', 'Jabón', 'Papel higiénico'];

/** «Arroz Diana» es arroz, pero «Panela» no es pan. */
export const esDe = (nombre: string, producto: string) => `${sinTildes(nombre)} `.startsWith(`${sinTildes(producto)} `);

/** Todo lo que ha pedido, de lo que más repite a lo que menos. */
export function productosPedidos(consultas: Consulta[]): string[] {
  const veces = new Map<string, { nombre: string; n: number }>();
  for (const { datos } of consultas) {
    for (const { nombre } of datos.lista ?? []) {
      const v = veces.get(sinTildes(nombre)) ?? { nombre, n: 0 };
      v.n++;
      veces.set(sinTildes(nombre), v);
    }
  }
  return [...veces.values()].sort((a, b) => b.n - a.n).map(v => v.nombre);
}

/**
 * Los botones para agregar con un toque: primero lo que la persona suele pedir
 * y se completa con lo que más se compra. Los nombres largos no caben: de
 * «Arroz Diana 1 kg» sale «Arroz».
 */
export function productosRapidos(pedidos: string[], max = 12): string[] {
  const mios = pedidos.flatMap(p => FRECUENTES.find(f => esDe(p, f)) ?? (p.length <= 15 ? p : []));
  const vistos = new Set<string>();
  return [...mios, ...FRECUENTES]
    .filter(p => !vistos.has(sinTildes(p)) && vistos.add(sinTildes(p)))
    .slice(0, max);
}

/** Mis últimas listas, sin repetir la misma. */
export function listasAnteriores(consultas: Consulta[], max = 3): ItemLista[][] {
  const vistas = new Map<string, ItemLista[]>();
  for (const { datos } of [...consultas].sort((a, b) => b.id - a.id)) {
    if (!datos.lista?.length) continue;
    const clave = datos.lista.map(x => `${sinTildes(x.nombre)}×${x.cantidad}`).sort().join('|');
    if (!vistas.has(clave)) vistas.set(clave, datos.lista);
  }
  return [...vistas.values()].slice(0, max);
}

export function resumenLista(lista: ItemLista[]): string {
  const primeros = lista.slice(0, 3).map(x => x.nombre).join(', ');
  return lista.length > 3 ? `${primeros} y ${lista.length - 3} más` : primeros;
}

// --- La lista a medio hacer ---

export type BorradorLista = { lista: ItemLista[]; nota: string; reemplazos: boolean };

const clave = (userId: number) => `vitrina.mercado.borrador.${userId}`;

export async function leerBorrador(userId: number): Promise<BorradorLista | null> {
  try {
    const b = JSON.parse((await AsyncStorage.getItem(clave(userId))) ?? 'null');
    return Array.isArray(b?.lista) && b.lista.length > 0 ? b : null;
  } catch {
    return null;
  }
}

/** Sin productos no hay nada que guardar: se borra. */
export async function guardarBorrador(userId: number, b: BorradorLista | null): Promise<void> {
  try {
    if (b?.lista.length) await AsyncStorage.setItem(clave(userId), JSON.stringify(b));
    else await AsyncStorage.removeItem(clave(userId));
  } catch {
    // Sin espacio en el celular: la lista sigue en pantalla.
  }
}

// --- Las ofertas lado a lado ---

export type FilaComparada = {
  nombre: string;
  cantidad: number;
  /** Lo que cobra cada oferta por ese producto (null: no lo tiene), en el orden de las ofertas. */
  valores: ({ total: number; reemplazo: boolean; menor: boolean } | null)[];
};

/**
 * Cada producto de la lista con lo que cobra cada tienda. `menor` marca el
 * precio más bajo, solo si hay con quién comparar y no cobran todas igual.
 */
export function compararOfertas(lista: ItemLista[], ofertas: OfertaConsulta[]): FilaComparada[] {
  return lista.map((item, i) => {
    const lineas = ofertas.map(o => o.lineas.find(l => l.item === i) ?? null);
    const totales = lineas.flatMap(l => (l ? [l.precio * l.cantidad] : []));
    const minimo = Math.min(...totales);
    const hayDiferencia = totales.some(t => t !== minimo);
    return {
      nombre: item.nombre,
      cantidad: item.cantidad,
      valores: lineas.map(l => {
        if (!l) return null;
        const total = l.precio * l.cantidad;
        return { total, reemplazo: !!l.reemplazo, menor: hayDiferencia && total === minimo };
      }),
    };
  });
}
