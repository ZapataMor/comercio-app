import { getCatalogo, Negocio, OpcionesCatalogo, TarjetaNegocio } from './api';

type Seccion = NonNullable<OpcionesCatalogo['seccion']>;

/** Lo que la tarjeta ya sabe de la tienda, para que abra con sus datos puestos. */
export function previaTienda({ abierto, ...n }: TarjetaNegocio): Negocio | undefined {
  // Un servidor anterior solo manda la tarjeta.
  if (n.descripcion === undefined || !n.categorias) return undefined;
  return {
    ...n,
    descripcion: n.descripcion,
    categorias: n.categorias,
    categoria: n.categoria ?? null,
    direccion: n.direccion ?? null,
    telefono: null,
    activo: abierto,
    estado_texto: n.estado_texto as Negocio['estado_texto'],
    imagen_tarjeta: n.imagen,
  };
}

// El toque puede adelantarse al montaje de la pantalla. Solo se entrega
// una vez, a esa tienda y sesión. Nunca se reutiliza al volver o refrescar.
let pendiente: {
  token: string;
  id: number;
  seccion: Seccion;
  lectura: ReturnType<typeof getCatalogo>;
  caducidad: ReturnType<typeof setTimeout>;
} | null = null;

export function adelantarTienda(token: string, id: number, seccion: Seccion) {
  const lectura = getCatalogo(token, id, { seccion, paginas: 1 });
  const olvidar = () => {
    if (pendiente?.lectura !== lectura) return;
    clearTimeout(pendiente.caducidad);
    pendiente = null;
  };
  // Si se canceló la navegación no retenemos ni datos ni errores.
  if (pendiente) clearTimeout(pendiente.caducidad);
  pendiente = { token, id, seccion, lectura, caducidad: setTimeout(olvidar, 1500) };
  lectura.catch(olvidar);
}

export function abrirTienda(token: string, id: number, opciones: OpcionesCatalogo) {
  if (pendiente && pendiente.token === token && pendiente.id === id && pendiente.seccion === opciones.seccion
    && opciones.paginas === 1 && opciones.productoId == null && opciones.servicioId == null) {
    const { lectura } = pendiente;
    clearTimeout(pendiente.caducidad);
    pendiente = null;
    return lectura;
  }
  return getCatalogo(token, id, opciones);
}
