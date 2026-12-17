/**
 * En la primera pantalla (la que no tiene a dónde volver), un Atrás suelto
 * —a veces un gesto desde el borde al recorrer una lista— cerraba la app sin
 * avisar. Ahora el primero muestra un aviso y solo el segundo, mientras el
 * aviso sigue a la vista, deja salir.
 *
 * Va montado ANTES que la navegación: Android llama a los manejadores de Atrás
 * del último registrado al primero, así que este corre al final, cuando ni un
 * menú, ni una ficha, ni la navegación usaron el Atrás.
 */
import { useEffect } from 'react';
import { BackHandler } from 'react-native';
import { navigationRef } from '../RootNavigation';
import { duracionToast, useToast } from '../Toast';

export const TEXTO_SALIR = 'Vuelve atrás otra vez para salir';

export default function SalirConDobleAtras() {
  const toast = useToast();

  useEffect(() => {
    let avisadoEn = 0;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // Por si acaso: con una pantalla a la que volver, que lo haga la navegación.
      if (navigationRef.isReady() && navigationRef.canGoBack()) return false;
      const ahora = Date.now();
      if (ahora - avisadoEn < duracionToast(TEXTO_SALIR)) return false;
      avisadoEn = ahora;
      toast.info(TEXTO_SALIR);
      return true;
    });
    return () => sub.remove();
  }, [toast]);

  return null;
}
