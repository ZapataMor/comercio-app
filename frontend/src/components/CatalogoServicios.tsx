import ImagenConCarga from './ImagenConCarga';
import CargaMascota from './mascota/CargaMascota';
import { useLectura } from '../useLectura';
import React, { useCallback, useState } from 'react';
import { temasDelNegocio, useEnVivo } from '../usePolling';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  cambiarVisibleServicio,
  eliminarServicio,
  getServicios,
  guardarServicio,
  imagenUrl,
  Servicio,
} from '../api';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { PressableScale } from './anim';
import { useConfirmar } from './Confirmacion';
import {
  FieldErrors,
  fieldErrorsFromError,
  messageFromError,
} from '../formErrors';
import CampoTiempo from './CampoTiempo';
import FieldError from './FieldError';
import Icon from './Icon';
import EditorCaracteristicas, { CaracteristicaEditada, caracteristicasFinales, editarCaracteristicas } from './EditorCaracteristicas';
import SelectorImagen from './SelectorImagen';
import SeccionesServicio from './SeccionesServicio';
import { EspacioTecladoModal } from './EspacioTeclado';
import {
  aMinutos,
  DURACION_MAXIMA,
  DURACION_MINIMA,
  separarDuracion,
  textoDuracion,
  textoEntrega,
  UNIDADES_CITA,
  UNIDADES_ENTREGA,
  UnidadTiempo,
} from '../duracion';

export default function CatalogoServicios({
  token,
  negocioId,
}: {
  token: string;
  negocioId: number;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const confirmar = useConfirmar();
  const [servicios, setServicios] = useState<Servicio[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState(false);
  const [editando, setEditando] = useState<Servicio | null>(null);
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [disponible, setDisponible] = useState(true);
  const [duracion, setDuracion] = useState('30');
  const [unidad, setUnidad] = useState<UnidadTiempo>('minutos');
  // Cuánto demora en entregar el trabajo, aparte de la cita. Vacío: termina ahí.
  const [entrega, setEntrega] = useState('');
  const [unidadEntrega, setUnidadEntrega] = useState<UnidadTiempo>('dias');
  const [precio, setPrecio] = useState('');
  const [permiteCitas, setPermiteCitas] = useState(true);
  const [secciones, setSecciones] = useState<number[]>([]);
  // Lo que el cliente elige al solicitar la cita (tamaño, estilo, color…).
  const [caracteristicas, setCaracteristicas] = useState<CaracteristicaEditada[]>([]);
  const [galeria, setGaleria] = useState<string[]>([]);
  const [nuevasImagenes, setNuevasImagenes] = useState<string[]>([]);
  const [guardando, setGuardando] = useState(false);
  // Los que se están mostrando u ocultando: no se tocan dos veces.
  const [cambiando, setCambiando] = useState<number[]>([]);
  const [errores, setErrores] = useState<FieldErrors>({});
  const cargar = useCallback(() => {
    setError('');
    setCargando(true);
    getServicios(token, negocioId)
      .then(setServicios)
      .catch(e => setError(e.message))
      .finally(() => setCargando(false));
  }, [token, negocioId]);
  useLectura(cargar, [cargar]);
  // En vivo (sin la ruedita): lo que otro del equipo cambia aparece aquí.
  useEnVivo(temasDelNegocio(['catalogo'], negocioId), () => {
    getServicios(token, negocioId).then(setServicios).catch(() => {});
  });
  function abrir(servicio: Servicio | null) {
    setEditando(servicio);
    setNombre(servicio?.nombre ?? '');
    setDescripcion(servicio?.descripcion ?? '');
    setDisponible(servicio?.disponible ?? true);
    const { cantidad, unidad: u } = separarDuracion(servicio?.duracion_minutos ?? 30);
    setDuracion(String(cantidad));
    setUnidad(u);
    const demora = servicio?.entrega_minutos ? separarDuracion(servicio.entrega_minutos) : null;
    setEntrega(demora ? String(demora.cantidad) : '');
    setUnidadEntrega(demora?.unidad ?? 'dias');
    setPrecio(servicio?.precio != null ? String(servicio.precio) : '');
    setPermiteCitas(servicio?.permite_citas ?? true);
    setSecciones((servicio?.secciones ?? []).map(s => s.id));
    setCaracteristicas(editarCaracteristicas(servicio?.personalizacion));
    setGaleria(servicio?.galeria ?? []);
    setNuevasImagenes([]);
    setErrores({});
    setModal(true);
  }
  async function guardar() {
    if (guardando) return;
    const campos: FieldErrors = {};
    if (!nombre.trim()) campos.nombre = 'Escribe el nombre del servicio.';
    if (!descripcion.trim())
      campos.descripcion = 'Describe el servicio que ofreces.';
    setErrores(campos);
    const minutos = aMinutos(Number(duracion), unidad);
    if (!/^\d+$/.test(duracion) || minutos < DURACION_MINIMA || minutos > DURACION_MAXIMA) campos.duracion_minutos = 'La cita dura desde 5 minutos y menos de un día. Si el trabajo toma más, ponlo en el tiempo de entrega.';
    if (entrega && (!/^\d+$/.test(entrega) || Number(entrega) < 1)) campos.entrega_minutos = 'Escribe en cuánto entregas el trabajo, con un número entero desde 1.';
    if (precio && (!/^\d+$/.test(precio) || Number(precio) > 100000000)) campos.precio = 'Escribe el precio en pesos, sin puntos ni comas.';
    const personalizacion = caracteristicasFinales(caracteristicas);
    if (personalizacion.error) campos.personalizacion = personalizacion.error;
    if (Object.keys(campos).length) return;
    setGuardando(true);
    try {
      const servicio = await guardarServicio(
        token,
        negocioId,
        { nombre: nombre.trim(), descripcion: descripcion.trim(), disponible, duracion_minutos: minutos, entrega_minutos: entrega ? aMinutos(Number(entrega), unidadEntrega) : null, precio: precio ? Number(precio) : null, permite_citas: permiteCitas, galeria, secciones,
          personalizacion: personalizacion.lista.length ? personalizacion.lista : null },
        editando?.id,
        nuevasImagenes,
      );
      setServicios(prev =>
        [...prev.filter(s => s.id !== servicio.id), servicio].sort((a, b) =>
          a.nombre.localeCompare(b.nombre),
        ),
      );
      setModal(false);
      toast.exito('Servicio guardado');
    } catch (e) {
      setErrores(fieldErrorsFromError(e));
      toast.error(
        'No se pudo guardar',
        messageFromError(e, 'Intenta de nuevo.'),
      );
    } finally {
      setGuardando(false);
    }
  }
  async function alternarVisible(servicio: Servicio) {
    if (cambiando.includes(servicio.id)) return;
    const visible = !servicio.disponible;
    const poner = (disponible?: boolean) =>
      setServicios(prev => prev.map(s => (s.id === servicio.id ? { ...s, disponible } : s)));
    setCambiando(prev => [...prev, servicio.id]);
    poner(visible);
    try {
      await cambiarVisibleServicio(token, negocioId, servicio, visible);
      toast.exito(
        visible ? 'De nuevo a la vista' : 'Servicio oculto',
        visible ? `Los clientes ya ven «${servicio.nombre}».` : `Los clientes no verán «${servicio.nombre}» hasta que lo vuelvas a mostrar.`,
      );
    } catch (e) {
      poner(servicio.disponible);
      toast.error('No se pudo cambiar', messageFromError(e, 'Intenta de nuevo.'));
    } finally {
      setCambiando(prev => prev.filter(id => id !== servicio.id));
    }
  }
  function eliminar(servicio: Servicio) {
    confirmar({
      icono: 'basura',
      titulo: '¿Eliminar este servicio?',
      texto: servicio.nombre,
      textoBoton: 'Eliminar servicio',
      peligro: true,
      accion: async () => {
        try {
          await eliminarServicio(token, negocioId, servicio.id);
          setServicios(prev => prev.filter(s => s.id !== servicio.id));
        } catch (e) {
          toast.error(
            'No se pudo eliminar',
            messageFromError(e, 'Intenta de nuevo.'),
          );
        }
      },
    });
  }
  return (
    <View>
      <PressableScale style={styles.nuevoBtn} accessibilityRole="button" onPress={() => abrir(null)}>
        <Text style={styles.nuevoTxt}>+ Añadir servicio</Text>
      </PressableScale>
      {cargando ? (
        <CargaMascota accion="leer" texto="Cargando servicios" icono="herramientas" compacto />
      ) : error ? (
        <TouchableOpacity onPress={cargar}>
          <Text style={styles.error}>{error} · Reintentar</Text>
        </TouchableOpacity>
      ) : servicios.length === 0 ? (
        <Text style={styles.sinServicios}>
          {'Aún no tienes servicios.\nAñade el primero para que los clientes lo encuentren.'}
        </Text>
      ) : (
        <>
          {servicios.some(s => !s.secciones?.length) && (
            <View style={styles.aviso}>
              <Icon name="lupa" size={18} color={c.goldText} strokeWidth={2.2} />
              <Text style={styles.avisoTxt}>Toca los que dicen «Sin sección» y elígeles una: así te encuentran más fácil.</Text>
            </View>
          )}
          {servicios.map(servicio => (
            <TouchableOpacity
              key={servicio.id}
              style={styles.item}
              accessibilityLabel={`Editar ${servicio.nombre}`}
              onPress={() => abrir(servicio)}
            >
              <View style={styles.thumb}>
                {servicio.galeria?.[0] ? (
                  <ImagenConCarga source={{ uri: imagenUrl(servicio.galeria[0])! }} resizeMethod="resize" style={styles.thumbImg} resizeMode="cover" />
                ) : (
                  <Icon name="herramientas" size={22} color={c.muted} />
                )}
              </View>
              <View style={styles.itemTexto}>
                <Text style={styles.nombre}>{servicio.nombre}</Text>
                <Text style={styles.dato} numberOfLines={1}>{servicio.descripcion}</Text>
                <Text style={styles.dato}>{servicio.entrega_minutos ? `${textoEntrega(servicio.entrega_minutos)} · Cita de ` : ''}{textoDuracion(servicio.duracion_minutos)}</Text>
                {!!servicio.personalizacion?.length && (
                  <Text style={styles.dato} numberOfLines={2}>El cliente elige: {servicio.personalizacion.map(p => p.nombre).join(', ')}</Text>
                )}
                <Text style={styles.dato} numberOfLines={2}>
                  {servicio.secciones?.length ? (
                    servicio.secciones.map(s => s.nombre).join(', ')
                  ) : (
                    <Text style={styles.sinSeccion}>Sin sección</Text>
                  )}
                </Text>
                <Text style={styles.precio}>{servicio.precio == null ? 'Consultar precio' : `$${servicio.precio.toLocaleString('es-CO')}`}</Text>
              </View>
              <View style={styles.acciones}>
                {/* Un toque lo oculta a los clientes (o lo vuelve a mostrar). */}
                <TouchableOpacity
                  onPress={() => alternarVisible(servicio)}
                  disabled={cambiando.includes(servicio.id)}
                  hitSlop={8}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: !!servicio.disponible }}
                  accessibilityLabel={servicio.disponible ? `Ocultar ${servicio.nombre} a los clientes` : `Mostrar ${servicio.nombre} a los clientes`}
                  style={[styles.estado, servicio.disponible ? styles.visible : styles.oculto]}
                >
                  <Text style={[styles.estadoTxt, { color: servicio.disponible ? c.success : c.danger }]}>
                    {servicio.disponible ? 'Visible' : 'Oculto'}
                  </Text>
                  <Text style={styles.estadoAyuda}>{servicio.disponible ? 'Toca para ocultar' : 'Toca para mostrar'}</Text>
                </TouchableOpacity>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Eliminar ${servicio.nombre}`} hitSlop={8} onPress={() => eliminar(servicio)}>
                  <Icon name="basura" size={18} color={c.danger} />
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          ))}
        </>
      )}
      <Modal
        visible={modal}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!guardando) setModal(false);
        }}
      >
        <EspacioTecladoModal pegado style={styles.fondo}>
          {/* Sigue el panel detrás de la barra del sistema: sin esto se ve una franja gris. */}
          <View style={styles.pie} />
          <ScrollView
            style={styles.formulario}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.titulo}>
              {editando ? 'Editar servicio' : 'Añadir servicio'}
            </Text>
            <Text style={styles.label}>Nombre *</Text>
            <TextInput
              accessibilityLabel="Nombre del servicio"
              style={styles.input}
              value={nombre}
              onChangeText={setNombre}
              maxLength={150}
              editable={!guardando}
              placeholder="Ej. Reparación de lavadoras"
              placeholderTextColor={c.muted}
            />
            <FieldError mensaje={errores.nombre} />
            <Text style={styles.label}>Descripción *</Text>
            <TextInput
              accessibilityLabel="Descripción del servicio"
              style={[styles.input, styles.descripcion]}
              value={descripcion}
              onChangeText={setDescripcion}
              multiline
              maxLength={5000}
              editable={!guardando}
              placeholder="Explica en qué consiste y cómo puedes ayudar al cliente"
              placeholderTextColor={c.muted}
            />
            <FieldError mensaje={errores.descripcion} />
            <SeccionesServicio token={token} elegidas={secciones} onCambiar={setSecciones} disabled={guardando} />
            <FieldError mensaje={errores.secciones} />
            <Text style={styles.label}>Duración de la cita *</Text>
            <Text style={styles.ayuda}>Lo que ocupa en tu agenda.</Text>
            <CampoTiempo
              etiqueta="Duración de la cita"
              cantidad={duracion}
              unidad={unidad}
              unidades={UNIDADES_CITA}
              onCantidad={setDuracion}
              onUnidad={setUnidad}
              disabled={guardando}
            />
            <FieldError mensaje={errores.duracion_minutos} />
            <Text style={styles.label}>¿En cuánto entregas el trabajo? (opcional)</Text>
            <Text style={styles.ayuda}>Para encargos: un tejido, un arreglo, una confección. Pon los días, semanas o meses que necesites. Déjalo vacío si terminas en la misma cita.</Text>
            <CampoTiempo
              etiqueta="Tiempo de entrega"
              cantidad={entrega}
              unidad={unidadEntrega}
              // Los minutos solo salen si ya estaba guardado así.
              unidades={unidadEntrega === 'minutos' ? ['minutos', ...UNIDADES_ENTREGA] : UNIDADES_ENTREGA}
              onCantidad={setEntrega}
              onUnidad={setUnidadEntrega}
              placeholder="Ej. 3"
              disabled={guardando}
            />
            <FieldError mensaje={errores.entrega_minutos} />
            <Text style={styles.label}>Precio en pesos (opcional)</Text>
            <TextInput accessibilityLabel="Precio del servicio" style={styles.input} value={precio} onChangeText={setPrecio} keyboardType="number-pad" editable={!guardando} placeholder="Consultar precio" placeholderTextColor={c.muted} />
            <FieldError mensaje={errores.precio} />
            <EditorCaracteristicas
              para="servicio"
              valor={caracteristicas}
              onChange={setCaracteristicas}
              otros={servicios.filter(s => s.id !== editando?.id)}
              disabled={guardando}
            />
            <FieldError mensaje={errores.personalizacion} />
            <View style={styles.switchRow}>
              <Text style={styles.switchTxt}>Permitir citas para este servicio</Text>
              <Switch trackColor={{ true: c.accent, false: c.switchOff }} thumbColor={c.switchThumb} accessibilityLabel="Permitir citas" value={permiteCitas} onValueChange={setPermiteCitas} disabled={guardando} />
            </View>
            <Text style={styles.label}>Fotos de tus trabajos</Text>
            <Text style={styles.detalle}>Muestra tus trabajos: diseños de uñas, cortes, peinados y otros resultados. Hasta 8 fotografías.</Text>
            <View style={styles.fotos}>
              {[...galeria, ...nuevasImagenes].map((uri, i) => <View key={`${uri}-${i}`}>
                <ImagenConCarga source={{ uri: i < galeria.length ? imagenUrl(uri)! : uri }} resizeMethod="resize" style={{ width: 84, height: 84, borderRadius: 8 }} />
                <TouchableOpacity disabled={guardando} accessibilityLabel={`Quitar fotografía ${i + 1}`} onPress={() => i < galeria.length ? setGaleria(prev => prev.filter((_, j) => i !== j)) : setNuevasImagenes(prev => prev.filter((_, j) => i - galeria.length !== j))}>
                  <Text style={styles.error}>Quitar</Text>
                </TouchableOpacity>
              </View>)}
            </View>
            {galeria.length + nuevasImagenes.length < 8 && <SelectorImagen label="Añadir fotografía del trabajo" disabled={guardando} onSelect={uri => setNuevasImagenes(prev => [...prev, uri].slice(0, 8 - galeria.length))} />}
            <FieldError mensaje={errores.imagenes} />
            <View style={styles.switchRow}>
              <Text style={styles.switchTxt}>Visible para clientes</Text>
              <Switch
                trackColor={{ true: c.accent, false: c.switchOff }}
                thumbColor={c.switchThumb}
                accessibilityLabel="Servicio visible para clientes"
                value={disponible}
                onValueChange={setDisponible}
                disabled={guardando}
              />
            </View>
            <TouchableOpacity
              style={styles.boton}
              disabled={guardando}
              onPress={guardar}
            >
              {guardando ? (
                <ActivityIndicator color={c.onBrand} />
              ) : (
                <Text style={styles.botonTexto}>Guardar servicio</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.cancelar}
              disabled={guardando}
              onPress={() => setModal(false)}
            >
              <Text style={styles.cancelarTxt}>Cancelar</Text>
            </TouchableOpacity>
          </ScrollView>
        </EspacioTecladoModal>
      </Modal>
    </View>
  );
}
const useStyles = makeStyles((c, shadow) => ({
  // La lista, igual que «Mis productos».
  nuevoBtn: { backgroundColor: c.brand, borderRadius: radius.md, paddingVertical: 14, alignItems: 'center', marginBottom: 14, ...shadow.soft },
  nuevoTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 15 },
  sinServicios: { textAlign: 'center', color: c.muted, marginTop: 40, lineHeight: 20, fontFamily: font.regular },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: c.accentSoft, marginBottom: 14 },
  avisoTxt: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
  item: { flexDirection: 'row', alignItems: 'center', backgroundColor: c.surface, borderRadius: radius.md, padding: 12, marginBottom: 10, ...shadow.low },
  thumb: { width: 52, height: 52, borderRadius: radius.sm, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginRight: 12 },
  thumbImg: { width: '100%', height: '100%' },
  itemTexto: { flex: 1 },
  nombre: { color: c.textStrong, fontSize: 15, fontFamily: font.semibold },
  dato: { fontSize: 12, color: c.muted, marginTop: 2, fontFamily: font.regular },
  sinSeccion: { color: c.goldText, fontFamily: font.semibold },
  precio: { color: c.goldText, marginTop: 4, fontFamily: font.bold },
  acciones: { alignItems: 'flex-end', gap: 8, marginLeft: 8 },
  // Mismo ancho en los dos estados: no salta al tocarlo.
  estado: { alignItems: 'center', minWidth: 112, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.md },
  estadoTxt: { fontSize: 12, fontFamily: font.bold },
  estadoAyuda: { fontSize: 10, fontFamily: font.regular, color: c.muted, marginTop: 1 },
  visible: { backgroundColor: c.successSoft },
  oculto: { backgroundColor: c.dangerSoft },
  // El formulario
  label: { color: c.text, fontSize: 13, fontFamily: font.semibold },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginVertical: 10 },
  switchTxt: { flex: 1, color: c.text, fontSize: 14, fontFamily: font.semibold },
  fotos: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginVertical: 12 },
  boton: {
    backgroundColor: c.brand,
    paddingVertical: 15,
    borderRadius: radius.md,
    alignItems: 'center',
    marginTop: 6,
    ...shadow.soft,
  },
  botonTexto: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
  titulo: {
    color: c.textStrong,
    fontSize: 18,
    fontFamily: font.display,
    marginBottom: 16,
  },
  detalle: { color: c.muted, fontSize: 13, lineHeight: 18, marginVertical: 6, fontFamily: font.regular },
  error: { color: c.danger, paddingVertical: 8, fontFamily: font.medium },
  fondo: {
    flex: 1,
    backgroundColor: c.scrim,
    justifyContent: 'flex-end',
  },
  pie: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 48, backgroundColor: c.surface },
  formulario: {
    flexGrow: 0,
    backgroundColor: c.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: 20,
    maxHeight: '90%',
  },
  input: {
    color: c.textStrong,
    fontFamily: font.regular,
    fontSize: 16,
    borderColor: c.borderStrong,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginTop: 6,
    marginBottom: 14,
  },
  descripcion: { minHeight: 110, textAlignVertical: 'top' },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 18, marginTop: 4 },
  cancelar: { alignItems: 'center', padding: 14, marginBottom: 20 },
  cancelarTxt: { color: c.muted, fontFamily: font.semibold },
}));
