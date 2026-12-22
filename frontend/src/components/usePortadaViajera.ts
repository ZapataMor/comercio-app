/**
 * Lo que hace una pantalla cuya foto llega volando desde Explorar (tienda o
 * propiedad): avisar que apareció, devolver la foto al volver y dejar ver la
 * lista por detrás mientras los detalles bajan. Ver VueloPortada.
 */
import { NavigationProp } from '@react-navigation/native';
import { NativeStackNavigationEventMap, NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { RefObject, useEffect, useRef } from 'react';
import { RootStackParamList } from '../navTypes';
import { useTheme } from '../theme';
import {
  avisarPortada,
  avisarTiendaAparece,
  ClavePortada,
  olvidarPortada,
  regresarPortada,
  useEscenaEnMovimiento,
  usePortadaEnVuelo,
  useTiendaCerrando,
} from './VueloPortada';

type Navegacion = NavigationProp<
  RootStackParamList, keyof RootStackParamList, undefined, any, NativeStackNavigationOptions, NativeStackNavigationEventMap
>;

type Opciones = {
  /** Lo que se ha desplazado la pantalla. */
  desplazado: RefObject<number>;
  /** Hay algo encima, o se ve otra foto: se cierra sin devolverla. */
  sinRegreso: RefObject<boolean>;
  /** Ya está la cabecera adonde llega la foto, y si tiene foto que cargar. */
  conCabecera: boolean;
  conPortada: boolean;
  /** No cargó: no hay cabecera adonde llegar. */
  conError: boolean;
  /** El aire de abajo que lleva la pantalla (la barra de navegación del sistema). */
  espacioAbajo: number;
};

export function usePortadaViajera(
  navigation: Navegacion,
  clave: ClavePortada,
  { desplazado, sinRegreso, conCabecera, conPortada, conError, espacioAbajo }: Opciones,
) {
  const { c } = useTheme();
  const enVuelo = usePortadaEnVuelo(clave);
  const enMovimiento = useEscenaEnMovimiento(clave);
  // Al volver, los detalles siguen bajando hasta salir de la pantalla y se ve la lista detrás.
  const cerrando = useTiendaCerrando(clave);
  const seCerraba = useRef(false);
  useEffect(() => {
    if (!cerrando && !seCerraba.current) return;
    seCerraba.current = cerrando;
    navigation.setOptions({
      contentStyle: { backgroundColor: cerrando ? 'transparent' : c.bg, paddingBottom: espacioAbajo },
    });
  }, [cerrando, navigation, espacioAbajo, c.bg]);

  useEffect(() => {
    const quitar = navigation.addListener?.('beforeRemove', e => {
      const { action } = e.data;
      if (action.type !== 'GO_BACK' || sinRegreso.current) return;
      // La pantalla se cierra un momento después, cuando la foto y los detalles ya van bajando.
      const cerrar = () => navigation.isFocused() && navigation.dispatch(action);
      if (regresarPortada(clave, desplazado.current, cerrar)) e.preventDefault();
    });
    const quitarAparece = navigation.addListener?.('transitionStart', e => {
      if (!e.data.closing) avisarTiendaAparece(clave);
    });
    return () => {
      quitar?.();
      quitarAparece?.();
      olvidarPortada(clave);
    };
  }, [navigation, clave, desplazado, sinRegreso]);

  useEffect(() => {
    if (conError) olvidarPortada(clave);
  }, [clave, conError]);

  // La cabecera carga su foto y releva a la que voló; si no carga, igual sigue.
  useEffect(() => {
    if (!conCabecera) return;
    const tope = setTimeout(() => avisarPortada(clave), conPortada ? 1500 : 0);
    return () => clearTimeout(tope);
  }, [clave, conCabecera, conPortada]);

  return { enVuelo, enMovimiento, cerrando };
}
