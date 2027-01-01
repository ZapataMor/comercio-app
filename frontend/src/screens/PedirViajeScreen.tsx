/**
 * Pedir un viaje (Transporte) en tres toques, para que cualquiera lo entienda:
 *
 *   1. «¿A dónde vas?»: botones grandes (mi casa, hospital, terminal…), los
 *      últimos viajes o escribir el nombre del sitio. El mapa es lo último.
 *   2. «¿En qué te vas?»: cada vehículo con su precio ya puesto.
 *   3. «Pedir»: el primer conductor que acepte ese precio va por la persona.
 *
 * La recogida es donde está la persona, según el GPS. Solo si no hay ubicación
 * precisa (sin permiso o GPS apagado) se le pide marcarla en el mapa.
 * También se puede pedir para más tarde (CuandoViaje) o con una parada en el
 * camino, que suma al recorrido y al precio. Proponer otro precio o dejar una nota es opcional y está escondido.
 */
import CargaMascota from '../components/mascota/CargaMascota';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, buscarDestinosViaje, CotizacionViaje, Coordenadas, cotizarViaje, DestinoViaje, getViajeActual, pedirViaje, PersonaViaje, PuntoViaje, Vehiculo } from '../api';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import BuscadorMapa from '../components/BuscadorMapa';
import PinesBuscados from '../components/PinesBuscados';
import CampoQueCrece from '../components/CampoQueCrece';
import CuandoViaje from '../components/CuandoViaje';
import BotonesDestino, { FilaDestino } from '../components/BotonesDestino';
import Icon, { iconoSeguro, IconName } from '../components/Icon';
import { MAICAO, MapaRef, MapaVitrina, vistaDe, ZOOM } from '../components/Mapa';
import { AvisoPago, ControlPrecio, LineaViaje, PinViaje } from '../components/PiezasViaje';
import SuperficieVidrio from '../components/SuperficieVidrio';
import { casaEn, guardarCasa, SIN_NOMBRE, textoDestino, useDestinosViaje } from '../destinosViaje';
import { telefonoValido } from '../direccion';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { tituloFuera } from '../otraCiudad';
import { cuandoTexto } from '../salidas';
import { cuantasDesde, nombreElegido, sucursalesDe } from '../sucursales';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useUbicacionApagada } from '../components/UbicacionApagada';
import { useToast } from '../Toast';
import { distanciaMetros, miUbicacion, permisoUbicacion } from '../ubicacion';
import { paradaTexto, pesos, primerNombre, redondearPrecio, vehiculo, VEHICULOS } from '../viajes';

type Props = NativeStackScreenProps<RootStackParamList, 'PedirViaje'>;

/** persona: quién viaja. cuando: ahora o más tarde. municipios: los pueblos cercanos. casa: guardar dónde queda mi casa. mapa: marcar el destino (o la casa). origen: marcar la recogida. parada: marcar por dónde se pasa. */
type Fase = 'destinos' | 'municipios' | 'casa' | 'mapa' | 'origen' | 'parada' | 'persona' | 'cuando' | 'vehiculo';

/** Si el GPS puede fallar por más que esto, el punto se confirma en el mapa. */
const MARGEN_MAX_M = 100;

/** Más cerca que esto el destino es casi el mismo punto de recogida. */
const MIN_VIAJE_M = 150;

/** nativeID del mapa: lo que se ve a través de la hoja de vidrio. */
const FONDO_VIDRIO_VIAJE = 'fondo-vidrio-pedir-viaje';

/** Aire entre la hoja flotante y el borde de abajo. */
const AIRE_ABAJO = 12;

export default function PedirViajeScreen({ navigation, route }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const apagada = useUbicacionApagada();
  const { avisarSi } = apagada;
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { auth } = useAuth();
  const token = auth!.token;
  const userId = auth!.user.id;
  const abrir = route.params?.abrir;
  const mapa = useRef<MapaRef>(null);
  const destinos = useDestinosViaje();

  const [fase, ponerFase] = useState<Fase>(route.params?.destino ? 'vehiculo' : 'destinos');
  // El teclado se baja antes de cambiar: si el campo desaparece con él abierto, se queda arriba.
  function setFase(nueva: Fase) {
    Keyboard.dismiss();
    ponerFase(nueva);
  }
  const [marcandoCasa, setMarcandoCasa] = useState(false);
  /** La lista de resultados está abierta: la tarjeta deja solo el campo. */
  const [buscandoEnMapa, setBuscandoEnMapa] = useState(false);
  const [textoCasa, setTextoCasa] = useState('');
  /** El sitio buscado: su pin se queda ahí aunque se mueva el mapa, hasta «Mover el pin». */
  const [fijo, setFijo] = useState<DestinoViaje | null>(null);
  /** Las demás sucursales de lo buscado, con la elegida. */
  const [sucursales, setSucursales] = useState<DestinoViaje[]>([]);
  /** Pidió verlas todas: el mapa las encuadra y deja cambiar de una a otra. */
  const [viendoTodas, setViendoTodas] = useState(false);
  const [destino, setDestino] = useState<DestinoViaje | null>(route.params?.destino ?? null);
  const [nombreSitio, setNombreSitio] = useState('');
  /** Quién viaja; null: yo. */
  const repetida = route.params?.persona;
  const [persona, setPersona] = useState<PersonaViaje | null>(repetida ? { nombre: repetida.nombre, telefono: repetida.telefono } : null);
  /** Por dónde se pasa antes de llegar. */
  const [parada, setParada] = useState<PuntoViaje | null>(route.params?.parada ?? null);
  const [textoParada, setTextoParada] = useState('');
  /** Para más tarde: «AAAA-MM-DD HH:mm»; null: ahora. */
  const [para, setPara] = useState<string | null>(null);
  const [origen, setOrigen] = useState<Coordenadas | null>(repetida?.origen ?? null);
  const [origenEnMapa, setOrigenEnMapa] = useState(!!repetida);
  const [origenTexto, setOrigenTexto] = useState(repetida?.origenTexto ?? '');
  const [gps, setGps] = useState<'buscando' | 'si' | 'no'>('buscando');
  const [centro, setCentro] = useState<Coordenadas>(MAICAO.centro);
  const [conPermiso, setConPermiso] = useState(false);
  const [elegido, setElegido] = useState<Vehiculo | null>(route.params?.vehiculo ?? null);
  const [cotizacion, setCotizacion] = useState<CotizacionViaje | null>(null);
  const [problema, setProblema] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  const [masOpciones, setMasOpciones] = useState(false);
  /** null: el precio sugerido. */
  const [miPrecio, setMiPrecio] = useState<number | null>(null);
  const [notas, setNotas] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [guardandoCasa, setGuardandoCasa] = useState(false);
  /** Sube al volver de encender la ubicación: se busca otra vez dónde está. */
  const [intentoGps, setIntentoGps] = useState(0);
  const [altoHoja, setAltoHoja] = useState(220);
  /** Cambia con el teclado: al bajar hay que volver a encuadrar. */
  const [altoMapa, setAltoMapa] = useState(0);
  /** Lo último que dijo el GPS, aunque sea aproximado: ahí abre el mapa. */
  const aqui = useRef<Coordenadas | null>(null);
  const faseRef = useRef(fase);
  faseRef.current = fase;

  // Si ya tiene un viaje andando, se lo mostramos en vez de pedir otro.
  useEffect(() => {
    getViajeActual(token)
      .then(v => {
        if (v && v.estado !== 'terminado' && v.estado !== 'cancelado') navigation.replace('Viaje', { id: v.id });
      })
      .catch(() => {});
  }, [token, navigation]);

  // La recogida es donde está la persona. Con ubicación «aproximada» o un GPS
  // que falla por mucho (bajo techo) se le pide confirmarla en el mapa.
  useEffect(() => {
    let vigente = true;
    setGps('buscando');
    (async () => {
      try {
        const permiso = await permisoUbicacion(true);
        if (!vigente) return;
        if (permiso !== 'precisa' && permiso !== 'aproximada') throw new Error('sin permiso');
        setConPermiso(true);
        const { margen = 0, ...punto } = await miUbicacion();
        if (!vigente) return;
        aqui.current = punto;
        // Volvió de encenderla y el mapa ya le pedía la recogida: se le acerca.
        if (intentoGps > 0 && faseRef.current === 'origen') mapa.current?.irA(punto, ZOOM.puerta);
        if (permiso !== 'precisa' || margen > MARGEN_MAX_M) throw new Error('aproximada');
        // Si mientras tanto la marcó en el mapa, vale la del mapa.
        setOrigen(o => o ?? punto);
        setGps('si');
      } catch (e) {
        if (!vigente) return;
        setGps('no');
        avisarSi(e, () => setIntentoGps(n => n + 1));
      }
    })();
    return () => {
      vigente = false;
    };
  }, [intentoGps, avisarSi]);

  function marcarOrigen() {
    setFase('origen');
    setBuscandoEnMapa(false);
    setFijo(null);
    mapa.current?.irA(origen ?? aqui.current ?? MAICAO.centro, origen || aqui.current ? ZOOM.puerta : ZOOM.zona);
  }

  function marcarParada() {
    setFase('parada');
    setBuscandoEnMapa(false);
    setFijo(null);
    setTextoParada(parada?.texto ?? '');
    mapa.current?.irA(parada ?? origen ?? MAICAO.centro, parada ? ZOOM.puerta : ZOOM.barrio);
  }

  const faltaOrigen = fase === 'vehiculo' && !origen && gps === 'no';
  useEffect(() => {
    if (!faltaOrigen) return;
    setFase('origen');
    mapa.current?.irA(aqui.current ?? MAICAO.centro, aqui.current ? ZOOM.puerta : ZOOM.zona);
  }, [faltaOrigen]);

  // Con la recogida y el destino, los precios.
  useEffect(() => {
    if (fase !== 'vehiculo' || !origen || !destino) return;
    setCotizacion(null);
    setMiPrecio(null);
    // Con una parada sí se vuelve al mismo sitio: ir por algo y regresar.
    if (!parada && distanciaMetros(origen, destino) < MIN_VIAJE_M) {
      setProblema('La recogida y el destino son el mismo sitio. Toca «Cambiar» y elige otro, o agrega una parada.');
      return;
    }
    setProblema(null);
    let vigente = true;
    cotizarViaje(token, origen, destino, { para, parada })
      .then(cot => {
        if (!vigente) return;
        setCotizacion(cot);
        // La moto que traía elegida no va hasta otro municipio.
        setElegido(e => (e && cot.no_disponibles?.includes(e) ? null : e));
      })
      .catch(e => vigente && setProblema(messageFromError(e, 'No pudimos calcular el precio. Revisa tu internet.')));
    return () => {
      vigente = false;
    };
  }, [fase, origen, destino, parada, para, token, intento]);

  // La recogida y el destino juntos, arriba de la hoja (que crece con los precios).
  useEffect(() => {
    if (fase !== 'vehiculo' || !origen || !destino) return;
    // Con el teclado arriba no queda mapa: encuadrar ahí lo alejaría muchísimo.
    if (altoMapa && altoMapa - altoHoja < 150) return;
    mapa.current?.encuadrar([origen, ...(parada ? [parada] : []), destino], { top: 70, right: 60, bottom: altoHoja + 20, left: 60 });
  }, [fase, origen, destino, parada, altoHoja, altoMapa]);

  // Las sucursales juntas, encima de la tarjeta (que cambia de alto al cerrar la lista).
  const hayFijo = !!fijo;
  useEffect(() => {
    if (!viendoTodas || !hayFijo || (fase !== 'mapa' && fase !== 'origen' && fase !== 'parada')) return;
    if (altoMapa && altoMapa - altoHoja < 150) return;
    mapa.current?.encuadrar(sucursales, { top: 70, right: 50, bottom: altoHoja + 20, left: 50 });
  }, [viendoTodas, hayFijo, fase, sucursales, altoHoja, altoMapa]);

  function elegirDestino(d: DestinoViaje) {
    setFijo(null);
    setDestino(d);
    setFase('vehiculo');
  }

  /** Lo que se escribió queda con su pin en el mapa, para ver dónde es antes de decir «Voy aquí». */
  function elegirBuscado(d: DestinoViaje, varias: DestinoViaje[], todas: boolean) {
    if (d.municipio) return elegirDestino(d);
    abrirMapa(false);
    setNombreSitio(nombreElegido(d, varias));
    fijarEn(d, varias, todas);
  }

  /** Lo que se buscó en el mapa: el pin va hasta allá y queda escrito el nombre. */
  function irABuscado(d: DestinoViaje, varias: DestinoViaje[], todas: boolean) {
    fijarEn(d, varias, todas);
    escribirNombre(nombreElegido(d, varias));
  }

  /** Tocó el pin de otra sucursal: el mapa no se mueve. */
  function cambiarSucursal(d: DestinoViaje) {
    setFijo(d);
    escribirNombre(nombreElegido(d, sucursales));
  }

  function fijarEn(d: DestinoViaje, varias: DestinoViaje[], todas: boolean) {
    setFijo(d);
    setSucursales(varias);
    setViendoTodas(todas);
    if (!todas) mapa.current?.irA(d, d.aproximado ? ZOOM.cuadra : ZOOM.puerta);
  }

  /** El pin vuelve al centro de la pantalla, en el mismo punto, y se mueve con el mapa. */
  function soltarPin() {
    if (!fijo) return;
    setCentro({ lat: fijo.lat, lng: fijo.lng });
    mapa.current?.irA(fijo, ZOOM.puerta);
    setFijo(null);
  }

  function escribirNombre(texto: string) {
    if (fase === 'origen') setOrigenTexto(texto);
    else if (fase === 'parada') setTextoParada(texto);
    else if (marcandoCasa) setTextoCasa(texto);
    else setNombreSitio(texto);
  }

  function abrirMapa(paraCasa: boolean) {
    setMarcandoCasa(paraCasa);
    setFase('mapa');
    setBuscandoEnMapa(false);
    setTextoCasa('');
    setFijo(null);
    const desde = aqui.current ?? MAICAO.centro;
    mapa.current?.irA(desde, ZOOM.zona);
  }

  /** Lo que marca el pin: el sitio buscado o, si no hay, el centro del mapa. */
  const marcado: Coordenadas = fijo ? { lat: fijo.lat, lng: fijo.lng } : centro;

  async function confirmarMapa() {
    if (fase === 'parada') {
      setParada({ lat: marcado.lat, lng: marcado.lng, texto: textoParada.trim() || null });
      setFijo(null);
      setFase('vehiculo');
      return;
    }
    if (!marcandoCasa) {
      elegirDestino({ nombre: nombreSitio.trim() || SIN_NOMBRE, detalle: null, icono: 'bandera', lat: marcado.lat, lng: marcado.lng });
      return;
    }
    try {
      await guardarCasa(userId, marcado);
      elegirDestino(casaEn(marcado));
    } catch {
      toast.error('No se pudo guardar tu casa', 'Intenta de nuevo.');
    }
  }

  async function estoyEnCasa() {
    if (guardandoCasa) return;
    setGuardandoCasa(true);
    try {
      if ((await permisoUbicacion(true)) !== 'precisa') {
        toast.error('Falta tu ubicación', 'Permite la ubicación precisa de Vitrina, o marca tu casa en el mapa.');
        return;
      }
      const { margen = 0, ...punto } = await miUbicacion();
      if (margen > MARGEN_MAX_M) {
        toast.error('El GPS no te ubica bien', 'Sal un momento a la puerta e intenta de nuevo, o busca tu casa en el mapa.');
        return;
      }
      await guardarCasa(userId, punto);
      toast.exito('Guardamos tu casa', 'Cuando quieras volver, toca «Mi casa».');
      setFase('destinos');
    } catch (e) {
      if (avisarSi(e, estoyEnCasa)) return;
      toast.error('No se pudo ubicar', e instanceof Error ? e.message : 'Revisa que el GPS esté encendido.');
    } finally {
      setGuardandoCasa(false);
    }
  }

  /** Viaja otra persona: hay que decir dónde está ella, no dónde estoy yo. */
  function viajaOtra(p: PersonaViaje) {
    setPersona(p);
    setOrigenTexto('');
    marcarOrigen();
  }

  function viajoYo() {
    if (persona) {
      setPersona(null);
      setOrigen(gps === 'si' ? aqui.current : null);
      setOrigenEnMapa(false);
      setOrigenTexto('');
    }
    setFase('vehiculo');
  }

  function confirmarOrigen(punto = marcado, texto = origenTexto) {
    setFijo(null);
    setOrigen(punto);
    setOrigenTexto(texto);
    setOrigenEnMapa(true);
    setFase(destino ? 'vehiculo' : 'destinos');
  }

  const sugerido = elegido && cotizacion ? cotizacion.precios[elegido] : 0;
  const minimo = elegido && cotizacion ? cotizacion.minimos[elegido] : 0;
  const precio = miPrecio ?? sugerido;

  async function pedir() {
    if (!origen || !destino || !cotizacion || !elegido || enviando) return;
    if (precio < minimo) {
      toast.error('Ofrece un poco más', `Con menos de ${pesos(minimo)} ningún conductor acepta este viaje.`);
      return;
    }
    setEnviando(true);
    try {
      const viaje = await pedirViaje(token, {
        vehiculo: elegido,
        origen,
        origenTexto: origenEnMapa ? origenTexto : '',
        destino,
        destinoTexto: textoDestino(destino),
        precio: redondearPrecio(precio),
        notas,
        persona,
        para,
        parada,
      });
      navigation.replace('Viaje', { id: viaje.id });
    } catch (e) {
      toast.error('No se pudo pedir el viaje', messageFromError(e, 'Intenta de nuevo.'));
      setEnviando(false);
      // Si el administrador cambió las tarifas mientras tanto, salen los precios nuevos.
      if (e instanceof ApiError && e.status === 422) setIntento(n => n + 1);
    }
  }

  const quien = persona ? primerNombre(persona.nombre) : null;
  const enQue = quien ? '¿En qué se va?' : '¿En qué te vas?';
  const vehiculos = useMemo(
    () =>
      VEHICULOS.filter(v => !cotizacion?.no_disponibles?.includes(v.valor)).map(v => ({
        value: v.valor, label: v.texto, detalle: v.detalle, icono: v.icono, derecha: cotizacion ? pesos(cotizacion.precios[v.valor]) : null,
      })),
    [cotizacion],
  );
  const enMapa = fase === 'mapa' || fase === 'origen' || fase === 'parada';
  const textoMapa = fase === 'origen' ? origenTexto : fase === 'parada' ? textoParada : marcandoCasa ? textoCasa : nombreSitio;
  const escribiendo = buscandoEnMapa && textoMapa.trim().length > 0;
  const iconoPin = fase === 'origen' ? 'usuario' : fase === 'parada' ? 'ubicacion' : marcandoCasa ? 'casa' : 'bandera';

  return (
    <View style={styles.container} onLayout={e => setAltoMapa(e.nativeEvent.layout.height)}>
      <MapaVitrina
        ref={mapa}
        style={styles.lleno}
        fondoVidrio={FONDO_VIDRIO_VIAJE}
        vistaInicial={vistaDe(MAICAO.centro, ZOOM.zona)}
        miUbicacion={conPermiso}
        quieto={!enMapa}
        creditos={{ bottom: altoHoja + 8, left: 8 }}
        onMover={setCentro}
        onArrastrar={() => {
          Keyboard.dismiss();
          setBuscandoEnMapa(false);
        }}>
        {enMapa && fijo && <PinesBuscados elegido={fijo} sucursales={sucursales} onElegir={cambiarSucursal} icono={iconoPin} color={fase === 'mapa' ? c.brand : undefined} />}
        {fase === 'vehiculo' && origen && <PinViaje punto={origen} tipo="recogida" />}
        {fase === 'vehiculo' && parada && <PinViaje punto={parada} tipo="parada" />}
        {fase === 'vehiculo' && destino && <PinViaje punto={destino} tipo="destino" />}
        {fase === 'vehiculo' && origen && destino && <LineaViaje linea={cotizacion?.linea} desde={origen} por={parada} hasta={destino} />}
      </MapaVitrina>

      {/* Pin en el centro mientras se marca un punto: el mapa se mueve debajo. */}
      {enMapa && !fijo && (
        // key: el pin cambia de color y se vuelve a crear (en Android cambiar el
        // fondo de una vista redonda ya montada la deja cuadrada).
        <View key={fase} style={styles.centroPin} pointerEvents="none">
          <View style={[styles.pinGota, fase === 'mapa' && styles.pinDestino]}>
            <Icon name={iconoPin} size={20} color={fase === 'mapa' ? c.onBrand : c.onAccent} />
          </View>
          <View style={[styles.pinPunta, fase === 'mapa' && styles.pinPuntaDestino]} />
        </View>
      )}

      {enMapa && (
        <View style={[styles.hoja, { bottom: insets.bottom + AIRE_ABAJO }]} onLayout={e => setAltoHoja(e.nativeEvent.layout.height + AIRE_ABAJO + insets.bottom)}>
          <SuperficieVidrio fuente={FONDO_VIDRIO_VIAJE} radio={radius.xl} />
          {!escribiendo && <Text style={styles.titulo}>{fase === 'origen' ? (quien ? `¿Dónde recogemos a ${quien}?` : '¿Dónde te recogemos?') : fase === 'parada' ? '¿Dónde paramos?' : marcandoCasa ? '¿Dónde queda tu casa?' : '¿A dónde vas?'}</Text>}
          {!escribiendo && !!fijo?.fuera && <Text style={styles.otraCiudad}>Queda en {fijo.ciudad}, no en tu ciudad.</Text>}
          {!escribiendo && (
            <Text style={styles.ayuda}>
              {!fijo
                ? 'Búscalo o mueve el mapa hasta que el pin quede en el sitio.'
                : viendoTodas
                  ? `Hay ${sucursales.length}. Toca el pin de la que quieras.`
                : fijo.aproximado
                  ? 'Queda por aquí. Si no es el punto exacto, toca «Mover el pin».'
                  : 'El pin quedó fijo: puedes mirar el mapa sin moverlo.'}
            </Text>
          )}
          <BuscadorMapa
            key={`buscar-${fase}`}
            enTarjeta
            // Donde está la persona, no el mapa: tras mirar Riohacha seguían saliendo los de allá.
            cerca={origen ?? aqui.current ?? undefined}
            texto={textoMapa}
            onTexto={escribirNombre}
            abierto={buscandoEnMapa}
            onAbierto={setBuscandoEnMapa}
            onElegir={irABuscado}
            onLimpiar={soltarPin}
            onNombre={marcandoCasa && fase === 'mapa' ? undefined : soltarPin}
          />
          {!escribiendo && <PressableScale style={styles.primario} onPress={fase === 'origen' ? () => confirmarOrigen() : confirmarMapa} accessibilityRole="button">
            <Text style={styles.primarioTxt}>{fase === 'origen' ? (quien ? 'Recoger aquí' : 'Recógeme aquí') : fase === 'parada' ? 'Parar aquí' : marcandoCasa ? 'Aquí es mi casa' : fijo?.fuera ? `Voy a ${fijo.ciudad}` : 'Voy aquí'}</Text>
          </PressableScale>}
          {!escribiendo && fase === 'origen' && !!quien && !!destinos?.casa && (
            <PressableScale style={styles.secundario} onPress={() => confirmarOrigen({ lat: destinos.casa!.lat, lng: destinos.casa!.lng }, 'Casa')} accessibilityRole="button">
              <Text style={styles.secundarioTxt}>Está en mi casa</Text>
            </PressableScale>
          )}
          {!escribiendo && <View style={styles.enlaces}>
            {!!fijo && (
              <PressableScale style={styles.enlace} onPress={soltarPin} accessibilityRole="button">
                <Text style={styles.enlaceTxt}>Mover el pin</Text>
              </PressableScale>
            )}
            {fase === 'parada' && !!parada && (
              <PressableScale
                style={styles.enlace}
                onPress={() => {
                  setParada(null);
                  setFase('vehiculo');
                }}
                accessibilityRole="button">
                <Text style={styles.enlaceTxt}>Quitar la parada</Text>
              </PressableScale>
            )}
            {fase !== 'origen' && (
              <PressableScale style={styles.enlace} onPress={() => setFase(fase === 'parada' ? 'vehiculo' : 'destinos')} accessibilityRole="button">
                <Text style={styles.enlaceTxt}>Volver</Text>
              </PressableScale>
            )}
          </View>}
        </View>
      )}

      {fase === 'vehiculo' && !!destino && (
        <View style={[styles.hoja, { bottom: insets.bottom + AIRE_ABAJO }]} onLayout={e => setAltoHoja(e.nativeEvent.layout.height + AIRE_ABAJO + insets.bottom)}>
          <SuperficieVidrio fuente={FONDO_VIDRIO_VIAJE} radio={radius.xl} />
          <ScrollView style={[styles.contenidoHoja, { maxHeight: height * 0.5 }]} contentContainerStyle={styles.contenidoHojaAire} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.resumen}>
              <Punto icono="ubicacion" texto={origenEnMapa ? (quien ? `Recogida: ${origenTexto.trim() || 'en el mapa'}` : origenTexto.trim() || 'Te recogemos en el mapa') : 'Te recogemos donde estás'} onCambiar={marcarOrigen} etiqueta="Cambiar dónde te recogen" />
              {!!parada && <Punto icono="mas" texto={paradaTexto(parada)} onCambiar={marcarParada} etiqueta="Cambiar la parada" />}
              <Punto icono={iconoSeguro(destino.icono === 'reloj' ? 'bandera' : destino.icono)} texto={`${quien ? 'Va a' : 'Vas a'}: ${destino.nombre}`} onCambiar={() => setFase('destinos')} etiqueta="Cambiar a dónde vas" />
              {/* Lo que casi siempre queda igual, en una sola fila: el mapa necesita el espacio. */}
              <View style={styles.ajustes}>
                <Ajuste icono="reloj" texto={para ? cuandoTexto(para.replace(' ', 'T')) : 'Ahora'} onPress={() => setFase('cuando')} etiqueta="Pedirlo para más tarde" />
                <Ajuste icono="usuarios" texto={quien ? `Para ${quien}` : 'Para mí'} onPress={() => setFase('persona')} etiqueta="Cambiar para quién es el viaje" />
                {!parada && <Ajuste icono="mas" texto="Parada" onPress={marcarParada} etiqueta="Agregar una parada en el camino" />}
              </View>
            </View>

            {problema ? (
              <View style={styles.problema}>
                <Text style={styles.problemaTxt}>{problema}</Text>
                {!!origen && (!!parada || distanciaMetros(origen, destino) >= MIN_VIAJE_M) && (
                  <PressableScale style={styles.enlace} onPress={() => setIntento(n => n + 1)}>
                    <Text style={styles.enlaceTxt}>Intentar otra vez</Text>
                  </PressableScale>
                )}
              </View>
            ) : !origen ? (
              <View style={styles.problema}>
                <CargaMascota accion="ruta" texto="Buscando dónde estás" compacto />
                <PressableScale style={styles.enlace} onPress={marcarOrigen}>
                  <Text style={styles.enlaceTxt}>Mejor lo marco en el mapa</Text>
                </PressableScale>
              </View>
            ) : (
              <>
                {!!cotizacion?.recargo_noche_pct && <Text style={styles.noche}>De noche cuesta {cotizacion.recargo_noche_pct} % más. Ya está incluido.</Text>}
                {/* Un campo y no las cinco tarjetas: en fila se cortaban, y así se sigue viendo el recorrido. */}
                <CampoQueCrece
                  sinBuscador
                  titulo={enQue}
                  pregunta={enQue}
                  placeholder={enQue}
                  valor={elegido}
                  opciones={vehiculos}
                  onChange={v => {
                    setElegido(v);
                    setMiPrecio(null);
                  }}
                />
                {!!elegido && !masOpciones && (
                  <View style={styles.elegido}>
                    <PressableScale style={styles.enlaceFila} onPress={() => setMasOpciones(true)} accessibilityRole="button" accessibilityLabel="Ofrecer otro precio o dejar una nota">
                      <Text style={styles.enlaceTxt}>Otro precio o nota</Text>
                    </PressableScale>
                  </View>
                )}

                {destino.municipio && !masOpciones && (
                  <TextInput style={styles.campo} value={notas} onChangeText={setNotas} placeholder={`¿A qué parte de ${destino.nombre}? (opcional)`} placeholderTextColor={c.mutedSoft} maxLength={200} />
                )}
                {masOpciones ? (
                  <View style={styles.opciones}>
                    {!!elegido && !!cotizacion && (
                      <>
                        <Text style={styles.subtitulo}>¿Cuánto ofreces?</Text>
                        <ControlPrecio valor={precio} onCambiar={setMiPrecio} minimo={minimo} />
                        <Text style={[styles.sugerido, precio < minimo && { color: c.danger }]}>
                          {precio < minimo
                            ? `Muy poco: ofrece al menos ${pesos(minimo)}.`
                            : precio < sugerido
                              ? 'Con menos, puede tardar en aceptar alguien.'
                              : precio > sugerido
                                ? 'Ofreciendo más, consigues conductor más rápido.'
                                : 'Es el precio normal de este recorrido.'}
                        </Text>
                      </>
                    )}
                    <TextInput
                      style={styles.campo}
                      value={notas}
                      onChangeText={setNotas}
                      placeholder="Nota: llevo maleta, somos dos…"
                      placeholderTextColor={c.mutedSoft}
                      maxLength={200}
                    />
                  </View>
                ) : null}
                <AvisoPago texto={quien ? `${quien} le paga al conductor al llegar, o le pagas tú por transferencia.` : undefined} />
              </>
            )}
          </ScrollView>

          <PressableScale
            style={[styles.primario, (!elegido || !cotizacion || enviando) && styles.primarioOff]}
            onPress={pedir}
            disabled={!elegido || !cotizacion || enviando}
            accessibilityRole="button">
            {enviando ? (
              <ActivityIndicator color={c.onBrand} />
            ) : (
              <Text style={styles.primarioTxt}>
                {elegido ? `${para ? 'Agendar' : 'Pedir'} ${vehiculo(elegido).texto.toLowerCase()}${cotizacion ? ` · ${pesos(precio)}` : ''}` : 'Elige en qué te vas'}
              </Text>
            )}
          </PressableScale>
        </View>
      )}

      {fase === 'destinos' && (
        <ScrollView style={styles.encima} contentContainerStyle={[styles.encimaContenido, { paddingBottom: 24 + insets.bottom }]} keyboardShouldPersistTaps="handled">
          <Text style={styles.tituloGrande}>¿A dónde vas?</Text>
          <Buscador token={token} cerca={origen ?? aqui.current ?? undefined} enfocar={abrir === 'buscar' && !destino} onElegir={elegirBuscado} onMapa={() => abrirMapa(false)}>
            <BotonesDestino datos={destinos} onElegir={elegirDestino} onCasa={() => setFase('casa')} onMapa={() => abrirMapa(false)} onMunicipios={() => setFase('municipios')} />
          </Buscador>
        </ScrollView>
      )}

      {fase === 'municipios' && (
        <ScrollView style={styles.encima} contentContainerStyle={[styles.encimaContenido, { paddingBottom: 24 + insets.bottom }]}>
          <Text style={styles.tituloGrande}>¿A qué municipio?</Text>
          {!destinos && <CargaMascota accion="buscar" texto="Buscando destinos" compacto />}
          {destinos?.municipios?.map(m => (
            <FilaDestino key={m.nombre} icono="bus" texto={m.nombre} onPress={() => elegirDestino(m)} />
          ))}
          <PressableScale style={styles.enlace} onPress={() => setFase('destinos')}>
            <Text style={styles.enlaceTxt}>Volver</Text>
          </PressableScale>
        </ScrollView>
      )}

      {fase === 'persona' && (
        <ScrollView style={styles.encima} contentContainerStyle={[styles.encimaContenido, { paddingBottom: 24 + insets.bottom }]} keyboardShouldPersistTaps="handled">
          <QuienViaja actual={persona} onYo={viajoYo} onOtra={viajaOtra} />
        </ScrollView>
      )}

      {fase === 'cuando' && (
        <ScrollView style={styles.encima} contentContainerStyle={[styles.encimaContenido, { paddingBottom: 24 + insets.bottom }]}>
          <CuandoViaje
            valor={para}
            onListo={p => {
              setPara(p);
              setFase('vehiculo');
            }}
          />
        </ScrollView>
      )}

      {fase === 'casa' && (
        <FadeInView style={[styles.encima, styles.encimaContenido]} duration={180}>
          <Text style={styles.tituloGrande}>¿Dónde queda tu casa?</Text>
          <Text style={styles.ayuda}>Solo te lo preguntamos una vez. Después vuelves con un toque.</Text>
          <PressableScale style={styles.primario} onPress={estoyEnCasa} disabled={guardandoCasa} accessibilityRole="button">
            {guardandoCasa ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.primarioTxt}>Estoy en mi casa ahora</Text>}
          </PressableScale>
          <PressableScale style={styles.secundario} onPress={() => abrirMapa(true)} accessibilityRole="button">
            <Text style={styles.secundarioTxt}>Buscarla en el mapa</Text>
          </PressableScale>
          <PressableScale style={styles.enlace} onPress={() => setFase('destinos')}>
            <Text style={styles.enlaceTxt}>Volver</Text>
          </PressableScale>
        </FadeInView>
      )}
      {apagada.dialogo}
    </View>
  );
}

/** Viajo yo u otra persona («para mi mamá»): su nombre y el celular al que la llama el conductor. */
function QuienViaja({ actual, onYo, onOtra }: { actual: PersonaViaje | null; onYo: () => void; onOtra: (p: PersonaViaje) => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  const [nombre, setNombre] = useState(actual?.nombre ?? '');
  const [telefono, setTelefono] = useState(actual?.telefono ?? '');
  const [error, setError] = useState<string | null>(null);

  function seguir() {
    const n = nombre.trim().replace(/\s+/g, ' ');
    if (n.length < 2) setError('Escribe el nombre de quien va a viajar.');
    else if (!telefonoValido(telefono)) setError('Escribe su celular: 10 números, empieza por 3.');
    else onOtra({ nombre: n, telefono });
  }

  return (
    <>
      <Text style={styles.tituloGrande}>¿Quién va a viajar?</Text>
      <PressableScale style={styles.secundario} onPress={onYo} accessibilityRole="button">
        <Text style={styles.secundarioTxt}>Yo</Text>
      </PressableScale>
      <Text style={[styles.titulo, styles.otraPersona]}>Otra persona</Text>
      <Text style={styles.ayuda}>El conductor la recoge y la llama a ella.</Text>
      <TextInput style={styles.campo} value={nombre} onChangeText={setNombre} placeholder="Su nombre" placeholderTextColor={c.mutedSoft} maxLength={60} autoCapitalize="words" accessibilityLabel="Nombre de quien viaja" />
      <TextInput
        style={styles.campo}
        value={telefono}
        onChangeText={t => setTelefono(t.replace(/\D/g, '').replace(/^57(?=3\d{9}$)/, ''))}
        placeholder="Su celular"
        placeholderTextColor={c.mutedSoft}
        keyboardType="phone-pad"
        maxLength={16}
        accessibilityLabel="Celular de quien viaja"
      />
      {!!error && <Text style={styles.error}>{error}</Text>}
      <PressableScale style={styles.primario} onPress={seguir} accessibilityRole="button">
        <Text style={styles.primarioTxt}>Seguir</Text>
      </PressableScale>
    </>
  );
}

/** De dónde o a dónde, con su «Cambiar». */
function Punto({ icono, texto, etiqueta, onCambiar }: { icono: IconName; texto: string; etiqueta: string; onCambiar: () => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <PressableScale style={styles.punto} scaleTo={0.98} onPress={onCambiar} accessibilityRole="button" accessibilityLabel={`${texto}. ${etiqueta}`}>
      <Icon name={icono} size={20} color={c.goldText} />
      <Text style={styles.puntoTxt} numberOfLines={1}>
        {texto}
      </Text>
      <Text style={styles.cambiar}>Cambiar</Text>
    </PressableScale>
  );
}

/** Un ajuste pequeño del viaje: cuándo, quién viaja o agregar una parada. */
function Ajuste({ icono, texto, etiqueta, onPress }: { icono: IconName; texto: string; etiqueta: string; onPress: () => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <PressableScale style={styles.ajuste} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${texto}. ${etiqueta}`}>
      <Icon name={icono} size={16} color={c.goldText} />
      <Text style={styles.ajusteTxt}>{texto}</Text>
    </PressableScale>
  );
}

/** Escribir el nombre del sitio. Sin escribir nada, muestra los botones (`children`). */
function Buscador({
  token,
  cerca,
  enfocar,
  onElegir,
  onMapa,
  children,
}: {
  token: string;
  /** Dónde está la persona: primero los sitios de su ciudad. */
  cerca?: Coordenadas;
  enfocar: boolean;
  onElegir: (d: DestinoViaje, sucursales: DestinoViaje[], todas: boolean) => void;
  onMapa: () => void;
  children: React.ReactNode;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const [texto, setTexto] = useState('');
  const [resultados, setResultados] = useState<DestinoViaje[] | null>(null);
  const [fallo, setFallo] = useState(false);
  const consulta = texto.trim();
  const buscando = consulta.length >= 2;
  const desde = useRef(cerca);
  desde.current = cerca;

  useEffect(() => {
    setResultados(null);
    setFallo(false);
    if (consulta.length < 2) return;
    let vigente = true;
    const t = setTimeout(() => {
      buscarDestinosViaje(token, consulta, desde.current)
        .then(r => vigente && setResultados(r))
        .catch(() => vigente && setFallo(true));
    }, 350);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [token, consulta]);

  return (
    <>
      <TextInput
        style={[styles.campo, styles.buscador]}
        value={texto}
        onChangeText={setTexto}
        autoFocus={enfocar}
        placeholder="Dirección, sitio, barrio o negocio"
        placeholderTextColor={c.mutedSoft}
        maxLength={80}
        returnKeyType="search"
        accessibilityLabel="Escribe a dónde vas"
      />
      {!buscando ? (
        children
      ) : (
        <>
          {!resultados && !fallo && <CargaMascota accion="buscar" texto="Buscando destinos" compacto />}
          {fallo && <Text style={styles.nada}>No pudimos buscar. Revisa tu internet o márcalo en el mapa.</Text>}
          {resultados?.length === 0 && <Text style={styles.nada}>No encontramos «{consulta}». Márcalo en el mapa.</Text>}
          {resultados?.map((r, i) => (
            <React.Fragment key={`${r.nombre}-${r.lat},${r.lng}`}>
            {!!tituloFuera(resultados, i, consulta) && <Text style={styles.otraCiudadLista}>{tituloFuera(resultados, i, consulta)}</Text>}
            {cuantasDesde(resultados, i) > 0 && <FilaDestino icono="mapa" texto={`Ver las ${cuantasDesde(resultados, i)} en el mapa`} onPress={() => onElegir(r, sucursalesDe(r, resultados), true)} />}
            <FilaDestino icono={iconoSeguro(r.icono)} texto={r.nombre} detalle={r.detalle} onPress={() => onElegir(r, sucursalesDe(r, resultados), false)} />
            </React.Fragment>
          ))}
          {(!!resultados || fallo) && <FilaDestino icono="mapa" texto="Otro lugar" detalle="Márcalo en el mapa" onPress={onMapa} />}
        </>
      )}
    </>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  lleno: { flex: 1 },
  encima: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.bg },
  encimaContenido: { padding: 20 },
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
  // Hoja flotante de vidrio: sin fondo, borde ni sombra propios (los pone SuperficieVidrio).
  hoja: {
    position: 'absolute',
    left: 12,
    right: 12,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 16,
  },
  tituloGrande: { color: c.textStrong, fontFamily: font.display, fontSize: 28, lineHeight: 35 },
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 23 },
  subtitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 18, marginBottom: 10 },
  otraCiudad: { color: c.textStrong, fontFamily: font.bold, fontSize: 17, lineHeight: 23, marginTop: 6 },
  otraCiudadLista: { color: c.textStrong, fontFamily: font.bold, fontSize: 16, marginTop: 20 },
  ayuda: { color: c.text, fontFamily: font.regular, fontSize: 16, lineHeight: 22, marginTop: 4 },
  campo: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: c.textStrong,
    fontFamily: font.medium,
    fontSize: 17,
    backgroundColor: c.surface,
  },
  buscador: { marginBottom: 16 },

  otraPersona: { marginTop: 28 },
  error: { color: c.danger, fontFamily: font.semibold, fontSize: 16, marginTop: 10 },
  nada: { color: c.text, fontFamily: font.medium, fontSize: 17, lineHeight: 24, marginTop: 4 },
  primario: {
    marginTop: 14,
    minHeight: 60,
    paddingHorizontal: 12,
    backgroundColor: c.brand,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primarioOff: { opacity: 0.5 },
  primarioTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 20, textAlign: 'center' },
  secundario: { marginTop: 12, minHeight: 60, borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  secundarioTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 18 },
  enlaces: { flexDirection: 'row', justifyContent: 'space-evenly' },
  enlace: { alignSelf: 'center', paddingVertical: 14, paddingHorizontal: 12 },
  enlaceTxt: { color: c.goldText, fontFamily: font.semibold, fontSize: 16 },
  resumen: { borderRadius: radius.md, backgroundColor: c.surface2, marginBottom: 12 },
  punto: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 42, paddingHorizontal: 14 },
  puntoTxt: { flex: 1, color: c.textStrong, fontFamily: font.semibold, fontSize: 16 },
  ajustes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 10, paddingTop: 2, paddingBottom: 10 },
  ajuste: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 11, borderRadius: 19, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  ajusteTxt: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14 },
  cambiar: { color: c.goldText, fontFamily: font.semibold, fontSize: 15 },
  problema: { alignItems: 'center', gap: 10, paddingVertical: 24 },
  problemaTxt: { color: c.text, fontFamily: font.medium, fontSize: 17, lineHeight: 24, textAlign: 'center' },
  noche: { color: c.text, fontFamily: font.medium, fontSize: 16, lineHeight: 22, marginTop: 4, marginBottom: 2 },
  contenidoHoja: { marginHorizontal: -16 },
  contenidoHojaAire: { paddingHorizontal: 16 },
  elegido: { alignItems: 'flex-end', marginTop: -12 },
  enlaceFila: { minHeight: 44, justifyContent: 'center' },
  opciones: { marginTop: 18, marginBottom: 14 },
  sugerido: { color: c.text, fontFamily: font.medium, fontSize: 15, textAlign: 'center', marginTop: 8, lineHeight: 21 },
}));
