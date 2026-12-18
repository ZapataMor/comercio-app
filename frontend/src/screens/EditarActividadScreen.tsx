/**
 * Publicar o editar una actividad: qué es (trote, bicicleta, baile, carrera u
 * otra), una foto opcional, título y descripción, cuándo (un día o cada
 * semana, y la hora), dónde se encuentran (con el punto en el mapa si se
 * quiere), si cuesta, si tiene cupo y a quién escribirle.
 *
 * Sin selector de fecha nativo: los días y las horas se tocan en recuadros,
 * que es más fácil para quien no está acostumbrado a los calendarios.
 */
import ImagenConCarga from '../components/ImagenConCarga';
import CargaMascota from '../components/mascota/CargaMascota';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { pick, errorCodes, isErrorWithCode, types } from '@react-native-documents/picker';
import { DIAS_SEMANA, horaTexto, TIPOS_ACTIVIDAD } from '../actividades';
import { Coordenadas, DatosActividad, getActividad, guardarActividad, imagenUrl, TipoActividad } from '../api';
import { useAuth } from '../AuthContext';
import { PressableScale } from '../components/anim';
import BarrioSelect from '../components/BarrioSelect';
import { useConfirmar } from '../components/Confirmacion';
import FieldError from '../components/FieldError';
import Icon from '../components/Icon';
import SelectorUbicacion from '../components/SelectorUbicacion';
import { FieldErrors, fieldErrorsFromError, messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { useLectura } from '../useLectura';

type Props = NativeStackScreenProps<RootStackParamList, 'EditarActividad'>;

/** Días que se ofrecen para una actividad de una sola vez. */
const DIAS_A_LA_VISTA = 60;
const HORAS = Array.from({ length: 19 }, (_, i) => i + 4); // 4 a. m. a 10 p. m.
const MINUTOS = [0, 15, 30, 45];
const DIA_CORTO = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Solo dígitos, sin pasarse del largo. */
const numero = (v: string, largo: number) => v.replace(/[^0-9]/g, '').slice(0, largo);
const dosCifras = (n: number) => String(n).padStart(2, '0');
/** Fecha local → 'AAAA-MM-DD'. */
const isoFecha = (d: Date) => `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}`;

export default function EditarActividadScreen({ navigation, route }: Props) {
  const id = route.params?.id;
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const { auth } = useAuth();
  const token = auth!.token;
  const user = auth!.user;

  const [cargando, setCargando] = useState(!!id);
  const [tipo, setTipo] = useState<TipoActividad>('trote');
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [repite, setRepite] = useState(false);
  const [fecha, setFecha] = useState<string | null>(null);
  const [dias, setDias] = useState<number[]>([]);
  const [hora, setHora] = useState<number | null>(null);
  const [minuto, setMinuto] = useState(0);
  const [lugar, setLugar] = useState('');
  const [barrio, setBarrio] = useState('');
  const [ubicacion, setUbicacion] = useState<Coordenadas | null>(null);
  const [conCosto, setConCosto] = useState(false);
  const [precio, setPrecio] = useState('');
  const [conCupo, setConCupo] = useState(false);
  const [cupo, setCupo] = useState('');
  const [contactoNombre, setContactoNombre] = useState([user.name, user.apellidos].filter(Boolean).join(' '));
  const [contactoTelefono, setContactoTelefono] = useState(user.telefono ?? '');
  const [activa, setActiva] = useState(true);
  const [foto, setFoto] = useState<string | null>(null);
  const [fotoNueva, setFotoNueva] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [errores, setErrores] = useState<FieldErrors>({});

  // Los próximos días, desde hoy (y la fecha guardada si ya pasó, para no perderla al editar).
  const proximosDias = useMemo(() => {
    const hoy = new Date();
    const lista = Array.from({ length: DIAS_A_LA_VISTA }, (_, i) => new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + i));
    return lista;
  }, []);

  const [cargada, setCargada] = useState<number | null>(null);
  useLectura(() => {
    navigation.setOptions({ title: id ? 'Editar actividad' : 'Publicar actividad' });
    if (!id || cargada === id) return;
    getActividad(token, id)
      .then(a => {
        setCargada(id);
        setTipo(a.tipo);
        setTitulo(a.titulo);
        setDescripcion(a.descripcion);
        setRepite(!!a.dias);
        setFecha(a.fecha);
        setDias(a.dias ?? []);
        const [h, m] = a.hora.split(':').map(Number);
        setHora(h);
        setMinuto(m);
        setLugar(a.lugar);
        setBarrio(a.barrio ?? '');
        setUbicacion(a.lat != null && a.lng != null ? { lat: a.lat, lng: a.lng } : null);
        setConCosto(!!a.precio);
        setPrecio(a.precio ? String(a.precio) : '');
        setConCupo(a.cupo != null);
        setCupo(a.cupo != null ? String(a.cupo) : '');
        setContactoNombre(a.contacto_nombre);
        setContactoTelefono(a.contacto_telefono);
        setActiva(a.activa);
        setFoto(a.foto);
      })
      .catch(e => {
        toast.error('No se pudo abrir', messageFromError(e, 'Intenta de nuevo.'));
        navigation.goBack();
      })
      .finally(() => setCargando(false));
  }, [id, token, navigation, toast, cargada]);

  // Un «atrás» de más no bota lo escrito: si hay cambios, se pregunta.
  const confirmar = useConfirmar();
  const formulario = JSON.stringify([
    tipo, titulo, descripcion, repite, fecha, dias, hora, minuto, lugar, barrio, ubicacion, conCosto, precio,
    conCupo, cupo, contactoNombre, contactoTelefono, activa, foto, fotoNueva,
  ]);
  const formularioInicial = useRef<string | null>(null);
  const salirSinPreguntar = useRef(false);
  useEffect(() => {
    if (!cargando && formularioInicial.current === null) formularioInicial.current = formulario;
  }, [cargando, formulario]);
  const hayCambios = formularioInicial.current !== null && formulario !== formularioInicial.current;
  useEffect(
    () =>
      navigation.addListener('beforeRemove', e => {
        if (!hayCambios || salirSinPreguntar.current) return;
        e.preventDefault();
        confirmar({
          icono: 'alerta',
          titulo: id ? '¿Salir sin guardar los cambios?' : '¿Salir sin publicar?',
          texto: id ? 'Los cambios que hiciste se pierden.' : 'Lo que llenaste se pierde.',
          textoBoton: 'Salir sin guardar',
          peligro: true,
          accion: () => {
            salirSinPreguntar.current = true;
            navigation.dispatch(e.data.action);
          },
        });
      }),
    [navigation, hayCambios, confirmar, id],
  );

  function limpiar(campo: string) {
    if (errores[campo]) setErrores(({ [campo]: _, ...resto }) => resto);
  }

  async function elegirFoto() {
    try {
      const [archivo] = await pick({ type: [types.images] });
      if (archivo?.uri) setFotoNueva(archivo.uri);
    } catch (e) {
      if (isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED) return;
    }
  }

  function quitarFoto() {
    setFotoNueva(null);
    setFoto(null);
  }

  function validar(): FieldErrors {
    const e: FieldErrors = {};
    if (!titulo.trim()) e.titulo = 'Escribe un título corto.';
    if (!descripcion.trim()) e.descripcion = 'Cuenta de qué se trata.';
    if (repite && dias.length === 0) e.dias = 'Elige qué días de la semana se hace.';
    if (!repite && !fecha) e.fecha = 'Elige el día.';
    if (hora == null) e.hora = 'Elige la hora.';
    if (!lugar.trim()) e.lugar = 'Escribe dónde se encuentran.';
    if (conCosto && (!precio || Number(precio) < 1)) e.precio = 'Escribe cuánto cuesta, o apaga «Tiene costo».';
    if (conCupo && (!cupo || Number(cupo) < 1)) e.cupo = 'Escribe cuántas personas caben, o apaga «Cupo limitado».';
    if (!contactoNombre.trim()) e.contacto_nombre = 'Escribe a nombre de quién escriben.';
    if (!/^3\d{9}$/.test(contactoTelefono)) e.contacto_telefono = 'El celular debe tener 10 números y empezar por 3.';
    return e;
  }

  async function guardar() {
    if (guardando) return;
    const e = validar();
    setErrores(e);
    if (Object.keys(e).length) {
      toast.error('Revisa el formulario', Object.values(e)[0]);
      return;
    }
    const datos: DatosActividad = {
      tipo,
      titulo: titulo.trim(),
      descripcion: descripcion.trim(),
      repite,
      fecha: repite ? null : fecha,
      dias: repite ? dias : null,
      hora: `${dosCifras(hora!)}:${dosCifras(minuto)}`,
      lugar: lugar.trim(),
      barrio: barrio.trim() || null,
      lat: ubicacion?.lat ?? null,
      lng: ubicacion?.lng ?? null,
      precio: conCosto ? Number(precio) : null,
      cupo: conCupo ? Number(cupo) : null,
      contacto_nombre: contactoNombre.trim(),
      contacto_telefono: contactoTelefono,
      ...(id ? { activa } : null),
    };
    setGuardando(true);
    try {
      const a = await guardarActividad(token, datos, id, fotoNueva, !fotoNueva && !foto);
      toast.exito(id ? 'Cambios guardados' : '¡Actividad publicada!', id ? undefined : 'Ya aparece en Actividades.');
      salirSinPreguntar.current = true;
      navigation.replace('Actividad', { id: a.id, titulo: a.titulo });
    } catch (err) {
      setErrores(fieldErrorsFromError(err));
      toast.error('No se pudo guardar', messageFromError(err, 'Intenta de nuevo.'));
    } finally {
      setGuardando(false);
    }
  }

  if (cargando) {
    return <CargaMascota accion="agenda" texto="Abriendo la actividad" />;
  }

  const uriFoto = fotoNueva ?? imagenUrl(foto);
  // Una fecha guardada que ya no está entre los próximos días (pasó): se muestra igual.
  const fechaFuera = !!fecha && !proximosDias.some(d => isoFecha(d) === fecha);

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
        <View style={styles.seccion}>
          <Text style={styles.seccionTitulo}>¿Qué van a hacer?</Text>
          <View style={styles.tipos}>
            {TIPOS_ACTIVIDAD.map(t => {
              const activo = t.valor === tipo;
              return (
                <Pressable
                  key={t.valor}
                  style={[styles.tipo, activo && styles.tipoActivo]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: activo }}
                  accessibilityLabel={t.texto}
                  disabled={guardando}
                  onPress={() => setTipo(t.valor)}>
                  <Icon name={t.icono} size={22} color={activo ? c.goldText : c.muted} strokeWidth={2} />
                  <Text style={[styles.tipoTxt, activo && styles.tipoTxtActivo]}>{t.texto}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.seccion}>
          <Text style={styles.seccionTitulo}>Información</Text>
          <Text style={styles.label}>Título *</Text>
          <TextInput
            style={styles.input}
            value={titulo}
            onChangeText={v => { setTitulo(v); limpiar('titulo'); }}
            maxLength={120}
            editable={!guardando}
            placeholder="Ej: Trote al amanecer por el centro"
            placeholderTextColor={c.mutedSoft}
          />
          <FieldError mensaje={errores.titulo} />
          <Text style={styles.label}>De qué se trata *</Text>
          <TextInput
            style={[styles.input, styles.area]}
            value={descripcion}
            onChangeText={v => { setDescripcion(v); limpiar('descripcion'); }}
            multiline
            maxLength={3000}
            editable={!guardando}
            placeholder="Qué van a hacer, para quién es, qué hay que llevar…"
            placeholderTextColor={c.mutedSoft}
          />
          <FieldError mensaje={errores.descripcion} />

          <Text style={[styles.label, styles.separado]}>Foto (opcional)</Text>
          {uriFoto ? (
            <View style={styles.fotoCaja}>
              <ImagenConCarga source={{ uri: uriFoto }} resizeMethod="resize" style={styles.foto} />
              <TouchableOpacity style={styles.quitar} disabled={guardando} onPress={quitarFoto} hitSlop={6} accessibilityLabel="Quitar la foto">
                <Icon name="cerrar" size={13} color="#FFFFFF" strokeWidth={2.6} />
              </TouchableOpacity>
            </View>
          ) : (
            <PressableScale style={[styles.foto, styles.agregarFoto]} disabled={guardando} onPress={elegirFoto} accessibilityLabel="Añadir una foto">
              <Icon name="imagen" size={22} color={c.accent} />
              <Text style={styles.agregarTxt}>Añadir</Text>
            </PressableScale>
          )}
        </View>

        <View style={styles.seccion}>
          <Text style={styles.seccionTitulo}>¿Cuándo?</Text>
          <View style={styles.segmento}>
            {[
              { valor: false, texto: 'Un solo día' },
              { valor: true, texto: 'Cada semana' },
            ].map(o => (
              <Pressable
                key={o.texto}
                style={[styles.segmentoOpcion, repite === o.valor && styles.segmentoActivo]}
                accessibilityRole="radio"
                accessibilityState={{ selected: repite === o.valor }}
                disabled={guardando}
                onPress={() => { setRepite(o.valor); limpiar('fecha'); limpiar('dias'); }}>
                <Text style={[styles.segmentoTxt, repite === o.valor && styles.segmentoTxtActivo]}>{o.texto}</Text>
              </Pressable>
            ))}
          </View>

          {repite ? (
            <>
              <Text style={styles.label}>¿Qué días? *</Text>
              <View style={styles.diasSemana}>
                {DIAS_SEMANA.map(d => {
                  const marcado = dias.includes(d.n);
                  return (
                    <Pressable
                      key={d.n}
                      style={[styles.diaSemana, marcado && styles.chipActivo]}
                      accessibilityRole="checkbox"
                      accessibilityLabel={d.nombre}
                      accessibilityState={{ checked: marcado }}
                      disabled={guardando}
                      onPress={() => { setDias(l => (marcado ? l.filter(x => x !== d.n) : [...l, d.n])); limpiar('dias'); }}>
                      <Text style={[styles.diaSemanaTxt, marcado && styles.chipTxtActivo]}>{d.corto}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <FieldError mensaje={errores.dias} />
            </>
          ) : (
            <>
              <Text style={styles.label}>¿Qué día? *</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carrusel}>
                {fechaFuera && <ChipFecha fecha={new Date(`${fecha}T12:00:00`)} activo onPress={() => {}} />}
                {proximosDias.map(d => {
                  const valor = isoFecha(d);
                  return (
                    <ChipFecha
                      key={valor}
                      fecha={d}
                      activo={fecha === valor}
                      disabled={guardando}
                      onPress={() => { setFecha(valor); limpiar('fecha'); }}
                    />
                  );
                })}
              </ScrollView>
              <FieldError mensaje={errores.fecha} />
            </>
          )}

          <Text style={[styles.label, styles.separado]}>¿A qué hora? *</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carrusel}>
            {HORAS.map(h => (
              <Pressable
                key={h}
                style={[styles.chipHora, hora === h && styles.chipActivo]}
                accessibilityRole="radio"
                accessibilityState={{ selected: hora === h }}
                disabled={guardando}
                onPress={() => { setHora(h); limpiar('hora'); }}>
                <Text style={[styles.chipTxt, hora === h && styles.chipTxtActivo]}>
                  {h % 12 === 0 ? 12 : h % 12} {h < 12 ? 'a. m.' : 'p. m.'}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          <View style={styles.minutos}>
            {MINUTOS.map(m => (
              <Pressable
                key={m}
                style={[styles.chipMinuto, minuto === m && styles.chipActivo]}
                accessibilityRole="radio"
                accessibilityLabel={`y ${m} minutos`}
                accessibilityState={{ selected: minuto === m }}
                disabled={guardando}
                onPress={() => setMinuto(m)}>
                <Text style={[styles.chipTxt, minuto === m && styles.chipTxtActivo]}>:{dosCifras(m)}</Text>
              </Pressable>
            ))}
          </View>
          {hora != null && <Text style={styles.resumenHora}>Empieza a las {horaTexto(`${hora}:${minuto}`)}</Text>}
          <FieldError mensaje={errores.hora} />
        </View>

        <View style={styles.seccion}>
          <Text style={styles.seccionTitulo}>¿Dónde se encuentran?</Text>
          <Text style={styles.label}>Punto de encuentro *</Text>
          <TextInput
            style={styles.input}
            value={lugar}
            onChangeText={v => { setLugar(v); limpiar('lugar'); }}
            maxLength={191}
            editable={!guardando}
            placeholder="Ej: Parque Simón Bolívar"
            placeholderTextColor={c.mutedSoft}
          />
          <FieldError mensaje={errores.lugar} />
          <Text style={[styles.label, styles.separado]}>Barrio (opcional)</Text>
          <BarrioSelect valor={barrio} onSeleccionar={v => { setBarrio(v); limpiar('barrio'); }} placeholder="Elige el barrio" titulo="Barrio del punto de encuentro" disabled={guardando} />
          <FieldError mensaje={errores.barrio} />
          <View style={styles.separado} />
          <SelectorUbicacion tipo="actividad" valor={ubicacion} onCambiar={v => { setUbicacion(v); limpiar('lat'); }} disabled={guardando} barrio={barrio} />
          <FieldError mensaje={errores.lat ?? errores.lng} />
        </View>

        <View style={styles.seccion}>
          <Text style={styles.seccionTitulo}>Costo y cupos</Text>
          <View style={styles.switchFila}>
            <View style={styles.lleno}>
              <Text style={styles.switchTxt}>Tiene costo</Text>
              <Text style={styles.switchSub}>Por persona. Se te paga directo a ti, no por Vitrina.</Text>
            </View>
            <Switch value={conCosto} onValueChange={v => { setConCosto(v); limpiar('precio'); }} disabled={guardando} accessibilityLabel="Tiene costo" />
          </View>
          {conCosto && (
            <>
              <View style={styles.precioFila}>
                <Text style={styles.signo}>$</Text>
                <TextInput
                  style={[styles.input, styles.lleno]}
                  value={precio ? Number(precio).toLocaleString('es-CO') : ''}
                  onChangeText={v => { setPrecio(numero(v, 8)); limpiar('precio'); }}
                  keyboardType="number-pad"
                  editable={!guardando}
                  placeholder="5.000"
                  placeholderTextColor={c.mutedSoft}
                  accessibilityLabel="Precio por persona"
                />
              </View>
              <FieldError mensaje={errores.precio} />
            </>
          )}
          <View style={styles.switchFila}>
            <View style={styles.lleno}>
              <Text style={styles.switchTxt}>Cupo limitado</Text>
              <Text style={styles.switchSub}>Cuando se llena, nadie más puede unirse.</Text>
            </View>
            <Switch value={conCupo} onValueChange={v => { setConCupo(v); limpiar('cupo'); }} disabled={guardando} accessibilityLabel="Cupo limitado" />
          </View>
          {conCupo && (
            <>
              <TextInput
                style={styles.input}
                value={cupo}
                onChangeText={v => { setCupo(numero(v, 5)); limpiar('cupo'); }}
                keyboardType="number-pad"
                editable={!guardando}
                placeholder="¿Cuántas personas? Ej: 30"
                placeholderTextColor={c.mutedSoft}
                accessibilityLabel="Cupo de personas"
              />
              <FieldError mensaje={errores.cupo} />
            </>
          )}
        </View>

        <View style={styles.seccion}>
          <Text style={styles.seccionTitulo}>Contacto</Text>
          <Text style={styles.ayuda}>Quien tenga dudas te escribe por WhatsApp a este número.</Text>
          <Text style={styles.label}>Nombre *</Text>
          <TextInput style={styles.input} value={contactoNombre} onChangeText={v => { setContactoNombre(v); limpiar('contacto_nombre'); }}
            maxLength={100} editable={!guardando} placeholder="Quién organiza" placeholderTextColor={c.mutedSoft} />
          <FieldError mensaje={errores.contacto_nombre} />
          <Text style={styles.label}>Celular / WhatsApp *</Text>
          <TextInput style={styles.input} value={contactoTelefono} onChangeText={v => { setContactoTelefono(numero(v, 10)); limpiar('contacto_telefono'); }}
            keyboardType="number-pad" maxLength={10} editable={!guardando} placeholder="3001234567" placeholderTextColor={c.mutedSoft} />
          <FieldError mensaje={errores.contacto_telefono} />
          {!!id && (
            <View style={styles.switchFila}>
              <View style={styles.lleno}>
                <Text style={styles.switchTxt}>Visible para todos</Text>
                <Text style={styles.switchSub}>Apágalo para pausarla o si se cancela.</Text>
              </View>
              <Switch value={activa} onValueChange={setActiva} disabled={guardando} accessibilityLabel="Visible para todos" />
            </View>
          )}
        </View>

        <PressableScale style={[styles.boton, guardando && styles.botonOcupado]} disabled={guardando} onPress={guardar}>
          {guardando ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.botonTxt}>{id ? 'Guardar cambios' : 'Publicar actividad'}</Text>}
        </PressableScale>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Un día para tocar: «Sáb», «13», «dic». */
function ChipFecha({ fecha, activo, disabled, onPress }: { fecha: Date; activo: boolean; disabled?: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      style={[styles.chipFecha, activo && styles.chipActivo]}
      accessibilityRole="radio"
      accessibilityState={{ selected: activo }}
      disabled={disabled}
      onPress={onPress}>
      <Text style={[styles.chipFechaDia, activo && styles.chipTxtActivo]}>{DIA_CORTO[fecha.getDay()]}</Text>
      <Text style={[styles.chipFechaNumero, activo && styles.chipTxtActivo]}>{fecha.getDate()}</Text>
      <Text style={[styles.chipFechaDia, activo && styles.chipTxtActivo]}>{MES_CORTO[fecha.getMonth()]}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  contenido: { padding: 16, paddingBottom: 48 },
  lleno: { flex: 1 },
  seccion: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 18, marginBottom: 16, ...shadow.soft },
  seccionTitulo: { fontSize: 16, fontFamily: font.displaySemi, color: c.textStrong, marginBottom: 12 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 12.5, lineHeight: 18, marginTop: -4, marginBottom: 12 },
  label: { fontSize: 13, fontFamily: font.semibold, color: c.text, marginBottom: 6 },
  separado: { marginTop: 14 },
  input: {
    borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 16, marginBottom: 8, color: c.textStrong, fontFamily: font.regular,
  },
  area: { minHeight: 96, textAlignVertical: 'top' },
  tipos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tipo: {
    width: '31%', flexGrow: 1, alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 6, borderRadius: radius.md,
    borderWidth: 1.5, borderColor: c.border, backgroundColor: c.bg,
  },
  tipoActivo: { borderColor: c.accent, backgroundColor: c.accentSoft },
  tipoTxt: { color: c.muted, fontFamily: font.semibold, fontSize: 12.5, textAlign: 'center' },
  tipoTxtActivo: { color: c.textStrong },
  fotoCaja: { alignSelf: 'flex-start' },
  foto: { width: 92, height: 92, borderRadius: radius.md, backgroundColor: c.surface2 },
  quitar: {
    position: 'absolute', right: -6, top: -6, width: 24, height: 24, borderRadius: 12, backgroundColor: c.danger,
    alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.surface,
  },
  agregarFoto: { alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.borderStrong, backgroundColor: c.bg },
  agregarTxt: { color: c.goldText, fontFamily: font.semibold, fontSize: 12 },
  segmento: { flexDirection: 'row', padding: 4, borderRadius: radius.md, backgroundColor: c.surface2, marginBottom: 14 },
  segmentoOpcion: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radius.sm },
  segmentoActivo: { backgroundColor: c.surface, ...shadow.soft },
  segmentoTxt: { color: c.muted, fontFamily: font.semibold, fontSize: 14 },
  segmentoTxtActivo: { color: c.textStrong },
  diasSemana: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  diaSemana: {
    flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md,
    borderWidth: 1, borderColor: c.borderStrong,
  },
  diaSemanaTxt: { color: c.text, fontFamily: font.bold, fontSize: 15 },
  carrusel: { gap: 8, paddingRight: 8 },
  chipFecha: {
    width: 58, paddingVertical: 8, alignItems: 'center', borderRadius: radius.md, borderWidth: 1, borderColor: c.borderStrong,
  },
  chipFechaDia: { color: c.muted, fontFamily: font.medium, fontSize: 11.5 },
  chipFechaNumero: { color: c.textStrong, fontFamily: font.display, fontSize: 18, marginVertical: 1 },
  chipHora: { paddingHorizontal: 14, height: 40, justifyContent: 'center', borderRadius: radius.md, borderWidth: 1, borderColor: c.borderStrong },
  minutos: { flexDirection: 'row', gap: 8, marginTop: 10 },
  chipMinuto: { flex: 1, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, borderWidth: 1, borderColor: c.borderStrong },
  chipActivo: { backgroundColor: c.brand, borderColor: c.brand },
  chipTxt: { color: c.text, fontFamily: font.medium, fontSize: 13.5 },
  chipTxtActivo: { color: c.onBrand, fontFamily: font.semibold },
  resumenHora: { color: c.goldText, fontFamily: font.semibold, fontSize: 13, marginTop: 10 },
  precioFila: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  signo: { color: c.textStrong, fontFamily: font.display, fontSize: 20, marginTop: 11 },
  switchFila: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6, marginBottom: 10 },
  switchTxt: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14 },
  switchSub: { color: c.muted, fontFamily: font.regular, fontSize: 12, marginTop: 1 },
  boton: { backgroundColor: c.brand, borderRadius: radius.md, paddingVertical: 16, alignItems: 'center', ...shadow.soft },
  botonOcupado: { opacity: 0.85 },
  botonTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
}));
