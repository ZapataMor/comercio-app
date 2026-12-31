/**
 * «Ser domiciliario»: el cliente manda la placa (escrita y en foto), tres
 * fotos de su vehículo, la de su cara y su cédula por los dos lados. El
 * administrador lo revisa en la web; mientras tanto ve en qué va y, si le
 * pidieron corregir algo, qué es (solo cambia esa foto). Al aprobarlo recibe
 * el rol de domiciliario y desde aquí pasa a «Mis entregas».
 */
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, View } from 'react-native';
import {
  dejarDeSerDomiciliario,
  enviarRegistroDomiciliario,
  FotoDomiciliario,
  getRegistroDomiciliario,
  imagenUrl,
  RegistroDomiciliario,
} from '../api';
import { useAuth } from '../AuthContext';
import { PressableScale } from '../components/anim';
import CampoFoto from '../components/CampoFoto';
import { useConfirmar } from '../components/Confirmacion';
import Icon, { IconName } from '../components/Icon';
import CargaMascota from '../components/mascota/CargaMascota';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { abrirEntregas } from '../RootNavigation';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { useLectura } from '../useLectura';
import { usePolling } from '../usePolling';
import { useSalirSinGuardar } from '../useSalirSinGuardar';
import { ScrollTeclado } from '../components/EspacioTeclado';

type Props = NativeStackScreenProps<RootStackParamList, 'SerDomiciliario'>;
type Campo = { clave: FotoDomiciliario; titulo: string; ayuda: string; icono: IconName };

const CARA: Campo = { clave: 'persona', titulo: 'Tu cara', ayuda: 'De frente y con buena luz. Sin gorra, sin casco, sin gafas oscuras y sin tapabocas.', icono: 'usuario' };
const CEDULA: Campo[] = [
  { clave: 'cedula_frente', titulo: 'Cédula por delante', ayuda: 'Completa y que se lea bien.', icono: 'tarjeta' },
  { clave: 'cedula_atras', titulo: 'Cédula por detrás', ayuda: 'Completa y que se lea bien.', icono: 'tarjeta' },
];
const PLACA: Campo = { clave: 'placa', titulo: 'Foto de la placa', ayuda: 'De cerca: que se lean todas las letras y números.', icono: 'camara' };
const VEHICULO: Campo[] = [
  { clave: 'frente', titulo: 'Por el frente', ayuda: 'El vehículo completo.', icono: 'moto' },
  { clave: 'lado', titulo: 'Por un lado', ayuda: 'Cualquiera de los dos lados, completo.', icono: 'moto' },
  { clave: 'atras', titulo: 'Por detrás', ayuda: 'Completo y con la placa a la vista.', icono: 'moto' },
];
const TODAS = [CARA, ...CEDULA, PLACA, ...VEHICULO];

/** Moto ABC12D, carro ABC123, motocarro 123ABC. */
const PLACA_VALIDA = /^([A-Z]{3}\d{2}[0-9A-Z]|\d{3}[A-Z]{3})$/;

export default function SerDomiciliarioScreen({ navigation }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const confirmar = useConfirmar();
  const { auth, actualizarUsuario } = useAuth();
  const token = auth!.token;
  const user = auth!.user;

  // undefined: aún no se sabe; null: no lo ha enviado.
  const [registro, setRegistro] = useState<RegistroDomiciliario | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);
  const [placa, setPlaca] = useState('');
  const [fotos, setFotos] = useState<Partial<Record<FotoDomiciliario, string>>>({});
  const [enviando, setEnviando] = useState(false);
  const enCurso = useRef(false);

  const cargar = useCallback(() => {
    getRegistroDomiciliario(token)
      .then(r => {
        // Una lectura que venía de antes no pisa lo que se está enviando.
        if (enCurso.current) return;
        setRegistro(r.registro);
        setError(null);
        actualizarUsuario(r.user);
      })
      .catch(e => setError(messageFromError(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useLectura(cargar, [cargar]);
  // Al aprobarlo o pedirle corregir llega el aviso en vivo; cada minuto, de respaldo.
  usePolling(cargar, 60000, ['perfil']);

  // Son siete fotos: que un «atrás» sin querer no las borre.
  const llenando = editando || registro === null;
  const { preguntar } = useSalirSinGuardar(
    llenando && !enviando && (Object.keys(fotos).length > 0 || placa !== (registro?.placa ?? '')),
  );

  function corregir() {
    setPlaca(registro?.placa ?? '');
    setFotos({});
    setEditando(true);
  }

  const misDatosCompletos = !!user.name?.trim() && !!user.apellidos?.trim() && !!user.telefono?.trim();

  async function enviar() {
    if (enCurso.current) return;
    if (!misDatosCompletos) {
      toast.error('Faltan tus datos', 'Toca «Completar» y escribe tus apellidos y tu celular.');
      return;
    }
    const falta = TODAS.find(f => !fotos[f.clave] && !registro?.fotos[f.clave]);
    if (falta) {
      toast.error('Falta una foto', `Pon la foto: ${falta.titulo}.`);
      return;
    }
    if (!PLACA_VALIDA.test(placa)) {
      toast.error('Revisa la placa', 'Escríbela completa. Ej.: moto ABC12D, carro ABC123.');
      return;
    }
    enCurso.current = true;
    setEnviando(true);
    try {
      const r = await enviarRegistroDomiciliario(token, placa, fotos);
      setRegistro(r.registro);
      actualizarUsuario(r.user);
      setEditando(false);
      setFotos({});
      toast.exito('Datos enviados', r.message);
    } catch (e) {
      toast.error('No se pudo enviar', messageFromError(e));
    } finally {
      enCurso.current = false;
      setEnviando(false);
    }
  }

  function retirar() {
    confirmar({
      icono: 'alerta',
      titulo: '¿Retirar tu solicitud?',
      texto: 'Borramos tu placa y tus fotos. Si después quieres ser domiciliario, tendrás que enviarlas otra vez.',
      textoBoton: 'Retirar solicitud',
      peligro: true,
      accion: async () => {
        try {
          const r = await dejarDeSerDomiciliario(token);
          actualizarUsuario(r.user);
          setRegistro(null);
          setEditando(false);
          setPlaca('');
          setFotos({});
          toast.exito('Listo', r.message);
        } catch (e) {
          toast.error('No se pudo retirar', messageFromError(e));
          cargar();
        }
      },
    });
  }

  if (user.roles.includes('domiciliario')) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.contenido}>
        <Estado icono="check" color={c.success} titulo="¡Ya eres domiciliario!" texto="Entra en turno desde Mis entregas para ver los pedidos y recibir los avisos." />
        <Boton texto="Ir a mis entregas" onPress={abrirEntregas} />
      </ScrollView>
    );
  }

  if (registro === undefined) {
    return (
      <View style={styles.centro}>
        {error ? (
          <>
            <Text style={styles.error}>{error}</Text>
            <Boton texto="Reintentar" onPress={cargar} />
          </>
        ) : (
          <CargaMascota accion="ruta" texto="Preparando tu registro" />
        )}
      </View>
    );
  }

  if (registro && !editando) {
    const corrige = registro.estado === 'rechazado';
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.contenido}>
        <Estado
          icono={corrige ? 'alerta' : 'reloj'}
          color={corrige ? c.danger : c.goldText}
          titulo={corrige ? 'Corrige esto' : 'Estamos revisando tus datos'}
          texto={corrige ? registro.motivo ?? 'Revisa tus datos y envíalos otra vez.' : 'Te avisamos cuando te aprobemos. Mientras tanto puedes comprar como siempre.'}
        />
        <Boton texto={corrige ? 'Corregir mis datos' : 'Cambiar mis datos'} onPress={corregir} />
        <PressableScale style={styles.secundario} onPress={retirar}>
          <Text style={[styles.secundarioTxt, { color: c.danger }]}>Retirar mi solicitud</Text>
        </PressableScale>
      </ScrollView>
    );
  }

  const campo = (f: Campo) => (
    <CampoFoto
      key={f.clave}
      titulo={f.titulo}
      ayuda={f.ayuda}
      icono={f.icono}
      frontal={f === CARA}
      uri={fotos[f.clave] ?? imagenUrl(registro?.fotos[f.clave])}
      onElegir={uri => setFotos(x => ({ ...x, [f.clave]: uri }))}
    />
  );

  return (
    <ScrollTeclado style={styles.container} contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
      {registro?.estado === 'rechazado' && !!registro.motivo ? (
        <View style={[styles.aviso, styles.avisoArriba, { backgroundColor: c.dangerSoft }]}>
          <Icon name="alerta" size={18} color={c.danger} />
          <Text style={styles.avisoTxt}>{registro.motivo}</Text>
        </View>
      ) : (
        <>
          <Text style={styles.tituloGrande}>Gana llevando pedidos</Text>
          <Text style={styles.texto}>Envía estos datos. Los revisamos y te avisamos cuando puedas empezar. Sigues siendo cliente.</Text>
        </>
      )}

      <Text style={styles.seccion}>1. Tú</Text>
      <PressableScale style={styles.misDatos} onPress={() => navigation.navigate('MiInformacion')}>
        <View style={styles.lleno}>
          <Text style={styles.nombre}>{[user.name, user.apellidos].filter(Boolean).join(' ')}</Text>
          <Text style={[styles.detalle, !misDatosCompletos && { color: c.danger }]}>
            {misDatosCompletos ? `Celular ${user.telefono}` : 'Faltan tus apellidos o tu celular'}
          </Text>
        </View>
        <Text style={styles.enlace}>{misDatosCompletos ? 'Cambiar' : 'Completar'}</Text>
      </PressableScale>
      {campo(CARA)}

      <Text style={styles.seccion}>2. Tu cédula</Text>
      {CEDULA.map(campo)}

      <Text style={styles.seccion}>3. La placa</Text>
      <TextInput
        style={styles.placa}
        value={placa}
        onChangeText={t => setPlaca(t.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
        placeholder="ABC12D"
        placeholderTextColor={c.mutedSoft}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={6}
        accessibilityLabel="Placa del vehículo"
      />
      {campo(PLACA)}

      <Text style={styles.seccion}>4. Tu vehículo</Text>
      {VEHICULO.map(campo)}

      <View style={[styles.aviso, { backgroundColor: c.infoSoft }]}>
        <Icon name="escudo" size={18} color={c.info} />
        <Text style={styles.avisoTxt}>
          Tu cédula y tus fotos solo las ve el equipo de Vitrina, para comprobar quién eres. Al enviar confirmas que son tuyas y autorizas que las revisemos.
        </Text>
      </View>

      <Boton texto={registro ? 'Guardar y enviar' : 'Enviar mis datos'} onPress={enviar} cargando={enviando} />
      {!!registro && !enviando && (
        <PressableScale style={styles.secundario} onPress={() => preguntar(() => setEditando(false))}>
          <Text style={styles.secundarioTxt}>Cancelar</Text>
        </PressableScale>
      )}
    </ScrollTeclado>
  );
}

function Estado({ icono, color, titulo, texto }: { icono: IconName; color: string; titulo: string; texto: string }) {
  const styles = useStyles();
  return (
    <View style={[styles.estado, { borderColor: color }]}>
      <Icon name={icono} size={34} color={color} />
      <Text style={styles.estadoTitulo}>{titulo}</Text>
      <Text style={styles.estadoTexto}>{texto}</Text>
    </View>
  );
}

function Boton({ texto, onPress, cargando }: { texto: string; onPress: () => void; cargando?: boolean }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <PressableScale style={styles.boton} onPress={onPress} disabled={cargando} accessibilityRole="button" accessibilityLabel={texto}>
      {cargando ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.botonTxt}>{texto}</Text>}
    </PressableScale>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  contenido: { padding: 16, paddingBottom: 40 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: c.bg },
  lleno: { flex: 1 },
  error: { color: c.danger, fontFamily: font.medium, fontSize: 14, textAlign: 'center' },
  tituloGrande: { color: c.textStrong, fontFamily: font.display, fontSize: 24 },
  texto: { color: c.muted, fontFamily: font.regular, fontSize: 15, lineHeight: 21, marginTop: 4 },
  seccion: { color: c.textStrong, fontFamily: font.display, fontSize: 18, marginTop: 24, marginBottom: 4 },
  misDatos: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8, padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  nombre: { color: c.textStrong, fontFamily: font.bold, fontSize: 16 },
  detalle: { color: c.muted, fontFamily: font.regular, fontSize: 14, marginTop: 2 },
  enlace: { color: c.goldText, fontFamily: font.semibold, fontSize: 14 },
  placa: {
    marginTop: 8, borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12,
    color: c.textStrong, fontFamily: font.extra, fontSize: 20, letterSpacing: 3, backgroundColor: c.surface,
  },
  aviso: { flexDirection: 'row', gap: 10, marginTop: 20, padding: 12, borderRadius: radius.md },
  avisoArriba: { marginTop: 0 },
  avisoTxt: { flex: 1, color: c.text, fontFamily: font.regular, fontSize: 14, lineHeight: 19 },
  boton: { marginTop: 16, alignItems: 'center', justifyContent: 'center', paddingVertical: 15, paddingHorizontal: 24, borderRadius: radius.md, backgroundColor: c.brand },
  botonTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
  secundario: { marginTop: 12, paddingVertical: 12, alignItems: 'center' },
  secundarioTxt: { color: c.muted, fontFamily: font.semibold, fontSize: 14 },
  estado: { alignItems: 'center', gap: 8, padding: 20, borderRadius: radius.lg, borderWidth: 2, backgroundColor: c.surface, ...shadow.soft },
  estadoTitulo: { color: c.textStrong, fontFamily: font.display, fontSize: 20, textAlign: 'center' },
  estadoTexto: { color: c.text, fontFamily: font.regular, fontSize: 16, lineHeight: 22, textAlign: 'center' },
}));
