/**
 * Qué se puede ver y elegir de un producto según su tipo: la ropa y el calzado
 * se piden con talla y color; a la comida se le quitan ingredientes (los que el
 * negocio deja quitar) y se le piden extras, cada uno con su precio por porción;
 * los demás tipos solo muestran su información. Aparte del tipo, un producto
 * puede traer porciones con sabor (las 3 bolas de una banana split) que el
 * cliente reparte entre los sabores que hay.
 */
import { ExtraProducto, Producto, SaboresProducto, UnidadSabor } from './api';

/** Un extra elegido: cuántas porciones y a cuánto estaba cada una al elegirlo. */
export type ExtraElegido = { nombre: string; cantidad: number; precio: number };

/** Porciones que van de un sabor («2 de vainilla»). */
export type SaborElegido = { nombre: string; cantidad: number };

/** Lo que el cliente eligió para una línea del carrito. */
export type OpcionesLinea = {
  talla?: string;
  color?: string;
  /** Ingredientes que no quiere. */
  sin?: string[];
  /** Extras que pide aparte, con porciones y precio. */
  extras?: ExtraElegido[];
  /** Sabores, con cuántas porciones de cada uno. */
  sabores?: SaborElegido[];
  /** De pedidos anteriores a los extras: ingredientes de los que quería más. */
  extra?: string[];
};

/** Porciones máximas de un mismo extra por unidad (igual que el servidor). */
export const MAX_PORCIONES_EXTRA = 10;

const esComida = (p: Producto) => p.tipo_producto?.slug === 'comida';
const esRopa = (p: Producto) => p.tipo_producto?.slug === 'ropa-y-calzado';

export const ingredientesDe = (p: Producto) => (esComida(p) ? p.atributos ?? [] : []);
/** Ingredientes que el cliente no puede quitar (la carne de la hamburguesa). */
export const ingredientesFijosDe = (p: Producto) => (esComida(p) ? p.ingredientes_fijos ?? [] : []);
export const extrasDe = (p: Producto): ExtraProducto[] => (esComida(p) ? p.extras ?? [] : []);
export const tallasDe = (p: Producto) => (esRopa(p) ? p.atributos ?? [] : []);
export const coloresDe = (p: Producto) => (esRopa(p) ? p.colores ?? [] : []);
/** Sabores entre los que se reparten sus porciones; null si no se eligen. */
export const saboresDe = (p: Producto): SaboresProducto | null => p.sabores ?? null;

const PORCION: Record<UnidadSabor, [string, string]> = {
  bola: ['bola', 'bolas'],
  porcion: ['porción', 'porciones'],
  sabor: ['sabor', 'sabores'],
};
/** «3 bolas», «1 sabor». */
export const porcionesTexto = (n: number, unidad: UnidadSabor) => `${n} ${(PORCION[unidad] ?? PORCION.porcion)[n === 1 ? 0 : 1]}`;

export const saboresQueHay = (s: SaboresProducto) => s.opciones.filter(o => o.disponible).map(o => o.nombre);

/** Porciones que hay que elegir: las que trae más las de los extras «con sabor» (bola adicional). */
export function porcionesConSabor(s: SaboresProducto, extrasDisponibles: ExtraProducto[], extras: ExtraElegido[] = []): number {
  const conSabor = new Set(extrasDisponibles.filter(e => e.con_sabor).map(e => e.nombre));
  return s.porciones + extras.reduce((n, e) => n + (conSabor.has(e.nombre) ? e.cantidad : 0), 0);
}

/**
 * Lo elegido que hoy se puede pedir: sin los sabores que se acabaron y sin pasar
 * de `total` (quitó la bola adicional: sale la última que eligió).
 */
export function ajustarSabores(s: SaboresProducto, elegidos: SaborElegido[] = [], total: number): SaborElegido[] {
  const hay = new Set(saboresQueHay(s));
  let quedan = total;
  return elegidos
    .filter(e => hay.has(e.nombre))
    .map(e => {
      const cantidad = Math.min(e.cantidad, quedan);
      quedan -= cantidad;
      return { nombre: e.nombre, cantidad };
    })
    .filter(e => e.cantidad > 0);
}

export const cuantosSabores = (elegidos: SaborElegido[] = []) => elegidos.reduce((n, e) => n + e.cantidad, 0);

/** Cuántas porciones faltan por elegir en una línea del carrito (0 = lista). */
export function faltanSabores(i: { sabores?: SaboresProducto | null; extrasDisponibles?: ExtraProducto[]; opciones?: OpcionesLinea }): number {
  if (!i.sabores) return 0;
  const total = porcionesConSabor(i.sabores, i.extrasDisponibles ?? [], i.opciones?.extras);
  return total - cuantosSabores(ajustarSabores(i.sabores, i.opciones?.sabores, total));
}

/** Lo que le falta por elegir a una línea del carrito, y por qué si un sabor suyo se acabó. */
export function avisoSabores(i: { sabores?: SaboresProducto | null; extrasDisponibles?: ExtraProducto[]; opciones?: OpcionesLinea }): string | null {
  const faltan = faltanSabores(i);
  if (!i.sabores || faltan <= 0) return null;
  const hay = new Set(saboresQueHay(i.sabores));
  const agotados = (i.opciones?.sabores ?? []).map(e => e.nombre).filter(n => !hay.has(n)).map(n => n.toLowerCase());
  const elegir = porcionesTexto(faltan, i.sabores.unidad);
  return agotados.length > 0 ? `Ya no hay ${agotados.join(' ni ')}. Elige ${elegir} de otro sabor.` : `Te falta elegir ${elegir}.`;
}

/** Información que solo se muestra (para qué sirve, características...). */
export const informacionDe = (p: Producto) => (esComida(p) || esRopa(p) ? [] : p.atributos ?? []);

/** El detalle permite elegir peso, sabores, talla o color antes de agregar. */
export const pideEleccion = (p: Producto) => p.tipo_venta === 'peso' || !!saboresDe(p) || tallasDe(p).length > 0 || coloresDe(p).length > 0;

/** Hay algo que el cliente puede ajustar antes de agregarlo: se abre la ficha. */
export const sePersonaliza = (p: Producto) =>
  pideEleccion(p) || ingredientesDe(p).length > ingredientesFijosDe(p).length || extrasDe(p).length > 0;

/** Lo que suman los extras a UNA unidad. */
export function costoExtras(o?: OpcionesLinea): number {
  return (o?.extras ?? []).reduce((s, e) => s + e.precio * e.cantidad, 0);
}

/** Precio de una unidad de una línea, con sus extras. */
export const precioUnitario = (i: { precio: number; opciones?: OpcionesLinea }) => i.precio + costoExtras(i.opciones);

/** Lo que vale una línea completa (unidad con extras × cantidad). */
export const precioLinea = (i: { precio: number; opciones?: OpcionesLinea; cantidad: number }) =>
  Math.round(precioUnitario(i) * i.cantidad * 100) / 100;

export const cop = (n: number) => '$' + Math.round(n).toLocaleString('es-CO');

/** Precio para el cliente: la unidad solo se dice cuando no es por unidad ("/ kg"). */
export function precioDe(p: Producto) {
  // Sin sesión el precio no llega: quien lo pinta deja la línea por fuera.
  if (p.limitado) return '';
  if (p.unidad_medida && p.unidad_medida !== 'unidad' && p.precio_formateado) {
    return p.precio_formateado;
  }
  return cop(p.precio);
}

/** Lo que cuesta una porción de un extra, para mostrarlo junto a su nombre. */
export const precioExtra = (precio: number | null) => (precio == null ? '' : precio > 0 ? `+ ${cop(precio)}` : 'Gratis');

/**
 * El cliente cambió algo de lo que trae el producto. Elegir talla o color solo
 * cuenta si había de dónde escoger.
 */
export function estaModificado(o: OpcionesLinea | undefined, p: Producto): boolean {
  if (!o) return false;
  return (
    !!o.sin?.length ||
    cuantosSabores(o.sabores) > 0 ||
    (o.extras ?? []).some(e => e.cantidad > 0) ||
    (!!o.talla && tallasDe(p).length > 1) ||
    (!!o.color && coloresDe(p).length > 1)
  );
}

/** Las opciones de una línea, para leerlas de corrido (igual que el servidor). */
export function detalleOpciones(o?: OpcionesLinea): string | null {
  if (!o) {
    return null;
  }
  const lista = (v: string[]) => v.join(', ').toLowerCase();
  const extras = (o.extras ?? [])
    .filter(e => e.cantidad > 0)
    .map(e => e.nombre.toLowerCase() + (e.cantidad > 1 ? ` x${e.cantidad}` : ''));
  const sabores = (o.sabores ?? []).filter(s => s.cantidad > 0);
  const partes = [
    o.talla ? `Talla ${o.talla}` : null,
    o.color ?? null,
    sabores.length === 0
      ? null
      : cuantosSabores(sabores) === 1
        ? `Sabor: ${sabores[0].nombre.toLowerCase()}`
        : `Sabores: ${sabores.map(s => `${s.cantidad} ${s.nombre.toLowerCase()}`).join(', ')}`,
    o.sin?.length ? `Sin ${lista(o.sin)}` : null,
    o.extra?.length ? `Extra ${lista(o.extra)}` : null,
    extras.length ? `Extras: ${extras.join(', ')}` : null,
  ].filter(Boolean);
  return partes.length ? partes.join(' · ') : null;
}

/** Tono real de los colores más comunes. Son del producto, no del tema. */
const MUESTRAS: Record<string, string> = {
  negro: '#1C1C1E',
  blanco: '#FFFFFF',
  gris: '#9A9AA0',
  azul: '#2F5FB3',
  rojo: '#C8352B',
  verde: '#2F8F5B',
  beige: '#D9C7A7',
  café: '#6F4E37',
  cafe: '#6F4E37',
  rosado: '#EE9AB4',
  amarillo: '#EFC53F',
  naranja: '#E8833A',
  morado: '#7B4FA6',
};

/** Muestra del color por su nombre; null si el comerciante escribió otro. */
export const muestraColor = (nombre: string) => MUESTRAS[nombre.trim().toLowerCase()] ?? null;
