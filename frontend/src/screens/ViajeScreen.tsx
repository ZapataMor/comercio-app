/**
 * Un viaje de Transporte, de principio a fin, para el pasajero y para el
 * conductor (cambia lo que se muestra según `viaje.soy`).
 *
 * Arriba el mapa: recogida, destino, el recorrido y el conductor acercándose.
 * Abajo una hoja que siempre dice qué está pasando y qué hacer ahora:
 *
 *  Pasajero
 *   - agendado: es para más tarde; quién lo recoge o, si nadie lo ha tomado,
 *     subir la oferta.
 *   - buscando: el primer conductor que acepta su precio va por él. Si alguno
 *     pide más, su oferta llega aquí (precio, estrellas, vehículo, en cuánto
 *     llega) y decide. Si nadie responde, sube su oferta.
 *   - aceptado / en_sitio: quién lo recoge, con la placa grande para revisarla,
 *     llamar o escribirle, y compartir el viaje con alguien de confianza.
 *   - en_curso: va en camino; puede compartir el viaje.
 *   - terminado: cuánto pagar y las estrellas para calificar.
 *
 *  Conductor
 *   - agendado: «Voy en camino», desde una hora antes.
 *   - aceptado → «Ya llegué» → «Empezar viaje» → «Terminar viaje», con «Cómo
 *     llegar» al punto que toca y los datos del pasajero.
 *
 * Se pone al día solo con los avisos en vivo (y un refresco de respaldo).
 */
import CargaMascota from '../components/mascota/CargaMascota';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Linking, ScrollView, Share, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  aceptarOfertaViaje,
  Coordenadas,
  avanzarViaje,
  calificarViaje,
  cancelarViaje,
  getViaje,
  OfertaViaje,
  rechazarOfertaViaje,
  salirAgendado,
  subirPrecioViaje,
  Viaje,
} from '../api';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import BotonesContacto from '../components/BotonesContacto';
import { useConfirmar } from '../components/Confirmacion';
import EmergenciaViaje from '../components/EmergenciaViaje';
import Icon from '../components/Icon';
import { MapaRef, MapaVitrina, usePuntoSuave, vistaDe, ZOOM } from '../components/Mapa';
import { AvisoPago, ElegirEstrellas, Estrellas, FotoVehiculo, LineaViaje, PinConductor, PinViaje, TarjetaConductor } from '../components/PiezasViaje';
import { comoLlegar } from '../comoLlegar';
import { SIN_NOMBRE } from '../destinosViaje';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { puntosDe, rutaDeViaje } from '../rutaViaje';
import { cuandoTexto } from '../salidas';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { distanciaMetros, permisoUbicacion, useCompartirUbicacion } from '../ubicacion';
import { useLectura } from '../useLectura';
import { usePolling } from '../usePolling';
import { useSoporte } from '../useSoporte';
import {
  aumentos,
  conEmergencia,
  distanciaTexto,
  duracionTexto,
  estadoTexto,
  mensajeCompartir,
  mensajeParaPersona,
  paradaTexto,
  pesos,
  primerNombre,
  puedeSalir,
  restanteTexto,
  vehiculo,
} from '../viajes';

type Props = NativeStackScreenProps<RootStackParamList, 'Viaje'>;

const VIVOS = ['buscando', 'aceptado', 'en_sitio', 'en_curso'];

export default function ViajeScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const confirmar = useConfirmar();
  const soporte = useSoporte();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { auth } = useAuth();
  const token = auth!.token;
  const mapa = useRef<MapaRef>(null);

  const [viaje, setViaje] = useState<Viaje | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [linea, setLinea] = useState<[number, number][] | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [ahora, setAhora] = useState(Date.now());
  const [conPermiso, setConPermiso] = useState(false);
  const [altoHoja, setAltoHoja] = useState(300);
  const [emergencia, setEmergencia] = useState(false);
  const encuadrado = useRef<string | null>(null);

  const cargar = useCallback(() => {
    getViaje(token, id)
      .then(v => {
        setViaje(v);
        setError(null);
      })
      .catch(e => setError(messageFromError(e, 'No se pudo cargar el viaje.')));
  }, [token, id]);

  useLectura(cargar, [cargar]);
  const vivo = !!viaje && VIVOS.includes(viaje.estado);
  // Mientras pasa algo, cada pocos segundos por si el aviso en vivo no llega.
  usePolling(cargar, vivo ? 6000 : 60000, ['viajes']);

  // El recorrido por calles, una sola vez.
  useEffect(() => {
    if (!viaje || linea) return;
    rutaDeViaje(token, viaje)
      .then(r => setLinea(r.linea))
      .catch(() => {});
    // Solo depende del viaje que se abrió (origen y destino no cambian).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viaje?.id]);

  useEffect(() => {
    permisoUbicacion(false)
      .then(p => setConPermiso(p === 'precisa' || p === 'aproximada'))
      .catch(() => {});
  }, []);

  // El reloj de la búsqueda.
  useEffect(() => {
    if (viaje?.estado !== 'buscando') return;
    const t = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [viaje?.estado]);

  // El conductor que lleva el viaje comparte su posición (también con la app cerrada).
  const soyConductorActivo = viaje?.soy === 'conductor' && ['aceptado', 'en_sitio', 'en_curso'].includes(viaje.estado);
  useCompartirUbicacion(token, auth!.user.id, soyConductorActivo ? true : null, motivo =>
    toast.error(motivo === 'permiso' ? 'Activa tu ubicación' : 'Enciende la ubicación', 'Así el pasajero te ve llegar en el mapa.'),
  );

  const conductorAqui = usePuntoSuave(viaje?.soy === 'pasajero' ? viaje.conductor?.ubicacion ?? null : null);

  // Encuadra recogida y destino (y al conductor cuando aparece) cada vez que
  // cambia el momento del viaje, arriba de la hoja: también si la hoja crece
  // (llegan ofertas). Se marca hecho al encuadrar, no al programarlo: si la
  // hoja se mide antes, se vuelve a programar con su alto real.
  // Los puntos van en una ref: el del conductor se desliza en cada cuadro y
  // no debe cancelar el encuadre pendiente.
  const claveEncuadre = viaje ? `${viaje.estado}-${conductorAqui ? 1 : 0}-${Math.round(altoHoja / 40)}` : null;
  const paraEncuadrar = useRef({ puntos: [] as Coordenadas[], abajo: 0 });
  if (viaje) {
    paraEncuadrar.current = {
      puntos: viaje.estado === 'aceptado' && conductorAqui ? [viaje.origen, conductorAqui] : puntosDe(viaje),
      abajo: altoHoja + 40,
    };
  }
  useEffect(() => {
    if (!claveEncuadre || encuadrado.current === claveEncuadre) return;
    const t = setTimeout(() => {
      encuadrado.current = claveEncuadre;
      const { puntos, abajo } = paraEncuadrar.current;
      mapa.current?.encuadrar(puntos, { top: 100, right: 60, bottom: abajo, left: 60 });
    }, 300);
    return () => clearTimeout(t);
  }, [claveEncuadre]);

  async function hacer(clave: string, accion: () => Promise<Viaje | void>, exito?: [string, string?]) {
    if (ocupado) return;
    setOcupado(clave);
    try {
      const nuevo = await accion();
      if (nuevo) setViaje(nuevo);
      if (exito) toast.exito(exito[0], exito[1]);
    } catch (e) {
      toast.error('No se pudo', messageFromError(e, 'Intenta de nuevo.'));
      cargar();
    } finally {
      setOcupado(null);
    }
  }

  if (!viaje) {
    return (
      <View style={styles.centro}>
        {error ? (
          <>
            <Icon name="carro" size={34} color={c.chevron} />
            <Text style={styles.errorTxt}>{error}</Text>
            <PressableScale style={styles.reintentar} onPress={() => navigation.goBack()}>
              <Text style={styles.reintentarTxt}>Volver</Text>
            </PressableScale>
          </>
        ) : (
          <CargaMascota accion="ruta" texto="Consultando el viaje" />
        )}
      </View>
    );
  }

  const v = viaje;
  const soyPasajero = v.soy === 'pasajero';
  const { titulo, texto } = estadoTexto(v);
  const precio = v.precio_final ?? v.precio_ofrecido;
  const km = conductorAqui ? distanciaMetros(conductorAqui, v.origen) : null;

  function cancelar() {
    confirmar({
      icono: 'alerta',
      titulo: soyPasajero ? (v.estado === 'buscando' ? '¿Cancelar la solicitud?' : '¿Cancelar el viaje?') : '¿Cancelar el viaje?',
      texto: soyPasajero
        ? v.estado === 'buscando'
          ? 'Los conductores dejan de ver tu solicitud.'
          : v.estado === 'agendado'
          ? v.conductor ? `Le avisamos a ${primerNombre(v.conductor.nombre)} para que no vaya.` : 'Los conductores dejan de ver tu viaje.'
          : `${primerNombre(v.conductor?.nombre ?? 'El conductor')} ya va en camino. Si cancelas, le avisamos de inmediato.`
        : 'El pasajero vuelve a buscar otro conductor. Cancelar seguido baja la confianza de los pasajeros.',
      textoBoton: 'Sí, cancelar',
      textoCancelar: 'No',
      peligro: true,
      accion: () =>
        hacer('cancelar', async () => {
          const r = await cancelarViaje(token, v.id);
          // El conductor lo soltó: ya no es suyo y no lo puede ver.
          if (!r) navigation.navigate('Conductor', undefined, { pop: true });
          return r ?? undefined;
        }),
    });
  }

  function compartir() {
    Share.share({ message: mensajeCompartir(v) }).catch(() => {});
  }

  const pedirAyuda = () => soporte.abrir(`Hola, necesito ayuda con mi viaje #${v.id} de Vitrina (${v.origen.texto ?? 'recogida'} → ${v.destino.texto ?? 'destino'}).`);

  return (
    <View style={styles.container}>
      <MapaVitrina
        ref={mapa}
        style={styles.lleno}
        vistaInicial={vistaDe(v.origen, ZOOM.barrio)}
        miUbicacion={conPermiso}
        creditos={{ bottom: altoHoja + 8, left: 8 }}>
        <LineaViaje linea={linea} desde={v.origen} por={v.parada} hasta={v.destino} />
        <PinViaje punto={v.origen} tipo="recogida" />
        {!!v.parada && <PinViaje punto={v.parada} tipo="parada" />}
        <PinViaje punto={v.destino} tipo="destino" />
        {!!conductorAqui && <PinConductor punto={conductorAqui} tipo={v.vehiculo} nombre={v.conductor?.nombre} />}
      </MapaVitrina>

      {/* Con alguien al volante, emergencia; mientras busca, el soporte de Vitrina por WhatsApp. */}
      {conEmergencia(v) && (
        <>
          <PressableScale style={styles.emergencia} onPress={() => setEmergencia(true)} accessibilityRole="button" accessibilityLabel="Emergencia">
            <Icon name="alerta" size={20} color={c.surface} strokeWidth={2.2} />
            <Text style={styles.emergenciaTxt}>Emergencia</Text>
          </PressableScale>
          <EmergenciaViaje viaje={v} token={token} visible={emergencia} onCerrar={() => setEmergencia(false)} onSoporte={soporte.disponible ? pedirAyuda : undefined} />
        </>
      )}
      {soporte.disponible && v.estado === 'buscando' && (
        <PressableScale style={styles.ayudaBoton} onPress={pedirAyuda} accessibilityRole="button" accessibilityLabel="Pedir ayuda a Vitrina">
          <Icon name="ayuda" size={20} color={c.text} />
        </PressableScale>
      )}

      <View style={[styles.hoja, { paddingBottom: 16 + insets.bottom, maxHeight: height * 0.72 }]} onLayout={e => setAltoHoja(e.nativeEvent.layout.height)}>
        <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
          <FadeInView key={v.estado} duration={200}>
            <View style={styles.cabeza}>
              {v.estado === 'buscando' && soyPasajero ? <Radar /> : <IconoEstado viaje={v} />}
              <View style={styles.lleno}>
                <Text style={styles.titulo}>{titulo}</Text>
                <Text style={styles.texto}>{texto}</Text>
              </View>
            </View>

            {/* De dónde a dónde, siempre a la vista. */}
            <Recorrido viaje={v} />

            {soyPasajero ? (
              <ParaPasajero
                viaje={v}
                ahora={ahora}
                km={km}
                ocupado={ocupado}
                onSubir={monto =>
                  hacer('subir', () => subirPrecioViaje(token, v.id, v.precio_ofrecido + monto), ['Subiste tu oferta', `Ahora ofreces ${pesos(v.precio_ofrecido + monto)}.`])
                }
                onAceptar={o =>
                  hacer(`aceptar-${o.id}`, () => aceptarOfertaViaje(token, v.id, o.id), [
                    `¡Listo! ${primerNombre(o.conductor.nombre)} va por ti`,
                    `Llega en unos ${o.minutos} min.`,
                  ])
                }
                onRechazar={o => hacer(`rechazar-${o.id}`, () => rechazarOfertaViaje(token, v.id, o.id))}
                onCalificar={n => hacer('calificar', () => calificarViaje(token, v.id, n), ['¡Gracias por calificar!'])}
                onCompartir={compartir}
                onOtro={() =>
                  // El mismo viaje otra vez: solo falta tocar «Pedir».
                  navigation.replace('PedirViaje', {
                    vehiculo: v.vehiculo,
                    destino: { nombre: v.destino.texto ?? SIN_NOMBRE, detalle: null, icono: 'reloj', lat: v.destino.lat, lng: v.destino.lng },
                    parada: v.parada ?? undefined,
                    persona: v.para ? { ...v.para, origen: { lat: v.origen.lat, lng: v.origen.lng }, origenTexto: v.origen.texto ?? '' } : undefined,
                  })
                }
                onListo={() => navigation.goBack()}
              />
            ) : (
              <ParaConductor
                viaje={v}
                ocupado={ocupado}
                onSalir={() => hacer('salir', () => salirAgendado(token, v.id), ['¡Buen viaje!', 'Ya le avisamos al pasajero que vas en camino.'])}
                onPaso={paso =>
                  hacer(paso, () => avanzarViaje(token, v.id, paso), paso === 'terminar' ? ['Viaje terminado', `Cobra ${pesos(precio)}.`] : undefined)
                }
                onCalificar={n => hacer('calificar', () => calificarViaje(token, v.id, n), ['¡Gracias por calificar!'])}
                onVolver={() => navigation.navigate('Conductor', undefined, { pop: true })}
              />
            )}

            {['agendado', 'buscando', 'aceptado', 'en_sitio'].includes(v.estado) && (soyPasajero || v.estado !== 'buscando') && (
              <PressableScale style={styles.cancelar} onPress={cancelar} disabled={!!ocupado}>
                {ocupado === 'cancelar' ? (
                  <ActivityIndicator color={c.danger} />
                ) : (
                  <Text style={styles.cancelarTxt}>{v.estado === 'buscando' ? 'Cancelar solicitud' : 'Cancelar viaje'}</Text>
                )}
              </PressableScale>
            )}
          </FadeInView>
        </ScrollView>
      </View>
    </View>
  );
}

/** Ondas que se abren alrededor del carro mientras se buscan conductores. */
function Radar() {
  const { c } = useTheme();
  const styles = useStyles();
  const onda = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(onda, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [onda]);
  return (
    <View style={styles.radar}>
      <Animated.View
        style={[
          styles.radarOnda,
          { opacity: onda.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }), transform: [{ scale: onda.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.3] }) }] },
        ]}
      />
      <View style={styles.radarCentro}>
        <Icon name="lupa" size={22} color={c.onAccent} strokeWidth={2.2} />
      </View>
    </View>
  );
}

function IconoEstado({ viaje }: { viaje: Viaje }) {
  const { c } = useTheme();
  const styles = useStyles();
  const icono =
    viaje.estado === 'terminado' ? 'check' : viaje.estado === 'cancelado' ? 'cerrar' : viaje.estado === 'en_sitio' ? 'ubicacion' : viaje.estado === 'agendado' ? 'reloj' : vehiculo(viaje.vehiculo).icono;
  const fondo = viaje.estado === 'terminado' ? c.success : viaje.estado === 'cancelado' ? c.mutedSoft : c.accent;
  return (
    <View style={[styles.estadoIcono, { backgroundColor: fondo }]}>
      <Icon name={icono} size={24} color={viaje.estado === 'terminado' || viaje.estado === 'cancelado' ? c.surface : c.onAccent} strokeWidth={2.2} />
    </View>
  );
}

function Recorrido({ viaje }: { viaje: Viaje }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.recorrido}>
      <View style={styles.recorridoLinea}>
        <View style={[styles.punto, { backgroundColor: c.accent }]} />
        <View style={styles.rayita} />
        {!!viaje.parada && (
          <>
            <View style={[styles.punto, { backgroundColor: c.goldText }]} />
            <View style={styles.rayita} />
          </>
        )}
        <View style={[styles.punto, { backgroundColor: c.brand }]} />
      </View>
      <View style={styles.lleno}>
        <Text style={styles.recorridoTxt} numberOfLines={1}>
          {viaje.origen.texto || 'Punto de recogida en el mapa'}
        </Text>
        {!!viaje.parada && (
          <Text style={[styles.recorridoTxt, styles.recorridoParada]} numberOfLines={1}>
            {paradaTexto(viaje.parada)}
          </Text>
        )}
        <Text style={[styles.recorridoTxt, styles.recorridoDestino]} numberOfLines={1}>
          {viaje.destino.texto}
        </Text>
      </View>
      <View style={styles.recorridoDatos}>
        <Text style={styles.recorridoPrecio}>{pesos(viaje.precio_final ?? viaje.precio_ofrecido)}</Text>
        <Text style={styles.recorridoKm}>
          {distanciaTexto(viaje.distancia_m)} · {duracionTexto(viaje.duracion_s)}
        </Text>
      </View>
    </View>
  );
}

function ParaPasajero({
  viaje: v,
  ahora,
  km,
  ocupado,
  onSubir,
  onAceptar,
  onRechazar,
  onCalificar,
  onCompartir,
  onOtro,
  onListo,
}: {
  viaje: Viaje;
  ahora: number;
  km: number | null;
  ocupado: string | null;
  onSubir: (monto: number) => void;
  onAceptar: (o: OfertaViaje) => void;
  onRechazar: (o: OfertaViaje) => void;
  onCalificar: (n: number) => void;
  onCompartir: () => void;
  onOtro: () => void;
  onListo: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();

  const subirOferta = (pregunta: string) => (
    <View style={styles.esperando}>
      <Text style={styles.esperandoTxt}>{pregunta}</Text>
      <View style={styles.subirFila}>
        {aumentos(v.precio_ofrecido).map(m => (
          <PressableScale key={m} style={styles.subir} onPress={() => onSubir(m)} disabled={!!ocupado || v.precio_ofrecido + m > v.precio_maximo}>
            <Text style={styles.subirTxt}>+ {pesos(m)}</Text>
          </PressableScale>
        ))}
      </View>
    </View>
  );

  if (v.estado === 'agendado') {
    if (!v.conductor) return subirOferta('Si ofreces un poco más, es más fácil que alguien lo tome pronto:');
    return (
      <>
        <View style={styles.bloque}>
          <TarjetaConductor conductor={v.conductor} />
          <FotoVehiculo conductor={v.conductor} />
        </View>
        <BotonesContacto telefono={v.conductor.telefono} mensaje={`Hola ${primerNombre(v.conductor.nombre)}, es por el viaje que tomaste en Vitrina para ${cuandoTexto(v.programado_para!).toLowerCase()}`} />
        <AvisoPago precio={v.precio_final} />
      </>
    );
  }

  if (v.estado === 'buscando') {
    const restante = restanteTexto(v.expira_at, ahora);
    return (
      <>
        <View style={styles.ofreces}>
          <Text style={styles.ofrecesTxt}>
            Ofreces <Text style={styles.ofrecesMonto}>{pesos(v.precio_ofrecido)}</Text>
          </Text>
          {!!restante && <Text style={styles.reloj}>Quedan {restante}</Text>}
        </View>

        {v.ofertas.length === 0 ? (
          subirOferta('¿Nadie responde? Sube un poco tu oferta y más conductores se animan:')
        ) : (
          <>
            <Text style={styles.subtitulo}>
              {v.ofertas.length === 1 ? '1 conductor quiere llevarte' : `${v.ofertas.length} conductores quieren llevarte`}
            </Text>
            {v.ofertas.map((o, i) => (
              <FadeInView key={o.id} delay={i * 60} style={styles.oferta}>
                <TarjetaConductor
                  conductor={o.conductor}
                  derecha={
                    <View style={styles.ofertaPrecio}>
                      <Text style={styles.ofertaMonto}>{pesos(o.precio)}</Text>
                      <Text style={styles.ofertaMin}>{`llega en ${o.minutos} min`}</Text>
                    </View>
                  }
                />
                <View style={styles.ofertaFoto}>
                  <FotoVehiculo conductor={o.conductor} alto={120} conPlaca />
                </View>
                {o.precio > v.precio_ofrecido && (
                  <Text style={styles.ofertaMas}>Pide {pesos(o.precio - v.precio_ofrecido)} más de lo que ofreces</Text>
                )}
                <View style={styles.ofertaBotones}>
                  <PressableScale style={styles.ofertaNo} onPress={() => onRechazar(o)} disabled={!!ocupado} accessibilityLabel={`Rechazar a ${o.conductor.nombre}`}>
                    <Text style={styles.ofertaNoTxt}>No, gracias</Text>
                  </PressableScale>
                  <PressableScale style={styles.ofertaSi} onPress={() => onAceptar(o)} disabled={!!ocupado} accessibilityLabel={`Aceptar a ${o.conductor.nombre} por ${pesos(o.precio)}`}>
                    {ocupado === `aceptar-${o.id}` ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.ofertaSiTxt}>Aceptar</Text>}
                  </PressableScale>
                </View>
              </FadeInView>
            ))}
          </>
        )}
      </>
    );
  }

  if (v.estado === 'aceptado' || v.estado === 'en_sitio' || v.estado === 'en_curso') {
    const c2 = v.conductor!;
    return (
      <>
        <View style={styles.bloque}>
          <TarjetaConductor conductor={c2} />
          {v.estado !== 'en_curso' && <FotoVehiculo conductor={c2} />}
          {v.estado === 'aceptado' && km != null && (
            <Text style={styles.distancia}>{`Está a ${distanciaTexto(km)} de ${v.para ? primerNombre(v.para.nombre) : 'ti'}`}</Text>
          )}
          {v.estado !== 'en_curso' && (
            <View style={styles.revisa}>
              <Icon name="escudo" size={16} color={c.info} />
              <Text style={styles.revisaTxt}>{`Antes de subir, revisa que la placa sea ${c2.placa}.`}</Text>
            </View>
          )}
        </View>
        {!!v.para && v.estado !== 'en_curso' && (
          <PressableScale
            style={styles.primario}
            onPress={() => Linking.openURL(`https://wa.me/57${v.para!.telefono}?text=${encodeURIComponent(mensajeParaPersona(v))}`).catch(() => {})}
            accessibilityRole="button">
            <Text style={styles.primarioTxt}>Enviarle los datos a {primerNombre(v.para.nombre)}</Text>
          </PressableScale>
        )}
        <BotonesContacto
          telefono={c2.telefono}
          mensaje={v.para ? `Hola ${primerNombre(c2.nombre)}, pedí el viaje de ${primerNombre(v.para.nombre)} en Vitrina.` : `Hola ${primerNombre(c2.nombre)}, soy tu pasajero de Vitrina.`}
        />
        <PressableScale style={styles.secundario} onPress={onCompartir}>
          <Icon name="escudo" size={16} color={c.text} />
          <Text style={styles.secundarioTxt}>
            {v.para ? 'Compartir el viaje' : 'Compartir mi viaje'}
            {v.seguimiento ? ' en vivo' : ''}
          </Text>
        </PressableScale>
        <AvisoPago
          precio={v.precio_final}
          texto={v.para ? `${primerNombre(v.para.nombre)} le paga ${pesos(v.precio_final ?? v.precio_ofrecido)} al conductor al llegar, o le pagas tú por transferencia.` : undefined}
        />
      </>
    );
  }

  if (v.estado === 'terminado') {
    return (
      <>
        <View style={styles.cobro}>
          <Text style={styles.cobroEtiqueta}>Págale al conductor</Text>
          <Text style={styles.cobroMonto}>{pesos(v.precio_final ?? v.precio_ofrecido)}</Text>
          <Text style={styles.cobroAyuda}>En efectivo o por transferencia, como acordaron.</Text>
        </View>
        <Text style={styles.subtituloCentro}>
          {v.mis_estrellas ? '¡Gracias por calificar!' : `¿Cómo te fue con ${primerNombre(v.conductor?.nombre ?? 'el conductor')}?`}
        </Text>
        <ElegirEstrellas valor={v.mis_estrellas} onCambiar={onCalificar} disabled={!!ocupado} />
        {!!v.mis_estrellas && (
          <PressableScale style={styles.primario} onPress={onListo}>
            <Text style={styles.primarioTxt}>Listo</Text>
          </PressableScale>
        )}
      </>
    );
  }

  return (
    <PressableScale style={styles.primario} onPress={onOtro}>
      <Text style={styles.primarioTxt}>Pedirlo otra vez</Text>
    </PressableScale>
  );
}

function ParaConductor({
  viaje: v,
  ocupado,
  onSalir,
  onPaso,
  onCalificar,
  onVolver,
}: {
  viaje: Viaje;
  ocupado: string | null;
  onSalir: () => void;
  onPaso: (paso: 'llegue' | 'iniciar' | 'terminar') => void;
  onCalificar: (n: number) => void;
  onVolver: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const p = v.pasajero;
  const precio = v.precio_final ?? v.precio_ofrecido;

  if (v.estado === 'agendado' || v.estado === 'aceptado' || v.estado === 'en_sitio' || v.estado === 'en_curso') {
    const agendado = v.estado === 'agendado';
    const yaPuede = puedeSalir(v);
    const haciaDestino = v.estado === 'en_curso';
    const punto = haciaDestino ? v.destino : v.origen;
    const paso = v.estado === 'aceptado' ? 'llegue' : v.estado === 'en_sitio' ? 'iniciar' : 'terminar';
    const textoPaso = paso === 'llegue' ? 'Ya llegué' : paso === 'iniciar' ? 'Empezar viaje' : `Terminar viaje · cobra ${pesos(precio)}`;
    return (
      <>
        {!!p && (
          <View style={styles.bloque}>
            <View style={styles.pasajero}>
              <View style={styles.avatar}>
                <Icon name="usuario" size={22} color={c.onBrand} />
              </View>
              <View style={styles.lleno}>
                <Text style={styles.pasajeroNombre}>{p.nombre}</Text>
                <Estrellas estrellas={p.estrellas} viajes={p.viajes} />
              </View>
            </View>
            {!!p.pidio && (
              <View style={styles.nota}>
                <Icon name="usuarios" size={15} color={c.goldText} />
                <Text style={styles.notaTxt}>{`Lo pidió ${p.pidio.nombre}${p.pidio.telefono ? ` · ${p.pidio.telefono}` : ''}`}</Text>
              </View>
            )}
            {!!v.notas && (
              <View style={styles.nota}>
                <Icon name="sobre" size={15} color={c.goldText} />
                <Text style={styles.notaTxt}>{v.notas}</Text>
              </View>
            )}
          </View>
        )}
        <BotonesContacto telefono={p?.telefono} mensaje={`Hola ${primerNombre(p?.nombre ?? '')}, soy tu conductor de Vitrina.`} />
        {haciaDestino && !!v.parada && (
          <PressableScale style={styles.secundario} onPress={() => comoLlegar({ punto: v.parada!, nombre: v.parada!.texto || 'Parada', tipo: 'entrega' }, { modo: 'moto' })}>
            <Icon name="ubicacion" size={16} color={c.text} />
            <Text style={styles.secundarioTxt}>Cómo llegar a la parada</Text>
          </PressableScale>
        )}
        <PressableScale
          style={styles.secundario}
          onPress={() =>
            comoLlegar(
              { punto, nombre: (haciaDestino ? v.destino.texto : v.origen.texto) || (haciaDestino ? 'Destino' : 'Punto de recogida'), tipo: 'entrega' },
              { modo: 'moto' },
            )
          }>
          <Icon name="mapa" size={16} color={c.text} />
          <Text style={styles.secundarioTxt}>{haciaDestino ? 'Cómo llegar al destino' : 'Cómo llegar a la recogida'}</Text>
        </PressableScale>
        {agendado ? (
          <PressableScale style={[styles.primario, !yaPuede && styles.apagado]} onPress={onSalir} disabled={!yaPuede || !!ocupado}>
            {ocupado === 'salir' ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.primarioTxt}>{yaPuede ? 'Voy en camino' : 'Podrás salir una hora antes'}</Text>}
          </PressableScale>
        ) : <PressableScale style={styles.primario} onPress={() => onPaso(paso)} disabled={!!ocupado}>
          {ocupado === paso ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.primarioTxt}>{textoPaso}</Text>}
        </PressableScale>}
      </>
    );
  }

  if (v.estado === 'terminado') {
    return (
      <>
        <View style={styles.cobro}>
          <Text style={styles.cobroEtiqueta}>Cobra al pasajero</Text>
          <Text style={styles.cobroMonto}>{pesos(precio)}</Text>
          <Text style={styles.cobroAyuda}>Todo es tuyo: Vitrina no cobra comisión.</Text>
        </View>
        <Text style={styles.subtituloCentro}>{v.mis_estrellas ? '¡Gracias por calificar!' : `¿Cómo te fue con ${primerNombre(p?.nombre ?? 'el pasajero')}?`}</Text>
        <ElegirEstrellas valor={v.mis_estrellas} onCambiar={onCalificar} disabled={!!ocupado} />
        <PressableScale style={styles.primario} onPress={onVolver}>
          <Text style={styles.primarioTxt}>Ver más solicitudes</Text>
        </PressableScale>
      </>
    );
  }

  return (
    <PressableScale style={styles.primario} onPress={onVolver}>
      <Text style={styles.primarioTxt}>Ver solicitudes</Text>
    </PressableScale>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  lleno: { flex: 1 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12, backgroundColor: c.bg },
  errorTxt: { color: c.text, fontFamily: font.medium, fontSize: 15, textAlign: 'center' },
  reintentar: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20, backgroundColor: c.brand },
  reintentarTxt: { color: c.onBrand, fontFamily: font.semibold, fontSize: 14 },
  emergencia: {
    position: 'absolute',
    top: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 24,
    backgroundColor: c.danger,
    ...shadow.card,
  },
  emergenciaTxt: { color: c.surface, fontFamily: font.bold, fontSize: 16 },
  ayudaBoton: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: c.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  hoja: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: c.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: 16,
    paddingTop: 18,
    ...shadow.card,
  },
  apagado: { opacity: 0.5 },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 22 },
  texto: { color: c.text, fontFamily: font.regular, fontSize: 16, lineHeight: 22, marginTop: 3 },
  estadoIcono: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  radar: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  radarOnda: { position: 'absolute', width: 52, height: 52, borderRadius: 26, backgroundColor: c.accent },
  radarCentro: { width: 40, height: 40, borderRadius: 20, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' },
  recorrido: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 16,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: c.surface2,
  },
  recorridoLinea: { alignItems: 'center', paddingVertical: 4 },
  punto: { width: 10, height: 10, borderRadius: 5 },
  rayita: { width: 2, height: 16, backgroundColor: c.borderStrong, marginVertical: 2 },
  recorridoTxt: { color: c.text, fontFamily: font.medium, fontSize: 16 },
  recorridoParada: { marginTop: 7 },
  recorridoDestino: { color: c.textStrong, fontFamily: font.semibold, marginTop: 10 },
  recorridoDatos: { alignItems: 'flex-end' },
  recorridoPrecio: { color: c.textStrong, fontFamily: font.display, fontSize: 18 },
  recorridoKm: { color: c.muted, fontFamily: font.regular, fontSize: 12, marginTop: 2 },
  ofreces: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 },
  ofrecesTxt: { color: c.text, fontFamily: font.medium, fontSize: 15 },
  ofrecesMonto: { color: c.textStrong, fontFamily: font.bold },
  reloj: { color: c.muted, fontFamily: font.semibold, fontSize: 13 },
  esperando: { marginTop: 12, padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, borderStyle: 'dashed' },
  esperandoTxt: { color: c.text, fontFamily: font.medium, fontSize: 16, lineHeight: 22 },
  subirFila: { flexDirection: 'row', gap: 8, marginTop: 10 },
  subir: { flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: radius.md, backgroundColor: c.accentSoft },
  subirTxt: { color: c.goldText, fontFamily: font.bold, fontSize: 16 },
  subtitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 16, marginTop: 18, marginBottom: 4 },
  subtituloCentro: { color: c.textStrong, fontFamily: font.bold, fontSize: 16, marginTop: 18, textAlign: 'center' },
  oferta: { marginTop: 10, padding: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, ...shadow.low },
  ofertaFoto: { marginTop: 10 },
  ofertaPrecio: { alignItems: 'flex-end' },
  ofertaMonto: { color: c.textStrong, fontFamily: font.display, fontSize: 19 },
  ofertaMin: { color: c.success, fontFamily: font.semibold, fontSize: 14, marginTop: 2 },
  ofertaMas: { color: c.warning, fontFamily: font.medium, fontSize: 15, marginTop: 8 },
  ofertaBotones: { flexDirection: 'row', gap: 10, marginTop: 12 },
  ofertaNo: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: c.borderStrong,
  },
  ofertaNoTxt: { color: c.text, fontFamily: font.semibold, fontSize: 16 },
  ofertaSi: { flex: 2, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: radius.md, backgroundColor: c.brand },
  ofertaSiTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 17 },
  bloque: { marginTop: 14, padding: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, gap: 10 },
  distancia: { color: c.success, fontFamily: font.semibold, fontSize: 14 },
  revisa: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: radius.sm, backgroundColor: c.infoSoft },
  revisaTxt: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 16 },
  secundario: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 10,
    paddingVertical: 13,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: c.borderStrong,
  },
  secundarioTxt: { color: c.text, fontFamily: font.semibold, fontSize: 15 },
  primario: {
    marginTop: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: radius.md,
    backgroundColor: c.brand,
  },
  primarioTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
  cancelar: { marginTop: 8, paddingVertical: 12, alignItems: 'center' },
  cancelarTxt: { color: c.danger, fontFamily: font.semibold, fontSize: 16 },
  cobro: { marginTop: 14, alignItems: 'center', padding: 18, borderRadius: radius.lg, backgroundColor: c.successSoft },
  cobroEtiqueta: { color: c.text, fontFamily: font.semibold, fontSize: 14 },
  cobroMonto: { color: c.textStrong, fontFamily: font.displayExtra, fontSize: 36, marginVertical: 2 },
  cobroAyuda: { color: c.muted, fontFamily: font.regular, fontSize: 13, textAlign: 'center' },
  pasajero: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center' },
  pasajeroNombre: { color: c.textStrong, fontFamily: font.bold, fontSize: 16 },
  nota: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 10, borderRadius: radius.sm, backgroundColor: c.accentSoft },
  notaTxt: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 14 },
}));
