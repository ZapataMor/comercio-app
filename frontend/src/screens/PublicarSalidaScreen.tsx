/**
 * El conductor publica un viaje programado: de dónde a dónde, qué día y a qué
 * hora, dónde se encuentran, cuántos cupos lleva y cuánto cuesta cada uno. En
 * camión los cupos son espacios de carga. Si lo hace cada semana, elige los días
 * y se publican solos. Al publicar pasa al viaje.
 */
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { EstadoConductor, getConductor, getMisSalidas, publicarSalida, Vehiculo } from '../api';
import { useAuth } from '../AuthContext';
import { hoyColombia, sumarDias } from '../citas';
import { PressableScale } from '../components/anim';
import CalendarioCitas from '../components/CalendarioCitas';
import CampoQueCrece from '../components/CampoQueCrece';
import ErrorCarga from '../components/ErrorCarga';
import { ScrollTeclado } from '../components/EspacioTeclado';
import Icon from '../components/Icon';
import CargaMascota from '../components/mascota/CargaMascota';
import RelojHoras from '../components/RelojHoras';
import { fieldErrorsFromError, FieldErrors, messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { cuposTexto, diaTexto, horasParaPublicar, horaTexto, repiteTexto } from '../salidas';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { useLectura } from '../useLectura';
import { pesos } from '../viajes';

const SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

type Props = NativeStackScreenProps<RootStackParamList, 'PublicarSalida'>;

/** La moto y el motocarro no van a otro municipio. */
export const publicaSalidas = (v: Vehiculo | null | undefined) => v === 'carro' || v === 'taxi' || v === 'carga';

export default function PublicarSalidaScreen({ navigation, route }: Props) {
  const inicial = route.params?.inicial;
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const { auth } = useAuth();
  const token = auth!.token;
  const [yo, setYo] = useState<EstadoConductor['conductor'] | undefined>(undefined);
  const [municipios, setMunicipios] = useState<string[]>([]);
  const [maximos, setMaximos] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [errores, setErrores] = useState<FieldErrors>({});
  const [enviando, setEnviando] = useState(false);

  const [origen, setOrigen] = useState<string | null>(inicial?.origen ?? (inicial?.destino === 'Maicao' ? null : 'Maicao'));
  const [destino, setDestino] = useState<string | null>(inicial?.destino ?? null);
  const [fecha, setFecha] = useState(() => inicial?.fecha ?? sumarDias(hoyColombia(), 1));
  const [hora, setHora] = useState('');
  /** Se repite cada semana esos días (1 lunes a 7 domingo). */
  const [dias, setDias] = useState<number[]>(inicial?.dias ?? []);
  const [punto, setPunto] = useState('');
  const [cupos, setCupos] = useState<number | null>(inicial?.cupos ?? null);
  const [precio, setPrecio] = useState(inicial?.precio ?? 0);
  const [notas, setNotas] = useState(inicial?.notas ?? '');

  const cargar = () => {
    Promise.all([getConductor(token), getMisSalidas(token)])
      .then(([e, m]) => {
        setYo(e.conductor);
        setMunicipios(m.municipios);
        setMaximos(m.cupos_maximos);
        setError(null);
      })
      .catch(e => setError(messageFromError(e)));
  };
  useLectura(cargar, [token]);

  if (yo === undefined) {
    return <View style={styles.centro}>{error ? <ErrorCarga mensaje={error} reintentar={cargar} /> : <CargaMascota accion="ruta" texto="Preparando tu viaje" />}</View>;
  }
  if (!yo || !publicaSalidas(yo.vehiculo) || !yo.puede_trabajar) {
    return (
      <View style={styles.centro}>
        <Icon name="carro" size={36} color={c.goldText} />
        <Text style={styles.noTitulo}>{yo && !publicaSalidas(yo.vehiculo) ? 'Esto es para carro, taxi o camión' : 'Todavía no puedes publicar viajes'}</Text>
        <Text style={styles.noTexto}>
          {yo && !publicaSalidas(yo.vehiculo) ? 'Con moto o motocarro recibes solicitudes dentro de la ciudad.' : 'Necesitas estar aprobado como conductor y con los documentos al día.'}
        </Text>
        <PressableScale style={styles.boton} onPress={() => navigation.navigate('Conductor', undefined, { pop: true })}>
          <Text style={styles.botonTxt}>Ir al modo conductor</Text>
        </PressableScale>
      </View>
    );
  }

  const carga = yo.vehiculo === 'carga';
  const maximo = maximos[yo.vehiculo] ?? 4;
  const cantidad = cupos ?? Math.min(4, maximo);
  const horas = horasParaPublicar(fecha);
  const opciones = municipios.map(m => ({ value: m, label: m }));

  function revisar(): FieldErrors {
    const e: FieldErrors = {};
    if (!origen) e.origen = 'Elige de dónde sales.';
    if (!destino) e.destino = 'Elige a dónde vas.';
    else if (destino === origen && !carga) e.destino = 'Elige otra ciudad: dentro de la misma se pide un viaje normal.';
    if (!hora || !horas.includes(hora)) e.hora = 'Elige la hora de salida.';
    if (punto.trim().length < 3) e.punto_encuentro = 'Escribe dónde se encuentran.';
    if (precio < 1000) e.precio_cupo = `Escribe cuánto cuesta cada ${carga ? 'espacio' : 'cupo'} (desde $1.000).`;
    return e;
  }

  async function publicar() {
    const faltan = revisar();
    setErrores(faltan);
    if (Object.keys(faltan).length) {
      toast.error('Falta algo', Object.values(faltan)[0]);
      return;
    }
    setEnviando(true);
    try {
      const r = await publicarSalida(token, {
        origen: origen!, destino: destino!, fecha, hora, punto_encuentro: punto.trim(), cupos: cantidad, precio_cupo: precio, notas: notas.trim() || null, ...(dias.length ? { dias } : null),
      });
      toast.exito('Viaje publicado', r.message);
      navigation.replace('Salida', { id: r.salida.id });
    } catch (e) {
      setErrores(fieldErrorsFromError(e));
      toast.error('No se pudo publicar', messageFromError(e));
      setEnviando(false);
    }
  }

  return (
    <ScrollTeclado style={styles.container} contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
      {inicial?.regreso && <Text style={styles.regreso}>Tu regreso a {destino}. Ya pusimos lo de la ida: solo falta la hora y dónde se encuentran.</Text>}
      {!inicial?.regreso && <Text style={styles.intro}>{carga ? 'La gente aparta espacio en tu camión y te paga a ti.' : 'La gente aparta cupos en tu carro y te paga a ti.'} Vitrina no cobra comisión.</Text>}

      <View style={styles.fila}>
        <View style={styles.lleno}>
          <Text style={styles.etiqueta}>Sales de</Text>
          <CampoQueCrece titulo="Sales de" pregunta="¿De dónde sales?" valor={origen} opciones={opciones} onChange={setOrigen} />
        </View>
        <View style={styles.lleno}>
          <Text style={styles.etiqueta}>Vas para</Text>
          <CampoQueCrece titulo="Vas para" pregunta="¿Para dónde vas?" valor={destino} opciones={opciones} onChange={setDestino} />
        </View>
      </View>
      <Falta texto={errores.origen} />
      <Falta texto={errores.destino} />

      <Text style={styles.etiqueta}>¿Qué día?</Text>
      <CalendarioCitas fecha={fecha} onCambiar={setFecha} diasAdelante={60} />
      <Falta texto={errores.fecha} />

      <Text style={styles.etiqueta}>¿Lo haces cada semana? (opcional)</Text>
      <View style={styles.semana}>
        {SEMANA.map((texto, i) => {
          const d = i + 1;
          const activo = dias.includes(d);
          return (
            <PressableScale
              key={d}
              style={[styles.diaSemana, { backgroundColor: activo ? c.brand : c.surface, borderColor: activo ? c.brand : c.borderStrong }]}
              onPress={() => setDias(activo ? dias.filter(x => x !== d) : [...dias, d])}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: activo }}
              accessibilityLabel={`Repetir ${repiteTexto([d])}`}>
              <Text style={[styles.diaSemanaTxt, { color: activo ? c.onBrand : c.textStrong }]}>{texto}</Text>
            </PressableScale>
          );
        })}
      </View>
      <Text style={styles.ayuda}>{dias.length ? `Sale ${repiteTexto(dias)} desde ese día, hasta que lo pares.` : 'Toca los días y se publica solo. Si no, es un solo viaje.'}</Text>

      <Text style={styles.etiqueta}>¿A qué hora sales?</Text>
      {horas.length ? <RelojHoras horas={horas} valor={hora} onCambiar={setHora} sugerida={horas.includes('06:00') ? '06:00' : horas[0]} /> : <Text style={styles.intro}>Por hoy ya es tarde: elige otro día.</Text>}
      <Falta texto={errores.hora} />

      <Text style={styles.etiqueta}>¿Dónde se encuentran?</Text>
      <TextInput style={styles.campo} value={punto} onChangeText={setPunto} placeholder="Ej.: Terminal de transportes" placeholderTextColor={c.muted} maxLength={120} accessibilityLabel="Punto de encuentro" />
      <Falta texto={errores.punto_encuentro} />

      <Text style={styles.etiqueta}>{carga ? '¿En cuántos espacios divides el camión?' : '¿Cuántos cupos tienes libres?'}</Text>
      <View style={styles.numeros}>
        {Array.from({ length: maximo }, (_, i) => i + 1).map(n => {
          const activo = n === cantidad;
          return (
            <PressableScale
              key={n}
              style={[styles.numero, { backgroundColor: activo ? c.brand : c.surface, borderColor: activo ? c.brand : c.borderStrong }]}
              onPress={() => setCupos(n)}
              accessibilityRole="radio"
              accessibilityState={{ selected: activo }}
              accessibilityLabel={cuposTexto(n, carga)}>
              <Text style={[styles.numeroTxt, { color: activo ? c.onBrand : c.textStrong }]}>{n}</Text>
            </PressableScale>
          );
        })}
      </View>
      <Falta texto={errores.cupos} />

      <Text style={styles.etiqueta}>¿Cuánto cuesta cada {carga ? 'espacio' : 'cupo'}?</Text>
      <TextInput
        style={[styles.campo, styles.precio]}
        value={precio ? pesos(precio) : ''}
        onChangeText={t => setPrecio(Number(t.replace(/\D/g, '')) || 0)}
        keyboardType="number-pad"
        placeholder="$25.000"
        placeholderTextColor={c.muted}
        maxLength={11}
        accessibilityLabel="Precio de cada cupo en pesos"
      />
      <Falta texto={errores.precio_cupo} />

      <Text style={styles.etiqueta}>Algo más (opcional)</Text>
      <TextInput style={styles.campo} value={notas} onChangeText={setNotas} placeholder={carga ? 'Ej.: ayudo a cargar' : 'Ej.: una maleta por persona'} placeholderTextColor={c.muted} maxLength={200} multiline accessibilityLabel="Notas del viaje" />

      {!!destino && !!hora && precio >= 1000 && (
        <Text style={styles.resumen}>
          {origen === destino ? `Dentro de ${origen}` : `${origen} → ${destino}`} · {dias.length ? repiteTexto(dias) : diaTexto(fecha)}, {horaTexto(hora)} · {cuposTexto(cantidad, carga)} a {pesos(precio)}
        </Text>
      )}
      <PressableScale style={styles.boton} onPress={publicar} disabled={enviando} accessibilityRole="button">
        {enviando ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.botonTxt}>Publicar viaje</Text>}
      </PressableScale>
    </ScrollTeclado>
  );
}

function Falta({ texto }: { texto?: string }) {
  const styles = useStyles();
  return texto ? <Text style={styles.falta}>{texto}</Text> : null;
}

const useStyles = makeStyles(c => ({
  container: { flex: 1, backgroundColor: c.bg },
  contenido: { padding: 16, paddingBottom: 40 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24, backgroundColor: c.bg },
  noTitulo: { color: c.textStrong, fontFamily: font.display, fontSize: 20, textAlign: 'center' },
  noTexto: { color: c.muted, fontFamily: font.regular, fontSize: 15, textAlign: 'center', lineHeight: 21 },
  lleno: { flex: 1 },
  fila: { flexDirection: 'row', gap: 12 },
  intro: { color: c.muted, fontFamily: font.regular, fontSize: 15, lineHeight: 21 },
  regreso: { color: c.textStrong, fontFamily: font.semibold, fontSize: 16, lineHeight: 23, padding: 14, borderRadius: radius.md, backgroundColor: c.accentSoft },
  etiqueta: { color: c.textStrong, fontFamily: font.bold, fontSize: 16, marginTop: 20, marginBottom: 8 },
  campo: { paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.md, borderWidth: 1, borderColor: c.borderStrong, color: c.textStrong, fontFamily: font.medium, fontSize: 16, backgroundColor: c.surface },
  precio: { fontFamily: font.display, fontSize: 22 },
  semana: { flexDirection: 'row', gap: 5 },
  diaSemana: { flex: 1, height: 44, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  diaSemanaTxt: { fontFamily: font.bold, fontSize: 13 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 14, lineHeight: 20, marginTop: 8 },
  numeros: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  numero: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  numeroTxt: { fontFamily: font.bold, fontSize: 17 },
  falta: { color: c.danger, fontFamily: font.medium, fontSize: 13, marginTop: 6 },
  resumen: { color: c.text, fontFamily: font.semibold, fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 22 },
  boton: { alignItems: 'center', justifyContent: 'center', marginTop: 16, paddingVertical: 16, paddingHorizontal: 24, borderRadius: radius.md, backgroundColor: c.brand },
  botonTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
}));
