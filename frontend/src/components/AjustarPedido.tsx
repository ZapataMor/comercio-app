import ImagenConCarga from './ImagenConCarga';
import CargaMascota from './mascota/CargaMascota';
import { useLectura } from '../useLectura';
import CantidadPeso from './CantidadPeso';
import { esPorPeso } from '../cantidades';
import React, { useRef, useState } from 'react';
import { Modal, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { ajustarMiPedido, EleccionCaracteristica, getCatalogo, imagenUrl, Producto, ProductoOfrecido, rebajaCliente, SeguimientoPedido } from '../api';
import { useAuth } from '../AuthContext';
import { CartItem } from '../CartContext';
import { messageFromError } from '../formErrors';
import { ajustarElecciones, caracteristicasDe, coloresDe, costoExtras, detalleOpciones, extrasDe, ingredientesDe, ingredientesFijosDe, OpcionesLinea, precioLinea, precioUnitario, faltanSabores, problemaElecciones, saboresDe, sePersonaliza, tallasDe } from '../opcionesProducto';
import { font, makeStyles, radius } from '../theme';
import PersonalizarLinea from './PersonalizarLinea';
import { EspacioTecladoModal } from './EspacioTeclado';

const cop = (n: number) => '$' + n.toLocaleString('es-CO');

/** Lo elegido con el precio de ahora; lo que se acabó se deja para avisar que hay que cambiarlo. */
function alDia(p: Producto, elecciones: EleccionCaracteristica[]): EleccionCaracteristica[] {
  const vigentes = ajustarElecciones(caracteristicasDe(p), elecciones);
  return elecciones
    .filter(e => caracteristicasDe(p).some(c => c.nombre === e.caracteristica))
    .map(e => {
      const hoy = vigentes.find(v => v.caracteristica === e.caracteristica);
      return hoy && hoy.opciones?.length === e.opciones?.length ? hoy : e;
    });
}

/** Lo que el negocio ofrece en lugar de lo que no tiene, con foto y precio. */
export function ListaOfrecidos({ productos }: { productos: ProductoOfrecido[] }) {
  const styles = useStyles();
  return <View style={styles.ofrecidos}>
    {productos.map(p => <View key={p.id} style={styles.ofrecido}>
      <View style={styles.foto}>
        {!!p.imagen && <ImagenConCarga source={{ uri: imagenUrl(p.imagen) }} style={styles.foto} resizeMode="cover" resizeMethod="resize" />}
      </View>
      <Text style={styles.ofrecidoNombre} numberOfLines={2}>{p.nombre}</Text>
      <Text style={styles.ofrecidoPrecio}>{cop(p.precio)}</Text>
    </View>)}
  </View>;
}
export default function AjustarPedido({ pedido, visible, onCerrar, onGuardado }: {
  pedido: SeguimientoPedido; visible: boolean; onCerrar: () => void; onGuardado: () => void;
}) {
  const { auth } = useAuth();
  const token = auth?.token;
  const referencia = useRef(pedido);
  referencia.current = pedido;
  const styles = useStyles();
  const [productos, setProductos] = useState<Producto[]>([]);
  const [lineas, setLineas] = useState<CartItem[]>([]);
  const [cargando, setCargando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [personalizar, setPersonalizar] = useState<string | null>(null);
  // Líneas que el negocio dijo que no tiene: hay que quitarlas o cambiarlas.
  const [sinExistencia, setSinExistencia] = useState<string[]>([]);
  const ofrecidos = pedido.faltante_ofrecidos ?? [];
  const borrador = useRef('');
  if (!visible) borrador.current = '';
  useLectura(() => {
    if (!visible || !token || !pedido.negocio_id) return;
    let activo = true;
    const claveBorrador = `${pedido.id}:${pedido.faltante_version}`;
    setCargando(true); setError('');
    getCatalogo(token, pedido.negocio_id).then(d => {
      if (!activo) return;
      setProductos(d.productos);
      if (borrador.current === claveBorrador) return;
      borrador.current = claveBorrador;
      const faltan = (referencia.current.faltante_items ?? []).map(f => f.item_id);
      const originales = referencia.current.items.filter(i => i.producto_id);
      setSinExistencia(originales.map((i, idx) => (i.id != null && faltan.includes(i.id) ? `original-${idx}` : null)).filter((v): v is string => !!v));
      setLineas(originales.map((i, idx) => {
        const p = d.productos.find(v => v.id === i.producto_id);
        // El precio guardado incluye los extras de la línea: aquí va sin ellos.
        return { linea: `original-${idx}`, producto_id: i.producto_id!, nombre: i.nombre,
          precio: i.precio - costoExtras(i.opciones), cantidad: i.cantidad, opciones: p && i.opciones?.elecciones ? { ...i.opciones, elecciones: alDia(p, i.opciones.elecciones) } : i.opciones, tipo_venta: p?.tipo_venta, unidad_medida: i.unidad_medida ?? p?.unidad_medida,
          ingredientes: p ? ingredientesDe(p) : [], ingredientesFijos: p ? ingredientesFijosDe(p) : [], extrasDisponibles: p ? extrasDe(p) : [], sabores: p ? saboresDe(p) : null, caracteristicas: p ? caracteristicasDe(p) : [],
          tallas: p ? tallasDe(p) : [], colores: p ? coloresDe(p) : [] };
      }));
    }).catch(e => { if (activo) setError(messageFromError(e)); }).finally(() => { if (activo) setCargando(false); });
    return () => { activo = false; };
  }, [visible, pedido.id, token, pedido.negocio_id, pedido.faltante_version]);
  function agregar(p: Producto) {
    const opciones: OpcionesLinea = {};
    const tallas = tallasDe(p); const colores = coloresDe(p);
    if (tallas.length) opciones.talla = tallas[0];
    if (colores.length) opciones.color = colores[0];
    const linea = `nueva-${Date.now()}-${Math.random()}`;
    const precioAnterior = precioBase(p.id);
    setLineas(prev => [...prev, { linea, producto_id: p.id, nombre: p.nombre, precio: precioAnterior ?? p.precio,
      cantidad: 1, tipo_venta: p.tipo_venta, unidad_medida: p.unidad_medida, opciones, ingredientes: ingredientesDe(p),
      ingredientesFijos: ingredientesFijosDe(p), extrasDisponibles: extrasDe(p), sabores: saboresDe(p), caracteristicas: caracteristicasDe(p), tallas, colores }]);
    if (sePersonaliza(p)) setPersonalizar(linea);
  }
  /** Cambia una línea que no hay por uno de los que ofrece el negocio, con la misma cantidad si se vende igual. */
  function cambiarPor(linea: string, p: Producto) {
    const anterior = lineas.find(i => i.linea === linea);
    const mismaVenta = !!anterior && (anterior.tipo_venta ?? 'cantidad') === (p.tipo_venta ?? 'cantidad') && !esPorPeso(anterior);
    const cantidad = mismaVenta ? anterior!.cantidad : 1;
    const opciones: OpcionesLinea = {};
    const tallas = tallasDe(p); const colores = coloresDe(p);
    if (tallas.length) opciones.talla = tallas[0];
    if (colores.length) opciones.color = colores[0];
    const nueva = `cambio-${Date.now()}-${p.id}`;
    setLineas(prev => prev.map(i => i.linea !== linea ? i : { linea: nueva, producto_id: p.id, nombre: p.nombre, precio: precioBase(p.id) ?? p.precio,
      cantidad, tipo_venta: p.tipo_venta, unidad_medida: p.unidad_medida, opciones, ingredientes: ingredientesDe(p),
      ingredientesFijos: ingredientesFijosDe(p), extrasDisponibles: extrasDe(p), sabores: saboresDe(p), caracteristicas: caracteristicasDe(p), tallas, colores }));
    if (sePersonaliza(p)) setPersonalizar(nueva);
  }
  /** Precio con el que se pidió el producto, sin los extras de esa línea. */
  function precioBase(productoId: number) {
    const anterior = pedido.items.find(i => i.producto_id === productoId);
    return anterior ? anterior.precio - costoExtras(anterior.opciones) : undefined;
  }
  // Cliente preferencial: el mismo porcentaje con el que pidió.
  const sumaProductos = lineas.reduce((s, i) => s + precioLinea(i), 0);
  const total = sumaProductos - rebajaCliente(sumaProductos, pedido.descuento?.porcentaje) + pedido.costo_domicilio;
  const noDisponibles = lineas.some(i => sinExistencia.includes(i.linea) || !productos.some(p => p.id === i.producto_id && p.disponible));
  const sinElegir = lineas.some(i => faltanSabores(i) > 0 || !!problemaElecciones(i.caracteristicas, i.opciones?.elecciones));
  const ofrecidosEnCatalogo = ofrecidos.map(o => productos.find(p => p.id === o.id && p.disponible)).filter((p): p is Producto => !!p);
  async function guardar() {
    if (!auth || enviando || !pedido.faltante_version) return;
    setEnviando(true); setError('');
    try {
      await ajustarMiPedido(auth.token, pedido.id, lineas.map(i => ({ producto_id: i.producto_id, cantidad: i.cantidad, ...i.opciones })), total, pedido.faltante_version);
      onGuardado(); onCerrar();
    } catch (e) { setError(messageFromError(e)); }
    finally { setEnviando(false); }
  }
  return <Modal visible={visible} animationType="slide" onRequestClose={() => { if (!enviando) onCerrar(); }}>
    <EspacioTecladoModal style={styles.fondo}><ScrollView style={styles.fondo} contentContainerStyle={styles.contenido}>
      <Text style={styles.titulo}>Elige de nuevo</Text>
      <Text style={styles.aviso}>{pedido.faltante_motivo}</Text>
      <Text style={styles.texto}>{ofrecidosEnCatalogo.length ? 'Cambia lo que no hay por lo que te ofrece el negocio, quítalo o elige otra cosa.' : 'Quita los productos agotados, elige alternativas o ajusta los ingredientes.'} Revisa el total antes de confirmar.</Text>
      {cargando && <CargaMascota accion="empacar" texto="Revisando productos" compacto />}
      {lineas.map(i => <View key={i.linea} style={styles.card}>
        <Text style={styles.nombre}>{i.nombre} · {cop(precioUnitario(i))}</Text>
        {sinExistencia.includes(i.linea)
          ? <Text style={styles.error}>El negocio no lo tiene. {ofrecidosEnCatalogo.length ? 'Cámbialo por uno de estos o quítalo.' : 'Quítalo o elige otro.'}</Text>
          : !productos.some(p => p.id === i.producto_id && p.disponible) && <Text style={styles.error}>Agotado. Quita este producto o elige otro.</Text>}
        {sinExistencia.includes(i.linea) && ofrecidosEnCatalogo.map(p => <TouchableOpacity key={p.id} disabled={enviando} style={styles.cambio} onPress={() => cambiarPor(i.linea, p)}>
          <Text style={styles.cambioTxt}>Cambiar por {p.nombre} · {cop(precioBase(p.id) ?? p.precio)}</Text>
        </TouchableOpacity>)}
        {!!detalleOpciones(i.opciones) && <Text style={styles.texto}>{detalleOpciones(i.opciones)}</Text>}
        <View style={styles.fila}>
          {esPorPeso(i) ? <CantidadPeso cantidad={i.cantidad} unidad={i.unidad_medida ?? 'kg'} disabled={enviando} onChange={n => setLineas(prev => prev.map(v => v.linea === i.linea ? { ...v, cantidad: n } : v))} /> : <>
          <TouchableOpacity disabled={enviando} onPress={() => setLineas(prev => prev.map(v => v.linea === i.linea ? { ...v, cantidad: Math.max(1, v.cantidad - 1) } : v))}><Text style={styles.enlace}>−</Text></TouchableOpacity>
          <Text style={styles.texto}>{i.cantidad}</Text>
          <TouchableOpacity disabled={enviando || i.cantidad >= 99} onPress={() => setLineas(prev => prev.map(v => v.linea === i.linea ? { ...v, cantidad: v.cantidad + 1 } : v))}><Text style={styles.enlace}>+</Text></TouchableOpacity>
          </>}
          <TouchableOpacity disabled={enviando} onPress={() => setLineas(prev => prev.filter(v => v.linea !== i.linea))}><Text style={styles.error}>Quitar</Text></TouchableOpacity>
        </View>
        {faltanSabores(i) > 0 && <Text style={styles.error}>Falta elegir los sabores.</Text>}
        {!!problemaElecciones(i.caracteristicas, i.opciones?.elecciones) && <Text style={styles.error}>{problemaElecciones(i.caracteristicas, i.opciones?.elecciones)}</Text>}
        {!!(i.sabores || i.ingredientes?.length || i.extrasDisponibles?.length || i.tallas?.length || i.colores?.length || i.caracteristicas?.length) && <TouchableOpacity disabled={enviando} onPress={() => setPersonalizar(i.linea)}><Text style={styles.enlace}>{i.sabores ? 'Elegir sabores y opciones' : i.ingredientes?.length || i.extrasDisponibles?.length ? 'Cambiar ingredientes u opciones' : 'Cambiar opciones'}</Text></TouchableOpacity>}
      </View>)}
      <Text style={styles.nombre}>Agregar una alternativa</Text>
      {productos.filter(p => p.disponible).map(p => <TouchableOpacity key={p.id} disabled={enviando} onPress={() => agregar(p)}><Text style={styles.enlace}>+ {p.nombre} · {cop(precioBase(p.id) ?? p.precio)}</Text></TouchableOpacity>)}
      <Text style={styles.nombre}>Total con domicilio{pedido.descuento ? ` y tu descuento de ${pedido.descuento.porcentaje} %` : ''}: {cop(total)}</Text>
      {!!error && <Text style={styles.error}>{error}</Text>}
      <TouchableOpacity style={styles.boton} disabled={enviando || cargando || !lineas.length || noDisponibles || sinElegir} onPress={guardar}><Text style={styles.botonTexto}>{enviando ? 'Confirmando…' : 'Confirmar nueva elección'}</Text></TouchableOpacity>
      <TouchableOpacity disabled={enviando} onPress={onCerrar}><Text style={styles.enlace}>Volver al pedido</Text></TouchableOpacity>
    </ScrollView></EspacioTecladoModal>
    <PersonalizarLinea item={lineas.find(i => i.linea === personalizar) ?? null} modo="ajustar" onCerrar={() => setPersonalizar(null)} onGuardar={(linea, opciones) => { setLineas(prev => prev.map(i => i.linea === linea ? { ...i, opciones } : i)); setPersonalizar(null); }} />
  </Modal>;
}
const useStyles = makeStyles(c => ({
  fondo: { flex: 1, backgroundColor: c.bg }, contenido: { padding: 24, paddingBottom: 45 },
  titulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 22, marginBottom: 14 },
  aviso: { color: c.goldText, fontFamily: font.semibold, marginBottom: 12 },
  texto: { color: c.text, fontFamily: font.regular, lineHeight: 21 },
  card: { backgroundColor: c.surface, padding: 16, borderRadius: radius.md, marginVertical: 10 },
  nombre: { color: c.textStrong, fontFamily: font.bold, marginVertical: 10 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 24 },
  enlace: { color: c.goldText, fontFamily: font.semibold, paddingVertical: 12 },
  error: { color: c.danger, marginVertical: 8 },
  boton: { backgroundColor: c.accent, padding: 16, borderRadius: radius.md, marginTop: 16 },
  botonTexto: { color: c.onAccent, fontFamily: font.bold, textAlign: 'center' },
  cambio: { borderWidth: 1.5, borderColor: c.accent, borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: 12, marginTop: 8 },
  cambioTxt: { color: c.goldText, fontFamily: font.semibold },
  ofrecidos: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 10 },
  ofrecido: { width: 96 },
  foto: { width: 96, height: 72, borderRadius: radius.sm, backgroundColor: c.bg, overflow: 'hidden' },
  ofrecidoNombre: { color: c.textStrong, fontFamily: font.medium, fontSize: 12.5, lineHeight: 16, marginTop: 4 },
  ofrecidoPrecio: { color: c.goldText, fontFamily: font.bold, fontSize: 12.5 },
}));
