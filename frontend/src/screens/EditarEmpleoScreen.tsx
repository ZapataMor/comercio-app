/**
 * Publicar o editar una vacante: a nombre de quién (uno de mis negocios o a
 * mi nombre), el área, el cargo y qué hará la persona, la jornada y cuántas
 * personas se necesitan, cuánto se paga (o «a convenir»), dónde se trabaja (con
 * un toque, en uno de mis negocios: llena su barrio y su dirección) y a quién
 * escribirle.
 */
import CargaMascota from '../components/mascota/CargaMascota';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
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
import { AreaEmpleo, DatosEmpleo, getEmpleo, guardarEmpleo, JornadaEmpleo, PeriodoPago } from '../api';
import { useAuth } from '../AuthContext';
import { useNegocio } from '../NegocioContext';
import { PressableScale } from '../components/anim';
import BarrioSelect from '../components/BarrioSelect';
import { useConfirmar } from '../components/Confirmacion';
import FieldError from '../components/FieldError';
import Icon from '../components/Icon';
import { AREAS_EMPLEO, JORNADAS, PERIODOS_PAGO, salarioTexto } from '../empleos';
import { FieldErrors, fieldErrorsFromError, messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { useLectura } from '../useLectura';

type Props = NativeStackScreenProps<RootStackParamList, 'EditarEmpleo'>;

/** Solo dígitos, sin pasarse del largo. */
const numero = (v: string, largo: number) => v.replace(/[^0-9]/g, '').slice(0, largo);
const MAX_VACANTES = 100;

export default function EditarEmpleoScreen({ navigation, route }: Props) {
  const id = route.params?.id;
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const { auth } = useAuth();
  const token = auth!.token;
  const user = auth!.user;
  // Negocios a cuyo nombre puede publicar (los suyos).
  const misNegocios = (user.negocios ?? []).filter(n => n.rol === 'propietario');
  // Mis negocios con su dirección o barrio, para «¿Dónde se trabaja?» → «En <negocio>».
  const { negocios: negociosCompletos } = useNegocio();
  // De quien trabaja en su casa, solo el barrio: la vacante es pública.
  const lugaresNegocio = negociosCompletos
    .map(n => (n.desde_casa ? { ...n, direccion: null } : n))
    .filter(n => n.rol === 'propietario' && (n.direccion?.trim() || n.barrio?.trim()));

  const [cargando, setCargando] = useState(!!id);
  const [negocioId, setNegocioId] = useState<number | null>(misNegocios.length ? misNegocios[0].id : null);
  // Al editar una vacante de un negocio que no está en la lista (lo administra sin ser dueño).
  const [negocioGuardado, setNegocioGuardado] = useState<{ id: number; nombre: string } | null>(null);
  const [empresa, setEmpresa] = useState('');
  const [area, setArea] = useState<AreaEmpleo>('ventas');
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [requisitos, setRequisitos] = useState('');
  const [jornada, setJornada] = useState<JornadaEmpleo>('completo');
  const [vacantes, setVacantes] = useState(1);
  const [conSalario, setConSalario] = useState(true);
  const [salario, setSalario] = useState('');
  const [periodo, setPeriodo] = useState<PeriodoPago>('mes');
  const [barrio, setBarrio] = useState('');
  const [lugar, setLugar] = useState('');
  const [contactoNombre, setContactoNombre] = useState([user.name, user.apellidos].filter(Boolean).join(' '));
  const [contactoTelefono, setContactoTelefono] = useState(user.telefono ?? '');
  const [activa, setActiva] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [errores, setErrores] = useState<FieldErrors>({});

  const [cargada, setCargada] = useState<number | null>(null);
  useLectura(() => {
    navigation.setOptions({ title: id ? 'Editar vacante' : 'Publicar vacante' });
    if (!id || cargada === id) return;
    getEmpleo(token, id)
      .then(e => {
        setCargada(id);
        setNegocioId(e.negocio_id);
        if (e.negocio_id && !misNegocios.some(n => n.id === e.negocio_id)) setNegocioGuardado({ id: e.negocio_id, nombre: e.empresa });
        setEmpresa(e.negocio_id ? '' : e.empresa);
        setArea(e.area);
        setTitulo(e.titulo);
        setDescripcion(e.descripcion);
        setRequisitos(e.requisitos ?? '');
        setJornada(e.jornada);
        setVacantes(e.vacantes);
        setConSalario(!!e.salario);
        setSalario(e.salario ? String(e.salario) : '');
        setPeriodo(e.periodo_pago ?? 'mes');
        setBarrio(e.barrio ?? '');
        setLugar(e.lugar ?? '');
        setContactoNombre(e.contacto_nombre);
        setContactoTelefono(e.contacto_telefono);
        setActiva(e.activa);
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
    negocioId, empresa, area, titulo, descripcion, requisitos, jornada, vacantes, conSalario, salario, periodo,
    barrio, lugar, contactoNombre, contactoTelefono, activa,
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

  /** Se trabaja en uno de mis negocios: su barrio y su dirección quedan en la vacante. */
  function enMiNegocio(n: { barrio?: string | null; direccion: string | null }) {
    setBarrio(n.barrio?.trim() ?? '');
    setLugar(n.direccion?.trim() ?? '');
    limpiar('barrio');
    limpiar('lugar');
  }
  const esLugarDe = (n: { barrio?: string | null; direccion: string | null }) =>
    (n.barrio?.trim() ?? '') === barrio && (n.direccion?.trim() ?? '') === lugar;

  function limpiar(campo: string) {
    if (errores[campo]) setErrores(({ [campo]: _, ...resto }) => resto);
  }

  function validar(): FieldErrors {
    const e: FieldErrors = {};
    if (negocioId == null && !empresa.trim()) e.empresa = 'Escribe quién contrata.';
    if (!titulo.trim()) e.titulo = 'Escribe el cargo, por ejemplo «Vendedor de mostrador».';
    if (!descripcion.trim()) e.descripcion = 'Cuenta qué hará la persona.';
    if (conSalario && (!salario || Number(salario) < 1000)) e.salario = 'Escribe cuánto pagas, o apaga «Decir cuánto pago».';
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
    const datos: DatosEmpleo = {
      area,
      titulo: titulo.trim(),
      descripcion: descripcion.trim(),
      requisitos: requisitos.trim() || null,
      jornada,
      salario: conSalario ? Number(salario) : null,
      periodo_pago: conSalario ? periodo : null,
      negocio_id: negocioId,
      empresa: negocioId == null ? empresa.trim() : null,
      lugar: lugar.trim() || null,
      barrio: barrio.trim() || null,
      vacantes,
      contacto_nombre: contactoNombre.trim(),
      contacto_telefono: contactoTelefono,
      ...(id ? { activa } : null),
    };
    setGuardando(true);
    try {
      const guardado = await guardarEmpleo(token, datos, id);
      toast.exito(id ? 'Cambios guardados' : '¡Vacante publicada!', id ? undefined : 'Ya aparece en Empleos.');
      salirSinPreguntar.current = true;
      navigation.replace('Empleo', { id: guardado.id, titulo: guardado.titulo });
    } catch (err) {
      setErrores(fieldErrorsFromError(err));
      toast.error('No se pudo guardar', messageFromError(err, 'Intenta de nuevo.'));
    } finally {
      setGuardando(false);
    }
  }

  if (cargando) {
    return <CargaMascota accion="leer" texto="Abriendo la vacante" icono="maletin" />;
  }

  const opcionesNegocio = [...misNegocios.map(n => ({ id: n.id, nombre: n.nombre })), ...(negocioGuardado ? [negocioGuardado] : [])];

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
        <View style={styles.seccion}>
          <Text style={styles.seccionTitulo}>¿Quién contrata?</Text>
          {opcionesNegocio.length > 0 && (
            <View style={styles.chips}>
              {opcionesNegocio.map(n => (
                <Chip
                  key={n.id}
                  texto={n.nombre}
                  icono="tienda"
                  activo={negocioId === n.id}
                  disabled={guardando}
                  onPress={() => { setNegocioId(n.id); limpiar('empresa'); limpiar('negocio_id'); }}
                />
              ))}
              <Chip texto="Otro / a mi nombre" icono="usuario" activo={negocioId == null} disabled={guardando} onPress={() => setNegocioId(null)} />
            </View>
          )}
          {negocioId != null ? (
            <Text style={styles.ayuda}>La vacante sale con el nombre y la foto de tu negocio.</Text>
          ) : (
            <>
              <Text style={[styles.label, opcionesNegocio.length > 0 && styles.separado]}>Nombre del negocio o de quien contrata *</Text>
              <TextInput
                style={styles.input}
                value={empresa}
                onChangeText={v => { setEmpresa(v); limpiar('empresa'); }}
                maxLength={100}
                editable={!guardando}
                placeholder="Ej: Taller El Progreso, Familia Pérez"
                placeholderTextColor={c.mutedSoft}
              />
            </>
          )}
          <FieldError mensaje={errores.empresa ?? errores.negocio_id} />
        </View>

        <View style={styles.seccion}>
          <Text style={styles.seccionTitulo}>Área</Text>
          <View style={styles.areas}>
            {AREAS_EMPLEO.map(a => {
              const activo = a.valor === area;
              return (
                <Pressable
                  key={a.valor}
                  style={[styles.areaOpcion, activo && styles.opcionActiva]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: activo }}
                  accessibilityLabel={a.texto}
                  disabled={guardando}
                  onPress={() => setArea(a.valor)}>
                  <Icon name={a.icono} size={20} color={activo ? c.goldText : c.muted} strokeWidth={2} />
                  <Text style={[styles.areaTxt, activo && styles.opcionTxtActiva]}>{a.texto}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.seccion}>
          <Text style={styles.seccionTitulo}>El trabajo</Text>
          <Text style={styles.label}>Cargo *</Text>
          <TextInput
            style={styles.input}
            value={titulo}
            onChangeText={v => { setTitulo(v); limpiar('titulo'); }}
            maxLength={120}
            editable={!guardando}
            placeholder="Ej: Vendedor(a) de mostrador"
            placeholderTextColor={c.mutedSoft}
          />
          <FieldError mensaje={errores.titulo} />
          <Text style={styles.label}>Qué hará la persona *</Text>
          <TextInput
            style={[styles.input, styles.campoLargo]}
            value={descripcion}
            onChangeText={v => { setDescripcion(v); limpiar('descripcion'); }}
            multiline
            maxLength={3000}
            editable={!guardando}
            placeholder="Tareas, horario, días de descanso…"
            placeholderTextColor={c.mutedSoft}
          />
          <FieldError mensaje={errores.descripcion} />
          <Text style={styles.label}>Qué pides (opcional)</Text>
          <TextInput
            style={[styles.input, styles.campoLargo]}
            value={requisitos}
            onChangeText={v => { setRequisitos(v); limpiar('requisitos'); }}
            multiline
            maxLength={2000}
            editable={!guardando}
            placeholder="Experiencia, moto propia, curso de manipulación de alimentos…"
            placeholderTextColor={c.mutedSoft}
          />
          <FieldError mensaje={errores.requisitos} />
        </View>

        <View style={styles.seccion}>
          <Text style={styles.seccionTitulo}>Jornada</Text>
          <View style={styles.jornadas}>
            {JORNADAS.map(j => {
              const activo = j.valor === jornada;
              return (
                <Pressable
                  key={j.valor}
                  style={[styles.jornada, activo && styles.opcionActiva]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: activo }}
                  disabled={guardando}
                  onPress={() => setJornada(j.valor)}>
                  <Text style={[styles.jornadaTxt, activo && styles.opcionTxtActiva]}>{j.texto}</Text>
                  <Text style={styles.jornadaDetalle}>{j.detalle}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.vacantesFila}>
            <View style={styles.lleno}>
              <Text style={styles.switchTxt}>¿Cuántas personas necesitas?</Text>
            </View>
            <TouchableOpacity
              style={styles.paso}
              disabled={guardando || vacantes <= 1}
              onPress={() => setVacantes(v => Math.max(1, v - 1))}
              accessibilityLabel="Una persona menos">
              <Icon name="menos" size={16} color={vacantes <= 1 ? c.mutedSoft : c.textStrong} strokeWidth={2.4} />
            </TouchableOpacity>
            <Text style={styles.vacantesNumero}>{vacantes}</Text>
            <TouchableOpacity
              style={styles.paso}
              disabled={guardando || vacantes >= MAX_VACANTES}
              onPress={() => setVacantes(v => Math.min(MAX_VACANTES, v + 1))}
              accessibilityLabel="Una persona más">
              <Icon name="mas" size={16} color={c.textStrong} strokeWidth={2.4} />
            </TouchableOpacity>
          </View>
          <FieldError mensaje={errores.vacantes} />
        </View>

        <View style={styles.seccion}>
          <Text style={styles.seccionTitulo}>Pago</Text>
          <View style={styles.switchFila}>
            <View style={styles.lleno}>
              <Text style={styles.switchTxt}>Decir cuánto pago</Text>
              <Text style={styles.switchSub}>Las vacantes con el pago a la vista reciben más postulados. Si lo apagas, dirá «a convenir».</Text>
            </View>
            <Switch value={conSalario} onValueChange={v => { setConSalario(v); limpiar('salario'); }} disabled={guardando} accessibilityLabel="Decir cuánto pago" />
          </View>
          {conSalario && (
            <>
              <View style={styles.precioFila}>
                <Text style={styles.signo}>$</Text>
                <TextInput
                  style={[styles.input, styles.lleno]}
                  value={salario ? Number(salario).toLocaleString('es-CO') : ''}
                  onChangeText={v => { setSalario(numero(v, 9)); limpiar('salario'); }}
                  keyboardType="number-pad"
                  editable={!guardando}
                  placeholder="1.500.000"
                  placeholderTextColor={c.mutedSoft}
                  accessibilityLabel="Cuánto pagas"
                />
              </View>
              <FieldError mensaje={errores.salario} />
              <View style={styles.chips}>
                {PERIODOS_PAGO.map(p => (
                  <Chip key={p.valor} texto={p.texto} activo={periodo === p.valor} disabled={guardando} onPress={() => { setPeriodo(p.valor); limpiar('periodo_pago'); }} />
                ))}
              </View>
              <FieldError mensaje={errores.periodo_pago} />
              {!!salario && Number(salario) >= 1000 && (
                <Text style={styles.resumen}>Se verá así: {salarioTexto({ salario: Number(salario), periodo_pago: periodo })}</Text>
              )}
            </>
          )}
        </View>

        <View style={styles.seccion}>
          <Text style={styles.seccionTitulo}>¿Dónde se trabaja?</Text>
          {lugaresNegocio.length > 0 && (
            <View style={[styles.chips, styles.chipsLugar]}>
              {lugaresNegocio.map(n => (
                <Chip
                  key={n.id}
                  texto={`En ${n.nombre}`}
                  icono="tienda"
                  activo={esLugarDe(n)}
                  disabled={guardando}
                  onPress={() => enMiNegocio(n)}
                />
              ))}
              <Chip
                texto="Otro lugar"
                icono="ubicacion"
                activo={!lugaresNegocio.some(esLugarDe)}
                disabled={guardando}
                onPress={() => { if (lugaresNegocio.some(esLugarDe)) enMiNegocio({ barrio: '', direccion: '' }); }}
              />
            </View>
          )}
          <Text style={styles.label}>Barrio (opcional)</Text>
          <BarrioSelect valor={barrio} onSeleccionar={v => { setBarrio(v); limpiar('barrio'); }} placeholder="Elige el barrio" titulo="Barrio donde se trabaja" disabled={guardando} />
          <FieldError mensaje={errores.barrio} />
          <Text style={[styles.label, styles.separado]}>Dirección o referencia (opcional)</Text>
          <TextInput
            style={styles.input}
            value={lugar}
            onChangeText={v => { setLugar(v); limpiar('lugar'); }}
            maxLength={191}
            editable={!guardando}
            placeholder="Ej: Calle 12 con carrera 10"
            placeholderTextColor={c.mutedSoft}
          />
          <FieldError mensaje={errores.lugar} />
        </View>

        <View style={styles.seccion}>
          <Text style={styles.seccionTitulo}>Contacto</Text>
          <Text style={styles.ayuda}>Quien tenga preguntas te escribe por WhatsApp a este número.</Text>
          <Text style={styles.label}>Nombre *</Text>
          <TextInput style={styles.input} value={contactoNombre} onChangeText={v => { setContactoNombre(v); limpiar('contacto_nombre'); }}
            maxLength={100} editable={!guardando} placeholder="Quién recibe a los postulados" placeholderTextColor={c.mutedSoft} />
          <FieldError mensaje={errores.contacto_nombre} />
          <Text style={styles.label}>Celular / WhatsApp *</Text>
          <TextInput style={styles.input} value={contactoTelefono} onChangeText={v => { setContactoTelefono(numero(v, 10)); limpiar('contacto_telefono'); }}
            keyboardType="number-pad" maxLength={10} editable={!guardando} placeholder="3001234567" placeholderTextColor={c.mutedSoft} />
          <FieldError mensaje={errores.contacto_telefono} />
          {!!id && (
            <View style={styles.switchFila}>
              <View style={styles.lleno}>
                <Text style={styles.switchTxt}>Visible para todos</Text>
                <Text style={styles.switchSub}>Apágalo para pausarla o cuando ya consigas a la persona.</Text>
              </View>
              <Switch value={activa} onValueChange={setActiva} disabled={guardando} accessibilityLabel="Visible para todos" />
            </View>
          )}
        </View>

        <PressableScale style={[styles.boton, guardando && styles.botonOcupado]} disabled={guardando} onPress={guardar}>
          {guardando ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.botonTxt}>{id ? 'Guardar cambios' : 'Publicar vacante'}</Text>}
        </PressableScale>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Chip({
  texto,
  icono,
  activo,
  disabled,
  onPress,
}: {
  texto: string;
  icono?: 'tienda' | 'usuario' | 'ubicacion';
  activo: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      style={[styles.chip, activo && styles.chipActivo]}
      accessibilityRole="radio"
      accessibilityState={{ selected: activo }}
      disabled={disabled}
      onPress={onPress}>
      {!!icono && <Icon name={icono} size={14} color={activo ? c.onBrand : c.muted} strokeWidth={2.2} />}
      <Text style={[styles.chipTxt, activo && styles.chipTxtActivo]} numberOfLines={1}>{texto}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  contenido: { padding: 16, paddingBottom: 48 },
  lleno: { flex: 1 },
  seccion: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 18, marginBottom: 16, ...shadow.soft },
  seccionTitulo: { fontSize: 16, fontFamily: font.displaySemi, color: c.textStrong, marginBottom: 12 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 12.5, lineHeight: 18, marginTop: 4, marginBottom: 8 },
  label: { fontSize: 13, fontFamily: font.semibold, color: c.text, marginBottom: 6 },
  separado: { marginTop: 14 },
  input: {
    borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 16, marginBottom: 8, color: c.textStrong, fontFamily: font.regular,
  },
  campoLargo: { minHeight: 96, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  chipsLugar: { marginBottom: 14 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%', height: 38, paddingHorizontal: 14,
    borderRadius: 19, borderWidth: 1, borderColor: c.borderStrong,
  },
  chipActivo: { backgroundColor: c.brand, borderColor: c.brand },
  chipTxt: { flexShrink: 1, color: c.text, fontFamily: font.medium, fontSize: 13.5 },
  chipTxtActivo: { color: c.onBrand, fontFamily: font.semibold },
  areas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  areaOpcion: {
    width: '22%', flexGrow: 1, alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 4, borderRadius: radius.md,
    borderWidth: 1.5, borderColor: c.border, backgroundColor: c.bg,
  },
  opcionActiva: { borderColor: c.accent, backgroundColor: c.accentSoft },
  areaTxt: { color: c.muted, fontFamily: font.semibold, fontSize: 12, textAlign: 'center' },
  opcionTxtActiva: { color: c.textStrong },
  jornadas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  jornada: {
    width: '47%', flexGrow: 1, paddingVertical: 12, paddingHorizontal: 12, borderRadius: radius.md,
    borderWidth: 1.5, borderColor: c.border, backgroundColor: c.bg,
  },
  jornadaTxt: { color: c.text, fontFamily: font.semibold, fontSize: 14 },
  jornadaDetalle: { color: c.muted, fontFamily: font.regular, fontSize: 12, marginTop: 2 },
  vacantesFila: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16 },
  paso: {
    width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: c.borderStrong,
  },
  vacantesNumero: { minWidth: 28, textAlign: 'center', color: c.textStrong, fontFamily: font.display, fontSize: 20 },
  precioFila: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 4 },
  signo: { color: c.textStrong, fontFamily: font.display, fontSize: 20, marginTop: 11 },
  resumen: { color: c.goldText, fontFamily: font.semibold, fontSize: 13, marginTop: 8 },
  switchFila: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6, marginBottom: 10 },
  switchTxt: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14 },
  switchSub: { color: c.muted, fontFamily: font.regular, fontSize: 12, marginTop: 1 },
  boton: { backgroundColor: c.brand, borderRadius: radius.md, paddingVertical: 16, alignItems: 'center', ...shadow.soft },
  botonOcupado: { opacity: 0.85 },
  botonTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
}));
