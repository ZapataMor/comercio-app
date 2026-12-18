/**
 * Solo en la app de desarrollo: recuerda en qué pantallas iba y lo que estaba
 * haciendo en ellas, para que una recarga completa (Metro al cambiar código,
 * reinstalar el APK, el vigilante que relanza la app) vuelva al mismo punto
 * en vez de empezar de cero.
 *
 * - La pila de pantallas (con sus parámetros) la guarda App.tsx con
 *   `guardarNavegacion` y la lee con `leerRecuerdo` antes de montar el
 *   navegador.
 * - Lo que cada pantalla va eligiendo (texto buscado, filtros, formulario) se
 *   guarda con `useEstadoPantalla`, que es un `useState` atado a la ruta: la
 *   clave de la ruta se conserva al restaurar la pila, así que cada pantalla
 *   recupera lo suyo.
 *
 * En el APK de pruebas y en producción no hace nada (`useEstadoPantalla` es un
 * `useState` normal): ahí la app arranca siempre en su pantalla de inicio.
 * El carrito no pasa por aquí: CartContext ya lo guarda en el teléfono.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { InitialState, NavigationRouteContext, NavigationState, PartialState } from '@react-navigation/native';
import { Dispatch, SetStateAction, useCallback, useContext, useRef, useState } from 'react';

// En Jest __DEV__ también es true: allí cada prueba arranca de cero.
const enJest = !!(globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.JEST_WORKER_ID;
export const RECORDAR_PANTALLAS = __DEV__ && !enJest;

const CLAVE = 'dev:recordar-pantallas';
/** Pasado este tiempo sin usar la app, arranca de nuevo en su inicio. */
const VIGENCIA_MS = 2 * 60 * 60 * 1000;
const ESPERA_GUARDAR_MS = 400;

type Recuerdo = {
  /** Navegador del que es la pila (cuenta y fase: ver la key de NavigationContainer). */
  contenedor: string;
  navegacion?: NavigationState;
  /** Estado de cada pantalla, por `${clave de ruta}:${nombre}`. */
  estados: Record<string, unknown>;
  guardado: number;
};

let contenedorActual: string | null = null;
let navegacion: NavigationState | undefined;
const estados = new Map<string, unknown>();
let temporizador: ReturnType<typeof setTimeout> | null = null;

/** Las claves de todas las rutas de la pila, también las anidadas. */
function clavesDeRutas(estado: NavigationState | PartialState<NavigationState> | undefined, claves = new Set<string>()) {
  for (const ruta of estado?.routes ?? []) {
    if (ruta.key) claves.add(ruta.key);
    clavesDeRutas(ruta.state as NavigationState | undefined, claves);
  }
  return claves;
}

function programarGuardado() {
  if (!RECORDAR_PANTALLAS || contenedorActual == null) return;
  if (temporizador) clearTimeout(temporizador);
  temporizador = setTimeout(() => {
    temporizador = null;
    if (contenedorActual == null) return;
    // Lo de pantallas que ya se cerraron no se guarda.
    const vivas = clavesDeRutas(navegacion);
    const guardar: Record<string, unknown> = {};
    estados.forEach((valor, clave) => {
      if (vivas.has(clave.slice(0, clave.indexOf(':')))) guardar[clave] = valor;
    });
    const recuerdo: Recuerdo = { contenedor: contenedorActual, navegacion, estados: guardar, guardado: Date.now() };
    AsyncStorage.setItem(CLAVE, JSON.stringify(recuerdo)).catch(() => {});
  }, ESPERA_GUARDAR_MS);
}

/**
 * Lee lo guardado para este navegador (misma cuenta y fase) y deja listos los
 * estados de las pantallas. Devuelve la pila para `initialState`, o undefined
 * si no hay nada que restaurar.
 */
export async function leerRecuerdo(contenedor: string): Promise<InitialState | undefined> {
  contenedorActual = contenedor;
  navegacion = undefined;
  estados.clear();
  if (!RECORDAR_PANTALLAS) return undefined;
  try {
    const raw = await AsyncStorage.getItem(CLAVE);
    if (!raw) return undefined;
    const recuerdo = JSON.parse(raw) as Recuerdo;
    if (recuerdo.contenedor !== contenedor || Date.now() - recuerdo.guardado > VIGENCIA_MS) return undefined;
    Object.entries(recuerdo.estados ?? {}).forEach(([clave, valor]) => estados.set(clave, valor));
    navegacion = recuerdo.navegacion;
    return recuerdo.navegacion as InitialState | undefined;
  } catch {
    return undefined;
  }
}

/** La pila cambió (onStateChange del NavigationContainer). */
export function guardarNavegacion(contenedor: string, estado: NavigationState | undefined) {
  if (!RECORDAR_PANTALLAS) return;
  contenedorActual = contenedor;
  navegacion = estado;
  programarGuardado();
}

/**
 * Como `useState`, pero en desarrollo sobrevive a una recarga completa de la
 * app mientras la pantalla siga abierta. Solo para valores que se pueden
 * pasar a JSON. `nombre` debe ser único dentro de la pantalla.
 */
export function useEstadoPantalla<T>(nombre: string, inicial: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const claveRuta = useRuta();
  const clave = `${claveRuta}:${nombre}`;
  const [valor, setValor] = useState<T>(() => {
    if (RECORDAR_PANTALLAS && claveRuta && estados.has(clave)) return estados.get(clave) as T;
    return typeof inicial === 'function' ? (inicial as () => T)() : inicial;
  });
  const claveRef = useRef(clave);
  claveRef.current = clave;
  const cambiar = useCallback<Dispatch<SetStateAction<T>>>(siguiente => {
    setValor(anterior => {
      const nuevo = typeof siguiente === 'function' ? (siguiente as (v: T) => T)(anterior) : siguiente;
      // Sin ruta (fuera de un navegador) la clave empieza en ':' y no se guarda.
      if (RECORDAR_PANTALLAS && !claveRef.current.startsWith(':')) {
        estados.set(claveRef.current, nuevo);
        programarGuardado();
      }
      return nuevo;
    });
  }, []);
  return [valor, cambiar];
}

/** Clave de la ruta actual ('' fuera de un navegador, p. ej. en pruebas). */
function useRuta(): string {
  return useContext(NavigationRouteContext)?.key ?? '';
}
