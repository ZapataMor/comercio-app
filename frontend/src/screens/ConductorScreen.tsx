/**
 * Modo conductor de Transporte.
 *
 * Sin vehículo registrado: cómo funciona (en tres pasos) y el formulario
 * corto para registrarse (sus fotos, tipo de vehículo, marca, color, placa y
 * sus documentos: licencia, SOAT y técnico-mecánica con la fecha en que vencen).
 * El administrador lo revisa: mientras tanto ve en qué va y, si le pidieron
 * corregir algo, qué es.
 *
 * Aprobado, es la pantalla con la que arranca (ver rutaInicio), en dos pestañas:
 *  - Solicitudes: el interruptor «En línea», el mapa (MapaSolicitudes) y la
 *    lista de quienes piden viaje cerca; si ya lleva a alguien, ese viaje. Debajo,
 *    los que piden para más tarde (AgendadosConductor).
 *  - Programados: los suyos con fecha y cupos (ViajesConductor). Moto y
 *    motocarro no publican: para ellos no hay pestañas.
 *
 * En cada solicitud ve a dónde va el pasajero, a cuánto está
 * y cuánto ofrece; la acepta por ese precio o le propone uno mayor, y dice en
 * cuántos minutos llega. Si el pasajero lo elige, pasa al viaje. Cuando un
 * documento está por vencer (o venció) se lo decimos arriba, con el botón para
 * subir el nuevo.
 */
import ImagenConCarga from '../components/ImagenConCarga';
import CargaMascota from '../components/mascota/CargaMascota';
import { errorCodes, isErrorWithCode, pick, types } from '@react-native-documents/picker';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, RefreshControl, ScrollView, Switch, Text, TextInput, useWindowDimensions, View } from 'react-native';
import {
  ClaveDocumento,
  conductorEnLinea,
  DocumentoConductor,
  dejarDeSerConductor,
  EstadoConductor,
  getConductor,
  getSolicitudesViaje,
  guardarConductor,
  imagenUrl,
  MiConductor,
  ofertarViaje,
  retirarOfertaViaje,
  Vehiculo,
  Viaje,
} from '../api';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import AgendadosConductor from '../components/AgendadosConductor';
import AvisoUbicacion from '../components/AvisoUbicacion';
import { useConfirmar } from '../components/Confirmacion';
import Icon, { IconName } from '../components/Icon';
import { Estrellas } from '../components/PiezasViaje';
import MapaSolicitudes from '../components/MapaSolicitudes';
import SelectorSegmentos from '../components/SelectorSegmentos';
import { IrAExplorar } from '../components/SaludoInicio';
import { AvisoProximoViaje, UltimosViajes, useViajesPublicados, ViajeEnCurso, ViajesProgramados } from '../components/ViajesConductor';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { useEstadoPantalla } from '../recordarPantallas';
import { rutaInicio } from '../RootNavigation';
import { font, makeStyles, radius, useTheme } from '../theme';
import { avisoDocumentos, fechaCorta, isoDesdeTexto, mascaraFecha } from '../documentos';
import { useToast } from '../Toast';
import { useCompartirUbicacion } from '../ubicacion';
import { useLectura } from '../useLectura';
import { publicaSalidas } from './PublicarSalidaScreen';
import { usePolling } from '../usePolling';
import { contraofertas, distanciaTexto, duracionTexto, paradaTexto, pesos, primerNombre, vehiculo, VEHICULOS } from '../viajes';

type Props = NativeStackScreenProps<RootStackParamList, 'Conductor'>;

const MINUTOS = [3, 5, 10, 15];

const EJEMPLOS: Record<Vehiculo, { marca: string; placa: string }> = {
  moto: { marca: 'AKT NKD 125', placa: 'ABC12D' },
  motocarro: { marca: 'Bajaj Torito', placa: '123ABC' },
  taxi: { marca: 'Hyundai Atos', placa: 'ABC123' },
  carro: { marca: 'Chevrolet Spark', placa: 'ABC123' },
  carga: { marca: 'Chevrolet NHR', placa: 'ABC123' },
};

/** En cuántos minutos llega, según a cuántos km está (≈ 3 min por km en la ciudad). */
function minutosSugeridos(km: number | null): number {
  if (km == null) return 5;
  const estimado = Math.max(2, Math.round(km * 3));
  return MINUTOS.find(m => m >= estimado) ?? MINUTOS[MINUTOS.length - 1];
}

export default function ConductorScreen({ navigation, route }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const confirmar = useConfirmar();
  const { auth, actualizarUsuario } = useAuth();
  const token = auth!.token;

  const [estado, setEstado] = useState<EstadoConductor | null>(null);
  const [solicitudes, setSolicitudes] = useState<Viaje[]>([]);
  const [sinUbicacion, setSinUbicacion] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refrescando, setRefrescando] = useState(false);
  const [cambiando, setCambiando] = useState(false);
  const [editando, setEditando] = useState(false);
  const [pestana, setPestana] = useEstadoPantalla<'solicitudes' | 'programados'>('pestana', 'solicitudes');
  const [elegidaId, setElegidaId] = useState<number | null>(null);
  const scroll = useRef<ScrollView>(null);
  const listaY = useRef(0);
  const tarjetasY = useRef(new Map<number, number>());
  const altoMapa = Math.round(Math.min(260, Math.max(180, useWindowDimensions().height * 0.28)));
  const publica = estado?.conductor?.revision === 'aprobado' && publicaSalidas(estado.conductor.vehiculo);
  const publicados = useViajesPublicados(publica);
  // Tocó el aviso de una solicitud nueva: se ve aunque estuviera en «Programados».
  const aviso = route.params?.aviso;
  useEffect(() => {
    if (aviso) setPestana('solicitudes');
  }, [aviso, setPestana]);
  const yaAbrioViaje = useRef<number | null>(null);

  const cargar = useCallback(
    (refresco = false) => {
      if (refresco) setRefrescando(true);
      getSolicitudesViaje(token)
        .then(r => {
          setEstado({ conductor: r.conductor, viaje_actual: r.viaje_actual, compartir_ubicacion: r.compartir_ubicacion });
          setSolicitudes(r.solicitudes ?? []);
          setSinUbicacion(!!r.sin_ubicacion);
          setError(null);
        })
        .catch(e => {
          // Sin vehículo el servidor responde 403: es la pantalla de registro.
          if (e?.status === 403) {
            getConductor(token)
              .then(setEstado)
              .catch(err => setError(messageFromError(err)));
            setSolicitudes([]);
            return;
          }
          setError(messageFromError(e, 'No se pudieron cargar las solicitudes.'));
        })
        .finally(() => setRefrescando(false));
    },
    [token],
  );

  useLectura(() => cargar(), [cargar]);
  usePolling(() => cargar(), estado?.conductor?.en_linea ? 8000 : 60000, ['viajes', 'perfil']);

  // Recién conectado el servidor aún no sabe dónde está: se pregunta seguido
  // hasta que llegue, sin esperar el refresco de respaldo (hasta un minuto).
  const buscandome = sinUbicacion && !!estado?.conductor?.en_linea;
  useEffect(() => {
    if (!buscandome) return;
    const timer = setInterval(() => AppState.currentState !== 'background' && cargar(), 2000);
    return () => clearInterval(timer);
  }, [buscandome, cargar]);

  useCompartirUbicacion(token, auth!.user.id, estado ? estado.compartir_ubicacion : null, motivo =>
    toast.error(
      motivo === 'permiso' ? 'Activa tu ubicación' : 'Enciende el GPS',
      'Así te llegan las solicitudes cercanas y el pasajero te ve llegar.',
    ),
  );

  // Si lo eligieron (o ya llevaba un viaje), pasa directo al viaje.
  const actual = estado?.viaje_actual?.id ?? null;
  useEffect(() => {
    if (actual && yaAbrioViaje.current !== actual) {
      yaAbrioViaje.current = actual;
      navigation.navigate('Viaje', { id: actual });
    }
  }, [actual, navigation]);

  // Lo aprobaron (o le quitaron el permiso): cambia la pantalla con la que arranca.
  const aprobadoAhora = estado?.conductor ? estado.conductor.revision === 'aprobado' : null;
  const user = auth!.user;
  useEffect(() => {
    if (aprobadoAhora !== null && user.conductor_aprobado !== aprobadoAhora) actualizarUsuario({ ...user, conductor: true, conductor_aprobado: aprobadoAhora });
  }, [aprobadoAhora, user, actualizarUsuario]);

  async function cambiarLinea(enLinea: boolean) {
    if (cambiando) return;
    setCambiando(true);
    try {
      const r = await conductorEnLinea(token, enLinea);
      setEstado(r);
      if (!enLinea) setSolicitudes([]);
      toast.exito(enLinea ? 'Estás en línea' : 'Saliste de línea', r.message);
      if (enLinea) cargar();
    } catch (e) {
      toast.error('No se pudo cambiar', messageFromError(e));
    } finally {
      setCambiando(false);
    }
  }

  function dejar() {
    confirmar({
      icono: 'alerta',
      titulo: '¿Dejar de ser conductor?',
      texto: 'Ya no recibirás solicitudes de viaje. Puedes volver a registrarte cuando quieras.',
      textoBoton: 'Dejar de ser conductor',
      peligro: true,
      accion: async () => {
        try {
          const r = await dejarDeSerConductor(token);
          setEstado(r);
          const user = { ...auth!.user, conductor: false, conductor_aprobado: false };
          actualizarUsuario(user);
          // Si arrancó aquí no hay a dónde volver: pasa a su inicio de cliente.
          if (!navigation.canGoBack()) navigation.replace(rutaInicio(user));
          toast.exito('Listo', r.message);
        } catch (e) {
          toast.error('No se pudo', messageFromError(e));
        }
      },
    });
  }

  if (!estado) {
    return (
      <View style={styles.centro}>
        {error ? (
          <>
            <Text style={styles.errorTxt}>{error}</Text>
            <PressableScale style={styles.reintentar} onPress={() => cargar()}>
              <Text style={styles.reintentarTxt}>Reintentar</Text>
            </PressableScale>
          </>
        ) : (
          <CargaMascota accion="ruta" texto="Preparando tu panel de viajes" />
        )}
      </View>
    );
  }

  const yo = estado.conductor;
  if (!yo || editando) {
    return (
      <Registro
        inicial={yo}
        onListo={r => {
          setEstado(r);
          setEditando(false);
          actualizarUsuario({ ...auth!.user, conductor: true });
          toast.exito('Datos guardados', r.message);
          cargar();
        }}
        onCancelar={yo ? () => setEditando(false) : undefined}
        onMisDatos={() => navigation.navigate('MiInformacion')}
      />
    );
  }

  const v = vehiculo(yo.vehiculo);
  const aprobado = yo.revision === 'aprobado';
  // Con un pasajero encima no le llegan solicitudes: su viaje ocupa ese lugar.
  const conMapa = aprobado && !estado.viaje_actual;
  // Si solo hay una, sale abierta: no hay nada que comparar.
  const elegida = solicitudes.find(s => s.id === elegidaId) ?? (solicitudes.length === 1 ? solicitudes[0] : null);
  const elegirEnMapa = (id: number) => {
    setElegidaId(id);
    // Al abrirse una tarjeta se cierra la otra: se espera a que se acomoden.
    setTimeout(() => scroll.current?.scrollTo({ y: listaY.current + (tarjetasY.current.get(id) ?? 0), animated: true }), 120);
  };
  const avisoDocs = aprobado ? avisoDocumentos(yo.documentos) : null;

  const solicitudesVista = (
    <ScrollView
      ref={scroll}
      style={styles.lleno}
      contentContainerStyle={styles.contenido}
      refreshControl={<RefreshControl refreshing={refrescando} onRefresh={() => cargar(true)} colors={[c.accent]} tintColor={c.accent} />}>
      {/* Antes de aprobarlo, en qué va. */}
      {!aprobado && <EnRevision yo={yo} onCorregir={() => setEditando(true)} />}

      {/* Sin su ubicación no le llegan solicitudes: por qué y cómo arreglarlo. */}
      <AvisoUbicacion conductor />

      {/* Un documento vencido (no puede trabajar) o que vence pronto. */}
      {!!avisoDocs && (
        <View style={[styles.avisoDocs, { backgroundColor: avisoDocs.urgente ? c.dangerSoft : c.warningSoft }]} accessibilityRole="alert">
          <Icon name="alerta" size={22} color={avisoDocs.urgente ? c.danger : c.warning} />
          <View style={styles.lleno}>
            <Text style={styles.avisoDocsTitulo}>{avisoDocs.titulo}</Text>
            <Text style={styles.avisoDocsTexto}>{avisoDocs.texto}</Text>
            <PressableScale onPress={() => setEditando(true)} hitSlop={8} style={styles.avisoDocsBoton}>
              <Text style={styles.enlace}>Subir el documento nuevo</Text>
            </PressableScale>
          </View>
        </View>
      )}
      {aprobado && !avisoDocs && yo.documentos_por_revisar && (
        <Text style={styles.docsRevision}>Recibimos tus documentos nuevos: puedes seguir trabajando mientras los revisamos.</Text>
      )}

      {aprobado && <AvisoProximoViaje salidas={publicados?.salidas ?? null} />}

      {!!estado.viaje_actual && <ViajeEnCurso viaje={estado.viaje_actual} />}

      {conMapa && yo.en_linea && (
        <View onLayout={e => (listaY.current = e.nativeEvent.layout.y)}>
          <Text style={styles.seccion}>{solicitudes.length > 1 ? `${solicitudes.length} solicitudes cerca de ti` : 'Solicitudes cerca de ti'}</Text>
          {solicitudes.length === 0 ? (
            <View style={styles.vacio}>
              <Text style={styles.vacioTitulo}>{sinUbicacion ? 'Buscando dónde estás…' : 'Aún no hay solicitudes'}</Text>
              <Text style={styles.vacioTexto}>
                {sinUbicacion
                  ? 'Un momento: apenas sepamos dónde estás te mostramos los viajes que te quedan cerca.'
                  : 'Deja la app abierta o en segundo plano: te avisamos apenas alguien pida un viaje cerca.'}
              </Text>
            </View>
          ) : (
            solicitudes.map((s, i) => (
              <View key={s.id} onLayout={e => tarjetasY.current.set(s.id, e.nativeEvent.layout.y)}>
                <Solicitud
                  viaje={s}
                  indice={i}
                  abierta={elegida?.id === s.id}
                  onAbrir={() => setElegidaId(elegidaId === s.id ? null : s.id)}
                  onCambio={() => cargar()}
                  onAsignado={id => navigation.navigate('Viaje', { id })}
                />
              </View>
            ))
          )}
        </View>
      )}

      {aprobado && <AgendadosConductor />}

      {conMapa && !yo.en_linea && <Text style={styles.sinComision}>Tú decides cuándo y cuánto cobras. Lo que ganas es todo tuyo: Vitrina no cobra comisión.</Text>}

      {!!error && <Text style={styles.errorTxt}>{error}</Text>}

      <UltimosViajes />

      {/* Mi vehículo. */}
      <View style={styles.tarjeta}>
        <View style={styles.vehiculoFila}>
          {yo.foto_vehiculo ? (
            <ImagenConCarga source={{ uri: imagenUrl(yo.foto_vehiculo) }} style={styles.vehiculoFoto} resizeMethod="resize" accessibilityLabel="Foto de mi vehículo" />
          ) : (
            <View style={styles.vehiculoIcono}>
              <Icon name={v.icono} size={24} color={c.goldText} />
            </View>
          )}
          <View style={styles.lleno}>
            <Text style={styles.vehiculoTitulo}>
              {yo.marca} · {yo.color}
            </Text>
            <Text style={styles.vehiculoPlaca}>{yo.placa}</Text>
            <Estrellas estrellas={yo.estrellas} viajes={yo.viajes} />
          </View>
          <PressableScale onPress={() => setEditando(true)} hitSlop={8}>
            <Text style={styles.enlace}>Editar</Text>
          </PressableScale>
        </View>
      </View>

      {/* Al final, su lado de cliente: lo primero es el trabajo. */}
      <View style={styles.cliente}>
        <IrAExplorar comoCliente />
      </View>

      <PressableScale style={styles.dejar} onPress={dejar}>
        <Text style={styles.dejarTxt}>Dejar de ser conductor</Text>
      </PressableScale>
    </ScrollView>
  );

  return (
    <View style={styles.container}>
      {publica && (
        <View style={styles.fijo}>
          <SelectorSegmentos
            valor={pestana}
            opciones={[
              { valor: 'solicitudes', texto: solicitudes.length ? `Solicitudes (${solicitudes.length})` : 'Solicitudes', icono: 'ubicacion', ayuda: 'viajes que piden ahora cerca de ti' },
              { valor: 'programados', texto: 'Programados', icono: 'calendario', ayuda: 'tus viajes con fecha y cupos' },
            ]}
            onCambiar={setPestana}
          />
        </View>
      )}
      {publica && pestana === 'programados' ? (
        <ScrollView style={styles.lleno} contentContainerStyle={styles.contenidoProgramados}>
          <ViajesProgramados publicados={publicados} />
        </ScrollView>
      ) : (
        <>
          {/* Siempre a la vista: el interruptor que decide si llegan solicitudes, lo de hoy y el mapa. */}
          {aprobado && (
            <View style={styles.fijo}>
              <View style={[styles.linea, { borderColor: yo.en_linea ? c.success : c.border }]}>
                <View style={[styles.lineaPunto, { backgroundColor: yo.en_linea ? c.success : c.mutedSoft }]} />
                {/* Lo de hoy lleva a sus ganancias. */}
                <PressableScale style={styles.lleno} onPress={() => navigation.navigate('Ganancias')} accessibilityRole="button" accessibilityHint="Ver tus ganancias por semana y mes">
                  <Text style={styles.lineaTitulo}>{yo.en_linea ? 'Estás en línea' : 'Estás fuera de línea'}</Text>
                  <Text style={styles.lineaTexto}>{`Hoy ${pesos(yo.hoy.ganado)} · ${yo.hoy.viajes} ${yo.hoy.viajes === 1 ? 'viaje' : 'viajes'}`}</Text>
                  <Text style={styles.enlace}>Ver mis ganancias</Text>
                </PressableScale>
                {cambiando ? (
                  <ActivityIndicator color={c.accent} />
                ) : (
                  <Switch
                    value={yo.en_linea}
                    onValueChange={cambiarLinea}
                    trackColor={{ false: c.switchOff, true: c.success }}
                    thumbColor={c.switchThumb}
                    accessibilityLabel="En línea"
                  />
                )}
              </View>
              {conMapa && (
                <MapaSolicitudes
                  style={styles.mapa}
                  alto={altoMapa}
                  solicitudes={yo.en_linea ? solicitudes : []}
                  elegida={elegida}
                  onElegir={elegirEnMapa}
                  icono={v.icono}
                  enLinea={yo.en_linea}
                  cambiando={cambiando}
                  onConectar={() => cambiarLinea(true)}
                />
              )}
            </View>
          )}
          {solicitudesVista}
        </>
      )}
    </View>
  );
}

/**
 * Una solicitud. Cerrada, lo que sirve para comparar: a cuánto está, a dónde
 * va y cuánto ofrece. Abierta, además acepta o propone otro precio.
 */
function Solicitud({ viaje: s, indice, abierta, onAbrir, onCambio, onAsignado }: { viaje: Viaje; indice: number; abierta: boolean; onAbrir: () => void; onCambio: () => void; onAsignado: (id: number) => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const { auth } = useAuth();
  const token = auth!.token;
  const [minutos, setMinutos] = useState(() => s.mi_oferta?.minutos ?? minutosSugeridos(s.km_hasta_recogida));
  const [enviando, setEnviando] = useState<number | 'retirar' | null>(null);
  const pendiente = s.mi_oferta?.estado === 'pendiente';

  async function ofrecer(precio: number) {
    if (enviando) return;
    setEnviando(precio);
    try {
      const viaje = await ofertarViaje(token, s.id, precio, minutos);
      if (viaje.estado === 'aceptado') {
        toast.exito('¡El viaje es tuyo!', `Ve por ${viaje.pasajero ? primerNombre(viaje.pasajero.nombre) : 'el pasajero'}.`);
        onCambio();
        onAsignado(s.id);
        return;
      }
      toast.exito(
        precio === s.precio_ofrecido ? 'Aceptaste su precio' : `Ofreciste ${pesos(precio)}`,
        'Si el pasajero te elige, te avisamos y pasas al viaje.',
      );
      onCambio();
    } catch (e) {
      toast.error('No se pudo enviar', messageFromError(e));
      onCambio();
    } finally {
      setEnviando(null);
    }
  }

  async function retirar() {
    setEnviando('retirar');
    try {
      await retirarOfertaViaje(token, s.id);
      onCambio();
    } catch (e) {
      toast.error('No se pudo retirar', messageFromError(e));
    } finally {
      setEnviando(null);
    }
  }

  return (
    <FadeInView delay={indice * 50} style={styles.solicitud}>
      <PressableScale style={styles.solicitudCabeza} scaleTo={0.98} onPress={onAbrir} accessibilityRole="button" accessibilityState={{ expanded: abierta }}>
        <View style={styles.lleno}>
          <Text style={styles.solicitudPasajero}>{s.pasajero ? primerNombre(s.pasajero.nombre) : 'Pasajero'}</Text>
          {!!s.pasajero?.pidio && <Text style={styles.solicitudPidio}>Lo pide {s.pasajero.pidio.nombre}</Text>}
          {!!s.pasajero && <Estrellas estrellas={s.pasajero.estrellas} viajes={s.pasajero.viajes} claro />}
        </View>
        <View style={styles.solicitudPrecio}>
          <Text style={styles.solicitudMonto}>{pesos(s.precio_ofrecido)}</Text>
          <Text style={styles.solicitudOfrece}>ofrece</Text>
        </View>
      </PressableScale>

      {!abierta && (
        <Text style={styles.resumen}>
          {pendiente ? `Ofreciste ${pesos(s.mi_oferta!.precio)} · esperando respuesta` : `${s.km_hasta_recogida != null ? `A ${distanciaTexto(s.km_hasta_recogida * 1000)} de ti · ` : ''}va a ${s.destino.texto ?? 'su destino'}${s.parada ? ', con una parada' : ''}`}
        </Text>
      )}

      {abierta && <View style={styles.trayecto}>
        <Dato icono="usuario" texto={s.origen.texto || 'Punto de recogida en el mapa'} detalle={s.km_hasta_recogida != null ? `a ${distanciaTexto(s.km_hasta_recogida * 1000)} de ti` : undefined} />
        {!!s.parada && <Dato icono="ubicacion" texto={paradaTexto(s.parada)} />}
        <Dato icono="bandera" texto={s.destino.texto ?? 'Destino'} detalle={`${distanciaTexto(s.distancia_m)} · ${duracionTexto(s.duracion_s)} de viaje`} />
        {!!s.notas && <Dato icono="sobre" texto={s.notas} />}
      </View>}

      {!abierta ? null : pendiente ? (
        <View style={styles.esperando}>
          <ActivityIndicator size="small" color={c.goldText} />
          <Text style={styles.esperandoTxt}>
            Ofreciste {pesos(s.mi_oferta!.precio)} · llegas en {s.mi_oferta!.minutos} min. Esperando que el pasajero elija…
          </Text>
          <PressableScale onPress={retirar} disabled={!!enviando} hitSlop={8}>
            <Text style={styles.enlace}>Retirar</Text>
          </PressableScale>
        </View>
      ) : (
        <>
          <Text style={styles.etiqueta}>¿En cuánto llegas?</Text>
          <View style={styles.chips}>
            {MINUTOS.map(m => {
              const activo = m === minutos;
              return (
                <PressableScale
                  key={m}
                  style={[styles.chip, { backgroundColor: activo ? c.brand : c.surface, borderColor: activo ? c.brand : c.borderStrong }]}
                  onPress={() => setMinutos(m)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: activo }}>
                  <Text style={[styles.chipTxt, { color: activo ? c.onBrand : c.text }]}>{m} min</Text>
                </PressableScale>
              );
            })}
          </View>
          <PressableScale style={styles.aceptar} onPress={() => ofrecer(s.precio_ofrecido)} disabled={!!enviando}>
            {enviando === s.precio_ofrecido ? (
              <ActivityIndicator color={c.onBrand} />
            ) : (
              <Text style={styles.aceptarTxt}>Llevarlo por {pesos(s.precio_ofrecido)}</Text>
            )}
          </PressableScale>
          <Text style={styles.etiqueta}>O propón otro precio:</Text>
          <View style={styles.chips}>
            {contraofertas(s.precio_ofrecido).map(p => (
              <PressableScale key={p} style={styles.contra} onPress={() => ofrecer(p)} disabled={!!enviando}>
                {enviando === p ? <ActivityIndicator size="small" color={c.goldText} /> : <Text style={styles.contraTxt}>{pesos(p)}</Text>}
              </PressableScale>
            ))}
          </View>
        </>
      )}
    </FadeInView>
  );
}

function Dato({ icono, texto, detalle }: { icono: IconName; texto: string; detalle?: string }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.dato}>
      <Icon name={icono} size={16} color={c.goldText} />
      <View style={styles.lleno}>
        <Text style={styles.datoTxt} numberOfLines={2}>
          {texto}
        </Text>
        {!!detalle && <Text style={styles.datoDetalle}>{detalle}</Text>}
      </View>
    </View>
  );
}

/** Aún no lo aprueban: lo estamos revisando, o qué le falta. */
function EnRevision({ yo, onCorregir }: { yo: MiConductor; onCorregir: () => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  const espera = yo.revision === 'pendiente';
  return (
    <View style={[styles.revision, { borderColor: espera ? c.accent : c.danger }]}>
      <Icon name={espera ? 'reloj' : 'alerta'} size={34} color={espera ? c.goldText : c.danger} />
      <Text style={styles.revisionTitulo}>{espera ? 'Estamos revisando tus datos' : yo.revision === 'incompleto' ? 'Faltan fotos o documentos' : 'Corrige esto'}</Text>
      <Text style={styles.revisionTexto}>
        {espera
          ? 'Te avisamos aquí mismo cuando puedas empezar a llevar pasajeros.'
          : yo.revision === 'incompleto'
            ? 'Sube tu foto, la de tu vehículo y las de tu licencia, el SOAT y la técnico-mecánica, con la fecha en que vencen.'
            : yo.motivo}
      </Text>
      {!espera && (
        <PressableScale style={[styles.aceptar, styles.ancho]} onPress={onCorregir}>
          <Text style={styles.aceptarTxt}>{yo.revision === 'incompleto' ? 'Completar mis datos' : 'Corregir'}</Text>
        </PressableScale>
      )}
    </View>
  );
}

/** Un recuadro grande para poner una foto: se toca y se elige del celular. */
function CampoFoto({ titulo, ayuda, uri, icono, onElegir }: { titulo: string; ayuda: string; uri?: string; icono: IconName; onElegir: (uri: string) => void }) {
  const { c } = useTheme();
  const styles = useStyles();

  async function elegir() {
    try {
      const [archivo] = await pick({ type: [types.images] });
      if (archivo?.uri) onElegir(archivo.uri);
    } catch (e) {
      if (isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED) return;
    }
  }

  return (
    <PressableScale style={styles.foto} scaleTo={0.98} onPress={elegir} accessibilityRole="button" accessibilityLabel={`${titulo}: ${uri ? 'cambiar foto' : 'poner foto'}`}>
      {uri ? (
        <ImagenConCarga source={{ uri }} style={styles.fotoImagen} resizeMethod="resize" />
      ) : (
        <View style={[styles.fotoImagen, styles.fotoVacia]}>
          <Icon name={icono} size={36} color={c.goldText} />
        </View>
      )}
      <View style={styles.lleno}>
        <Text style={styles.fotoTitulo}>{titulo}</Text>
        <Text style={styles.fotoAyuda}>{ayuda}</Text>
        <View style={styles.fotoBoton}>
          <Icon name="camara" size={16} color={c.goldText} />
          <Text style={styles.enlace}>{uri ? 'Cambiar foto' : 'Poner foto'}</Text>
        </View>
      </View>
    </PressableScale>
  );
}

const AYUDA_DOCUMENTO: Record<ClaveDocumento, string> = {
  licencia: 'Por el lado donde se ve la fecha de vencimiento.',
  soat: 'El de este vehículo: que se vean la placa y la fecha.',
  tecnomecanica: 'El certificado de la revisión vigente.',
};

const NOMBRE_DOCUMENTO: Record<ClaveDocumento, string> = { licencia: 'licencia', soat: 'SOAT', tecnomecanica: 'técnico-mecánica' };

/** Un documento: su foto y hasta cuándo vale (DD/MM/AAAA). */
function CampoDocumento({
  clave,
  actual,
  uri,
  fecha,
  onFoto,
  onFecha,
}: {
  clave: ClaveDocumento;
  actual?: DocumentoConductor;
  uri?: string;
  fecha: string;
  onFoto: (uri: string) => void;
  onFecha: (texto: string) => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const nombre = actual?.nombre ?? { licencia: 'Licencia de conducción', soat: 'SOAT', tecnomecanica: 'Revisión técnico-mecánica' }[clave];
  const vencido = actual?.estado === 'vencido' && !uri;
  return (
    <View>
      <CampoFoto titulo={nombre} ayuda={AYUDA_DOCUMENTO[clave]} icono="tarjeta" uri={uri ?? imagenUrl(actual?.foto)} onElegir={onFoto} />
      <View style={styles.vence}>
        <Icon name="calendario" size={18} color={c.goldText} />
        <Text style={styles.venceEtiqueta}>Vale hasta</Text>
        <TextInput
          style={[styles.campo, styles.venceCampo]}
          value={fecha}
          onChangeText={t => onFecha(mascaraFecha(t))}
          placeholder="DD/MM/AAAA"
          placeholderTextColor={c.mutedSoft}
          keyboardType="number-pad"
          maxLength={10}
          accessibilityLabel={`${nombre}: vale hasta (día, mes y año)`}
        />
      </View>
      {vencido && <Text style={styles.venceError}>Venció el {fechaCorta(actual?.vence)}: sube el nuevo con su fecha.</Text>}
    </View>
  );
}

/** Registrarse como conductor (o editar sus datos). */
function Registro({
  inicial,
  onListo,
  onCancelar,
  onMisDatos,
}: {
  inicial: EstadoConductor['conductor'];
  onListo: (r: EstadoConductor & { message?: string }) => void;
  onCancelar?: () => void;
  onMisDatos: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const { auth } = useAuth();
  const token = auth!.token;
  const [tipo, setTipo] = useState<Vehiculo>(inicial?.vehiculo ?? 'moto');
  const [marca, setMarca] = useState(inicial?.marca ?? '');
  const [color, setColor] = useState(inicial?.color ?? '');
  const [placa, setPlaca] = useState(inicial?.placa ?? '');
  const [fotoPersona, setFotoPersona] = useState<string | null>(null);
  const [fotoVehiculo, setFotoVehiculo] = useState<string | null>(null);
  const docInicial = (k: ClaveDocumento) => inicial?.documentos?.find(d => d.clave === k);
  const [fotosDoc, setFotosDoc] = useState<Partial<Record<ClaveDocumento, string>>>({});
  const [fechas, setFechas] = useState<Record<ClaveDocumento, string>>(() => ({
    licencia: fechaCorta(docInicial('licencia')?.vence),
    soat: fechaCorta(docInicial('soat')?.vence),
    tecnomecanica: fechaCorta(docInicial('tecnomecanica')?.vence),
  }));
  const [tecnoNueva, setTecnoNueva] = useState(!!inicial?.tecnomecanica_nueva);
  const [guardando, setGuardando] = useState(false);
  const user = auth!.user;
  const misDatosCompletos = !!user.apellidos?.trim() && !!user.telefono?.trim();

  async function guardar() {
    if (guardando) return;
    if (!misDatosCompletos) {
      toast.error('Faltan tus datos', 'Toca «Completar» y escribe tus apellidos y tu celular.');
      return;
    }
    if (!(fotoPersona || inicial?.foto_persona) || !(fotoVehiculo || inicial?.foto_vehiculo)) {
      toast.error('Faltan las fotos', 'Pon una foto tuya y una de tu vehículo.');
      return;
    }
    if (marca.trim().length < 2 || color.trim().length < 3 || placa.replace(/[\s-]/g, '').length < 6) {
      toast.error('Faltan datos', 'Escribe la marca, el color y la placa completa.');
      return;
    }
    const vence: Partial<Record<ClaveDocumento, string>> = {};
    for (const k of ['licencia', 'soat', 'tecnomecanica'] as ClaveDocumento[]) {
      if (k === 'tecnomecanica' && tecnoNueva) continue;
      const nombre = NOMBRE_DOCUMENTO[k];
      if (!fotosDoc[k] && !docInicial(k)?.foto) {
        toast.error('Faltan documentos', `Pon la foto de tu ${nombre}.`);
        return;
      }
      const iso = isoDesdeTexto(fechas[k]);
      if (!iso) {
        toast.error('Revisa la fecha', `Escribe hasta cuándo vale tu ${nombre}, así: 24/01/2027.`);
        return;
      }
      // Una fecha nueva va con la foto nueva: con ella la revisamos.
      if (inicial?.revision === 'aprobado' && docInicial(k)?.vence && iso !== docInicial(k)?.vence && !fotosDoc[k]) {
        toast.error('Falta la foto nueva', `Cambiaste la fecha: pon también la foto de tu ${nombre} nuevo.`);
        return;
      }
      vence[k] = iso;
    }
    setGuardando(true);
    try {
      onListo(
        await guardarConductor(
          token,
          {
            vehiculo: tipo,
            marca,
            color,
            placa,
            licencia_vence: vence.licencia!,
            soat_vence: vence.soat!,
            tecnomecanica_vence: tecnoNueva ? null : vence.tecnomecanica!,
            tecnomecanica_nueva: tecnoNueva,
          },
          {
            ...(fotoPersona && { foto_persona: fotoPersona }),
            ...(fotoVehiculo && { foto_vehiculo: fotoVehiculo }),
            ...(fotosDoc.licencia && { foto_licencia: fotosDoc.licencia }),
            ...(fotosDoc.soat && { foto_soat: fotosDoc.soat }),
            ...(fotosDoc.tecnomecanica && !tecnoNueva && { foto_tecnomecanica: fotosDoc.tecnomecanica }),
          },
        ),
      );
    } catch (e) {
      toast.error('No se pudo guardar', messageFromError(e));
    } finally {
      setGuardando(false);
    }
  }

  const pasos: { icono: IconName; titulo: string; texto: string }[] = [
    { icono: 'check', titulo: 'Te aprobamos', texto: 'Revisamos tus fotos, tu placa y tus documentos, y te avisamos.' },
    { icono: 'efectivo', titulo: 'Tú pones el precio', texto: 'Aceptas lo que ofrece el pasajero o le propones otro.' },
    { icono: 'carro', titulo: 'Lo llevas y cobras', texto: 'Te paga a ti, completo. Vitrina no cobra comisión.' },
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
      {!inicial && (
        <>
          <Text style={styles.registroTitulo}>Gana llevando pasajeros</Text>
          <Text style={styles.registroTexto}>Con tu moto, motocarro, taxi, carro o camión. Así funciona:</Text>
          <View style={styles.tarjeta}>
            {pasos.map((p, i) => (
              <View key={p.titulo} style={[styles.paso, i > 0 && styles.pasoSeparado]}>
                <View style={styles.pasoNumero}>
                  <Text style={styles.pasoNumeroTxt}>{i + 1}</Text>
                </View>
                <View style={styles.lleno}>
                  <Text style={styles.pasoTitulo}>{p.titulo}</Text>
                  <Text style={styles.pasoTexto}>{p.texto}</Text>
                </View>
                <Icon name={p.icono} size={20} color={c.goldText} />
              </View>
            ))}
          </View>
        </>
      )}

      <Text style={styles.seccion}>Tú</Text>
      <PressableScale style={styles.misDatos} onPress={onMisDatos}>
        <View style={styles.lleno}>
          <Text style={styles.fotoTitulo}>{[user.name, user.apellidos].filter(Boolean).join(' ')}</Text>
          <Text style={[styles.fotoAyuda, !misDatosCompletos && { color: c.danger }]}>
            {misDatosCompletos ? `Celular ${user.telefono}` : 'Faltan tus apellidos o tu celular'}
          </Text>
        </View>
        <Text style={styles.enlace}>{misDatosCompletos ? 'Cambiar' : 'Completar'}</Text>
      </PressableScale>
      <CampoFoto
        titulo="Tu foto"
        ayuda="Que se vea bien tu cara, sin casco ni gafas."
        icono="usuario"
        uri={fotoPersona ?? imagenUrl(inicial?.foto_persona)}
        onElegir={setFotoPersona}
      />

      <Text style={styles.seccion}>{inicial ? 'Tu vehículo' : '¿Qué vehículo tienes?'}</Text>
      <View style={styles.tipos}>
        {VEHICULOS.map(v => {
          const activo = v.valor === tipo;
          return (
            <PressableScale
              key={v.valor}
              style={[styles.tipo, { borderColor: activo ? c.accent : c.border, backgroundColor: activo ? c.accentSoft : c.surface }]}
              onPress={() => setTipo(v.valor)}
              accessibilityRole="radio"
              accessibilityState={{ selected: activo }}>
              <Icon name={v.icono} size={26} color={activo ? c.goldText : c.text} />
              <Text style={styles.tipoTxt}>{v.texto}</Text>
            </PressableScale>
          );
        })}
      </View>

      <CampoFoto
        titulo="Foto del vehículo"
        ayuda="Completo y con la placa a la vista."
        icono={vehiculo(tipo).icono}
        uri={fotoVehiculo ?? imagenUrl(inicial?.foto_vehiculo)}
        onElegir={setFotoVehiculo}
      />

      <Text style={styles.etiquetaCampo}>Marca y referencia</Text>
      <TextInput
        style={styles.campo}
        value={marca}
        onChangeText={setMarca}
        placeholder={`Ej.: ${EJEMPLOS[tipo].marca}`}
        placeholderTextColor={c.mutedSoft}
        maxLength={60}
      />
      <Text style={styles.etiquetaCampo}>Color</Text>
      <TextInput style={styles.campo} value={color} onChangeText={setColor} placeholder="Ej.: Rojo" placeholderTextColor={c.mutedSoft} maxLength={30} />
      <Text style={styles.etiquetaCampo}>Placa</Text>
      <TextInput
        style={[styles.campo, styles.campoPlaca]}
        value={placa}
        onChangeText={t => setPlaca(t.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
        placeholder={EJEMPLOS[tipo].placa}
        placeholderTextColor={c.mutedSoft}
        autoCapitalize="characters"
        maxLength={6}
      />

      <Text style={styles.seccion}>Tus documentos</Text>
      <Text style={styles.registroTexto}>Solo los ve el equipo de Vitrina, nunca el pasajero. Te avisamos antes de que venzan.</Text>
      {(['licencia', 'soat', 'tecnomecanica'] as ClaveDocumento[]).map(k =>
        k === 'tecnomecanica' && tecnoNueva ? null : (
          <CampoDocumento
            key={k}
            clave={k}
            actual={docInicial(k)}
            uri={fotosDoc[k]}
            fecha={fechas[k]}
            onFoto={uri => setFotosDoc(f => ({ ...f, [k]: uri }))}
            onFecha={t => setFechas(f => ({ ...f, [k]: t }))}
          />
        ),
      )}
      <View style={styles.nuevo}>
        <View style={styles.lleno}>
          <Text style={styles.fotoTitulo}>Mi vehículo es nuevo</Text>
          <Text style={styles.fotoAyuda}>Todavía no le toca la técnico-mecánica (los nuevos la hacen a los pocos años de la matrícula).</Text>
        </View>
        <Switch
          value={tecnoNueva}
          onValueChange={setTecnoNueva}
          trackColor={{ false: c.switchOff, true: c.success }}
          thumbColor={c.switchThumb}
          accessibilityLabel="Mi vehículo es nuevo: no le toca la técnico-mecánica"
        />
      </View>

      <View style={styles.aviso}>
        <Icon name="escudo" size={18} color={c.info} />
        <Text style={styles.avisoTxt}>
          Al enviar confirmas que tus documentos son reales y están al día, y autorizas que el pasajero vea tu nombre, tu foto, tu vehículo y tu placa.
          {inicial?.revision === 'aprobado'
            ? ' Si cambias tu foto, el vehículo o la placa, lo revisamos otra vez antes de que puedas trabajar. Si solo renuevas un documento, sigues trabajando.'
            : ''}
        </Text>
      </View>

      <PressableScale style={styles.aceptar} onPress={guardar} disabled={guardando}>
        {guardando ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.aceptarTxt}>{inicial ? 'Guardar y enviar' : 'Enviar mis datos'}</Text>}
      </PressableScale>
      {!!onCancelar && (
        <PressableScale style={styles.dejar} onPress={onCancelar}>
          <Text style={[styles.dejarTxt, { color: c.muted }]}>Cancelar</Text>
        </PressableScale>
      )}
    </ScrollView>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  contenido: { padding: 16, paddingTop: 2, paddingBottom: 40 },
  contenidoProgramados: { paddingHorizontal: 16, paddingBottom: 40 },
  // Lo que no se desplaza: las pestañas, el interruptor y el mapa.
  fijo: { paddingHorizontal: 16, paddingTop: 12 },
  mapa: { marginTop: 12 },
  sinComision: { color: c.muted, fontFamily: font.regular, fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 14 },
  resumen: { color: c.text, fontFamily: font.medium, fontSize: 15, lineHeight: 21, marginTop: 8 },
  lleno: { flex: 1 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12, backgroundColor: c.bg },
  errorTxt: { color: c.danger, fontFamily: font.medium, fontSize: 14, textAlign: 'center', marginTop: 12 },
  reintentar: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20, backgroundColor: c.brand },
  reintentarTxt: { color: c.onBrand, fontFamily: font.semibold, fontSize: 14 },
  enlace: { color: c.goldText, fontFamily: font.semibold, fontSize: 14 },
  linea: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radius.lg,
    borderWidth: 2,
    backgroundColor: c.surface,
  },
  lineaPunto: { width: 14, height: 14, borderRadius: 7 },
  lineaTitulo: { color: c.textStrong, fontFamily: font.display, fontSize: 18 },
  lineaTexto: { color: c.muted, fontFamily: font.regular, fontSize: 13, marginTop: 2 },
  tarjeta: { marginTop: 14, padding: 16, borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
  vehiculoFila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  vehiculoIcono: { width: 46, height: 46, borderRadius: 23, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  vehiculoFoto: { width: 84, height: 60, borderRadius: radius.sm, backgroundColor: c.surface2 },
  ancho: { alignSelf: 'stretch' },
  revision: { alignItems: 'center', gap: 8, padding: 20, borderRadius: radius.lg, borderWidth: 2, backgroundColor: c.surface, ...shadow.soft },
  revisionTitulo: { color: c.textStrong, fontFamily: font.display, fontSize: 20, textAlign: 'center' },
  revisionTexto: { color: c.text, fontFamily: font.regular, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  misDatos: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8, padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  foto: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 12, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: c.borderStrong, backgroundColor: c.surface },
  fotoImagen: { width: 104, height: 104, borderRadius: radius.md, backgroundColor: c.surface2 },
  fotoVacia: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.accentSoft },
  fotoTitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 16 },
  fotoAyuda: { color: c.muted, fontFamily: font.regular, fontSize: 14, lineHeight: 19, marginTop: 2 },
  fotoBoton: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  vehiculoTitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  vehiculoPlaca: { color: c.muted, fontFamily: font.semibold, fontSize: 13, letterSpacing: 1, marginTop: 2 },
  cliente: { marginTop: 6 },
  seccion: { color: c.textStrong, fontFamily: font.display, fontSize: 18, marginTop: 22, marginBottom: 4 },
  vacio: { alignItems: 'center', padding: 24, marginTop: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, borderStyle: 'dashed', gap: 6 },
  vacioTitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 15, textAlign: 'center' },
  vacioTexto: { color: c.muted, fontFamily: font.regular, fontSize: 13, textAlign: 'center', lineHeight: 18 },
  solicitud: { marginTop: 12, padding: 16, borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, ...shadow.low },
  solicitudCabeza: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  solicitudPasajero: { color: c.textStrong, fontFamily: font.bold, fontSize: 16 },
  solicitudPidio: { color: c.text, fontFamily: font.medium, fontSize: 14 },
  solicitudPrecio: { alignItems: 'flex-end' },
  solicitudMonto: { color: c.textStrong, fontFamily: font.display, fontSize: 22 },
  solicitudOfrece: { color: c.muted, fontFamily: font.regular, fontSize: 12 },
  trayecto: { marginTop: 12, gap: 10 },
  dato: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  datoTxt: { color: c.text, fontFamily: font.semibold, fontSize: 14 },
  datoDetalle: { color: c.muted, fontFamily: font.regular, fontSize: 12, marginTop: 1 },
  esperando: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14, padding: 12, borderRadius: radius.md, backgroundColor: c.accentSoft },
  esperandoTxt: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
  etiqueta: { color: c.muted, fontFamily: font.semibold, fontSize: 13, marginTop: 14, marginBottom: 8 },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { flex: 1, alignItems: 'center', paddingVertical: 9, borderRadius: 18, borderWidth: 1 },
  chipTxt: { fontFamily: font.semibold, fontSize: 13 },
  aceptar: { marginTop: 14, alignItems: 'center', justifyContent: 'center', paddingVertical: 15, borderRadius: radius.md, backgroundColor: c.brand },
  aceptarTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
  contra: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 11, borderRadius: radius.md, backgroundColor: c.accentSoft },
  contraTxt: { color: c.goldText, fontFamily: font.bold, fontSize: 14 },
  dejar: { marginTop: 24, paddingVertical: 12, alignItems: 'center' },
  dejarTxt: { color: c.danger, fontFamily: font.semibold, fontSize: 14 },
  registroTitulo: { color: c.textStrong, fontFamily: font.display, fontSize: 24 },
  registroTexto: { color: c.muted, fontFamily: font.regular, fontSize: 15, marginTop: 4 },
  paso: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pasoSeparado: { marginTop: 14 },
  pasoNumero: { width: 30, height: 30, borderRadius: 15, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center' },
  pasoNumeroTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 14 },
  pasoTitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  pasoTexto: { color: c.muted, fontFamily: font.regular, fontSize: 13, marginTop: 1 },
  tipos: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
  tipo: { flexGrow: 1, flexBasis: '30%', alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: radius.md, borderWidth: 2 },
  tipoTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 14 },
  etiquetaCampo: { color: c.text, fontFamily: font.semibold, fontSize: 14, marginTop: 16, marginBottom: 6 },
  campo: {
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
  campoPlaca: { fontFamily: font.extra, letterSpacing: 2, fontSize: 18 },
  vence: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8, paddingHorizontal: 4 },
  venceEtiqueta: { color: c.text, fontFamily: font.semibold, fontSize: 14 },
  venceCampo: { flex: 1, letterSpacing: 1, fontSize: 16 },
  venceError: { color: c.danger, fontFamily: font.medium, fontSize: 13, marginTop: 6, paddingHorizontal: 4 },
  nuevo: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface },
  avisoDocs: { flexDirection: 'row', gap: 12, marginTop: 14, padding: 14, borderRadius: radius.md },
  avisoDocsTitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 16 },
  avisoDocsTexto: { color: c.text, fontFamily: font.regular, fontSize: 14, lineHeight: 19, marginTop: 2 },
  avisoDocsBoton: { marginTop: 8, alignSelf: 'flex-start' },
  docsRevision: { color: c.muted, fontFamily: font.regular, fontSize: 13, marginTop: 10, textAlign: 'center' },
  aviso: { flexDirection: 'row', gap: 10, marginTop: 18, padding: 12, borderRadius: radius.md, backgroundColor: c.infoSoft },
  avisoTxt: { flex: 1, color: c.text, fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
}));
