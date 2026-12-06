/**
 * Vitrina pública (lo que ve quien abre la app sin cuenta): arma los anuncios
 * del carrusel grande a partir de lo que trae /api/escaparate. Sin React, para
 * poder probarlo solo.
 */
import { Escaparate } from './api';
import { cuandoTexto, precioTexto, tipoActividad } from './actividades';
import { IconName } from './components/Icon';
import { areaEmpleo, salarioTexto } from './empleos';
import { RootStackParamList } from './navTypes';
import { periodoPrecio, precioCorto, tipoPropiedad } from './propiedades';

/** A dónde lleva tocar un anuncio (pantallas que se ven sin cuenta). */
export type DestinoAnuncio =
  | { name: 'Negocio'; params: RootStackParamList['Negocio'] }
  | { name: 'Propiedad'; params: RootStackParamList['Propiedad'] }
  | { name: 'Actividad'; params: RootStackParamList['Actividad'] }
  | { name: 'Empleo'; params: RootStackParamList['Empleo'] }
  | { name: 'Login' };

export type Anuncio = {
  /** Única entre los anuncios (para la lista). */
  clave: string;
  /** Rótulo pequeño de arriba: «Lo más vendido», «En alquiler»… */
  rotulo: string;
  /** La frase grande, como de propaganda. */
  frase: string;
  /** Lo anunciado: el producto, la tienda, la casa… */
  titulo: string;
  /** Quién lo ofrece o un dato clave. */
  detalle: string | null;
  /** Precio o salario, si hay. */
  precio: string | null;
  /** Ruta de la foto (relativa, como la da la API) o null: va el ícono. */
  imagen: string | null;
  icono: IconName;
  destino: DestinoAnuncio;
};

/** Cuántos anuncios como máximo tiene el carrusel grande. */
export const MAX_ANUNCIOS = 10;

/** El primero, siempre: presenta la app aunque todavía no haya nada publicado. */
export const ANUNCIO_BIENVENIDA: Anuncio = {
  clave: 'bienvenida',
  rotulo: 'Bienvenido a Vitrina',
  frase: 'Todo lo que buscas, en una sola vitrina',
  titulo: 'Comida, tiendas, servicios, casas y empleos de tu ciudad',
  detalle: 'Mira todo sin cuenta. Para pedir, entra o regístrate.',
  precio: null,
  imagen: null,
  icono: 'tienda',
  destino: { name: 'Login' },
};

/**
 * Anuncios del carrusel grande: la bienvenida y luego un poco de cada cosa,
 * intercalado para que no salgan dos del mismo tipo seguidos.
 */
export function armarAnuncios(e: Escaparate, ahora = new Date()): Anuncio[] {
  // Los primeros `vendidos` son lo más vendido; los demás completan al azar.
  const vendidos = e.destacados.vendidos;
  const productos = e.destacados.productos.map((p, i): Anuncio => ({
    clave: `producto-${p.id}`,
    rotulo: i < vendidos ? (i === 0 ? 'El más vendido' : 'Lo más vendido') : 'Recomendado',
    frase: i < vendidos ? 'Lo que todos están pidiendo' : 'Descubre algo nuevo hoy',
    titulo: p.nombre,
    detalle: p.negocio.nombre,
    precio: p.precio_formateado ?? null,
    imagen: p.imagen ?? null,
    icono: 'bolsa',
    destino: { name: 'Negocio', params: { id: p.negocio.id, nombre: p.negocio.nombre, productoId: p.id } },
  }));
  const comidas = e.comidas.map((p): Anuncio => ({
    clave: `producto-${p.id}`,
    rotulo: 'Para antojarse',
    frase: 'Encuentra tus comidas favoritas',
    titulo: p.nombre,
    detalle: p.negocio.nombre,
    precio: p.precio_formateado ?? null,
    imagen: p.imagen ?? null,
    icono: 'bolsa',
    destino: { name: 'Negocio', params: { id: p.negocio.id, nombre: p.negocio.nombre, productoId: p.id } },
  }));
  const negocios = e.negocios.map((n): Anuncio => ({
    clave: `negocio-${n.id}`,
    rotulo: n.categoria ?? 'Tienda',
    frase: 'Conoce las tiendas de tu ciudad',
    titulo: n.nombre,
    detalle: [n.barrio, n.abierto ? 'Abierto ahora' : null].filter(Boolean).join(' · ') || null,
    precio: null,
    imagen: n.imagen ?? null,
    icono: 'tienda',
    destino: { name: 'Negocio', params: { id: n.id, nombre: n.nombre } },
  }));
  const propiedades = e.propiedades.map((p): Anuncio => {
    const tipo = tipoPropiedad(p.tipo);
    return {
      clave: `propiedad-${p.id}`,
      rotulo: p.tipo === 'venta' ? 'En venta' : p.tipo === 'alquiler' ? 'En alquiler' : 'Para eventos',
      frase: p.tipo === 'eventos' ? 'El lugar perfecto para tu evento' : 'Encuentra propiedades en venta o alquiler',
      titulo: p.titulo,
      detalle: [tipo.texto, p.barrio].filter(Boolean).join(' · '),
      precio: `${precioCorto(p.precio)}${periodoPrecio(p.tipo)}`,
      imagen: p.foto,
      icono: tipo.icono,
      destino: { name: 'Propiedad', params: { id: p.id, titulo: p.titulo } },
    };
  });
  const empleos = e.empleos.map((v): Anuncio => ({
    clave: `empleo-${v.id}`,
    rotulo: `Empleo · ${areaEmpleo(v.area).texto}`,
    frase: '¿Estás buscando empleo?',
    titulo: v.titulo,
    detalle: [v.empresa, v.barrio].filter(Boolean).join(' · '),
    precio: salarioTexto(v),
    imagen: v.logo,
    icono: areaEmpleo(v.area).icono,
    destino: { name: 'Empleo', params: { id: v.id, titulo: v.titulo } },
  }));
  const actividades = e.actividades.map((a): Anuncio => ({
    clave: `actividad-${a.id}`,
    rotulo: tipoActividad(a.tipo).texto,
    frase: 'Planes para compartir',
    titulo: a.titulo,
    detalle: cuandoTexto(a, ahora),
    precio: precioTexto(a.precio),
    imagen: a.foto,
    icono: tipoActividad(a.tipo).icono,
    destino: { name: 'Actividad', params: { id: a.id, titulo: a.titulo } },
  }));
  const servicios = e.servicios.map((s): Anuncio => ({
    clave: `servicio-${s.id}`,
    rotulo: 'Servicio',
    frase: 'Servicios a tu medida',
    titulo: s.nombre,
    detalle: s.negocio.nombre,
    precio: s.precio ? `Desde ${precioTexto(s.precio)}` : null,
    imagen: s.imagen,
    icono: 'herramientas',
    destino: { name: 'Negocio', params: { id: s.negocio.id, nombre: s.negocio.nombre, seccion: 'servicios' } },
  }));

  // Uno de cada tipo por vuelta, en este orden, hasta llenar el carrusel.
  const filas = [productos, propiedades, comidas, negocios, empleos, actividades, servicios];
  const anuncios: Anuncio[] = [ANUNCIO_BIENVENIDA];
  const vistas = new Set<string>([ANUNCIO_BIENVENIDA.clave]);
  for (let vuelta = 0; anuncios.length < MAX_ANUNCIOS && filas.some(f => f.length > vuelta); vuelta++) {
    for (const fila of filas) {
      const anuncio = fila[vuelta];
      // Un plato puede ser también de lo más vendido: sale una sola vez.
      if (anuncio && !vistas.has(anuncio.clave) && anuncios.length < MAX_ANUNCIOS) {
        anuncios.push(anuncio);
        vistas.add(anuncio.clave);
      }
    }
  }
  return anuncios;
}

/** ¿Hay algo publicado? Sin nada, la vitrina muestra solo la bienvenida y los atajos. */
export function escaparateVacio(e: Escaparate): boolean {
  return (
    e.destacados.productos.length === 0 &&
    e.comidas.length === 0 &&
    e.negocios.length === 0 &&
    e.servicios.length === 0 &&
    e.propiedades.length === 0 &&
    e.actividades.length === 0 &&
    e.empleos.length === 0
  );
}
