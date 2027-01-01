/**
 * Botón atrás de Android para una ficha abierta sobre una pantalla. Solo
 * responde con esa pantalla al frente: si desde la ficha se pasó a otra (el
 * carrito), el atrás es de esa otra y la ficha sigue abierta al volver.
 */
import { NavigationContext } from '@react-navigation/native';
import { useContext, useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

export function useAtras(cerrar: () => void) {
  const navigation = useContext(NavigationContext);
  const ref = useRef({ cerrar, navigation });
  ref.current = { cerrar, navigation };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (ref.current.navigation?.isFocused?.() === false) return false;
      ref.current.cerrar();
      return true;
    });
    return () => sub.remove();
  }, []);
}
