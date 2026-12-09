/**
 * Destinos de Transporte que se eligen con un toque: mi casa, a dónde fui las
 * últimas veces y los sitios conocidos (los manda el servidor).
 *
 * «Mi casa» es la que la persona marcó en este celular; si no ha marcado
 * ninguna, su dirección principal de pedidos. La marcada se guarda solo aquí.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { Coordenadas, DestinosViaje, DestinoViaje, getDestinosViaje } from './api';
import { useAuth } from './AuthContext';
import { distanciaMetros } from './ubicacion';
import { useLectura } from './useLectura';
import { useEnVivo } from './usePolling';

/** Lo que lee el conductor si el destino se marcó en el mapa sin ponerle nombre. */
export const SIN_NOMBRE = 'Punto en el mapa';

/** Más cerca que esto, dos puntos son el mismo sitio. */
const MISMO_SITIO_M = 100;

const claveCasa = (userId: number) => `vitrina.viajes.casa.${userId}`;

// La portada y la pantalla de pedir están abiertas a la vez: al guardar la
// casa en una, la otra se entera.
const oyentes = new Set<() => void>();

export async function guardarCasa(userId: number, punto: Coordenadas): Promise<void> {
  await AsyncStorage.setItem(claveCasa(userId), JSON.stringify({ lat: punto.lat, lng: punto.lng }));
  oyentes.forEach(o => o());
}

async function leerCasa(userId: number): Promise<DestinoViaje | null> {
  try {
    const punto = JSON.parse((await AsyncStorage.getItem(claveCasa(userId))) ?? 'null');
    return typeof punto?.lat === 'number' && typeof punto?.lng === 'number' ? casaEn(punto) : null;
  } catch {
    return null;
  }
}

export const casaEn = (p: Coordenadas): DestinoViaje => ({ nombre: 'Mi casa', detalle: null, icono: 'casa', lat: p.lat, lng: p.lng });

/** Cómo se le dice el destino al conductor («Casa, Centro», «Barrio San José»). */
export function textoDestino(d: DestinoViaje): string {
  const texto =
    d.icono === 'casa'
      ? ['Casa', d.detalle].filter(Boolean).join(', ')
      : d.icono === 'ubicacion' && d.detalle
        ? `${d.detalle} ${d.nombre}`
        : d.icono === 'tienda' && d.detalle
          ? `${d.nombre}, ${d.detalle}`
          : d.detalle || d.nombre;
  return texto.slice(0, 120);
}

/** null mientras llegan. Sin conexión queda al menos «mi casa» (y el mapa). */
export function useDestinosViaje(): DestinosViaje | null {
  const { auth } = useAuth();
  const token = auth?.token ?? '';
  const userId = auth?.user.id;
  const [datos, setDatos] = useState<DestinosViaje | null>(null);
  const [marcada, setMarcada] = useState<DestinoViaje | null>(null);

  const cargar = useCallback(() => {
    getDestinosViaje(token)
      .then(setDatos)
      .catch(() => setDatos(d => d ?? { casa: null, recientes: [], lugares: [] }));
  }, [token]);
  useLectura(cargar, [cargar]);
  // El administrador cambió los sitios en el panel.
  useEnVivo(['ajustes'], cargar);

  useEffect(() => {
    let vigente = true;
    const leer = () => {
      if (!userId) {
        setMarcada(null);
        return;
      }
      leerCasa(userId).then(x => vigente && setMarcada(x));
    };
    leer();
    oyentes.add(leer);
    return () => {
      vigente = false;
      oyentes.delete(leer);
    };
  }, [userId]);

  if (!datos) return null;
  const casa = marcada ?? datos.casa;
  return { ...datos, casa, recientes: datos.recientes.filter(r => !casa || distanciaMetros(casa, r) > MISMO_SITIO_M) };
}
