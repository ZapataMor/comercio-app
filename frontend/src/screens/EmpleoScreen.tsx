/**
 * Detalle de una vacante: el cargo, quién contrata y dónde, cuánto paga, la
 * jornada, qué hará la persona y qué se pide. Abajo, siempre a la vista,
 * «Me postulo» (deja el celular, un mensaje corto y, si quiere, su hoja de
 * vida) y escribirle por WhatsApp a quien publica.
 *
 * Quien la publicó ve además a los postulados, con su mensaje, su hoja de vida
 * y botones para escribirles o llamarlos, y «Editar».
 */
import ImagenConCarga from '../components/ImagenConCarga';
import InfoConCuenta from '../components/InfoConCuenta';
import CargaMascota from '../components/mascota/CargaMascota';
import { errorCodes, isErrorWithCode, pick } from '@react-native-documents/picker';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Modal, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArchivoElegido,
  Empleo,
  getEmpleo,
  HojaVida,
  hojaVidaUrl,
  imagenUrl,
  postularmeEmpleo,
  Postulado,
  retirarPostulacion,
} from '../api';
import { useAuth } from '../AuthContext';
import { PressableScale } from '../components/anim';
import { telefonoInternacional } from '../components/BotonesContacto';
import { EspacioTecladoModal } from '../components/EspacioTeclado';
import FieldError from '../components/FieldError';
import Icon, { IconName } from '../components/Icon';
import { areaEmpleo, JORNADAS, publicadaTexto, salarioTexto, vacantesTexto, venceTexto } from '../empleos';
import { fieldErrorsFromError, messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { haceCuantoPublicada } from '../propiedades';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { Objetivo } from '../tutorial/Objetivo';
import { useExigirCuenta } from '../useExigirCuenta';
import { useLectura } from '../useLectura';
import { usePolling } from '../usePolling';

type Props = NativeStackScreenProps<RootStackParamList, 'Empleo'>;

/** PDF, Word (.doc y .docx) o una foto de la hoja de vida. */
const TIPOS_HOJA_VIDA = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/png',
];
const MAX_HOJA_VIDA = 5 * 1024 * 1024;

/**
 * Abre el selector de archivos del teléfono para elegir la hoja de vida.
 * null = no eligió nada; si el archivo no sirve, lanza un Error con el porqué.
 */
async function elegirHojaVida(): Promise<ArchivoElegido | null> {
  try {
    const [archivo] = await pick({ type: TIPOS_HOJA_VIDA });
    if (!archivo?.uri) return null;
    if (archivo.size != null && archivo.size > MAX_HOJA_VIDA) {
      throw new Error('La hoja de vida pesa más de 5 MB. Elige un archivo más liviano.');
    }
    return { uri: archivo.uri, nombre: archivo.name || 'hoja-de-vida.pdf', tipo: archivo.type || 'application/pdf' };
  } catch (err) {
    if (isErrorWithCode(err) && err.code === errorCodes.OPERATION_CANCELED) return null;
    throw err;
  }
}

export default function EmpleoScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { auth } = useAuth();
  // Sin cuenta también se ve (vacío = petición sin sesión).
  const token = auth?.token ?? '';
  const exigirCuenta = useExigirCuenta();
  const [empleo, setEmpleo] = useState<Empleo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [postulando, setPostulando] = useState(false);
  const [retirando, setRetirando] = useState(false);
  const [subiendoHoja, setSubiendoHoja] = useState(false);

  const cargar = useCallback(() => {
    getEmpleo(token, id)
      .then(e => {
        setEmpleo(e);
        setError(null);
      })
      .catch(e => setError(messageFromError(e, 'No se pudo cargar la vacante.')));
  }, [token, id]);

  useLectura(cargar, [cargar]);
  // Quien publica ve llegar a los postulados; los demás, si la pausan o la editan.
  usePolling(cargar, 60000, ['empleos']);

  if (!empleo) {
    return (
      <View style={styles.centro}>
        {error ? (
          <>
            <Icon name="maletin" size={32} color={c.chevron} />
            <Text style={styles.errorTxt}>{error}</Text>
            <PressableScale style={styles.reintentar} onPress={cargar}>
              <Text style={styles.reintentarTxt}>Reintentar</Text>
            </PressableScale>
          </>
        ) : (
          <CargaMascota accion="leer" texto="Consultando la vacante" icono="maletin" />
        )}
      </View>
    );
  }

  const e = empleo;
  const area = areaEmpleo(e.area);
  const uri = imagenUrl(e.logo);
  const abierta = e.activa && !e.vencida;
  const jornada = JORNADAS.find(j => j.valor === e.jornada);
  const mensaje = `Hola, vi en Vitrina la vacante «${e.titulo}» de ${e.empresa}. Quisiera más información.`;

  const datos: { icono: IconName; titulo: string; texto: string }[] = [
    ...(e.limitado ? [] : [{ icono: 'efectivo' as IconName, titulo: salarioTexto(e), texto: 'Se acuerda y se paga directo, sin Vitrina' }]),
    { icono: 'reloj', titulo: jornada?.texto ?? '', texto: jornada?.detalle ?? '' },
    ...(e.limitado ? [] : [{ icono: 'ubicacion' as IconName, titulo: e.lugar || e.barrio || 'Maicao', texto: e.lugar ? e.barrio ?? '' : '' }]),
    { icono: 'usuarios', titulo: vacantesTexto(e.vacantes), texto: e.vacantes === 1 ? 'Necesitan una persona' : `Necesitan ${e.vacantes} personas` },
  ];

  async function retirar() {
    if (retirando) return;
    setRetirando(true);
    try {
      const nuevo = await retirarPostulacion(token, e.id);
      toast.exito('Postulación retirada');
      if (nuevo) setEmpleo(nuevo);
      else navigation.goBack();
    } catch (err) {
      toast.error('No se pudo retirar', messageFromError(err, 'Intenta de nuevo.'));
    } finally {
      setRetirando(false);
    }
  }

  async function escribir(telefono: string, texto: string) {
    try {
      await Linking.openURL(`https://wa.me/${telefonoInternacional(telefono)}?text=${encodeURIComponent(texto)}`);
    } catch {
      toast.error('No se pudo abrir WhatsApp', telefono);
    }
  }

  function abrirHoja(hoja: HojaVida) {
    Linking.openURL(hojaVidaUrl(hoja)).catch(() => toast.error('No se pudo abrir la hoja de vida', 'Intenta de nuevo.'));
  }

  /** Ya me postulé sin hoja de vida: la agrego sin cambiar el celular ni el mensaje. */
  async function agregarHoja() {
    const mia = e.mi_postulacion;
    if (subiendoHoja || !mia) return;
    let archivo: ArchivoElegido | null;
    try {
      archivo = await elegirHojaVida();
    } catch (err) {
      toast.error('No se pudo adjuntar', messageFromError(err, 'Elige otro archivo.'));
      return;
    }
    if (!archivo) return;
    setSubiendoHoja(true);
    try {
      setEmpleo(await postularmeEmpleo(token, e.id, mia.telefono, mia.mensaje, archivo));
      toast.exito('Hoja de vida agregada', `${e.contacto_nombre} ya la puede ver.`);
    } catch (err) {
      toast.error('No se pudo subir la hoja de vida', messageFromError(err, 'Intenta de nuevo.'));
    } finally {
      setSubiendoHoja(false);
    }
  }

  function llamar(telefono: string) {
    Linking.openURL(`tel:${telefono}`).catch(() => toast.error('No se pudo llamar', telefono));
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: 110 + insets.bottom }}>
        <View style={styles.cuerpo}>
          {e.es_mia && (
            <View style={styles.mia}>
              <Icon name="usuario" size={16} color={c.goldText} />
              <Text style={styles.miaTxt}>
                {e.vencida
                  ? 'Es tu vacante y se venció: renuévala en «Mis vacantes» para que la vean.'
                  : e.activa
                    ? `Es tu vacante. Así la ven quienes buscan trabajo. ${venceTexto(e.vence_el)}.`
                    : 'Es tu vacante y está pausada: nadie la ve.'}
              </Text>
              <PressableScale onPress={() => navigation.navigate('EditarEmpleo', { id: e.id })} hitSlop={8}>
                <Text style={styles.miaAccion}>Editar</Text>
              </PressableScale>
            </View>
          )}

          <View style={styles.encabezado}>
            <View style={styles.logo}>
              {uri ? <ImagenConCarga source={{ uri }} resizeMethod="resize" style={styles.logoFoto} /> : <Icon name={area.icono} size={28} color={c.textStrong} strokeWidth={1.9} />}
            </View>
            <View style={styles.lleno}>
              <Text style={styles.empresa} numberOfLines={2}>{e.empresa}</Text>
              {!!e.publicada_at && <Text style={styles.publicada}>{publicadaTexto(e.publicada_at)}</Text>}
            </View>
          </View>

          <View style={styles.etiquetaArea}>
            <Icon name={area.icono} size={13} color={c.goldText} strokeWidth={2.4} />
            <Text style={styles.areaTxt}>{area.texto}</Text>
          </View>
          <Text style={styles.titulo}>{e.titulo}</Text>
          {!!e.mi_postulacion && (
            <View style={styles.postulado}>
              <Icon name="check" size={14} color={c.success} strokeWidth={2.8} />
              <Text style={styles.postuladoTxt}>
                Te postulaste {haceCuantoPublicada(e.mi_postulacion.fecha)}. Te escribirán al {e.mi_postulacion.telefono}.
              </Text>
            </View>
          )}
          {!!e.mi_postulacion && (e.mi_postulacion.hoja_vida ? (
            <BotonHoja texto={`Tu hoja de vida: ${e.mi_postulacion.hoja_vida.nombre}`} onPress={() => abrirHoja(e.mi_postulacion!.hoja_vida!)} />
          ) : abierta ? (
            <BotonHoja texto="Agregar mi hoja de vida" icono="mas" cargando={subiendoHoja} onPress={agregarHoja} />
          ) : null)}

          <View style={styles.datos}>
            {datos.map(d => (
              <View key={d.icono} style={styles.dato}>
                <View style={styles.datoIcono}>
                  <Icon name={d.icono} size={18} color={c.accent} strokeWidth={2} />
                </View>
                <View style={styles.lleno}>
                  <Text style={styles.datoTitulo}>{d.titulo}</Text>
                  {!!d.texto && <Text style={styles.datoTexto}>{d.texto}</Text>}
                </View>
              </View>
            ))}
          </View>

          {e.limitado && <InfoConCuenta que="el salario, el lugar y el contacto" style={styles.conCuenta} />}

          <Text style={styles.seccion}>Qué harás</Text>
          <Text style={styles.texto}>{e.descripcion}</Text>

          {!!e.requisitos && (
            <>
              <Text style={styles.seccion}>Qué piden</Text>
              <Text style={styles.texto}>{e.requisitos}</Text>
            </>
          )}

          {!e.limitado && <>
          <Text style={styles.seccion}>Contacto</Text>
          <View style={styles.contacto}>
            <View style={styles.avatar}>
              <Text style={styles.avatarTxt}>{e.contacto_nombre.trim().charAt(0).toUpperCase() || '?'}</Text>
            </View>
            <View style={styles.lleno}>
              <Text style={styles.contactoNombre}>{e.contacto_nombre}</Text>
              <Text style={styles.contactoSub}>Escríbele si tienes preguntas</Text>
            </View>
          </View>
          </>}

          {e.es_mia && (
            <>
              <Text style={styles.seccion}>
                Postulados{e.lista_postulaciones?.length ? ` (${e.lista_postulaciones.length})` : ''}
              </Text>
              {e.lista_postulaciones?.length ? (
                <View style={styles.lista}>
                  {e.lista_postulaciones.map((p, i) => (
                    <FilaPostulado
                      key={p.id}
                      postulado={p}
                      separada={i > 0}
                      onEscribir={() => escribir(p.telefono, `Hola ${p.nombre.split(' ')[0]}, vi que te postulaste en Vitrina a «${e.titulo}».`)}
                      onAbrirHoja={abrirHoja}
                      onLlamar={() => llamar(p.telefono)}
                    />
                  ))}
                </View>
              ) : (
                <Text style={styles.texto}>Todavía nadie se ha postulado. Cuando alguien lo haga te llegará un aviso.</Text>
              )}
            </>
          )}
        </View>
      </ScrollView>

      {/* Postularse y escribir, siempre a la vista. */}
      <View style={[styles.barra, { paddingBottom: insets.bottom + 12 }]}>
        {!e.limitado && <PressableScale
          style={styles.whatsapp}
          onPress={() => escribir(e.contacto_telefono, mensaje)}
          accessibilityLabel={`Escribir por WhatsApp a ${e.contacto_nombre}`}>
          <Icon name="whatsapp" size={20} color={c.textStrong} />
        </PressableScale>}
        {/* Para el tutorial: «Me postulo» (no se señala en las propias). */}
        <Objetivo id="empleo.postular" activo={!e.es_mia && abierta && !e.me_postule} style={styles.lleno}>
          {e.es_mia ? (
            <PressableScale style={styles.principal} onPress={() => navigation.navigate('EditarEmpleo', { id: e.id })}>
              <Icon name="editar" size={18} color={c.onBrand} />
              <Text style={styles.principalTxt}>Editar vacante</Text>
            </PressableScale>
          ) : e.me_postule ? (
            <PressableScale style={[styles.principal, styles.retirar]} disabled={retirando} onPress={retirar}>
              {retirando ? <ActivityIndicator color={c.textStrong} /> : <Text style={styles.retirarTxt}>Retirar postulación</Text>}
            </PressableScale>
          ) : !abierta ? (
            <View style={[styles.principal, styles.apagado]}>
              <Text style={styles.apagadoTxt}>{e.vencida ? 'Esta vacante ya cerró' : 'Vacante pausada'}</Text>
            </View>
          ) : (
            <PressableScale
              style={styles.principal}
              onPress={() => exigirCuenta('Para postularte entra con tu celular o crea tu cuenta.') && setPostulando(true)}>
              <Icon name="maletin" size={18} color={c.onBrand} strokeWidth={2.2} />
              <Text style={styles.principalTxt}>Me postulo</Text>
            </PressableScale>
          )}
        </Objetivo>
      </View>

      <Postularme
        visible={postulando}
        empleo={e}
        telefonoInicial={auth?.user.telefono ?? ''}
        onCerrar={() => setPostulando(false)}
        onListo={nuevo => {
          setPostulando(false);
          setEmpleo(nuevo);
          toast.exito('¡Te postulaste!', `${e.contacto_nombre} verá tu mensaje y te escribirá si le interesa.`);
        }}
      />
    </View>
  );
}

function FilaPostulado({
  postulado: p,
  separada,
  onEscribir,
  onLlamar,
  onAbrirHoja,
}: {
  postulado: Postulado;
  separada: boolean;
  onEscribir: () => void;
  onLlamar: () => void;
  onAbrirHoja: (hoja: HojaVida) => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.persona, separada && styles.personaSeparada]}>
      <View style={styles.personaFila}>
        <View style={styles.avatarChico}>
          <Text style={styles.avatarChicoTxt}>{p.nombre.trim().charAt(0).toUpperCase() || '?'}</Text>
        </View>
        <View style={styles.lleno}>
          <Text style={styles.personaNombre} numberOfLines={1}>{p.nombre}</Text>
          <Text style={styles.personaSub} numberOfLines={1}>{[p.telefono, haceCuantoPublicada(p.fecha)].filter(Boolean).join(' · ')}</Text>
        </View>
        <TouchableOpacity style={styles.personaBoton} onPress={onLlamar} hitSlop={6} accessibilityLabel={`Llamar a ${p.nombre}`}>
          <Icon name="telefono" size={17} color={c.text} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.personaBoton} onPress={onEscribir} hitSlop={6} accessibilityLabel={`Escribir por WhatsApp a ${p.nombre}`}>
          <Icon name="whatsapp" size={17} color={c.text} />
        </TouchableOpacity>
      </View>
      {!!p.mensaje && <Text style={styles.personaMensaje}>«{p.mensaje}»</Text>}
      {!!p.hoja_vida && (
        <View style={styles.personaHoja}>
          <BotonHoja texto="Ver hoja de vida" detalle={p.hoja_vida.nombre} onPress={() => onAbrirHoja(p.hoja_vida!)} />
        </View>
      )}
    </View>
  );
}

/** Botón angosto con el ícono de documento: abrir o adjuntar una hoja de vida. */
function BotonHoja({
  texto,
  detalle,
  icono = 'lista',
  cargando,
  onPress,
}: {
  texto: string;
  detalle?: string;
  icono?: IconName;
  cargando?: boolean;
  onPress: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <TouchableOpacity style={styles.hoja} onPress={onPress} disabled={cargando} accessibilityRole="button" accessibilityLabel={texto}>
      {cargando ? <ActivityIndicator size="small" color={c.accent} /> : <Icon name={icono} size={15} color={c.accent} strokeWidth={2.2} />}
      <Text style={[styles.hojaTxt, !!detalle && styles.hojaTxtFijo]} numberOfLines={1}>{texto}</Text>
      {!!detalle && <Text style={styles.hojaDetalle} numberOfLines={1}>{detalle}</Text>}
    </TouchableOpacity>
  );
}

/**
 * Hoja para postularse: el celular donde quiere que le escriban (el de su
 * cuenta, si lo tiene), un mensaje corto opcional y su hoja de vida (opcional).
 */
function Postularme({
  visible,
  empleo,
  telefonoInicial,
  onCerrar,
  onListo,
}: {
  visible: boolean;
  empleo: Empleo;
  telefonoInicial: string;
  onCerrar: () => void;
  onListo: (e: Empleo) => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const { auth } = useAuth();
  const [telefono, setTelefono] = useState(telefonoInicial);
  const [mensaje, setMensaje] = useState('');
  const [hoja, setHoja] = useState<ArchivoElegido | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [errorTelefono, setErrorTelefono] = useState<string | undefined>();

  useEffect(() => {
    if (visible) {
      setTelefono(telefonoInicial);
      setMensaje('');
      setHoja(null);
      setErrorTelefono(undefined);
    }
  }, [visible, telefonoInicial]);

  async function enviar() {
    if (enviando) return;
    if (!/^3\d{9}$/.test(telefono)) {
      setErrorTelefono('El celular debe tener 10 números y empezar por 3.');
      return;
    }
    setEnviando(true);
    try {
      // Sin hoja de vida va como siempre (JSON); con ella, el archivo se sube.
      const args = [auth!.token, empleo.id, telefono, mensaje.trim() || null] as const;
      onListo(await (hoja ? postularmeEmpleo(...args, hoja) : postularmeEmpleo(...args)));
    } catch (err) {
      const campos = fieldErrorsFromError(err);
      if (campos.telefono) setErrorTelefono(campos.telefono);
      else if (campos.hoja_vida) toast.error('Revisa la hoja de vida', campos.hoja_vida);
      else toast.error('No se pudo postular', messageFromError(err, 'Intenta de nuevo.'));
    } finally {
      setEnviando(false);
    }
  }

  async function adjuntar() {
    try {
      const archivo = await elegirHojaVida();
      if (archivo) setHoja(archivo);
    } catch (err) {
      toast.error('No se pudo adjuntar', messageFromError(err, 'Elige otro archivo.'));
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCerrar}>
      <EspacioTecladoModal style={styles.fondo}>
        <View style={styles.caja}>
          <Text style={styles.cajaTitulo}>Postularme</Text>
          <Text style={styles.cajaTexto}>
            {empleo.contacto_nombre} verá tu nombre, este celular, tu mensaje y tu hoja de vida para escribirte por WhatsApp.
          </Text>
          <Text style={styles.label}>Celular / WhatsApp *</Text>
          <TextInput
            style={styles.input}
            value={telefono}
            onChangeText={v => { setTelefono(v.replace(/[^0-9]/g, '').slice(0, 10)); setErrorTelefono(undefined); }}
            keyboardType="number-pad"
            maxLength={10}
            editable={!enviando}
            placeholder="3001234567"
            placeholderTextColor={c.mutedSoft}
            accessibilityLabel="Celular"
          />
          <FieldError mensaje={errorTelefono} />
          <Text style={styles.label}>Mensaje (opcional)</Text>
          <TextInput
            style={[styles.input, styles.campoLargo]}
            value={mensaje}
            onChangeText={setMensaje}
            multiline
            maxLength={500}
            editable={!enviando}
            placeholder="Cuéntale tu experiencia y desde cuándo puedes empezar."
            placeholderTextColor={c.mutedSoft}
            accessibilityLabel="Mensaje"
          />
          <Text style={styles.label}>Hoja de vida (opcional)</Text>
          {hoja ? (
            <View style={styles.archivo}>
              <Icon name="lista" size={16} color={c.accent} strokeWidth={2.2} />
              <Text style={styles.archivoNombre} numberOfLines={1}>{hoja.nombre}</Text>
              <TouchableOpacity onPress={() => setHoja(null)} disabled={enviando} hitSlop={8} accessibilityLabel="Quitar la hoja de vida">
                <Icon name="cerrar" size={16} color={c.muted} strokeWidth={2.4} />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity style={styles.adjuntar} onPress={adjuntar} disabled={enviando} accessibilityRole="button">
              <Icon name="mas" size={16} color={c.textStrong} strokeWidth={2.4} />
              <Text style={styles.adjuntarTxt}>Adjuntar hoja de vida</Text>
            </TouchableOpacity>
          )}
          <Text style={styles.archivoAyuda}>PDF, Word o una foto, de hasta 5 MB.</Text>
          <PressableScale style={[styles.enviar, enviando && styles.enviarOcupado]} disabled={enviando} onPress={enviar}>
            {enviando ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.principalTxt}>Enviar postulación</Text>}
          </PressableScale>
          <TouchableOpacity onPress={onCerrar} disabled={enviando}>
            <Text style={styles.volver}>Volver</Text>
          </TouchableOpacity>
        </View>
      </EspacioTecladoModal>
    </Modal>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12, backgroundColor: c.bg },
  errorTxt: { color: c.text, fontFamily: font.medium, fontSize: 15, textAlign: 'center' },
  reintentar: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: c.brand },
  reintentarTxt: { color: c.onBrand, fontFamily: font.bold },
  lleno: { flex: 1 },
  cuerpo: { padding: 20 },
  mia: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.accentSoft,
    borderRadius: radius.md, padding: 12, marginBottom: 16,
  },
  miaTxt: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 13 },
  miaAccion: { color: c.goldText, fontFamily: font.bold, fontSize: 14 },
  encabezado: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  logo: {
    width: 60, height: 60, borderRadius: radius.lg, backgroundColor: c.surface2, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  logoFoto: { width: '100%', height: '100%' },
  empresa: { color: c.textStrong, fontFamily: font.semibold, fontSize: 16 },
  publicada: { color: c.muted, fontFamily: font.regular, fontSize: 12.5, marginTop: 2 },
  etiquetaArea: {
    flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', marginTop: 18,
    borderWidth: 1.5, borderColor: c.accent, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4,
  },
  areaTxt: { color: c.textStrong, fontFamily: font.semibold, fontSize: 12 },
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 24, lineHeight: 31, marginTop: 10 },
  postulado: {
    flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10,
    paddingHorizontal: 10, paddingVertical: 7, borderRadius: radius.md, backgroundColor: c.successSoft,
  },
  postuladoTxt: { flex: 1, color: c.success, fontFamily: font.semibold, fontSize: 13 },
  datos: { marginTop: 18, gap: 10 },
  dato: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg,
    backgroundColor: c.surface, ...shadow.soft,
  },
  datoIcono: { width: 36, height: 36, borderRadius: radius.sm, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  datoTitulo: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14.5 },
  datoTexto: { color: c.muted, fontFamily: font.regular, fontSize: 12.5, marginTop: 1 },
  seccion: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 16, marginTop: 24, marginBottom: 8 },
  texto: { color: c.text, fontFamily: font.regular, fontSize: 15, lineHeight: 22 },
  conCuenta: { marginTop: 14 },
  contacto: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg,
    backgroundColor: c.surface, ...shadow.soft,
  },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { color: c.onAccent, fontFamily: font.displayExtra, fontSize: 17 },
  contactoNombre: { color: c.textStrong, fontFamily: font.semibold, fontSize: 15 },
  contactoSub: { color: c.muted, fontFamily: font.regular, fontSize: 13, marginTop: 1 },
  lista: { borderRadius: radius.lg, backgroundColor: c.surface, paddingHorizontal: 14, ...shadow.soft },
  persona: { paddingVertical: 12 },
  personaSeparada: { borderTopWidth: 1, borderTopColor: c.border },
  personaFila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatarChico: { width: 34, height: 34, borderRadius: 17, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' },
  avatarChicoTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 14 },
  personaNombre: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14.5 },
  personaSub: { color: c.muted, fontFamily: font.regular, fontSize: 12.5, marginTop: 1 },
  personaBoton: {
    width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: c.borderStrong,
  },
  personaMensaje: { color: c.text, fontFamily: font.regular, fontSize: 13.5, lineHeight: 19, marginTop: 8, marginLeft: 44 },
  personaHoja: { marginLeft: 44 },
  barra: {
    position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10,
    paddingHorizontal: 16, paddingTop: 12, backgroundColor: c.surface,
    borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, ...shadow.card,
  },
  whatsapp: {
    width: 54, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md,
    borderWidth: 1, borderColor: c.borderStrong,
  },
  principal: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52,
    borderRadius: radius.md, backgroundColor: c.brand, paddingVertical: 14,
  },
  principalTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
  retirar: { backgroundColor: c.surface, borderWidth: 1.5, borderColor: c.borderStrong },
  retirarTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  apagado: { backgroundColor: c.surface2 },
  apagadoTxt: { color: c.muted, fontFamily: font.semibold, fontSize: 15 },
  fondo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 24 },
  caja: { backgroundColor: c.surface, borderRadius: radius.xl, padding: 22, ...shadow.card },
  cajaTitulo: { fontSize: 18, fontFamily: font.display, color: c.textStrong, marginBottom: 6 },
  cajaTexto: { fontSize: 13, fontFamily: font.regular, color: c.text, lineHeight: 19, marginBottom: 14 },
  label: { fontSize: 13, fontFamily: font.semibold, color: c.text, marginBottom: 6 },
  input: {
    borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md, paddingHorizontal: 14,
    paddingVertical: 11, fontSize: 15, fontFamily: font.regular, color: c.textStrong, marginBottom: 8,
  },
  campoLargo: { minHeight: 90, textAlignVertical: 'top' },
  adjuntar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 11,
    borderRadius: radius.md, borderWidth: 1, borderStyle: 'dashed', borderColor: c.borderStrong,
  },
  adjuntarTxt: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14 },
  archivo: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 11, paddingHorizontal: 12,
    borderRadius: radius.md, backgroundColor: c.accentSoft,
  },
  archivoNombre: { flex: 1, color: c.textStrong, fontFamily: font.medium, fontSize: 14 },
  archivoAyuda: { color: c.muted, fontFamily: font.regular, fontSize: 12, marginTop: 6 },
  hoja: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', maxWidth: '100%', marginTop: 8,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: c.borderStrong,
  },
  hojaTxt: { flexShrink: 1, color: c.textStrong, fontFamily: font.semibold, fontSize: 13 },
  hojaTxtFijo: { flexShrink: 0 },
  hojaDetalle: { flexShrink: 1, color: c.muted, fontFamily: font.regular, fontSize: 12 },
  enviar: { backgroundColor: c.brand, borderRadius: radius.md, paddingVertical: 14, alignItems: 'center', marginTop: 10 },
  enviarOcupado: { opacity: 0.85 },
  volver: { textAlign: 'center', color: c.muted, fontFamily: font.semibold, marginTop: 14 },
}));
