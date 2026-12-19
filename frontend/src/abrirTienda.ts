import { getCatalogo, OpcionesCatalogo } from './api';

type Seccion = NonNullable<OpcionesCatalogo['seccion']>;

// El toque puede adelantarse al montaje de la pantalla. Solo se entrega
// una vez, a esa tienda y sesión. Nunca se reutiliza al volver o refrescar.
let pendiente: {
  token: string;
  id: number;
  seccion: Seccion;
  lectura: ReturnType<typeof getCatalogo>;
} | null = null;

export function adelantarTienda(token: string, id: number, seccion: Seccion) {
  const lectura = getCatalogo(token, id, { seccion, paginas: 1 });
  pendiente = { token, id, seccion, lectura };
  const olvidar = () => {
    if (pendiente?.lectura === lectura) pendiente = null;
  };
  // Si se canceló la navegación no retenemos ni datos ni errores.
  lectura.catch(olvidar);
  setTimeout(olvidar, 1500);
}

export function abrirTienda(token: string, id: number, opciones: OpcionesCatalogo) {
  if (pendiente && pendiente.token === token && pendiente.id === id && pendiente.seccion === opciones.seccion
    && opciones.paginas === 1 && opciones.productoId == null && opciones.servicioId == null) {
    const { lectura } = pendiente;
    pendiente = null;
    return lectura;
  }
  return getCatalogo(token, id, opciones);
}
