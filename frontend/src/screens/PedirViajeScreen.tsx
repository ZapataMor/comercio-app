/**
 * Pedir un viaje (Transporte), en tres pasos cortos para que cualquiera lo
 * entienda:
 *
 *   1. «¿Dónde te recogemos?»: el mapa abre donde está la persona; lo mueve
 *      hasta el punto exacto bajo el pin (o toca «Estoy aquí»).
 *   2. «¿Para dónde vas?»: mueve el mapa hasta el destino y escribe el nombre
 *      del sitio (el conductor lo lee antes de aceptar).
 *   3. «¿Cuánto ofreces?»: elige el vehículo; Vitrina sugiere un
 *      precio justo y la persona lo sube o lo baja de a $500. «Buscar
 *      conductor» la lleva al viaje, donde le llegan las ofertas.
 *
 * Arriba de la hoja, una barrita de tres puntos dice en qué paso va.
 */
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CotizacionViaje, Coordenadas, cotizarViaje, getViajeActual, pedirViaje, Vehiculo } from '../api';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import Icon from '../components/Icon';
import { MAICAO, MapaRef, MapaVitrina, vistaDe, ZOOM } from '../components/Mapa';
import { AvisoPago, ControlPrecio, LineaViaje, PinViaje } from '../components/PiezasViaje';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { distanciaMetros, miUbicacion, pedirPermisoUbicacion, permisoUbicacion } from '../ubicacion';
import { distanciaTexto, duracionTexto, pesos, redondearPrecio, VEHICULOS } from '../viajes';

type Props = NativeStackScreenProps<RootStackParamList, 'PedirViaje'>;

type Fase = 'origen' | 'destino' | 'oferta';

/** Más cerca que esto el destino es casi el mismo punto de recogida. */
const MIN_VIAJE_M = 150;

export default function PedirViajeScreen({ navigation, route }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { auth } = useAuth();
  const token = auth!.token;
  const mapa = useRef<MapaRef>(null);

  const [fase, setFase] = useState<Fase>('origen');
  const [centro, setCentro] = useState<Coordenadas>(MAICAO.centro);
  const [origen, setOrigen] = useState<Coordenadas | null>(null);
  const [destino, setDestino] = useState<Coordenadas | null>(null);
  const [origenTexto, setOrigenTexto] = useState('');
  const [destinoTexto, setDestinoTexto] = useState('');
  const [notas, setNotas] = useState('');
  const [vehiculoElegido, setVehiculo] = useState<Vehiculo>(route.params?.vehiculo ?? 'moto');
  const [cotizacion, setCotizacion] = useState<CotizacionViaje | null>(null);
  const [cotizando, setCotizando] = useState(false);
  const [precio, setPrecio] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [conPermiso, setConPermiso] = useState(false);
  const [ubicando, setUbicando] = useState(true);
  const [faltaDestino, setFaltaDestino] = useState(false);
  const [altoHoja, setAltoHoja] = useState(220);
  const tocado = useRef(false);

  // Si ya tiene un viaje andando, se lo mostramos en vez de pedir otro.
  useEffect(() => {
    getViajeActual(token)
      .then(v => {
        if (v && v.estado !== 'terminado' && v.estado !== 'cancelado') navigation.replace('Viaje', { id: v.id });
      })
      .catch(() => {});
  }, [token, navigation]);

  // Al abrir, el mapa va a donde está la persona.
  useEffect(() => {
    let vigente = true;
    (async () => {
      try {
        if ((await permisoUbicacion(false)) === 'denegado' && !(await pedirPermisoUbicacion())) return;
        if (!vigente) return;
        setConPermiso(true);
        const aqui = await miUbicacion();
        if (vigente && !tocado.current) mapa.current?.irA(aqui, ZOOM.puerta);
      } catch {
        // Sin GPS: queda en el centro de Maicao y la persona mueve el mapa.
      } finally {
        if (vigente) setUbicando(false);
      }
    })();
    return () => {
      vigente = false;
    };
  }, []);

  // Con la oferta a la vista se ven la recogida y el destino juntos, arriba de
  // la hoja. Espera su alto real: crece cuando llega el precio.
  useEffect(() => {
    if (fase !== 'oferta' || !origen || !destino) return;
    mapa.current?.encuadrar([origen, destino], { top: 100, right: 60, bottom: altoHoja + 40, left: 60 });
  }, [fase, origen, destino, altoHoja]);

  async function estoyAqui() {
    try {
      if (!(await pedirPermisoUbicacion())) {
        toast.error('Sin permiso', 'Activa la ubicación de Vitrina en los ajustes del celular.');
        return;
      }
      setConPermiso(true);
      const aqui = await miUbicacion();
      tocado.current = true;
      mapa.current?.irA(aqui, ZOOM.puerta);
    } catch (e) {
      toast.error('No se pudo ubicar', e instanceof Error ? e.message : 'Revisa que el GPS esté encendido.');
    }
  }

  function confirmarOrigen() {
    setOrigen(centro);
    setFase('destino');
    // El destino se busca desde un poco más lejos, con el barrio a la vista.
    mapa.current?.irA(destino ?? centro, destino ? ZOOM.cuadra : ZOOM.zona);
  }

  async function confirmarDestino() {
    if (destinoTexto.trim().length < 3) {
      setFaltaDestino(true);
      return;
    }
    if (origen && distanciaMetros(origen, centro) < MIN_VIAJE_M) {
      toast.error('Mueve el mapa a donde vas', 'El destino está pegado al punto de recogida.');
      return;
    }
    const hasta = centro;
    setDestino(hasta);
    setFase('oferta');
    setCotizando(true);
    try {
      const cot = await cotizarViaje(token, origen!, hasta);
      setCotizacion(cot);
      setPrecio(cot.precios[vehiculoElegido]);
    } catch (e) {
      toast.error('No pudimos calcular el precio', messageFromError(e, 'Revisa tu conexión e intenta de nuevo.'));
      setFase('destino');
    } finally {
      setCotizando(false);
    }
  }

  function elegirVehiculo(v: Vehiculo) {
    setVehiculo(v);
    if (cotizacion) setPrecio(cotizacion.precios[v]);
  }

  function volver(a: Fase) {
    setFase(a);
    const punto = a === 'origen' ? origen : destino;
    if (punto) mapa.current?.irA(punto, ZOOM.puerta);
  }

  const sugerido = cotizacion?.precios[vehiculoElegido] ?? 0;
  const minimo = cotizacion?.minimos[vehiculoElegido] ?? 0;
  const muyPoco = !!cotizacion && precio < minimo;

  async function buscar() {
    if (!origen || !destino || !cotizacion || enviando) return;
    if (muyPoco) {
      toast.error('Ofrece un poco más', `Con menos de ${pesos(minimo)} ningún conductor acepta este viaje.`);
      return;
    }
    setEnviando(true);
    try {
      const viaje = await pedirViaje(token, {
        vehiculo: vehiculoElegido,
        origen,
        origenTexto,
        destino,
        destinoTexto,
        precio: redondearPrecio(precio),
        notas,
      });
      navigation.replace('Viaje', { id: viaje.id });
    } catch (e) {
      toast.error('No se pudo pedir el viaje', messageFromError(e, 'Intenta de nuevo.'));
      setEnviando(false);
    }
  }

  const eligiendoPunto = fase !== 'oferta';
  const paso = fase === 'origen' ? 0 : fase === 'destino' ? 1 : 2;

  return (
    <View style={styles.container}>
      <MapaVitrina
        ref={mapa}
        style={styles.lleno}
        vistaInicial={vistaDe(MAICAO.centro, ZOOM.zona)}
        miUbicacion={conPermiso}
        quieto={!eligiendoPunto}
        creditos={{ bottom: altoHoja + 8, left: 8 }}
        onMover={setCentro}
        onArrastrar={() => {
          tocado.current = true;
        }}>
        {fase !== 'origen' && origen && <PinViaje punto={origen} tipo="recogida" />}
        {fase === 'oferta' && destino && <PinViaje punto={destino} tipo="destino" />}
        {fase === 'oferta' && origen && destino && <LineaViaje linea={cotizacion?.linea} desde={origen} hasta={destino} />}
      </MapaVitrina>

      {/* Pin fijo en el centro mientras se elige un punto: el mapa se mueve debajo. */}
      {eligiendoPunto && (
        // key: el pin cambia de color con el paso y se vuelve a crear (en Android
        // cambiar el fondo de una vista redonda ya montada la deja cuadrada).
        <View key={fase} style={styles.centroPin} pointerEvents="none">
          <View style={[styles.pinGota, fase === 'destino' && styles.pinDestino]}>
            <Icon name={fase === 'origen' ? 'usuario' : 'bandera'} size={20} color={fase === 'origen' ? c.onAccent : c.onBrand} />
          </View>
          <View style={[styles.pinPunta, fase === 'destino' && styles.pinPuntaDestino]} />
        </View>
      )}

      {ubicando && fase === 'origen' && (
        <View style={styles.arriba} pointerEvents="none">
          <View style={styles.ubicando}>
            <ActivityIndicator size="small" color={c.accent} />
            <Text style={styles.ubicandoTxt}>Buscando dónde estás…</Text>
          </View>
        </View>
      )}

      <View style={[styles.hoja, { paddingBottom: 16 + insets.bottom }]} onLayout={e => setAltoHoja(e.nativeEvent.layout.height)}>
        <View style={styles.pasos} accessibilityLabel={`Paso ${paso + 1} de 3`}>
          {[0, 1, 2].map(i => (
            <View key={i} style={[styles.pasoBarra, { backgroundColor: i <= paso ? c.accent : c.border }]} />
          ))}
        </View>

        {fase === 'origen' && (
          <FadeInView key="origen" duration={180}>
            <Text style={styles.titulo}>¿Dónde te recogemos?</Text>
            <Text style={styles.ayuda}>Mueve el mapa hasta que el pin quede donde vas a esperar.</Text>
            <TextInput
              style={styles.campo}
              value={origenTexto}
              onChangeText={setOrigenTexto}
              placeholder="Referencia (opcional): frente a la tienda…"
              placeholderTextColor={c.mutedSoft}
              maxLength={120}
            />
            <View style={styles.botones}>
              <PressableScale style={styles.secundario} onPress={estoyAqui}>
                <Icon name="ubicacion" size={16} color={c.text} />
                <Text style={styles.secundarioTxt}>Estoy aquí</Text>
              </PressableScale>
              <PressableScale style={[styles.primario, styles.lleno, styles.enFila]} onPress={confirmarOrigen}>
                <Text style={styles.primarioTxt}>Recógeme aquí</Text>
              </PressableScale>
            </View>
          </FadeInView>
        )}

        {fase === 'destino' && (
          <FadeInView key="destino" duration={180}>
            <PressableScale style={styles.resumenPunto} onPress={() => volver('origen')}>
              <Icon name="usuario" size={15} color={c.goldText} />
              <Text style={styles.resumenPuntoTxt} numberOfLines={1}>
                Recogida: {origenTexto.trim() || 'punto del mapa'}
              </Text>
              <Text style={styles.cambiar}>Cambiar</Text>
            </PressableScale>
            <Text style={styles.titulo}>¿Para dónde vas?</Text>
            <Text style={styles.ayuda}>Mueve el mapa hasta tu destino y escribe cómo se llama el sitio.</Text>
            <TextInput
              style={[styles.campo, faltaDestino && styles.campoError]}
              value={destinoTexto}
              onChangeText={t => {
                setDestinoTexto(t);
                if (faltaDestino) setFaltaDestino(false);
              }}
              placeholder="Ej.: Terminal, barrio San José, el hospital"
              placeholderTextColor={c.mutedSoft}
              maxLength={120}
              returnKeyType="done"
            />
            {faltaDestino && <Text style={styles.error}>Escribe a dónde vas: el conductor lo lee antes de aceptar.</Text>}
            <PressableScale style={styles.primario} onPress={confirmarDestino}>
              <Text style={styles.primarioTxt}>Voy aquí</Text>
            </PressableScale>
          </FadeInView>
        )}

        {fase === 'oferta' && (
          <FadeInView key="oferta" duration={180}>
            <ScrollView style={{ maxHeight: height * 0.58 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <PressableScale style={styles.resumenPunto} onPress={() => volver('destino')}>
                <Icon name="bandera" size={15} color={c.goldText} />
                <Text style={styles.resumenPuntoTxt} numberOfLines={1}>
                  {destinoTexto.trim()}
                  {cotizacion ? ` · ${distanciaTexto(cotizacion.distancia_m)} · ${duracionTexto(cotizacion.duracion_s)}` : ''}
                </Text>
                <Text style={styles.cambiar}>Cambiar</Text>
              </PressableScale>

              <Text style={styles.subtitulo}>¿En qué te vas?</Text>
              <View style={styles.vehiculos} accessibilityRole="radiogroup">
                {VEHICULOS.map(v => {
                  const activo = v.valor === vehiculoElegido;
                  return (
                    <PressableScale
                      key={v.valor}
                      style={[styles.vehiculo, { borderColor: activo ? c.accent : c.border, backgroundColor: activo ? c.accentSoft : c.surface }]}
                      onPress={() => elegirVehiculo(v.valor)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: activo }}
                      accessibilityLabel={`${v.texto}. ${v.detalle}`}>
                      <Icon name={v.icono} size={26} color={activo ? c.goldText : c.text} strokeWidth={activo ? 2.2 : 1.8} />
                      <Text style={styles.vehiculoTxt}>{v.texto}</Text>
                      <Text style={styles.vehiculoPrecio}>{cotizacion ? pesos(cotizacion.precios[v.valor]) : '…'}</Text>
                    </PressableScale>
                  );
                })}
              </View>
              <Text style={styles.vehiculoDetalle}>{VEHICULOS.find(v => v.valor === vehiculoElegido)?.detalle}</Text>

              <Text style={styles.subtitulo}>¿Cuánto ofreces?</Text>
              {cotizando ? (
                <ActivityIndicator color={c.accent} style={styles.cargando} />
              ) : (
                <>
                  <ControlPrecio valor={precio} onCambiar={setPrecio} minimo={minimo} />
                  <Text style={[styles.sugerido, muyPoco && { color: c.danger }]}>
                    {muyPoco
                      ? `Muy poco: ofrece al menos ${pesos(minimo)}.`
                      : precio < sugerido
                        ? `Sugerido ${pesos(sugerido)}. Con menos puede tardar en aceptar alguien.`
                        : precio > sugerido
                          ? `Sugerido ${pesos(sugerido)}. Ofreciendo más, consigues conductor más rápido.`
                          : 'Es el precio sugerido para este recorrido.'}
                  </Text>
                </>
              )}

              <TextInput
                style={styles.campo}
                value={notas}
                onChangeText={setNotas}
                placeholder="Nota para el conductor (opcional): llevo maleta, somos dos…"
                placeholderTextColor={c.mutedSoft}
                maxLength={200}
              />
              <View style={styles.separado}>
                <AvisoPago />
              </View>
            </ScrollView>

            <PressableScale
              style={[styles.primario, styles.buscar, (cotizando || enviando) && styles.primarioOff]}
              onPress={buscar}
              disabled={cotizando || enviando}
              accessibilityRole="button">
              {enviando ? (
                <ActivityIndicator color={c.onBrand} />
              ) : (
                <Text style={styles.primarioTxt}>Buscar conductor{precio ? ` · ${pesos(precio)}` : ''}</Text>
              )}
            </PressableScale>
          </FadeInView>
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  lleno: { flex: 1 },
  centroPin: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    // La punta (no el centro de la gota) queda sobre el centro del mapa.
    paddingBottom: 56,
  },
  pinGota: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: c.accent,
    borderWidth: 3,
    borderColor: c.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  pinDestino: { backgroundColor: c.brand },
  pinPunta: {
    width: 0,
    height: 0,
    marginTop: -2,
    borderLeftWidth: 7,
    borderRightWidth: 7,
    borderTopWidth: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: c.accent,
  },
  pinPuntaDestino: { borderTopColor: c.brand },
  arriba: { position: 'absolute', top: 12, left: 16, right: 16, alignItems: 'center' },
  ubicando: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: c.surface,
    ...shadow.card,
  },
  ubicandoTxt: { color: c.text, fontFamily: font.medium, fontSize: 13 },
  hoja: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: c.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: 16,
    paddingTop: 12,
    ...shadow.card,
  },
  pasos: { flexDirection: 'row', gap: 6, alignSelf: 'center', marginBottom: 14 },
  pasoBarra: { width: 28, height: 5, borderRadius: 3 },
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 22 },
  subtitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 16, marginTop: 16, marginBottom: 10 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 14, lineHeight: 20, marginTop: 4 },
  campo: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: c.textStrong,
    fontFamily: font.medium,
    fontSize: 15,
    backgroundColor: c.surface,
  },
  campoError: { borderColor: c.danger },
  error: { color: c.danger, fontFamily: font.medium, fontSize: 13, marginTop: 6 },
  botones: { flexDirection: 'row', gap: 10, marginTop: 14 },
  secundario: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: radius.md,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  secundarioTxt: { color: c.text, fontFamily: font.semibold, fontSize: 15 },
  primario: {
    marginTop: 14,
    backgroundColor: c.brand,
    borderRadius: radius.md,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  enFila: { marginTop: 0 },
  separado: { marginTop: 12 },
  primarioOff: { opacity: 0.5 },
  primarioTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
  buscar: { marginTop: 12 },
  resumenPunto: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: c.surface2,
    marginBottom: 12,
  },
  resumenPuntoTxt: { flex: 1, color: c.text, fontFamily: font.semibold, fontSize: 14 },
  cambiar: { color: c.goldText, fontFamily: font.semibold, fontSize: 13 },
  vehiculos: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  vehiculo: {
    flexGrow: 1,
    flexBasis: '30%',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 2,
  },
  vehiculoTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 14 },
  vehiculoPrecio: { color: c.muted, fontFamily: font.semibold, fontSize: 13 },
  vehiculoDetalle: { color: c.muted, fontFamily: font.regular, fontSize: 13, marginTop: 8, textAlign: 'center' },
  cargando: { marginVertical: 18 },
  sugerido: { color: c.muted, fontFamily: font.medium, fontSize: 13, textAlign: 'center', marginTop: 8, lineHeight: 18 },
}));
