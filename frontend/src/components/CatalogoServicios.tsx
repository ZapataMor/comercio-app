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
  eliminarServicio,
  getServicios,
  guardarServicio,
  imagenUrl,
  Servicio,
} from '../api';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { useConfirmar } from './Confirmacion';
import {
  FieldErrors,
  fieldErrorsFromError,
  messageFromError,
} from '../formErrors';
import CampoTiempo from './CampoTiempo';
import FieldError from './FieldError';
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
      <View style={styles.botones}>
        <TouchableOpacity style={styles.boton} onPress={() => abrir(null)}>
          <Text style={styles.botonTexto}>+ Añadir servicios</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.titulo}>Servicios</Text>
      {cargando ? (
        <CargaMascota accion="leer" texto="Cargando servicios" icono="herramientas" compacto />
      ) : error ? (
        <TouchableOpacity onPress={cargar}>
          <Text style={styles.error}>{error} · Reintentar</Text>
        </TouchableOpacity>
      ) : servicios.length === 0 ? (
        <Text style={styles.detalle}>
          Aún no tienes servicios. Añade el primero para que los clientes lo
          encuentren.
        </Text>
      ) : (
        servicios.map(servicio => (
          <View key={servicio.id} style={styles.tarjeta}>
            <TouchableOpacity
              accessibilityLabel={`Editar ${servicio.nombre}`}
              onPress={() => abrir(servicio)}
            >
              {!!servicio.galeria?.[0] && <ImagenConCarga source={{ uri: imagenUrl(servicio.galeria[0])! }} resizeMethod="resize" style={styles.fotoServicio} resizeMode="cover" />}
              <Text style={styles.nombre}>{servicio.nombre}</Text>
              <Text style={styles.nombre}>{servicio.precio == null ? 'Consultar precio' : `$${servicio.precio.toLocaleString('es-CO')}`}</Text>
              <Text style={styles.detalle}>{servicio.entrega_minutos ? `${textoEntrega(servicio.entrega_minutos)} · Cita de ` : ''}{textoDuracion(servicio.duracion_minutos)}</Text>
              <Text style={styles.detalle}>{servicio.descripcion}</Text>
              {!!servicio.personalizacion?.length && (
                <Text style={styles.detalle}>El cliente elige: {servicio.personalizacion.map(p => p.nombre).join(', ')}</Text>
              )}
              <Text style={styles.detalle}>
                {servicio.secciones?.length
                  ? `Sale en: ${servicio.secciones.map(s => s.nombre).join(', ')}`
                  : 'Sin secciones: elígelas para que te encuentren más fácil'}
              </Text>
              <Text style={styles.detalle}>
                {servicio.disponible ? 'Visible para clientes' : 'Oculto'} ·
                Toca para editar
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityLabel={`Eliminar ${servicio.nombre}`}
              onPress={() => eliminar(servicio)}
            >
              <Text style={styles.error}>Eliminar</Text>
            </TouchableOpacity>
          </View>
        ))
      )}
      <Modal
        visible={modal}
        transparent
        animationType="slide"
        onRequestClose={() => {
          if (!guardando) setModal(false);
        }}
      >
        <EspacioTecladoModal style={styles.fondo}>
          <ScrollView
            style={styles.formulario}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.titulo}>
              {editando ? 'Editar servicio' : 'Añadir servicio'}
            </Text>
            <Text style={styles.nombre}>Nombre *</Text>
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
            <Text style={styles.nombre}>Descripción *</Text>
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
            <Text style={styles.nombre}>Duración de la cita *</Text>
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
            <Text style={styles.nombre}>¿En cuánto entregas el trabajo? (opcional)</Text>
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
            <Text style={styles.nombre}>Precio en pesos (opcional)</Text>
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
            <View style={styles.botones}>
              <Text style={styles.nombre}>Permitir citas para este servicio</Text>
              <Switch accessibilityLabel="Permitir citas" value={permiteCitas} onValueChange={setPermiteCitas} disabled={guardando} />
            </View>
            <Text style={styles.detalle}>Muestra tus trabajos: diseños de uñas, cortes, peinados y otros resultados. Hasta 8 fotografías.</Text>
            <View style={styles.botones}>
              {[...galeria, ...nuevasImagenes].map((uri, i) => <View key={`${uri}-${i}`}>
                <ImagenConCarga source={{ uri: i < galeria.length ? imagenUrl(uri)! : uri }} resizeMethod="resize" style={{ width: 84, height: 84, borderRadius: 8 }} />
                <TouchableOpacity disabled={guardando} accessibilityLabel={`Quitar fotografía ${i + 1}`} onPress={() => i < galeria.length ? setGaleria(prev => prev.filter((_, j) => i !== j)) : setNuevasImagenes(prev => prev.filter((_, j) => i - galeria.length !== j))}>
                  <Text style={styles.error}>Quitar</Text>
                </TouchableOpacity>
              </View>)}
            </View>
            {galeria.length + nuevasImagenes.length < 8 && <SelectorImagen label="Añadir fotografía del trabajo" disabled={guardando} onSelect={uri => setNuevasImagenes(prev => [...prev, uri].slice(0, 8 - galeria.length))} />}
            <FieldError mensaje={errores.imagenes} />
            <View style={styles.botones}>
              <Text style={styles.nombre}>Visible para clientes</Text>
              <Switch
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
              <Text style={styles.nombre}>Cancelar</Text>
            </TouchableOpacity>
          </ScrollView>
        </EspacioTecladoModal>
      </Modal>
    </View>
  );
}
const useStyles = makeStyles(c => ({
  botones: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    alignItems: 'center',
    marginVertical: 12,
  },
  boton: {
    backgroundColor: c.accent,
    padding: 14,
    borderRadius: radius.md,
    alignItems: 'center',
  },
  botonTexto: { color: c.onBrand, fontFamily: font.semibold },
  titulo: {
    color: c.textStrong,
    fontSize: 20,
    fontFamily: font.semibold,
    marginVertical: 16,
  },
  nombre: { color: c.textStrong, fontSize: 15, fontFamily: font.semibold },
  detalle: { color: c.muted, fontSize: 14, lineHeight: 21, marginVertical: 6 },
  tarjeta: {
    backgroundColor: c.surface2,
    padding: 16,
    borderRadius: radius.md,
    marginBottom: 10,
    gap: 8,
  },
  fotoServicio: { width: '100%', aspectRatio: 2, borderRadius: radius.md, marginBottom: 10 },
  error: { color: c.danger, paddingVertical: 8 },
  fondo: {
    flex: 1,
    backgroundColor: '#0008',
    justifyContent: 'center',
    padding: 20,
  },
  formulario: {
    flexGrow: 0,
    backgroundColor: c.bg,
    borderRadius: radius.md,
    padding: 20,
    maxHeight: '90%',
  },
  input: {
    color: c.text,
    borderColor: c.borderStrong,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 12,
    marginVertical: 10,
  },
  descripcion: { minHeight: 110, textAlignVertical: 'top' },
  ayuda: { color: c.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  cancelar: { alignItems: 'center', padding: 20, marginBottom: 20 },
}));
