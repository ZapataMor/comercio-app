/**
 * «Pregúntale a las droguerías»: la persona cuenta lo que siente («Tengo
 * cólicos»), responde tres preguntas rápidas (para quién, desde cuándo,
 * alergias) y elige a dónde se lo llevan. Las droguerías abiertas cerca le
 * ofrecen lo que tienen y ella elige (pantalla Consulta).
 *
 * Si lo que escribe parece una urgencia, el servidor lo detiene y aquí se le
 * pide llamar al 123 antes de publicar.
 */
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, Text, TextInput, View } from 'react-native';
import {
  AlertaConsulta,
  ApiError,
  ClienteDireccion,
  crearConsulta,
  DESDE_CONSULTA,
  DesdeConsulta,
  getClienteDirecciones,
  PARA_CONSULTA,
  ParaConsulta,
} from '../api';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import { ScrollTeclado } from '../components/EspacioTeclado';
import Icon from '../components/Icon';
import SelectorImagen from '../components/SelectorImagen';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { useLecturaEnFoco } from '../useLectura';

type Props = NativeStackScreenProps<RootStackParamList, 'ConsultarDrogueria'>;

/** Lo que más se pregunta: un toque y queda escrito. */
const EJEMPLOS = ['Tengo dolor de cabeza', 'Tengo cólicos', 'Tengo gripa', 'Tengo tos', 'Tengo fiebre', 'Tengo acidez', 'Tengo diarrea', 'Me duele una muela'];

export default function ConsultarDrogueriaScreen({ navigation, route }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth!.token;
  const toast = useToast();

  const [texto, setTexto] = useState(route.params?.texto ?? '');
  const [para, setPara] = useState<ParaConsulta | null>(null);
  const [desde, setDesde] = useState<DesdeConsulta | null>(null);
  const [alergias, setAlergias] = useState('');
  const [formula, setFormula] = useState<string | null>(null);
  const [acepto, setAcepto] = useState(false);
  const [direcciones, setDirecciones] = useState<ClienteDireccion[] | null>(null);
  const [direccionId, setDireccionId] = useState<number | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alerta, setAlerta] = useState<AlertaConsulta | null>(null);

  // Al volver de Mis direcciones aparece la que acaba de agregar.
  useLecturaEnFoco(
    useCallback(() => {
      getClienteDirecciones(token)
        .then(lista => {
          const conPunto = lista.filter(d => d.lat != null && d.lng != null);
          setDirecciones(conPunto);
          setDireccionId(actual =>
            actual && conPunto.some(d => d.id === actual) ? actual : (conPunto.find(d => d.es_principal) ?? conPunto[0])?.id ?? null,
          );
        })
        .catch(() => setDirecciones([]));
    }, [token]),
  );

  const faltante = !texto.trim()
    ? 'Cuéntanos qué sientes o qué necesitas.'
    : !para
      ? 'Dinos para quién es.'
      : !desde
        ? 'Dinos desde cuándo te pasa.'
        : !direccionId
          ? 'Elige a dónde te lo llevan.'
          : !acepto
            ? 'Acepta que las droguerías lean tu consulta.'
            : null;

  async function publicar(confirmoAlerta = false) {
    if (enviando) return;
    if (faltante) {
      setError(faltante);
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      const consulta = await crearConsulta(token, {
        texto,
        para: para!,
        desde: desde!,
        alergias,
        direccionId: direccionId!,
        formulaUri: formula,
        confirmoAlerta,
      });
      setAlerta(null);
      toast.exito('¡Consulta enviada!', `Le avisamos a ${consulta.negocios_avisados} droguería${consulta.negocios_avisados === 1 ? '' : 's'} cerca de ti.`);
      navigation.replace('Consulta', { id: consulta.id });
    } catch (e) {
      if (e instanceof ApiError && e.data?.codigo === 'senal_alarma' && e.data?.alerta) {
        setAlerta(e.data.alerta as AlertaConsulta);
      } else {
        setError(messageFromError(e, 'No pudimos enviar tu consulta. Intenta de nuevo.'));
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <View style={styles.fondo}>
      <ScrollTeclado contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
        <FadeInView>
          <View style={styles.cabecera}>
            <View style={styles.icono}>
              <Icon name="hospital" size={26} color={c.onAccent} />
            </View>
            <Text style={styles.titulo}>¿Qué sientes?</Text>
            <Text style={styles.subtitulo}>
              Cuéntalo con tus palabras. Las droguerías abiertas cerca de ti te ofrecen lo que tienen, con su precio, y tú eliges.
            </Text>
          </View>
        </FadeInView>

        <View style={styles.tarjeta}>
          <TextInput
            style={styles.campoGrande}
            value={texto}
            onChangeText={setTexto}
            placeholder="Ej.: Tengo cólicos desde esta mañana"
            placeholderTextColor={c.mutedSoft}
            multiline
            maxLength={300}
            accessibilityLabel="Qué sientes o qué necesitas"
          />
          <View style={styles.ejemplos}>
            {EJEMPLOS.map(e => (
              <Pressable key={e} style={styles.ejemplo} onPress={() => setTexto(e)} accessibilityRole="button">
                <Text style={styles.ejemploTxt}>{e}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <Text style={styles.seccion}>¿Para quién es?</Text>
        <Opciones opciones={PARA_CONSULTA} valor={para} onCambiar={setPara} />

        <Text style={styles.seccion}>¿Desde cuándo?</Text>
        <Opciones opciones={DESDE_CONSULTA} valor={desde} onCambiar={setDesde} />

        <Text style={styles.seccion}>¿Alergia a algún medicamento?</Text>
        <TextInput
          style={styles.campo}
          value={alergias}
          onChangeText={setAlergias}
          placeholder="Ej.: Penicilina (déjalo vacío si no)"
          placeholderTextColor={c.mutedSoft}
          maxLength={120}
        />

        <Text style={styles.seccion}>¿A dónde te lo llevan?</Text>
        {direcciones === null ? (
          <ActivityIndicator color={c.accent} />
        ) : direcciones.length === 0 ? (
          <PressableScale style={styles.sinDireccion} onPress={() => navigation.navigate('MisDirecciones')}>
            <Icon name="ubicacion" size={18} color={c.goldText} />
            <Text style={styles.sinDireccionTxt}>Agrega tu dirección con el punto en el mapa ›</Text>
          </PressableScale>
        ) : (
          <View style={styles.direcciones}>
            {direcciones.map(d => {
              const activa = d.id === direccionId;
              return (
                <Pressable
                  key={d.id}
                  style={[styles.direccion, activa && styles.direccionActiva]}
                  onPress={() => setDireccionId(d.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: activa }}>
                  <Icon name={activa ? 'casa' : 'ubicacion'} size={16} color={activa ? c.goldText : c.muted} />
                  <View style={styles.direccionTxt}>
                    <Text style={styles.direccionNombre} numberOfLines={1}>{d.nombre || d.direccion}</Text>
                    <Text style={styles.direccionBarrio} numberOfLines={1}>Barrio {d.barrio}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        <Text style={styles.seccion}>Fórmula médica (opcional)</Text>
        <Text style={styles.ayuda}>Si tienes fórmula, súbela: así te pueden ofrecer los medicamentos que la necesitan.</Text>
        <SelectorImagen uri={formula ?? undefined} onSelect={setFormula} label="Foto de la fórmula" disabled={enviando} />

        <Pressable
          style={styles.acepto}
          onPress={() => setAcepto(a => !a)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: acepto }}>
          {/* El borde va siempre: cambiarlo a una vista ya montada deja las esquinas rectas. */}
          <View style={styles.caja}>
            <View style={[styles.cajaLlena, { opacity: acepto ? 1 : 0 }]}>
              <Icon name="check" size={14} color={c.onAccent} />
            </View>
          </View>
          <Text style={styles.aceptoTxt}>
            Acepto que las droguerías cercanas lean mi consulta. No ven mi nombre ni mi celular: solo el barrio, hasta que elija una.
          </Text>
        </Pressable>

        <View style={styles.aviso}>
          <Icon name="escudo" size={16} color={c.muted} />
          <Text style={styles.avisoTxt}>
            Vitrina no da consejos médicos: cada droguería responde por lo que ofrece. Si empeoras o no mejoras en unos días, consulta a un médico.
          </Text>
        </View>

        {!!error && <Text style={styles.error}>{error}</Text>}

        <PressableScale
          style={[styles.boton, enviando && styles.botonOff]}
          onPress={() => publicar(false)}
          disabled={enviando}
          accessibilityRole="button">
          {enviando ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.botonTxt}>Preguntar a las droguerías</Text>}
        </PressableScale>
      </ScrollTeclado>

      <Modal visible={!!alerta} transparent animationType="fade" onRequestClose={() => setAlerta(null)}>
        <View style={styles.velo}>
          <View style={styles.alerta}>
            <View style={styles.alertaIcono}>
              <Icon name="alerta" size={28} color={c.danger} />
            </View>
            <Text style={styles.alertaTitulo}>Esto puede ser una urgencia</Text>
            <Text style={styles.alertaTxt}>{alerta?.mensaje}</Text>
            {alerta?.telefonos.map(t => (
              <PressableScale key={t.numero} style={styles.llamar} onPress={() => Linking.openURL(`tel:${t.numero}`)}>
                <Icon name="telefono" size={18} color={c.bg} />
                <Text style={styles.llamarTxt}>Llamar: {t.texto}</Text>
              </PressableScale>
            ))}
            <Pressable style={styles.igual} onPress={() => publicar(true)} disabled={enviando}>
              <Text style={styles.igualTxt}>{enviando ? 'Enviando…' : 'No es urgente: preguntar igual'}</Text>
            </Pressable>
            <Pressable style={styles.igual} onPress={() => setAlerta(null)}>
              <Text style={styles.cancelarTxt}>Volver</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Opciones<T extends string>({ opciones, valor, onCambiar }: { opciones: { valor: T; texto: string }[]; valor: T | null; onCambiar: (v: T) => void }) {
  const styles = useStyles();
  return (
    <View style={styles.opciones}>
      {opciones.map(o => {
        const activa = o.valor === valor;
        return (
          <Pressable
            key={o.valor}
            style={styles.opcion}
            onPress={() => onCambiar(o.valor)}
            accessibilityRole="radio"
            accessibilityState={{ selected: activa }}>
            {/* El fondo activo va siempre montado y solo cambia su opacidad. */}
            <View style={[styles.opcionFondo, { opacity: activa ? 1 : 0 }]} />
            <Text style={[styles.opcionTxt, activa && styles.opcionTxtActiva]}>{o.texto}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  fondo: { flex: 1, backgroundColor: c.bg },
  contenido: { padding: 20, paddingBottom: 48, gap: 10 },
  cabecera: { alignItems: 'center', gap: 8, marginBottom: 6 },
  icono: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: c.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.gold,
  },
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 26, textAlign: 'center' },
  subtitulo: { color: c.muted, fontFamily: font.regular, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  tarjeta: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 14, gap: 12, ...shadow.soft },
  campoGrande: {
    minHeight: 84,
    color: c.textStrong,
    fontFamily: font.medium,
    fontSize: 17,
    textAlignVertical: 'top',
    padding: 0,
  },
  ejemplos: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  ejemplo: { backgroundColor: c.accentSoft, borderRadius: 15, paddingHorizontal: 11, paddingVertical: 6 },
  ejemploTxt: { color: c.goldText, fontFamily: font.semibold, fontSize: 12 },
  seccion: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 15, marginTop: 10 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 18, marginTop: -4 },
  opciones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcion: {
    borderRadius: 19,
    borderWidth: 1,
    borderColor: c.borderStrong,
    paddingHorizontal: 14,
    height: 38,
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: c.surface,
  },
  opcionFondo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.brand },
  opcionTxt: { color: c.text, fontFamily: font.semibold, fontSize: 14 },
  opcionTxtActiva: { color: c.onBrand },
  campo: {
    backgroundColor: c.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: c.borderStrong,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: c.textStrong,
    fontFamily: font.regular,
    fontSize: 15,
  },
  direcciones: { gap: 8 },
  direccion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: c.surface,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: c.border,
    padding: 12,
  },
  direccionActiva: { borderColor: c.accent },
  direccionTxt: { flex: 1 },
  direccionNombre: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14 },
  direccionBarrio: { color: c.muted, fontFamily: font.regular, fontSize: 12 },
  sinDireccion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: c.accentSoft,
    borderRadius: radius.md,
    padding: 14,
  },
  sinDireccionTxt: { color: c.goldText, fontFamily: font.semibold, fontSize: 14, flex: 1 },
  acepto: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginTop: 12 },
  caja: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: c.accent,
    overflow: 'hidden',
    marginTop: 1,
  },
  cajaLlena: { flex: 1, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' },
  aceptoTxt: { flex: 1, color: c.text, fontFamily: font.regular, fontSize: 13, lineHeight: 19 },
  aviso: { flexDirection: 'row', gap: 8, backgroundColor: c.surface2, borderRadius: radius.md, padding: 12, marginTop: 4 },
  avisoTxt: { flex: 1, color: c.muted, fontFamily: font.regular, fontSize: 12, lineHeight: 17 },
  error: { color: c.danger, fontFamily: font.semibold, fontSize: 13, textAlign: 'center' },
  boton: {
    backgroundColor: c.brand,
    borderRadius: 26,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    ...shadow.card,
  },
  botonOff: { opacity: 0.7 },
  botonTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
  velo: { flex: 1, backgroundColor: c.scrim, justifyContent: 'center', padding: 24 },
  alerta: { backgroundColor: c.surface, borderRadius: radius.xl, padding: 22, gap: 12, alignItems: 'stretch', ...shadow.card },
  alertaIcono: {
    alignSelf: 'center',
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: c.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertaTitulo: { color: c.textStrong, fontFamily: font.display, fontSize: 20, textAlign: 'center' },
  alertaTxt: { color: c.text, fontFamily: font.regular, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  llamar: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.danger,
    borderRadius: 24,
    height: 48,
  },
  llamarTxt: { color: c.bg, fontFamily: font.bold, fontSize: 15 },
  igual: { alignItems: 'center', paddingVertical: 8 },
  igualTxt: { color: c.text, fontFamily: font.semibold, fontSize: 14, textDecorationLine: 'underline' },
  cancelarTxt: { color: c.muted, fontFamily: font.semibold, fontSize: 14 },
}));
