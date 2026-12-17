/**
 * Notificaciones tipo "toast" con estilo de la app.
 * Aparecen a la derecha, justo debajo de la topbar (para no tapar sus botones),
 * de forma temporal: su borde se llena de izquierda a derecha como una barra de
 * carga y, al llenarse, se cierran solas. También se quitan deslizándolas
 * hacia la derecha (ver AvisoTemporal).
 * Reemplazan a los `Alert.alert` genéricos para avisos; las confirmaciones van
 * con `useConfirmar` (components/Confirmacion).
 *
 * Todos los avisos de esa esquina van en una sola pila, uno debajo del otro en
 * el orden en que llegan (el más nuevo abajo); cuando uno se va, los de abajo
 * suben. Los avisos propios que no son un toast (por ejemplo, el pedido nuevo
 * de una tienda, AvisoPedidoTienda) entran a la misma pila con `fijar` y salen
 * con `soltar`: así nunca se tapan entre sí.
 *
 * Uso:
 *   const toast = useToast();
 *   toast.exito('Listo', 'Negocio actualizado.');
 *   toast.error('No se pudo guardar', mensaje);
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colores, font, makeStyles, radius, useTheme } from './theme';
import AvisoTemporal from './components/AvisoTemporal';
import { animarDespliegue } from './components/anim';
import { ALTO_CONTENIDO_HEADER, altoBarraEstado } from './components/HeaderVitrina';
import { avisarTropiezo } from './tutorial/tropiezos';
import { MENSAJE_SESION_CERRADA } from './formErrors';

/** `ayuda`: «¿No sabes cómo hacer algo?» (ver tutorial/BotonAyuda); se toca para abrirla. */
type Tipo = 'exito' | 'error' | 'info' | 'ayuda';

/** Un aviso que se toca: hace algo y se cierra. `alCerrar`: se fue solo o lo deslizaron. */
type OpcionesAccion = { alTocar: () => void; alCerrar?: () => void; duracion?: number };

type ToastItem = { id: number; tipo: Tipo; titulo: string; mensaje?: string } & Partial<OpcionesAccion>;

/** Aviso propio en la pila (no se cierra solo): lo pone y lo quita quien lo fijó. */
type FijoItem = { id: number; tipo: 'fijo'; clave: string; contenido: React.ReactNode };

type ItemPila = ToastItem | FijoItem;

type ToastApi = {
  mostrar: (tipo: Tipo, titulo: string, mensaje?: string) => void;
  exito: (titulo: string, mensaje?: string) => void;
  error: (titulo: string, mensaje?: string) => void;
  info: (titulo: string, mensaje?: string) => void;
  /**
   * Algo que pasó mientras la persona mira la app (un push): sin sonido, y si
   * trae `alTocar`, al tocarlo abre lo suyo (por ejemplo, el pedido).
   */
  avisar: (tipo: Exclude<Tipo, 'ayuda'>, titulo: string, mensaje?: string, alTocar?: () => void) => void;
  /** Aviso que se toca (arriba a la derecha, con los demás). Devuelve su id. */
  ayuda: (titulo: string, mensaje: string, opciones: OpcionesAccion) => number;
  /** Quita un aviso sin avisar a su `alCerrar`. */
  quitar: (id: number) => void;
  /**
   * Pone (o actualiza, sin cambiarlo de puesto) un aviso propio en la pila,
   * identificado por `clave`. Sigue ahí hasta `soltar(clave)`.
   */
  fijar: (clave: string, contenido: React.ReactNode) => void;
  soltar: (clave: string) => void;
};

const noop = () => {};
const ToastContext = createContext<ToastApi>({
  mostrar: noop,
  exito: noop,
  error: noop,
  info: noop,
  avisar: noop,
  ayuda: () => 0,
  quitar: noop,
  fijar: noop,
  soltar: noop,
});

/** ms visible antes de cerrarse solo (lo que tarda en llenarse el borde). */
export const DURACION_TOAST = 4000;

/**
 * Cuánto se queda un aviso: el mínimo para los cortos y más tiempo para los
 * largos, para que alcance a leerse completo (unos 15 caracteres por segundo).
 */
export function duracionToast(titulo: string, mensaje?: string) {
  const letras = titulo.length + (mensaje?.length ?? 0);
  return Math.min(9000, Math.max(DURACION_TOAST, 1500 + letras * 65));
}


export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ItemPila[]>([]);
  const idRef = useRef(0);

  const quitar = useCallback((id: number) => {
    setItems(prev => {
      if (!prev.some(t => t.id === id)) return prev;
      // Los de abajo suben un puesto, deslizándose.
      animarDespliegue();
      return prev.filter(t => t.id !== id);
    });
  }, []);

  const fijar = useCallback((clave: string, contenido: React.ReactNode) => {
    setItems(prev => {
      const i = prev.findIndex(t => t.tipo === 'fijo' && t.clave === clave);
      if (i < 0) return [...prev, { id: ++idRef.current, tipo: 'fijo', clave, contenido }];
      const copia = prev.slice();
      copia[i] = { ...(prev[i] as FijoItem), contenido };
      return copia;
    });
  }, []);

  const soltar = useCallback((clave: string) => {
    setItems(prev => {
      if (!prev.some(t => t.tipo === 'fijo' && t.clave === clave)) return prev;
      animarDespliegue();
      return prev.filter(t => !(t.tipo === 'fijo' && t.clave === clave));
    });
  }, []);

  const mostrar = useCallback((tipo: Tipo, titulo: string, mensaje?: string) => {
    // Sesión cerrada (401): la app ya lleva al acceso; el aviso sobra.
    if (tipo === 'error' && mensaje === MENSAJE_SESION_CERRADA) return;
    const id = ++idRef.current;
    setItems(prev => [...prev, { id, tipo, titulo, mensaje }]);
    // Errores seguidos: quizá no sabe cómo seguir (se le ofrece la ayuda).
    if (tipo === 'error') avisarTropiezo({ tipo: 'error' });
  }, []);

  const ayuda = useCallback((titulo: string, mensaje: string, opciones: OpcionesAccion) => {
    const id = ++idRef.current;
    setItems(prev => [...prev, { id, tipo: 'ayuda', titulo, mensaje, ...opciones }]);
    return id;
  }, []);

  // No cuenta como tropiezo: un pedido cancelado no es un error de quien usa la app.
  const avisar = useCallback((tipo: Exclude<Tipo, 'ayuda'>, titulo: string, mensaje?: string, alTocar?: () => void) => {
    const id = ++idRef.current;
    setItems(prev => [...prev, { id, tipo, titulo, mensaje, alTocar }]);
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      mostrar,
      exito: (t, m) => mostrar('exito', t, m),
      error: (t, m) => mostrar('error', t, m),
      info: (t, m) => mostrar('info', t, m),
      avisar,
      ayuda,
      quitar,
      fijar,
      soltar,
    }),
    [mostrar, avisar, ayuda, quitar, fijar, soltar],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <Overlay items={items} quitar={quitar} />
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

// ---------------------------------------------------------------------------

function Overlay({ items, quitar }: { items: ItemPila[]; quitar: (id: number) => void }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  if (items.length === 0) {
    return null;
  }
  return (
    // box-none: los toques entre avisos pasan a la pantalla; sobre un aviso, lo deslizan.
    <View style={[styles.overlay, { top: altoBarraEstado(insets.top) + ALTO_CONTENIDO_HEADER + 8 }]} pointerEvents="box-none">
      {items.map(item => (
        // El puesto va en esta vista simple: LayoutAnimation la sube sin tocar
        // el fundido (driver nativo) del aviso que lleva adentro.
        <View key={item.id} style={styles.puesto} pointerEvents="box-none">
          {item.tipo === 'fijo' ? (
            <Entrada>{item.contenido}</Entrada>
          ) : (
            <Tarjeta item={item} onClose={quitar} />
          )}
        </View>
      ))}
    </View>
  );
}

/** Aparece como los toast: fundido y una bajada corta. */
function Entrada({ children }: { children: React.ReactNode }) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, [anim]);
  const translateY = useRef(anim.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] })).current;
  return <Animated.View style={{ opacity: anim, transform: [{ translateY }] }}>{children}</Animated.View>;
}

function estilosToast(c: Colores): Record<Tipo, { color: string; icono: string }> {
  return {
    exito: { color: c.success, icono: '✓' },
    error: { color: c.danger, icono: '!' },
    info: { color: c.brand, icono: 'i' },
    ayuda: { color: c.accent, icono: '?' },
  };
}

function Tarjeta({ item, onClose }: { item: ToastItem; onClose: (id: number) => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  const anim = useRef(new Animated.Value(0)).current; // 0 oculto, 1 visible

  useEffect(() => {
    Animated.timing(anim, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, [anim]);

  // Se llenó el borde: se desvanece. Deslizado: ya salió de la pantalla.
  const cerrar = (motivo: 'tiempo' | 'deslizado') => {
    item.alCerrar?.();
    if (motivo === 'deslizado') {
      onClose(item.id);
      return;
    }
    Animated.timing(anim, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => onClose(item.id));
  };

  const estilo = estilosToast(c)[item.tipo];
  const translateY = useRef(anim.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] })).current;

  return (
    <Animated.View style={[styles.envoltura, { opacity: anim, transform: [{ translateY }] }]}>
     <AvisoTemporal
      duracion={item.duracion ?? duracionToast(item.titulo, item.mensaje)}
      onCerrar={cerrar}
      color={estilo.color}
      radio={radius.sm}
      style={styles.toast}
      contenidoStyle={styles.contenido}>
      <View style={[styles.barra, { backgroundColor: estilo.color }]} />
      <View style={[styles.iconoBox, { backgroundColor: estilo.color }]}>
        <Text style={styles.icono}>{estilo.icono}</Text>
      </View>
      <Pressable
        style={styles.texto}
        disabled={!item.alTocar}
        accessibilityRole={item.alTocar ? 'button' : undefined}
        onPress={() => {
          // Se toca: hace lo suyo y se va (sin contar como cerrado sin usar).
          item.alTocar?.();
          onClose(item.id);
        }}>
        {/* Sin cortar: el aviso crece hacia abajo hasta mostrar todo el texto. */}
        <Text style={styles.titulo} numberOfLines={3}>
          {item.titulo}
        </Text>
        {!!item.mensaje && (
          <Text style={[styles.mensaje, item.alTocar && styles.mensajeAccion]} numberOfLines={6}>
            {item.mensaje}
          </Text>
        )}
      </Pressable>
     </AvisoTemporal>
    </Animated.View>
  );
}

/** Ancho máximo del aviso (en un teléfono, unos dos tercios de la pantalla). */
const ANCHO_MAXIMO = 340;

const useStyles = makeStyles((c, shadow) => ({
  overlay: {
    position: 'absolute',
    right: 12,
    left: 12,
    zIndex: 1000,
    alignItems: 'flex-end',
  },
  // Compacto: mide lo que pide su texto, hasta ANCHO_MAXIMO, pegado a la
  // derecha bajo la barra. Sin ancho fijo: con uno pequeño el texto quedaba
  // cortado en «...»; aquí el texto largo baja de línea.
  puesto: { alignItems: 'flex-end', alignSelf: 'stretch' },
  envoltura: { marginBottom: 8, maxWidth: ANCHO_MAXIMO },
  toast: {
    ...shadow.card,
    shadowRadius: 10,
    elevation: 4,
  },
  contenido: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingRight: 12,
  },
  barra: { width: 4, alignSelf: 'stretch' },
  iconoBox: {
    width: 20,
    height: 20,
    borderRadius: 10,
    marginHorizontal: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icono: { color: c.onBrand, fontWeight: '900', fontSize: 11 },
  // flexShrink y no flex: 1, para que el aviso pueda medir menos que el máximo.
  texto: { flexShrink: 1 },
  titulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 13.5, lineHeight: 18 },
  mensaje: { color: c.text, fontSize: 12.5, lineHeight: 17, marginTop: 1, fontFamily: font.regular },
  mensajeAccion: { color: c.goldText, fontFamily: font.semibold },
}));
