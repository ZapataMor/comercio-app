/**
 * Si el panel de todos los catálogos (el «+» de la barra de Explorar) está
 * abierto. Lo leen los botones flotantes Carrito y Mis pedidos para apartarse:
 * el panel crece hacia arriba justo donde ellos flotan.
 *
 * `aperturaPanel` va de 0 (cerrado) a 1 (abierto) con el mismo resorte del
 * panel, en el hilo nativo; `usePanelCatalogosAbierto` dice si recibe toques.
 */
import { useEffect, useState } from 'react';
import { Animated } from 'react-native';

export const aperturaPanel = new Animated.Value(0);

let abierto = false;
const oyentes = new Set<(v: boolean) => void>();

export function avisarPanelCatalogos(valor: boolean) {
  if (abierto === valor) return;
  abierto = valor;
  oyentes.forEach(o => o(valor));
}

export function usePanelCatalogosAbierto() {
  const [valor, setValor] = useState(abierto);
  useEffect(() => {
    oyentes.add(setValor);
    setValor(abierto);
    return () => {
      oyentes.delete(setValor);
    };
  }, []);
  return valor;
}
