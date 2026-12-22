/**
 * Abre y cierra la ficha de un producto con su foto volando desde la tarjeta
 * tocada (FotoViajera). Lo usan la vista previa de la búsqueda y la ficha de la
 * tienda: la foto viaja y el resto del modal aparece alrededor con `entrada`.
 *
 * Sin tarjeta que medir, o con «reducir movimiento», queda solo el fundido.
 *
 *   const vuelo = useVueloFoto({ foto, uri, destino, onFotoFuera, onCerrar });
 *   <View {...vuelo.raiz} style={StyleSheet.absoluteFill}>
 *     …modal con opacity `vuelo.entrada`; su foto, con opacidad según `vuelo.puesta`…
 *     {vuelo.capa}
 *   </View>
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import { Easing as Curva, useSharedValue, withTiming } from 'react-native-reanimated';
import { useCapaAbierta } from '../capaAbierta';
import { useReducirMovimiento } from './escaparate/movimiento';
import FotoViajera, { FotoOrigen, IconoSinFoto, Rect, Ruta } from './FotoViajera';

/** Lo que tarda la foto en llegar desde su tarjeta y en regresar (ms). */
const DURACION_IDA = 340;
const DURACION_VUELTA = 280;
/** Si medir o cargar la foto tarda más que esto, el modal abre sin esperarla (ms). */
const ESPERA_FOTO = 250;
/** Con menos que esto de la foto a la vista, no hay qué devolver (la franja con el nombre la tapa). */
const MINIMO_A_LA_VISTA = 58;

/**
 * Dónde está la foto: esperando para salir, volando al modal, puesta en él,
 * volando de regreso, o sin vuelo (el modal entra con su fundido).
 */
type Fase = 'espera' | 'ida' | 'puesta' | 'vuelta' | 'sin';

type Opciones = {
  /** La foto de la tarjeta tocada: sale de ahí y ahí regresa. */
  foto?: FotoOrigen;
  /** La foto que vuela: la misma de la tarjeta, que ya está descargada. */
  uri?: string;
  /** Lo que vuela si no hay foto (por defecto, el de los productos). */
  icono?: IconoSinFoto;
  /** El puesto de la foto en el modal, según el ancho de la pantalla. */
  destino: (ancho: number) => Rect;
  /** true: despegó y la tarjeta deja su puesto vacío; false: la tarjeta la muestra otra vez. */
  onFotoFuera?: (fuera: boolean) => void;
  /** Se llama al terminar la salida. */
  onCerrar: () => void;
};

export function useVueloFoto({ foto, uri, icono, destino, onFotoFuera, onCerrar }: Opciones) {
  useCapaAbierta();
  const reducido = useReducirMovimiento();
  const entrada = useRef(new Animated.Value(0)).current;
  const avance = useSharedValue(0);
  const raiz = useRef<View>(null);
  // La del momento del toque: si el producto cambia en vivo, no cambia en el aire.
  const uriVuelo = useRef(uri).current;
  const [fase, setFase] = useState<Fase>(foto && !reducido ? 'espera' : 'sin');
  const [ruta, setRuta] = useState<Ruta | null>(null);
  const [fotoLista, setFotoLista] = useState(false);
  const [llego, setLlego] = useState(false);
  const cerrando = useRef(false);
  const desplazado = useRef(0);

  /** Mide la tarjeta y el puesto de la foto en el modal, relativos a esta capa. */
  function medirRuta(listo: (r: Ruta) => void) {
    raiz.current?.measureInWindow((x, y, ancho) =>
      foto?.medir(o =>
        listo({ origen: { ...o, x: o.x - x, y: o.y - y }, destino: destino(ancho), tapado: desplazado.current }),
      ),
    );
  }

  /** La foto está lista (o ya se esperó bastante): despega, o abre sin ella si no se pudo medir. */
  const despegar = useRef(() => {});
  despegar.current = () => {
    if (fase !== 'espera' || cerrando.current) return;
    setFase(ruta ? 'ida' : 'sin');
    if (ruta) onFotoFuera?.(true);
  };
  useEffect(() => {
    const espera = setTimeout(() => despegar.current(), ESPERA_FOTO);
    return () => clearTimeout(espera);
  }, []);
  // Sin foto que descargar (el ícono) sale apenas se mide.
  useEffect(() => {
    if (ruta && !uriVuelo) despegar.current();
  }, [ruta, uriVuelo]);

  const abierto = fase !== 'espera';
  useEffect(() => {
    if (!abierto || cerrando.current) return;
    Animated.timing(entrada, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [abierto, entrada]);
  useEffect(() => {
    if (fase !== 'ida') return;
    avance.value = withTiming(1, { duration: DURACION_IDA, easing: Curva.bezier(0.2, 0, 0, 1) });
    const llegada = setTimeout(() => setLlego(true), DURACION_IDA + 40);
    // Si la foto del modal no carga, no se queda esperándola.
    const limite = setTimeout(() => !cerrando.current && setFase('puesta'), DURACION_IDA + 1500);
    return () => {
      clearTimeout(llegada);
      clearTimeout(limite);
    };
  }, [fase, avance]);
  // Al llegar le deja el puesto a la foto del modal, cuando esta ya se ve.
  useEffect(() => {
    if (fase === 'ida' && llego && (fotoLista || !uriVuelo) && !cerrando.current) setFase('puesta');
  }, [fase, llego, fotoLista, uriVuelo]);

  /** `conVuelo: false` cierra solo con el fundido (al agregar, lo que vuela es el paquetito). */
  function cerrar(conVuelo = true) {
    if (cerrando.current) return;
    cerrando.current = true;
    let resuelto = false;
    const sinVuelo = () => {
      if (resuelto) return;
      resuelto = true;
      // La tarjeta recupera su foto ya, mientras el modal se desvanece encima.
      onFotoFuera?.(false);
      Animated.timing(entrada, { toValue: 0, duration: 190, easing: Easing.in(Easing.cubic), useNativeDriver: true })
        .start(() => onCerrar());
    };
    const seVe = !!ruta && desplazado.current < ruta.destino.alto - MINIMO_A_LA_VISTA;
    if (!conVuelo || !seVe || (fase !== 'puesta' && fase !== 'ida')) return sinVuelo();
    // Se mide otra vez: la lista pudo moverse o la tarjeta ya no estar.
    const espera = setTimeout(sinVuelo, 120);
    medirRuta(nueva => {
      if (resuelto) return;
      resuelto = true;
      clearTimeout(espera);
      setRuta(nueva);
      setFase('vuelta');
    });
  }
  const alTerminar = useRef(onCerrar);
  alTerminar.current = onCerrar;
  useEffect(() => {
    if (fase !== 'vuelta') return;
    Animated.timing(entrada, { toValue: 0, duration: DURACION_VUELTA - 40, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    avance.value = withTiming(0, { duration: DURACION_VUELTA, easing: Curva.bezier(0.2, 0, 0, 1) });
    const fin = setTimeout(() => alTerminar.current(), DURACION_VUELTA + 20);
    return () => clearTimeout(fin);
  }, [fase, entrada, avance]);

  return {
    /** 0 = cerrado, 1 = abierto: la opacidad del fondo y del modal. */
    entrada,
    cerrar,
    /** Para la vista que llena la pantalla y contiene al modal. */
    raiz: {
      ref: raiz,
      collapsable: false,
      onLayout: () => {
        if (fase === 'espera' && !ruta) medirRuta(setRuta);
      },
    },
    /** La foto del modal se ve; mientras la otra vuela, su puesto está vacío. */
    puesta: fase === 'puesta' || fase === 'sin',
    /** La foto ya no va a pasar por encima de la X. */
    conX: fase !== 'espera' && fase !== 'ida',
    /** Con vuelo, la del modal aparece de una: la otra ya la está mostrando. */
    fundidoFoto: fase === 'sin' ? 100 : 0,
    alCargarFoto: () => setFotoLista(true),
    /** Va en el onScroll del modal: la foto regresa desde donde se ve. */
    alDesplazar: (y: number) => {
      desplazado.current = Math.max(0, y);
    },
    capa:
      ruta && fase !== 'sin' ? (
        <FotoViajera
          uri={uriVuelo}
          icono={icono}
          ruta={ruta}
          aspecto={foto?.aspecto ?? 1}
          opacidad={foto?.opacidad ?? 1}
          avance={avance}
          visible={fase === 'ida' || fase === 'vuelta'}
          onLista={() => despegar.current()}
        />
      ) : null,
  };
}
