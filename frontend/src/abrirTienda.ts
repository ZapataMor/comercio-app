import { getCatalogo, OpcionesCatalogo } from './api';

type Seccion = NonNullable<OpcionesCatalogo['seccion']>;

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
