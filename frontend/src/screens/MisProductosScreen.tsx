import ImagenConCarga from '../components/ImagenConCarga';
import CargaMascota from '../components/mascota/CargaMascota';
import { useLectura } from '../useLectura';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { temasDelNegocio, useEnVivo } from '../usePolling';
import {

  ActivityIndicator,
  Animated,
  Dimensions,
  FlatList,
  Modal,
  PanResponder,
  RefreshControl,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  actualizarProducto,
  CategoriaCatalogo,
  crearProducto,
  cambiarDisponibleProducto,
  eliminarProducto,
  getCategoriasCatalogo,
  getListasSabores,
  getProductos,
  getTiposProducto,
  guardarListaSabores,
  imagenUrl,
  ListaSabores,
  Producto,
  TipoProducto,
  tienePermiso,
} from '../api';
import { useAuth } from '../AuthContext';
import { useNegocio } from '../NegocioContext';
import { FadeInView, PressableScale } from '../components/anim';
import { useConfirmar } from '../components/Confirmacion';
import { Dropdown, DropdownMultiple } from '../components/Dropdown';
import EditorCaracteristicas, { CaracteristicaEditada, caracteristicasFinales, editarCaracteristicas } from '../components/EditorCaracteristicas';
import EditorComida, { DatosComida } from '../components/EditorComida';
import EditorSabores, { datosSabores, DatosSabores, saboresFinales } from '../components/EditorSabores';
import FieldError from '../components/FieldError';
import HojaSabores from '../components/HojaSabores';
import Icon from '../components/Icon';
import ListaAtributos from '../components/ListaAtributos';
import SelectorImagen from '../components/SelectorImagen';
import { FieldErrors, fieldErrorsFromError, messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { Objetivo } from '../tutorial/Objetivo';
import { useToast } from '../Toast';
import { EspacioTecladoModal } from '../components/EspacioTeclado';
import { useHayCambios, useSalirSinGuardar } from '../useSalirSinGuardar';

type Props = NativeStackScreenProps<RootStackParamList, 'MisProductos'>;

/**
 * Unidad de venta tal como la elige el comerciante en la app (3 opciones),
 * mapeada a los campos del backend (`tipo_venta` + `unidad_medida`).
 */
const UNIDADES = [
  { value: 'cantidad', label: 'Cantidad', tipo_venta: 'cantidad', unidad_medida: 'unidad' },
  { value: 'kilos', label: 'Kilos', tipo_venta: 'peso', unidad_medida: 'kg' },
  { value: 'libras', label: 'Libras', tipo_venta: 'peso', unidad_medida: 'libra' },
] as const;
type UnidadKey = (typeof UNIDADES)[number]['value'];

/** Límites del tiempo de preparación o empaque (los mismos del servidor). */
const MINUTOS_MIN = 1;
const MINUTOS_MAX = 240;

function unidadDesdeProducto(p: Producto | null): UnidadKey {
  if (p?.unidad_medida === 'kg') return 'kilos';
  if (p?.unidad_medida === 'libra') return 'libras';
  return 'cantidad';
}

/** El primer error de una lista (ej. "extras.2.precio"), si el servidor lo señaló así. */
function errorDeLista(errores: FieldErrors, prefijo: string) {
  return Object.entries(errores).find(([campo]) => campo.startsWith(prefijo))?.[1];
}

/** «Todos disponibles» o cuáles se acabaron, para verlo sin abrir la hoja. */
function resumenSabores(listas: ListaSabores[]) {
  const agotados = listas.flatMap(l => l.sabores).filter(s => !s.disponible).map(s => s.nombre);
  return agotados.length ? `Se acabó: ${agotados.join(', ')}` : 'Toca aquí cuando se acabe uno';
}

function precioCOP(n: number) {
  return '$' + Math.round(n).toLocaleString('es-CO');
}

/** Precio más alto que guarda el servidor (columna decimal(10,2)). */
const PRECIO_MAX = 99_999_999;

/** Sin tildes ni mayúsculas, para comparar nombres. */
const sinTildes = (texto: string) =>
  texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Lo que el servidor no aceptó de la lista de sabores: sale en su sección. */
class ErrorLista extends Error {}

/** Máximo de categorías globales por producto (igual que el servidor). */
const MAX_CATEGORIAS = 8;

/**
 * Categorías que se proponen para un producto nuevo: las que se llaman como
 * algún tipo del negocio («Panadería», «Droguería» → Medicamentos).
 */
function categoriasSugeridas(categorias: CategoriaCatalogo[], tiposNegocio: string[]): string[] {
  const tipos = new Set(tiposNegocio.map(sinTildes));
  return categorias
    .filter(cat => [cat.nombre, ...(cat.nombres_alternos ?? [])].some(n => tipos.has(sinTildes(n))))
    .map(cat => String(cat.id));
}

/**
 * Catálogo del comerciante: TODOS los productos de su negocio, con el botón
 * "Añadir producto". El tipo de producto (Comida, Medicamento...) se elige en
 * el formulario y define qué atributos se piden.
 */
export default function MisProductosScreen({ navigation }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth!.token;
  const toast = useToast();
  const confirmar = useConfirmar();
  // Catálogo del negocio ACTIVO (una persona puede gestionar varios).
  const { negocio, cargando: cargandoNegocio } = useNegocio();
  const negocioId = negocio?.id ?? null;
  const puedeInventario = tienePermiso(negocio, 'modificar_inventario');

  const [productos, setProductos] = useState<Producto[]>([]);
  const [tipos, setTipos] = useState<TipoProducto[]>([]);
  // Categorías globales (Comida, Bebidas...) que creó el administrador.
  const [categoriasCatalogo, setCategoriasCatalogo] = useState<CategoriaCatalogo[]>([]);
  // Listas de sabores del negocio («Sabores de helado»).
  const [listas, setListas] = useState<ListaSabores[]>([]);
  const [hojaSabores, setHojaSabores] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Formulario (modal).
  const [modal, setModal] = useState(false);
  const [editando, setEditando] = useState<Producto | null>(null);
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [precio, setPrecio] = useState('');
  const [unidad, setUnidad] = useState<UnidadKey>('cantidad');
  const [tipoId, setTipoId] = useState<number | null>(null);
  // Ids (como texto, para el selector) de las categorías globales elegidas.
  const [categoriasIds, setCategoriasIds] = useState<string[]>([]);
  // Otros nombres («bolígrafo» para un lapicero); se remonta como los atributos.
  const [nombresAlternos, setNombresAlternos] = useState<string[]>([]);
  const [alternosIniciales, setAlternosIniciales] = useState<string[]>([]);
  const [atributos, setAtributos] = useState<string[]>([]);
  // Valores con los que se monta ListaAtributos (se limpia al cambiar de tipo).
  const [atributosIniciales, setAtributosIniciales] = useState<string[]>([]);
  // Colores disponibles (solo los tipos con colores: ropa y calzado).
  const [colores, setColores] = useState<string[]>([]);
  const [coloresIniciales, setColoresIniciales] = useState<string[]>([]);
  // Comida: ingredientes (se pueden quitar o van fijos) y extras con precio.
  const [comida, setComida] = useState<DatosComida>({ ingredientes: [], fijos: [], extras: [] });
  const [sabores, setSabores] = useState<DatosSabores>(() => datosSabores(null, []));
  // Lo que el cliente elige (relleno, color, un mensaje…), en cualquier tipo de producto.
  const [caracteristicas, setCaracteristicas] = useState<CaracteristicaEditada[]>([]);
  const [imagenUri, setImagenUri] = useState<string | null>(null);
  const [disponible, setDisponible] = useState(true);
  // false = solo se pide para recoger en la tienda.
  const [domicilio, setDomicilio] = useState(true);
  // Minutos que tarda normalmente: prepararlo (comida) o empacarlo (lo demás).
  const [minutos, setMinutos] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [errores, setErrores] = useState<FieldErrors>({});
  // Productos que se están marcando agotados / disponibles desde la lista.
  const [cambiando, setCambiando] = useState<number[]>([]);

  // Atrás, «Cancelar» o deslizar hacia abajo con el formulario a medias: se
  // pregunta antes de perder lo escrito.
  const hayCambios = useHayCambios(
    JSON.stringify([
      nombre, descripcion, precio, unidad, tipoId, categoriasIds, nombresAlternos, atributos, colores, comida, sabores, caracteristicas,
      imagenUri, disponible, domicilio, minutos,
    ]),
    modal,
  );
  const { preguntar } = useSalirSinGuardar(hayCambios);
  const cerrarFormulario = () => preguntar(() => setModal(false));

  // --- Cierre del formulario deslizando hacia abajo (desde la barra de agarre) ---
  // Espejo de `guardando` para leerlo dentro del PanResponder (se crea una sola
  // vez y capturaría el valor viejo del estado).
  const guardandoRef = useRef(false);
  useEffect(() => {
    guardandoRef.current = guardando;
  }, [guardando]);

  const dragY = useRef(new Animated.Value(0)).current;

  const cerrarDeslizando = useCallback(() => {
    // Termina de deslizar la tarjeta fuera de la pantalla y recién ahí cierra.
    Animated.timing(dragY, {
      toValue: Dimensions.get('window').height,
      duration: 180,
      useNativeDriver: true,
    }).start(() => {
      // OJO: la posición NO se resetea aquí. El Modal todavía reproduce su
      // animación de salida y la tarjeta reaparecería un instante; dragY
      // vuelve a 0 recién al abrir el formulario de nuevo.
      setModal(false);
    });
  }, [dragY]);

  // Lo que pasa al soltar la tarjeta abajo. El PanResponder se crea una sola
  // vez: lee esto por ref para ver si hay cambios en ese momento.
  const alSoltarAbajo = useRef(cerrarDeslizando);
  useEffect(() => {
    alSoltarAbajo.current = () => {
      if (!hayCambios) {
        cerrarDeslizando();
        return;
      }
      Animated.spring(dragY, { toValue: 0, useNativeDriver: true }).start();
      preguntar(cerrarDeslizando);
    };
  });

  const panResponder = useRef(
    PanResponder.create({
      // La zona de agarre no tiene botones, así que reclamamos el gesto desde
      // que el dedo toca (no solo al moverse): más confiable en Android.
      onStartShouldSetPanResponder: () => !guardandoRef.current,
      onMoveShouldSetPanResponder: (_e, g) =>
        !guardandoRef.current && g.dy > 4 && Math.abs(g.dy) > Math.abs(g.dx),
      // Nadie (ScrollView, Modal) puede robarnos el gesto a mitad de arrastre.
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderMove: (_e, g) => {
        if (g.dy > 0) dragY.setValue(g.dy);
      },
      onPanResponderRelease: (_e, g) => {
        if (g.dy > 90 || g.vy > 0.5) {
          alSoltarAbajo.current();
        } else {
          // No alcanzó el umbral: la tarjeta rebota a su lugar.
          Animated.spring(dragY, { toValue: 0, useNativeDriver: true }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(dragY, { toValue: 0, useNativeDriver: true }).start();
      },
    }),
  ).current;

  function limpiarError(campo: string) {
    setErrores(prev => {
      const next = { ...prev };
      delete next[campo];
      return next;
    });
  }

  // 'carga' = al entrar o cambiar de negocio (pantalla de carga); 'refresco' =
  // deslizar hacia abajo; 'silencioso' = tras guardar o eliminar, la lista se
  // actualiza en su sitio sin taparla.
  const cargar = useCallback(
    (modo: 'carga' | 'refresco' | 'silencioso' = 'carga') => {
      if (!negocioId || !puedeInventario) {
        setProductos([]);
        setCargando(false);
        return;
      }
      if (modo === 'carga') setCargando(true);
      if (modo === 'refresco') setRefrescando(true);
      if (modo !== 'silencioso') setError(null);
      // Aparte: los productos no esperan por los sabores.
      getListasSabores(token, negocioId).then(setListas).catch(() => {});
      Promise.all([
        getProductos(token, negocioId, { porPagina: 100 }),
        getTiposProducto(token),
        // Si fallan, el formulario sigue sirviendo sin categorías.
        getCategoriasCatalogo(token).catch(() => [] as CategoriaCatalogo[]),
      ])
        .then(([ps, ts, cats]) => {
          setProductos(ps);
          setTipos(ts);
          setCategoriasCatalogo(cats);
        })
        .catch(e => (modo === 'silencioso' ? toast.error('No se pudo actualizar', e.message) : setError(e.message)))
        .finally(() => {
          setCargando(false);
          setRefrescando(false);
        });
    },
    [token, negocioId, toast, puedeInventario],
  );

  useLectura(() => cargar(), [cargar]);
  // En vivo: lo que otro del equipo agrega, edita o elimina aparece aquí.
  useEnVivo(temasDelNegocio(['catalogo'], negocioId), () => cargar('silencioso'));

  function abrirNuevo() {
    dragY.setValue(0);
    setEditando(null);
    setNombre('');
    setDescripcion('');
    setPrecio('');
    setUnidad('cantidad');
    setTipoId(null);
    setCategoriasIds(categoriasSugeridas(categoriasCatalogo, negocio?.categorias ?? []));
    setNombresAlternos([]);
    setAlternosIniciales([]);
    setAtributos([]);
    setAtributosIniciales([]);
    setColores([]);
    setColoresIniciales([]);
    setComida({ ingredientes: [], fijos: [], extras: [] });
    setSabores(datosSabores(null, listas));
    setCaracteristicas([]);
    setImagenUri(null);
    setDisponible(true);
    setDomicilio(true);
    setMinutos('');
    setErrores({});
    setModal(true);
  }

  function abrirEditar(p: Producto) {
    dragY.setValue(0);
    setEditando(p);
    setNombre(p.nombre);
    setDescripcion(p.descripcion ?? '');
    setPrecio(String(Math.round(p.precio)));
    setUnidad(unidadDesdeProducto(p));
    setTipoId(p.tipo_producto?.id ?? null);
    setCategoriasIds((p.categorias_catalogo ?? []).map(cat => String(cat.id)));
    setNombresAlternos(p.nombres_alternos ?? []);
    setAlternosIniciales(p.nombres_alternos ?? []);
    setAtributos(p.atributos ?? []);
    setAtributosIniciales(p.atributos ?? []);
    setColores(p.colores ?? []);
    setColoresIniciales(p.colores ?? []);
    setComida({ ingredientes: p.atributos ?? [], fijos: p.ingredientes_fijos ?? [], extras: p.extras ?? [] });
    setSabores(datosSabores(p.sabores, listas));
    setCaracteristicas(editarCaracteristicas(p.personalizacion));
    setImagenUri(null);
    setDisponible(p.disponible);
    setDomicilio(p.domicilio ?? true);
    setMinutos(p.minutos_preparacion ? String(p.minutos_preparacion) : '');
    setErrores({});
    setModal(true);
  }

  /** Crea la lista o guarda sus cambios (si los hay) y devuelve su id. */
  async function guardarLista(negocio_id: number, finales: DatosSabores['sabores']): Promise<number> {
    const nombreLista = sabores.nombreLista.trim();
    const actual = listas.find(l => l.id === sabores.listaId);
    if (actual && actual.nombre === nombreLista && JSON.stringify(actual.sabores) === JSON.stringify(finales)) return actual.id;
    try {
      const lista = await guardarListaSabores(token, negocio_id, { nombre: nombreLista, sabores: finales }, sabores.listaId);
      // Si después falla el producto, el siguiente intento no crea otra lista.
      setListas(prev => [...prev.filter(l => l.id !== lista.id), lista].sort((a, b) => a.nombre.localeCompare(b.nombre)));
      setSabores(prev => ({ ...prev, listaId: lista.id, sabores: lista.sabores, escrito: '' }));
      return lista.id;
    } catch (e) {
      // «nombre» aquí es el de la lista, no el del producto.
      const [primero] = Object.values(fieldErrorsFromError(e));
      throw primero ? new ErrorLista(primero) : e;
    }
  }

  async function guardar() {
    setErrores({});
    if (!negocioId) {
      return;
    }
    if (!tipoId) {
      setErrores({ tipo_producto: 'Selecciona el tipo de producto.' });
      return;
    }
    if (!nombre.trim()) {
      setErrores({ nombre: 'El campo nombre es obligatorio.' });
      return;
    }
    // Solo dígitos: en pesos colombianos, sin puntos ni comas.
    if (!/^\d+$/.test(precio)) {
      setErrores({ precio: 'Ingresa el precio en pesos, sin puntos ni comas. Ej: 12000' });
      return;
    }
    const precioNum = Number(precio);
    if (!Number.isSafeInteger(precioNum) || precioNum <= 0) {
      setErrores({ precio: 'El precio debe ser mayor que 0 pesos.' }); return;
    }
    // El mismo tope del servidor (la columna no guarda más).
    if (precioNum > PRECIO_MAX) {
      setErrores({ precio: `El precio no puede pasar de ${precioCOP(PRECIO_MAX)}. Revisa que no le sobren ceros.` }); return;
    }
    const u = UNIDADES.find(x => x.value === unidad)!;
    const esComida = tipos.find(t => t.id === tipoId)?.slug === 'comida';
    const minutosNum = Number(minutos);
    if (!/^\d+$/.test(minutos) || minutosNum < MINUTOS_MIN || minutosNum > MINUTOS_MAX) {
      setErrores({
        minutos_preparacion: `Escribe cuántos minutos tardas en ${esComida ? 'prepararlo' : 'empacarlo'}, entre ${MINUTOS_MIN} y ${MINUTOS_MAX}.`,
      });
      return;
    }
    if (esComida && comida.extras.some(e => e.precio == null)) {
      setErrores({ extras: 'Escribe el precio de cada extra, sin puntos ni comas (0 si es gratis).' });
      return;
    }
    // Atributos limpios: sin espacios sobrantes, vacíos ni repetidos.
    const atributosLimpios = [...new Set((esComida ? comida.ingredientes : atributos).map(a => a.trim()).filter(Boolean))];
    const fijosLimpios = esComida ? comida.fijos.filter(f => atributosLimpios.includes(f)) : [];
    const extrasLimpios = esComida ? comida.extras.map(e => ({ nombre: e.nombre, precio: e.precio ?? 0, con_sabor: sabores.activo && !!e.con_sabor })) : [];
    const listaFinal = saboresFinales(sabores);
    if (sabores.activo && !sabores.nombreLista.trim()) {
      setErrores({ sabores: 'Ponle un nombre a la lista, por ejemplo «Sabores de helado».' });
      return;
    }
    if (sabores.activo && listaFinal.length === 0) {
      setErrores({ sabores: 'Agrega al menos un sabor a la lista.' });
      return;
    }
    const personalizacion = caracteristicasFinales(caracteristicas);
    if (personalizacion.error) {
      setErrores({ personalizacion: personalizacion.error });
      return;
    }
    const coloresLimpios = [...new Set(colores.map(a => a.trim()).filter(Boolean))];
    const alternosLimpios = [...new Set(nombresAlternos.map(a => a.trim()).filter(Boolean))];
    if (categoriasIds.length > MAX_CATEGORIAS) {
      setErrores({ categorias_catalogo: `Elige máximo ${MAX_CATEGORIAS} categorías.` });
      return;
    }
    setGuardando(true);
    try {
      let listaId: number | null = null;
      if (sabores.activo) {
        listaId = await guardarLista(negocioId, listaFinal);
      }
      const body = {
        lista_sabores_id: listaId,
        porciones_sabor: listaId ? sabores.porciones : null,
        unidad_sabor: listaId ? sabores.unidad : null,
        nombre: nombre.trim(),
        descripcion: descripcion.trim() || null,
        precio: precioNum,
        tipo_venta: u.tipo_venta,
        unidad_medida: u.unidad_medida,
        tipo_producto_id: tipoId,
        // null (y no []) para que también se limpien al subir con imagen.
        atributos: atributosLimpios.length ? atributosLimpios : null,
        colores: coloresLimpios.length ? coloresLimpios : null,
        ingredientes_fijos: fijosLimpios.length ? fijosLimpios : null,
        extras: extrasLimpios.length ? extrasLimpios : null,
        personalizacion: personalizacion.lista.length ? personalizacion.lista : null,
        nombres_alternos: alternosLimpios.length ? alternosLimpios : null,
        categorias_catalogo: categoriasIds.length ? categoriasIds.map(Number) : null,
        disponible,
        domicilio,
        minutos_preparacion: minutosNum,
      };
      if (editando) {
        await actualizarProducto(token, negocioId, editando.id, body, imagenUri ?? undefined);
        toast.exito('Listo', 'Producto actualizado.');
      } else {
        await crearProducto(token, negocioId, body, imagenUri ?? undefined);
        toast.exito('Listo', 'Producto creado.');
      }
      setModal(false);
      cargar('silencioso');
    } catch (e) {
      if (e instanceof ErrorLista) {
        setErrores({ sabores: e.message });
        return;
      }
      const campos = fieldErrorsFromError(e, { tipo_producto_id: 'tipo_producto', lista_sabores_id: 'sabores', porciones_sabor: 'sabores' });
      if (Object.keys(campos).length > 0) {
        setErrores(campos);
      } else {
        toast.error('No se pudo guardar', messageFromError(e, 'Error'));
      }
    } finally {
      setGuardando(false);
    }
  }

  /** Agotado ↔ disponible de un toque; si falla, vuelve como estaba. */
  async function alternarDisponible(p: Producto) {
    if (!negocioId || cambiando.includes(p.id)) return;
    const nuevo = !p.disponible;
    setCambiando(prev => [...prev, p.id]);
    setProductos(prev => prev.map(x => (x.id === p.id ? { ...x, disponible: nuevo } : x)));
    try {
      await cambiarDisponibleProducto(token, negocioId, p.id, nuevo);
      toast.exito(
        nuevo ? 'De nuevo a la venta' : 'Marcado como agotado',
        nuevo ? `Los clientes ya pueden pedir "${p.nombre}".` : `Los clientes no verán "${p.nombre}" hasta que lo vuelvas a activar.`,
      );
    } catch (e) {
      setProductos(prev => prev.map(x => (x.id === p.id ? { ...x, disponible: p.disponible } : x)));
      toast.error('No se pudo cambiar', messageFromError(e, 'Error'));
    } finally {
      setCambiando(prev => prev.filter(id => id !== p.id));
    }
  }

  function onEliminar(p: Producto) {
    confirmar({
      icono: 'basura',
      titulo: '¿Eliminar este producto?',
      texto: p.disponible
        ? `"${p.nombre}" se borra de tu catálogo. Si solo se acabó por ahora, mejor toca «Disponible» para marcarlo agotado: así no lo pierdes.`
        : `"${p.nombre}" se borra de tu catálogo. Ya está agotado: los clientes no lo ven y puedes activarlo cuando vuelva.`,
      textoBoton: 'Eliminar producto',
      textoCancelar: 'Cancelar',
      peligro: true,
      accion: async () => {
        try {
          if (!negocioId) {
            return;
          }
          await eliminarProducto(token, negocioId, p.id);
          toast.exito('Eliminado', `"${p.nombre}" se quitó del catálogo.`);
          // Sale de la lista al instante; luego se confirma con el servidor.
          setProductos(prev => prev.filter(x => x.id !== p.id));
          cargar('silencioso');
        } catch (e) {
          toast.error('No se pudo eliminar', e instanceof Error ? e.message : 'Error');
        }
      },
    });
  }

  if (!negocio) {
    if (cargandoNegocio) {
      return <CargaMascota accion="leer" texto="Cargando tu negocio" icono="tienda" />;
    }
    return (
      <View style={styles.sinNegocio}>
        <Icon name="tienda" size={34} color={c.muted} style={styles.sinNegocioIcono} />
        <Text style={[styles.vacio, styles.sinNegocioTxt]}>Aún no tienes un negocio para gestionar productos.</Text>
        <PressableScale style={styles.nuevoBtn} onPress={() => navigation.navigate('MiTienda', { nuevo: true })}>
          <Text style={styles.nuevoTxt}>Crear mi negocio</Text>
        </PressableScale>
      </View>
    );
  }
  if (!puedeInventario) {
    return <View style={styles.sinNegocio}><Text style={styles.sinNegocioTxt}>No tienes permiso para modificar el inventario.</Text></View>;
  }

  if (error) {
    return <Text style={styles.error}>{error}</Text>;
  }

  // Tipo global elegido: define qué sección de atributos muestra el formulario.
  const tipoSeleccionado = tipos.find(t => t.id === tipoId) ?? null;

  return (
    <View style={styles.container}>
      <FlatList
        data={cargando ? [] : productos}
        keyExtractor={p => String(p.id)}
        contentContainerStyle={{ padding: 16 }}
        refreshControl={
          <RefreshControl enabled={!cargando} refreshing={refrescando} onRefresh={() => cargar('refresco')} colors={[c.accent]} tintColor={c.accent} />
        }
        ListHeaderComponent={
          <>
          <Objetivo id="productos.agregar" activo={!cargando}>
            <PressableScale style={styles.nuevoBtn} disabled={cargando} onPress={abrirNuevo}>
              <Text style={styles.nuevoTxt}>+ Añadir producto</Text>
            </PressableScale>
          </Objetivo>
          {listas.length > 0 && !cargando && (
            <PressableScale style={styles.saboresBtn} accessibilityRole="button" onPress={() => setHojaSabores(true)}>
              <View style={styles.itemTexto}>
                <Text style={styles.nombre}>Sabores</Text>
                <Text style={styles.tipo}>{resumenSabores(listas)}</Text>
              </View>
              <Icon name="chevron" size={18} color={c.muted} />
            </PressableScale>
          )}
          </>
        }
        ListEmptyComponent={cargando ? (
          <CargaMascota accion="empacar" texto="Cargando tus productos" />
        ) : (
          <Text style={styles.vacio}>
            {'Aún no tienes productos.\nToca "+ Añadir producto" para crear el primero.'}
          </Text>
        )}
        renderItem={({ item, index }) => (
          <FadeInView delay={Math.min(index, 8) * 40}>
            <Objetivo id="productos.lista" activo={index === 0}>
            <TouchableOpacity style={styles.item} onPress={() => abrirEditar(item)}>
              <View style={styles.thumb}>
                {item.imagen ? (
                  <ImagenConCarga source={{ uri: imagenUrl(item.imagen) }} resizeMethod="resize" style={styles.thumbImg} resizeMode="cover" />
                ) : (
                  <Icon name="caja" size={22} color={c.muted} />
                )}
              </View>
              <View style={styles.itemTexto}>
                <Text style={styles.nombre}>{item.nombre}</Text>
                {item.tipo_producto && <Text style={styles.tipo}>{item.tipo_producto.nombre}</Text>}
                <Text style={styles.precio}>{item.precio_formateado ?? precioCOP(item.precio)}</Text>
                {item.domicilio === false && <Text style={styles.soloRecoger}>Solo para recoger</Text>}
              </View>
              <View style={styles.acciones}>
                {/* Un toque lo marca agotado (o de nuevo disponible). */}
                <TouchableOpacity
                  onPress={() => alternarDisponible(item)}
                  disabled={cambiando.includes(item.id)}
                  hitSlop={8}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: item.disponible }}
                  accessibilityLabel={item.disponible ? `Marcar ${item.nombre} como agotado` : `Volver a vender ${item.nombre}`}
                  style={[styles.estado, item.disponible ? styles.disp : styles.agotado]}>
                  <Text style={[styles.estadoTxt, { color: item.disponible ? c.success : c.danger }]}>
                    {item.disponible ? 'Disponible' : 'Agotado'}
                  </Text>
                  <Text style={styles.estadoAyuda}>{item.disponible ? 'Toca si se acabó' : 'Toca si ya hay'}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => onEliminar(item)} hitSlop={8}>
                  <Icon name="basura" size={18} color={c.danger} />
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
            </Objetivo>
          </FadeInView>
        )}
      />

      {listas.length > 0 && (
        <HojaSabores
          visible={hojaSabores}
          onCerrar={() => setHojaSabores(false)}
          token={token}
          negocioId={negocio.id}
          listas={listas}
          onCambio={setListas}
        />
      )}

      {/* Formulario crear/editar */}
      <Modal visible={modal} animationType="slide" transparent onRequestClose={cerrarFormulario}>
        <EspacioTecladoModal pegado style={styles.modalFondo}>
          <Animated.View style={[styles.modalCard, { transform: [{ translateY: dragY }] }]}>
            {/* Barra de agarre: arrastrar hacia abajo cierra el formulario. */}
            <View style={styles.dragZona} {...panResponder.panHandlers}>
              <View style={styles.dragHandle} />
              <Text style={styles.modalTitulo}>{editando ? 'Editar producto' : 'Nuevo producto'}</Text>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.label}>Tipo de producto *</Text>
              <Dropdown
                valor={tipoId == null ? null : String(tipoId)}
                opciones={tipos.map(t => ({ label: t.nombre, value: String(t.id) }))}
                onChange={v => {
                  setTipoId(Number(v));
                  // Al cambiar de tipo, los atributos anteriores ya no aplican.
                  setAtributos([]);
                  setAtributosIniciales([]);
                  setColores([]);
                  setColoresIniciales([]);
                  setComida({ ingredientes: [], fijos: [], extras: [] });
                  limpiarError('tipo_producto');
                }}
                placeholder="¿Qué vas a vender?"
                disabled={guardando}
              />
              <FieldError mensaje={errores.tipo_producto} />

              <SelectorImagen
                label="Foto del producto"
                uri={imagenUri ?? imagenUrl(editando?.imagen)}
                onSelect={uri => {
                  setImagenUri(uri);
                  limpiarError('imagen');
                }}
                disabled={guardando}
              />
              <FieldError mensaje={errores.imagen} />

              <Text style={styles.label}>Nombre *</Text>
              <TextInput
                style={styles.input}
                value={nombre}
                onChangeText={valor => {
                  setNombre(valor);
                  limpiarError('nombre');
                }}
                placeholder="Ej: Arroz con pollo"
                placeholderTextColor={c.mutedSoft}
                editable={!guardando}
              />
              <FieldError mensaje={errores.nombre} />

              <ListaAtributos
                key={`alternos-${editando?.id ?? 'nuevo'}-${modal}`}
                label="Otros nombres (opcional)"
                textoBoton="Añadir otro nombre"
                placeholder="Ej: Bolígrafo"
                maxLength={60}
                iniciales={alternosIniciales}
                onChange={valores => {
                  setNombresAlternos(valores);
                  limpiarError('nombres_alternos');
                }}
                disabled={guardando}
              />
              <Text style={styles.ayudaGrupo}>
                Cómo más le dicen tus clientes. Ej: a un lapicero también le dicen bolígrafo.
              </Text>
              <FieldError mensaje={errores.nombres_alternos ?? errorDeLista(errores, 'nombres_alternos.')} />

              {categoriasCatalogo.length > 0 && (
                <>
                  <Text style={styles.label}>Categorías (opcional)</Text>
                  <DropdownMultiple
                    titulo="Categorías"
                    valores={categoriasIds}
                    opciones={categoriasCatalogo.map(cat => ({ label: cat.nombre, value: String(cat.id) }))}
                    onChange={valores => {
                      setCategoriasIds(valores);
                      limpiarError('categorias_catalogo');
                    }}
                    placeholder="Elige una o varias"
                    disabled={guardando}
                  />
                  <Text style={styles.ayudaGrupo}>
                    Con ellas te encuentran cuando filtran la búsqueda: Comida, Bebidas…
                  </Text>
                  <FieldError mensaje={errores.categorias_catalogo ?? errorDeLista(errores, 'categorias_catalogo.')} />
                </>
              )}

              <Text style={styles.label}>Descripción</Text>
              <TextInput
                style={[styles.input, styles.area]}
                value={descripcion}
                onChangeText={valor => {
                  setDescripcion(valor);
                  limpiarError('descripcion');
                }}
                placeholder="Opcional"
                placeholderTextColor={c.mutedSoft}
                multiline
                editable={!guardando}
              />
              <FieldError mensaje={errores.descripcion} />

              {/* La ropa se elige por talla y color. */}
              {tipoSeleccionado && (tipoSeleccionado.slug !== 'ropa-y-calzado' || sabores.activo) && (
                <>
                  <EditorSabores
                    valor={sabores}
                    onChange={valor => {
                      setSabores(valor);
                      limpiarError('sabores');
                    }}
                    listas={listas}
                    disabled={guardando}
                  />
                  <FieldError mensaje={errores.sabores ?? errores.unidad_sabor} />
                </>
              )}

              {tipoSeleccionado?.slug === 'comida' && (
                <>
                  <EditorComida
                    key={`comida-${editando?.id ?? 'nuevo'}-${tipoSeleccionado.id}`}
                    ingredientes={editando?.tipo_producto?.id === tipoSeleccionado.id ? editando.atributos : []}
                    fijos={editando?.tipo_producto?.id === tipoSeleccionado.id ? editando.ingredientes_fijos : []}
                    extras={editando?.tipo_producto?.id === tipoSeleccionado.id ? editando.extras : []}
                    onChange={datos => {
                      setComida(datos);
                      limpiarError('extras');
                    }}
                    conSabores={sabores.activo}
                    disabled={guardando}
                  />
                  <FieldError mensaje={errores.atributos ?? errores.extras ?? errorDeLista(errores, 'extras.')} />
                </>
              )}
              {tipoSeleccionado && tipoSeleccionado.slug !== 'comida' && (
                <>
                  <ListaAtributos
                    key={`${editando?.id ?? 'nuevo'}-${tipoSeleccionado.id}`}
                    label={tipoSeleccionado.atributo_label}
                    textoBoton={tipoSeleccionado.atributo_boton}
                    sugerencias={tipoSeleccionado.sugerencias}
                    iniciales={atributosIniciales}
                    onChange={setAtributos}
                    disabled={guardando}
                  />
                  <FieldError mensaje={errores.atributos} />
                  {tipoSeleccionado.sugerencias_colores && (
                    <>
                      <ListaAtributos
                        key={`colores-${editando?.id ?? 'nuevo'}-${tipoSeleccionado.id}`}
                        label="Colores disponibles"
                        textoBoton="Añadir color"
                        sugerencias={tipoSeleccionado.sugerencias_colores}
                        iniciales={coloresIniciales}
                        onChange={setColores}
                        disabled={guardando}
                      />
                      <FieldError mensaje={errores.colores} />
                      <Text style={styles.ayudaGrupo}>
                        El cliente elige una talla y un color al pedir.
                      </Text>
                    </>
                  )}
                </>
              )}

              {tipoSeleccionado && (
                <>
                  <EditorCaracteristicas
                    para="producto"
                    valor={caracteristicas}
                    onChange={valor => {
                      setCaracteristicas(valor);
                      limpiarError('personalizacion');
                    }}
                    otros={productos.filter(p => p.id !== editando?.id)}
                    omitir={tipoSeleccionado.slug === 'ropa-y-calzado' ? ['Color', 'Tamaño', 'Sabor', 'Relleno'] : sabores.activo ? ['Sabor'] : []}
                    disabled={guardando}
                  />
                  <FieldError mensaje={errores.personalizacion} />
                </>
              )}

              <Text style={styles.label}>Precio (COP) *</Text>
              <Text style={styles.ayudaCampo}>
                En pesos colombianos, sin puntos ni comas. Ej: 12000
              </Text>
              <TextInput
                style={styles.input}
                value={precio}
                onChangeText={valor => {
                  // Solo dígitos: se descartan puntos, comas y letras.
                  setPrecio(valor.replace(/[^0-9]/g, ''));
                  limpiarError('precio');
                }}
                placeholder="12000"
                placeholderTextColor={c.mutedSoft}
                keyboardType="number-pad"
                maxLength={9}
                editable={!guardando}
              />
              <FieldError mensaje={errores.precio} />

              <Text style={styles.label}>
                {tipoSeleccionado && tipoSeleccionado.slug !== 'comida' ? 'Tiempo de empaque (minutos) *' : 'Tiempo de preparación (minutos) *'}
              </Text>
              <Text style={styles.ayudaCampo}>
                {tipoSeleccionado && tipoSeleccionado.slug !== 'comida'
                  ? 'Lo que tardas normalmente en empacarlo para entregarlo.'
                  : 'Lo que tardas normalmente en prepararlo.'}
              </Text>
              <TextInput
                style={styles.input}
                value={minutos}
                onChangeText={valor => {
                  setMinutos(valor.replace(/[^0-9]/g, ''));
                  limpiarError('minutos_preparacion');
                }}
                placeholder={tipoSeleccionado && tipoSeleccionado.slug !== 'comida' ? '5' : '15'}
                placeholderTextColor={c.mutedSoft}
                keyboardType="number-pad"
                maxLength={3}
                editable={!guardando}
                accessibilityLabel="Minutos de preparación o empaque"
              />
              <FieldError mensaje={errores.minutos_preparacion} />

              <Text style={styles.label}>Unidad de venta</Text>
              <Dropdown<UnidadKey>
                valor={unidad}
                opciones={UNIDADES.map(u => ({ label: u.label, value: u.value }))}
                onChange={setUnidad}
                disabled={guardando}
              />

              <View style={styles.switchRow}>
                <View style={styles.switchTexto}>
                  <Text style={styles.label}>{disponible ? 'Disponible' : 'Agotado'}</Text>
                  <Text style={styles.ayudaCampo}>
                    {disponible
                      ? 'Apágalo cuando se acabe: los clientes no lo verán hasta que lo vuelvas a encender.'
                      : 'Los clientes no lo ven. Enciéndelo cuando vuelva a haber.'}
                  </Text>
                </View>
                <Switch
                  value={disponible}
                  onValueChange={setDisponible}
                  disabled={guardando}
                  trackColor={{ true: c.accent, false: c.switchOff }}
                  thumbColor={c.switchThumb}
                />
              </View>

              <View style={styles.switchRow}>
                <View style={styles.switchTexto}>
                  <Text style={styles.label}>Disponible para domicilio</Text>
                  <Text style={styles.ayudaCampo}>
                    {negocio.hace_domicilios === false
                      ? 'Tu tienda no hace domicilios: por ahora todo se pide para recoger. Esto cuenta si los activas.'
                      : domicilio
                        ? 'Sí: se puede pedir a domicilio o para recoger.'
                        : 'No: solo se pide para recoger (por ejemplo, si es frágil o muy grande).'}
                  </Text>
                </View>
                <Switch
                  accessibilityLabel="Disponible para domicilio"
                  value={domicilio}
                  onValueChange={setDomicilio}
                  disabled={guardando}
                  trackColor={{ true: c.accent, false: c.switchOff }}
                  thumbColor={c.switchThumb}
                />
              </View>

              <PressableScale
                style={[styles.boton, guardando && { opacity: 0.7 }]}
                onPress={guardar}
                disabled={guardando}>
                {guardando ? (
                  <ActivityIndicator color={c.onBrand} />
                ) : (
                  <Text style={styles.botonTxt}>{editando ? 'Guardar cambios' : 'Crear producto'}</Text>
                )}
              </PressableScale>
              <TouchableOpacity onPress={cerrarFormulario} disabled={guardando}>
                <Text style={styles.cancelar}>Cancelar</Text>
              </TouchableOpacity>
            </ScrollView>
          </Animated.View>
        </EspacioTecladoModal>
      </Modal>
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  sinNegocio: { flex: 1, backgroundColor: c.bg, padding: 24, paddingTop: 60 },
  sinNegocioIcono: { alignSelf: 'center' },
  sinNegocioTxt: { marginTop: 14, marginBottom: 20 },
  nuevoBtn: {
    backgroundColor: c.brand, borderRadius: radius.md, paddingVertical: 14, alignItems: 'center', marginBottom: 14, ...shadow.soft,
  },
  nuevoTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 15 },
  item: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: c.surface, borderRadius: radius.md, padding: 12, marginBottom: 10, ...shadow.low,
  },
  saboresBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: c.surface, borderRadius: radius.md, padding: 14, marginBottom: 14, ...shadow.low,
  },
  thumb: {
    width: 52, height: 52, borderRadius: radius.sm, backgroundColor: c.surface2,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginRight: 12,
  },
  thumbImg: { width: '100%', height: '100%' },
  itemTexto: { flex: 1 },
  nombre: { fontSize: 15, fontFamily: font.semibold, color: c.textStrong },
  tipo: { fontSize: 12, color: c.mutedSoft, marginTop: 2, fontFamily: font.regular },
  precio: { color: c.goldText, marginTop: 4, fontFamily: font.bold },
  soloRecoger: { fontSize: 12, color: c.warning, marginTop: 2, fontFamily: font.semibold },
  acciones: { alignItems: 'flex-end', gap: 8, marginLeft: 8 },
  // Mismo ancho en los dos estados: no salta al tocarlo.
  estado: { alignItems: 'center', minWidth: 112, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.md },
  estadoTxt: { fontSize: 12, fontFamily: font.bold },
  estadoAyuda: { fontSize: 10, fontFamily: font.regular, color: c.muted, marginTop: 1 },
  disp: { backgroundColor: c.successSoft },
  agotado: { backgroundColor: c.dangerSoft },
  vacio: { textAlign: 'center', color: c.muted, marginTop: 40, lineHeight: 20, fontFamily: font.regular },
  error: { color: c.danger, backgroundColor: c.dangerSoft, padding: 12, borderRadius: radius.sm, margin: 20, fontFamily: font.medium },
  // Modal
  // Sin scrim: el fondo de la app queda visible tal cual detrás de la tarjeta.
  modalFondo: { flex: 1, justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: c.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
    padding: 20, maxHeight: '90%', ...shadow.soft,
  },
  // Zona de agarre generosa (incluye el título) para iniciar el gesto fácil.
  dragZona: { paddingTop: 6, paddingBottom: 6, marginTop: -20, marginHorizontal: -20, paddingHorizontal: 20 },
  dragHandle: {
    alignSelf: 'center', width: 44, height: 5, borderRadius: radius.pill,
    backgroundColor: c.borderStrong, marginTop: 8, marginBottom: 12,
  },
  modalTitulo: { fontSize: 18, fontFamily: font.display, color: c.textStrong, marginBottom: 16 },
  label: { fontSize: 13, fontFamily: font.semibold, color: c.text, marginBottom: 6 },
  ayudaCampo: { fontSize: 12, color: c.muted, fontFamily: font.regular, marginBottom: 6 },
  ayudaGrupo: { fontSize: 12, lineHeight: 17, color: c.muted, fontFamily: font.regular, marginBottom: 16 },
  input: {
    borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md,
    paddingHorizontal: 14, paddingVertical: 11, fontSize: 16, marginBottom: 14, color: c.textStrong, fontFamily: font.regular,
  },
  area: { minHeight: 70, textAlignVertical: 'top' },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginVertical: 10, gap: 12 },
  switchTexto: { flex: 1 },
  boton: { backgroundColor: c.brand, borderRadius: radius.md, paddingVertical: 15, alignItems: 'center', marginTop: 6, ...shadow.soft },
  botonTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
  cancelar: { textAlign: 'center', color: c.muted, fontFamily: font.semibold, marginTop: 14, marginBottom: 4 },
}));
