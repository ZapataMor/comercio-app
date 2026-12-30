/**
 * El recorrido por calles de un viaje. Con una parada en el camino son dos
 * tramos seguidos, unidos en una sola línea.
 */
import { calcularRuta, Coordenadas, Ruta, Viaje } from './api';

export async function rutaDeViaje(token: string, v: Pick<Viaje, 'origen' | 'destino' | 'parada'>): Promise<Ruta> {
  if (!v.parada) return calcularRuta(token, v.origen, v.destino, 'moto');
  const [ida, resto] = await Promise.all([calcularRuta(token, v.origen, v.parada, 'moto'), calcularRuta(token, v.parada, v.destino, 'moto')]);
  return {
    ...ida,
    distancia_m: ida.distancia_m + resto.distancia_m,
    duracion_s: ida.duracion_s + resto.duracion_s,
    linea: [...ida.linea, ...resto.linea],
    pasos: [...ida.pasos, ...resto.pasos],
  };
}

/** Los puntos que hay que ver en el mapa, en orden. */
export const puntosDe = (v: Pick<Viaje, 'origen' | 'destino' | 'parada'>): Coordenadas[] => [v.origen, ...(v.parada ? [v.parada] : []), v.destino];
