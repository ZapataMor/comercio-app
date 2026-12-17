/**
 * Módulos de la app que el administrador enciende o apaga en el panel web
 * (Módulos de la app): Productos, Servicios, Propiedades, Empleos, Transporte
 * y Actividades. Uno apagado no sale en la barra de Explorar ni en «Mi
 * espacio». Se leen de /api/ajustes (también sin cuenta) al montar la pantalla
 * y al volver a la app; mientras no llegan, todos se ven.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { escucharModuloApagado, getModulos } from './api';
import { useAuth } from './AuthContext';
import { SeccionCatalogo } from './navTypes';
import { useEnVivo } from './usePolling';

export const MODULOS: SeccionCatalogo[] = ['productos', 'servicios', 'propiedades', 'empleos', 'transporte', 'actividades'];

export type EstadoModulos = Record<SeccionCatalogo, boolean>;

const TODOS: EstadoModulos = { productos: true, servicios: true, propiedades: true, empleos: true, transporte: true, actividades: true };

// Lo último que llegó, compartido por todas las pantallas.
let estado: EstadoModulos = TODOS;
const oyentes = new Set<() => void>();

/** Lo último que llegó (o todos encendidos). */
export const leerModulos = (): EstadoModulos => estado;

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}

function publicar(nuevo: EstadoModulos) {
  estado = nuevo;
  oyentes.forEach(o => o());
}

// Una pantalla pidió algo de un módulo que el servidor dice apagado: se esconde ya.
escucharModuloApagado(modulo => {
  const clave = MODULOS.find(m => m === modulo);
  if (!clave || !estado[clave]) return;
  const nuevo = { ...estado, [clave]: false };
  if (MODULOS.some(m => nuevo[m])) publicar(nuevo);
});

/** Lee del servidor y avisa si algo cambió (sin red, queda lo de antes). */
export async function refrescarModulos(token: string): Promise<void> {
  try {
    const m = await getModulos(token);
    const nuevo = { ...TODOS };
    MODULOS.forEach(clave => {
      if (m[clave] === false) nuevo[clave] = false;
    });
    // Apagarlos todos no se puede desde el panel: si llegara así, se ignora.
    if (!MODULOS.some(clave => nuevo[clave])) return;
    if (MODULOS.every(clave => nuevo[clave] === estado[clave])) return;
    publicar(nuevo);
  } catch {
    // Sin conexión: se queda con lo último que llegó.
  }
}

/** El estado de cada módulo; lo refresca al montar y al volver a la app. */
export function useModulos(): EstadoModulos {
  const token = useAuth().auth?.token ?? '';
  useEffect(() => {
    refrescarModulos(token);
    const sub = AppState.addEventListener('change', e => e === 'active' && refrescarModulos(token));
    return () => sub.remove();
  }, [token]);
  // El administrador los cambió en el panel: se ve sin cerrar la app.
  useEnVivo(['ajustes'], () => refrescarModulos(token));
  return useSyncExternalStore(suscribir, leerModulos);
}

/** La sección pedida si está encendida; si no, la primera que lo esté. */
export function seccionVisible(seccion: SeccionCatalogo, modulos: EstadoModulos): SeccionCatalogo {
  return modulos[seccion] ? seccion : MODULOS.find(m => modulos[m]) ?? seccion;
}

/** Solo para las pruebas: vuelve a todos encendidos. */
export function reiniciarModulos() {
  estado = TODOS;
}
