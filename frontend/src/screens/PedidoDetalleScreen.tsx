import CargaMascota from '../components/mascota/CargaMascota';
import { pasoCliente } from '../pasosPedido';
import { useLecturaEnFoco } from '../useLectura';
import ErrorCarga from '../components/ErrorCarga';
import { textoCantidad } from '../cantidades';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Text, TouchableOpacity, View } from 'react-native';
import { cancelarMiPedido, getPedido, SeguimientoPedido } from '../api';
import { DevolucionCliente } from '../components/Devolucion';
import { useAuth } from '../AuthContext';
import { FadeInView } from '../components/anim';
import BotonesContacto from '../components/BotonesContacto';
import CalificarPedido, { ResumenCalificacion } from '../components/CalificarPedido';
import { VerCodigo } from '../components/CodigoPedido';
import { useReducirMovimiento } from '../components/escaparate/movimiento';
import Icon, { IconName } from '../components/Icon';
import MascotaFeliz from '../components/mascota/MascotaFeliz';
import PasosPedido from '../components/PasosPedido';
import { haceCuanto, MapaSeguimiento, NotaEnVivo } from '../components/Mapa';
import MotivoCancelacion from '../components/MotivoCancelacion';
import DondeRecoger from '../components/DondeRecoger';
import { horaListo } from '../components/MinutosPreparacion';
import ResenarPedido from '../components/ResenarPedido';
import AjustarPedido, { ListaOfrecidos } from '../components/AjustarPedido';
import { PagarTransferencia } from '../components/PagoTransferencia';
import ReportarPedido from '../components/ReportarPedido';
import BotonSoporte from '../components/BotonSoporte';
import BloquearDomiciliario from '../components/BloquearDomiciliario';
import { messageFromError } from '../formErrors';
import { avisarDesplazamiento } from '../encogerAlDesplazar';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { usePolling } from '../usePolling';
import { ScrollTeclado } from '../components/EspacioTeclado';
import { DesplazableTutorial, Objetivo, useDesplazableTutorial } from '../tutorial/Objetivo';

type Props = NativeStackScreenProps<RootStackParamList, 'PedidoDetalle'>;

/**
 * Más que esto sin posición nueva es raro (moviéndose llega cada 5-10 s y
 * quieto cada 30 s, ver ubicacion.ts): sin señal o sin datos.
 */
const UBICACION_VIEJA_S = 60;

/** Estados en los que el domiciliario ya lleva (o va por) el pedido. */
const CON_DOMICILIARIO = ['tomado', 'recogido', 'en_camino'];

/** Lo que pasa ahora, en una frase grande, y qué sigue. */
export function fraseDelEstado(p: SeguimientoPedido): { titulo: string; detalle: string; icono: IconName } {
  switch (p.estado) {
    case 'pendiente':
      return { titulo: 'Esperando que la tienda acepte tu pedido', detalle: 'Te avisamos apenas lo acepte.', icono: 'reloj' };
    case 'aceptado':
      return p.metodo_pago === 'transferencia' && p.pago?.estado !== 'confirmado'
        ? { titulo: 'La tienda aceptó: falta tu pago', detalle: 'Transfiere y avísale aquí abajo. Prepara tu pedido cuando le llegue el dinero.', icono: 'banco' }
        : {
            titulo: 'La tienda está preparando tu pedido',
            // Lo que dijo la tienda al aceptarlo, con el tiempo que pidió de más
            // (los minutos exactos ya le llegaron en el aviso; la hora los incluye).
            detalle: (p.listo_prometido_at
              ? `Estará listo hacia las ${horaListo(p.listo_prometido_at)}${p.minutos_extra ? ': la tienda confirmó que sigue preparándolo.' : ''} `
              : '') + (p.tipo_entrega === 'recoger' ? `Te avisamos cuando esté listo para que pases por él.${p.desde_casa ? ' Ahí te mostramos la dirección.' : ''}` : 'Cuando esté listo, un domiciliario lo recoge y te lo lleva.'),
            icono: 'tienda',
          };
    case 'listo':
      return p.tipo_entrega === 'recoger'
        ? { titulo: 'Tu pedido está listo', detalle: p.desde_casa ? 'Ya puedes pasar por él a la casa del vendedor. Lleva tu código.' : 'Ya puedes pasar por él a la tienda. Lleva tu código.', icono: p.desde_casa ? 'casa' : 'tienda' }
        : { titulo: 'Tu pedido está listo', detalle: 'Estamos buscando un domiciliario que te lo lleve.', icono: 'caja' };
    case 'tomado':
      return {
        titulo: 'Un domiciliario va por tu pedido',
        detalle: p.minutos_recogida != null ? `Lo recoge en unos ${p.minutos_recogida} min y sale hacia tu casa.` : 'Lo recoge y sale hacia tu casa.',
        icono: 'moto',
      };
    case 'recogido':
      return { titulo: 'El domiciliario ya tiene tu pedido', detalle: 'En un momento sale hacia tu casa.', icono: 'moto' };
    case 'en_camino':
      // El domiciliario avisó que está en la puerta: ya no tiene sentido «llega en 2 min».
      if (p.llegada_at) {
        return {
          titulo: '¡Tu pedido ya llegó!',
          detalle: 'El domiciliario está en tu puerta. Sal a recibirlo y dile tu código de entrega.',
          icono: 'casa',
        };
      }
      return {
        titulo: p.minutos_estimados != null ? `Tu pedido llega en unos ${p.minutos_estimados} min` : 'Tu pedido va en camino',
        detalle: p.minutos_estimados != null ? 'Es aproximado, según la distancia.' : 'Ve preparándote para recibirlo.',
        icono: 'moto',
      };
    case 'entregado':
      return { titulo: '¡Tu pedido fue entregado!', detalle: 'Gracias por pedir en Vitrina.', icono: 'check' };
    default:
      return { titulo: p.estado_label, detalle: '', icono: 'reloj' };
  }
}

function cop(n: number) {
  return '$' + Math.round(n).toLocaleString('es-CO');
}

/**
 * Lo primero que ve el cliente: qué pasa con su pedido en una frase grande y,
 * según el momento, el mapa con el domiciliario, el código de entrega y el
 * efectivo que debe tener listo.
 */
function TarjetaEstado({
  pedido,
  actualizando,
  onRefrescar,
}: {
  pedido: SeguimientoPedido;
  actualizando: boolean;
  onRefrescar: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const frase = fraseDelEstado(pedido);
  const entregado = pedido.estado === 'entregado';
  // Al cambiar de estado el ícono entra girando y la frase se funde. Los minutos
  // que faltan cambian a cada rato: esos no la repiten.
  const momento = `${pedido.estado}-${frase.icono}-${!!pedido.llegada_at}`;
  const momentoVisto = useRef(momento);
  const cambio = useRef(new Animated.Value(1)).current;
  const reducido = useReducirMovimiento();
  useLayoutEffect(() => {
    if (momentoVisto.current === momento) return;
    momentoVisto.current = momento;
    if (reducido) return;
    cambio.setValue(0);
    Animated.spring(cambio, { toValue: 1, friction: 6, tension: 70, useNativeDriver: true }).start();
  }, [momento, reducido, cambio]);
  // Solo celebra si vio llegar la entrega; al volver a abrir un pedido viejo, no.
  const empezoEntregado = useRef(entregado).current;
  const enRuta = pedido.estado === 'recogido' || pedido.estado === 'en_camino';
  // La última posición conocida: si una respuesta llega sin ella (vieja o un
  // fallo de red), el mapa sigue montado con la anterior. Quitar y volver a
  // poner el mapa nativo mientras dibuja puede cerrar la app en Android.
  const ultimaUbicacion = useRef(pedido.domiciliario_ubicacion ?? null);
  if (!enRuta) ultimaUbicacion.current = null;
  else if (pedido.domiciliario_ubicacion) ultimaUbicacion.current = pedido.domiciliario_ubicacion;
  const ubicacion = ultimaUbicacion.current;
  const efectivo = pedido.metodo_pago === 'efectivo' && pedido.estado !== 'entregado';
  const devuelta = pedido.paga_con != null && pedido.paga_con > pedido.total ? pedido.paga_con - pedido.total : null;

  return (
    <FadeInView style={[styles.card, styles.estadoCard]}>
      <View style={styles.estadoCabecera}>
        <View style={[styles.estadoIcono, entregado && styles.estadoIconoListo]}>
          <Animated.View style={{
            opacity: cambio.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: 'clamp' }),
            transform: [
              { rotate: cambio.interpolate({ inputRange: [0, 1], outputRange: ['-120deg', '0deg'] }) },
              { scale: cambio.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) },
            ],
          }}>
            <Icon name={frase.icono} size={24} color={c.onAccent} />
          </Animated.View>
        </View>
        <Animated.View style={[styles.estadoTextos, {
          opacity: cambio.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
          transform: [{ translateY: cambio.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
        }]}>
          <Text style={styles.estadoTitulo}>{frase.titulo}</Text>
          {!!frase.detalle && <Text style={styles.estadoDetalle}>{frase.detalle}</Text>}
        </Animated.View>
      </View>
      {entregado && <MascotaFeliz celebrar={!empezoEntregado} />}

      {/* Con el pedido en la moto: dónde va, en vivo. */}
      {enRuta && (
        ubicacion ? (
          <View style={styles.estadoMapa}>
            <MapaSeguimiento
              domiciliario={ubicacion}
              entrega={pedido.entrega_ubicacion}
              negocio={
                pedido.negocio_ubicacion
                  ? { punto: pedido.negocio_ubicacion, nombre: pedido.negocio ?? 'Negocio' }
                  : null
              }
              onRefrescar={onRefrescar}
            />
            <NotaEnVivo
              texto={`Ubicación del domiciliario ${haceCuanto(ubicacion.hace_segundos)}`}
              vieja={!pedido.domiciliario_ubicacion || ubicacion.hace_segundos > UBICACION_VIEJA_S}
            />
          </View>
        ) : (
          <View style={styles.estadoMapa}>
            <View style={styles.fila}>
              <Icon name="mapa" size={15} color={c.muted} />
              <Text style={[styles.lineaTxt, { flex: 1 }]}>
                Cuando el domiciliario comparta su ubicación, lo verás aquí en el mapa.
              </Text>
            </View>
            <TouchableOpacity
              onPress={onRefrescar}
              disabled={actualizando}
              accessibilityRole="button"
              accessibilityLabel="Actualizar ubicación del domiciliario"
              style={styles.actualizar}>
              {actualizando ? (
                <ActivityIndicator size="small" color={c.accent} />
              ) : (
                <Icon name="refrescar" size={16} color={c.goldText} />
              )}
              <Text style={styles.actualizarTxt}>Actualizar</Text>
            </TouchableOpacity>
          </View>
        )
      )}

      {/* El código que confirma que el pedido llegó a la persona correcta. */}
      {!!pedido.codigo_entrega && CON_DOMICILIARIO.includes(pedido.estado) && (
        <VerCodigo
          grande
          titulo="Tu código de entrega"
          codigo={pedido.codigo_entrega}
          ayuda="Cuando recibas tu pedido, dile este número al domiciliario. Así sabemos que te llegó a ti. No se lo des antes de tener tu pedido en la mano."
        />
      )}
      {/* Para recoger: ya está listo, el cliente pasa por él y da su código en la tienda. */}
      {!!pedido.codigo_entrega && pedido.tipo_entrega === 'recoger' && pedido.estado === 'listo' && (
        <VerCodigo
          grande
          titulo="Tu código para recogerlo"
          codigo={pedido.codigo_entrega}
          ayuda={`Tu pedido ya está listo${pedido.negocio_direccion ? `: pasa por él a ${pedido.negocio_direccion}` : ''}. Dile este código ${pedido.desde_casa ? 'al vendedor' : 'a la tienda'} cuando te lo entreguen.`}
        />
      )}
      {pedido.tipo_entrega === 'recoger' && pedido.estado === 'listo' && <DondeRecoger pedido={pedido} />}

      {efectivo && (
        <View style={styles.tenListo}>
          <Icon name="efectivo" size={20} color={c.success} />
          <View style={{ flex: 1 }}>
            <Text style={styles.tenListoTitulo}>Ten listos {cop(pedido.total)} en efectivo</Text>
            <Text style={styles.tenListoTxt}>
              {devuelta != null
                ? `Dijiste que pagas con ${cop(pedido.paga_con!)}: ${pedido.tipo_entrega === 'recoger' ? `${pedido.desde_casa ? 'el vendedor te da' : 'en la tienda te dan'} ${cop(devuelta)}` : `el domiciliario te lleva ${cop(devuelta)}`} de cambio.`
                : 'Dijiste que pagas con el valor exacto.'}
            </Text>
          </View>
        </View>
      )}

      {/* Mientras lo lleva: llamar o escribirle al domiciliario. */}
      <BotonesContacto
        telefono={pedido.domiciliario_telefono}
        mensaje={`Hola, soy el cliente del pedido #${pedido.codigo} de Vitrina.`}
        etiquetaLlamar="Llamar al domiciliario"
      />
    </FadeInView>
  );
}

export default function PedidoDetalleScreen({ route }: Props) {
  // El tutorial baja hasta el contacto con el negocio.
  const tutorialScroll = useDesplazableTutorial();
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const toast = useToast();
  const { id } = route.params;
  const [error, setError] = useState<string | null>(null);
  const [pedido, setPedido] = useState<SeguimientoPedido | null>(null);
  const [cargando, setCargando] = useState(true);
  const [cancelando, setCancelando] = useState(false);
  const [enviandoCancelacion, setEnviandoCancelacion] = useState(false);
  const [ajustando, setAjustando] = useState(false);

  async function confirmarCancelacion(motivo: string) {
    setEnviandoCancelacion(true);
    try {
      await cancelarMiPedido(auth!.token, id, motivo);
      setCancelando(false);
      toast.exito('Pedido cancelado', 'Le avisamos al negocio.');
      cargarPedido();
    } catch (e) {
      setCancelando(false);
      toast.error('No se pudo cancelar', messageFromError(e));
      cargarPedido();
    } finally {
      setEnviandoCancelacion(false);
    }
  }

  const cargarPedido = useCallback(
    () =>
      getPedido(auth!.token, id)
        .then(p => { setPedido(p); setError(null); })
        .catch(e => setError(messageFromError(e)))
        .finally(() => setCargando(false)),
    [auth, id],
  );

  // Botón «actualizar» del seguimiento: la posición más reciente del
  // domiciliario. Si falla (sin red) avisa y deja el mapa como estaba.
  const [actualizando, setActualizando] = useState(false);
  const refrescarUbicacion = useCallback(async () => {
    setActualizando(true);
    try {
      const p = await getPedido(auth!.token, id);
      setPedido(p);
      setError(null);
    } catch (e) {
      toast.error('No se pudo actualizar la ubicación', messageFromError(e));
    } finally {
      setActualizando(false);
    }
  }, [auth, id, toast]);

  // La pantalla de carga solo sale con un pedido nuevo (al entrar o si un
  // push abre otro); al volver aquí o tras una acción se actualiza en su sitio.
  useEffect(() => {
    setCargando(true);
  }, [id]);
  useLecturaEnFoco(
    useCallback(() => {
      cargarPedido();
    }, [cargarPedido]),
  );
  // Se refresca al llegar un push (cambió el estado) y cada 15 s de respaldo;
  // con el pedido en camino, cada 10 s para que la moto avance en el mapa.
  const enRuta = pedido?.estado === 'recogido' || pedido?.estado === 'en_camino';
  usePolling(() => cargarPedido(), enRuta ? 10000 : 15000, a => (a.tema === 'pedidos' || a.tema === 'ubicacion') && a.id === id);

  if (cargando) {
    return <CargaMascota accion="empacar" texto="Consultando tu pedido" />;
  }
  if (error) return <ErrorCarga mensaje={error} />;
  // Con domiciliario, las caritas van primero; sin él, directo a las estrellas.
  const calificaDomiciliario = !!pedido?.puede_calificar && !!pedido.domiciliario;

  if (!pedido) {
    return <Text style={styles.error}>No se encontró el pedido.</Text>;
  }

  return (
    <DesplazableTutorial value={tutorialScroll.valor}>
    <ScrollTeclado
      ref={tutorialScroll.scrollRef}
      onScroll={e => {
        tutorialScroll.onScroll(e);
        // Los botones flotantes (Carrito) se encogen al desplazar.
        avisarDesplazamiento();
      }}
      style={styles.container}
      // Con el teclado abierto, tocar una estrella cuenta al primer toque.
      keyboardShouldPersistTaps="handled"
      // Aire abajo para los botones flotantes (Carrito / Mis pedidos).
      contentContainerStyle={{ padding: 16, paddingBottom: 170 }}>
      <Text style={styles.titulo}>Pedido #{pedido.codigo}</Text>
      {pedido.estado === 'devolviendo' && <View style={styles.card}>
        <Text style={styles.cardTitulo}>{pedido.cliente_no_encontrado_at ? 'Cliente no encontrado' : 'Pedido en devolución'}</Text>
        <Text style={styles.lineaTxt}>El domiciliario devuelve el pedido al comercio. Se cerrará cuando el comercio confirme la devolución.</Text>
      </View>}
      {!!pedido.faltante_motivo && pedido.estado === 'aceptado' && <View style={styles.card}>
        <Text style={styles.cardTitulo}>Hay un producto o ingrediente agotado</Text>
        <Text style={styles.lineaTxt}>{pedido.faltante_motivo}</Text>
        {!!pedido.faltante_ofrecidos?.length && <>
          <Text style={styles.lineaTxt}>{pedido.negocio ?? 'El negocio'} te ofrece:</Text>
          <ListaOfrecidos productos={pedido.faltante_ofrecidos} />
        </>}
        <TouchableOpacity onPress={() => setAjustando(true)}><Text style={styles.cancelarTxt}>{pedido.faltante_ofrecidos?.length ? 'Elegir un cambio' : 'Cambiar productos o ingredientes'}</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => setCancelando(true)}><Text style={styles.cancelarTxt}>Cancelar pedido</Text></TouchableOpacity>
      </View>}
      {!!pedido.sin_domiciliario && pedido.estado === 'listo' && <View style={styles.card}>
        <Text style={styles.cardTitulo}>No hay domiciliario disponible</Text>
        <Text style={styles.lineaTxt}>
          Tu pedido está listo, pero ningún domiciliario lo ha tomado. {pedido.negocio} puede volver a intentarlo; si prefieres, cancélalo.
        </Text>
        <TouchableOpacity onPress={() => setCancelando(true)}><Text style={styles.cancelarTxt}>Cancelar pedido</Text></TouchableOpacity>
      </View>}
      <AjustarPedido pedido={pedido} visible={ajustando} onCerrar={() => setAjustando(false)} onGuardado={() => cargarPedido()} />
      <View style={[styles.filaTienda, styles.fila]}>
        <Icon name="tienda" size={14} color={c.muted} />
        <Text style={styles.tienda}>{pedido.negocio}</Text>
      </View>

      {/* Lo que pasa ahora, en grande: una frase, el mapa, el código y el efectivo. */}
      {pedido.estado !== 'cancelado' && pedido.estado !== 'devolviendo' && (
        <TarjetaEstado pedido={pedido} actualizando={actualizando} onRefrescar={refrescarUbicacion} />
      )}

      {/* Transferencia: cuentas del negocio, «Ya pagué» y en qué va la revisión. */}
      {!!pedido.pago && ['pendiente', 'aceptado'].includes(pedido.estado) && (
        <PagarTransferencia
          token={auth!.token}
          pedidoId={pedido.id}
          estado={pedido.estado}
          total={pedido.total}
          negocio={pedido.negocio}
          pago={pedido.pago}
          faltante={!!pedido.faltante_motivo}
          onEnviado={() => cargarPedido()}
        />
      )}

      {/* Al terminar, en dos pasos: primero las caritas del domiciliario y,
          ya enviadas, las estrellas de la tienda y de lo que compró. */}
      {calificaDomiciliario ? (
        <CalificarPedido pedido={pedido} onEnviado={() => cargarPedido()} />
      ) : (
        <>
          {!!pedido.calificacion?.domiciliario_caritas?.length && (
            <ResumenCalificacion calificacion={pedido.calificacion} domiciliario={pedido.domiciliario} />
          )}
          <ResenarPedido pedido={pedido} onGuardado={() => cargarPedido()} />
        </>
      )}

      {/* Cancelado: en vez de la línea de tiempo, quién y por qué. */}
      {pedido.estado === 'cancelado' ? (
        <FadeInView style={[styles.card, styles.cancelado]}>
          <View style={styles.fila}>
            <Icon name="cerrar" size={18} color={c.danger} />
            <Text style={styles.canceladoTitulo}>Pedido cancelado</Text>
          </View>
          <Text style={styles.canceladoTxt}>
            {pedido.cancelado_por === 'sistema'
              ? `${pedido.negocio ?? 'El negocio'} no recibió tu pedido`
              : pedido.cancelado_por === 'negocio'
                ? `${pedido.negocio ?? 'El negocio'} no pudo atenderlo`
                : pedido.cancelado_por === 'administrador'
                  ? 'Vitrina cerró tu pedido'
                  : pedido.cancelado_por === 'cliente_no_encontrado'
                    ? 'El comercio recibió la devolución porque no fue posible encontrarte'
                    : 'Lo cancelaste tú'}
            {pedido.motivo_cancelacion ? `: ${pedido.motivo_cancelacion}` : '.'}
          </Text>
          {pedido.metodo_pago === 'transferencia' && pedido.reembolso ? <>
            {/* Devolución de la transferencia: pedirla, en qué va y si llegó. */}
            <DevolucionCliente
              token={auth!.token}
              pedidoId={pedido.id}
              negocio={pedido.negocio}
              pagoEstado={pedido.pago?.estado}
              reembolso={pedido.reembolso}
              onCambio={() => cargarPedido()}
            />
            {!!pedido.reembolso.estado && pedido.reembolso.estado !== 'recibido' && (
              <BotonesContacto telefono={pedido.negocio_telefono} etiquetaLlamar="Llamar al negocio"
                mensaje={`Hola, te escribo por la devolución de la transferencia del pedido #${pedido.codigo}.`} />
            )}
          </> : <Text style={styles.canceladoNota}>No se te cobra nada.</Text>}
        </FadeInView>
      ) : (
      <FadeInView style={styles.card}>
        <Objetivo id="pedido.estado">
        <Text style={styles.cardTitulo}>Así va tu pedido</Text>
        <PasosPedido
          pasos={pedido.estados.map((e, i) => pasoCliente(e, pedido.tipo_entrega, i < pedido.estado_index) ?? e)}
          indice={pedido.estado_index}
          terminado={pedido.estado === 'entregado'}
        />
        </Objetivo>
        {!!pedido.domiciliario && (
          <View style={[styles.fila, styles.domiFila]}>
            <Icon name="moto" size={14} color={c.accent} />
            <Text style={[styles.nota, styles.notaInline]}>Domiciliario: {pedido.domiciliario}</Text>
          </View>
        )}
        {!!pedido.novedad && pedido.estado !== 'entregado' && (
          <View style={styles.novedad}>
            <Icon name="alerta" size={15} color={c.warning} />
            <Text style={styles.novedadTxt}>Novedad del domiciliario: {pedido.novedad}</Text>
          </View>
        )}
        {pedido.puede_cancelar && (
          <TouchableOpacity onPress={() => setCancelando(true)} style={styles.cancelarBtn}>
            <Text style={styles.cancelarTxt}>Cancelar pedido</Text>
          </TouchableOpacity>
        )}
      </FadeInView>
      )}

      {/* Contacto con el negocio (dudas sobre el pedido). */}
      {!!pedido.negocio_telefono && pedido.estado !== 'cancelado' && pedido.estado !== 'entregado' && (
        <Objetivo id="pedido.contacto">
        <FadeInView delay={40} style={styles.card}>
          <Text style={styles.cardTitulo}>¿Dudas con tu pedido?</Text>
          <Text style={styles.lineaTxt}>Comunícate con {pedido.negocio ?? 'el negocio'}.</Text>
          <BotonesContacto
            telefono={pedido.negocio_telefono}
            mensaje={`Hola, tengo una pregunta sobre mi pedido #${pedido.codigo} en Vitrina.`}
          />
        </FadeInView>
        </Objetivo>
      )}

      <MotivoCancelacion
        visible={cancelando}
        titulo="Cancelar pedido"
        explicacion="Puedes cancelar antes de que el domiciliario salga en camino. Si ya lo recogió, tendrá que devolverlo al comercio. Cuéntanos el motivo (opcional)."
        motivos={pedido.motivos_cancelacion ?? []}
        textoBoton="Cancelar pedido"
        enviando={enviandoCancelacion}
        onCerrar={() => setCancelando(false)}
        onConfirmar={confirmarCancelacion}
      />

      {/* Detalle */}
      <FadeInView delay={80} style={styles.card}>
        <Text style={styles.cardTitulo}>Detalle</Text>
        {pedido.items.map((it, idx) => (
          <View key={idx} style={styles.linea}>
            <View style={styles.lineaProducto}>
              <Text style={styles.lineaTxt}>{textoCantidad(it)} {it.nombre}</Text>
              {!!it.detalle && <Text style={styles.lineaDetalle}>{it.detalle}</Text>}
            </View>
            <Text style={styles.lineaTxt}>{cop(it.precio * it.cantidad)}</Text>
          </View>
        ))}
        <View style={styles.subtotalRow}>
          <Text style={styles.lineaTxt}>Productos</Text>
          {/* El subtotal ya viene con el descuento: aquí se muestra antes de rebajar. */}
          <Text style={styles.lineaTxt}>{cop((pedido.subtotal ?? pedido.total) + (pedido.descuento?.valor ?? 0))}</Text>
        </View>
        {!!pedido.descuento && (
          <View style={styles.linea}>
            <Text style={[styles.lineaTxt, styles.descuentoTxt]}>Tu descuento: {pedido.descuento.texto.replace('Cliente', 'cliente')}</Text>
            <Text style={[styles.lineaTxt, styles.descuentoTxt]}>−{cop(pedido.descuento.valor)}</Text>
          </View>
        )}
        <View style={styles.linea}>
          <Text style={styles.lineaTxt}>{pedido.tipo_entrega !== 'recoger' ? 'Domicilio' : pedido.desde_casa ? 'Recoger donde el vendedor' : 'Recoger en la tienda'}</Text>
          <Text style={styles.lineaTxt}>{pedido.tipo_entrega === 'recoger' ? 'Sin costo' : cop(pedido.costo_domicilio ?? 0)}</Text>
        </View>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalLabel}>{cop(pedido.total)}</Text>
        </View>
        <View style={[styles.info, styles.fila]}>
          <Icon name="tarjeta" size={13} color={c.muted} />
          <Text style={styles.infoTxt}>
            {pedido.metodo_pago === 'transferencia'
              ? `Transferencia${pedido.pago?.estado === 'confirmado' ? ' (pago confirmado)' : ''}`
              : pedido.paga_con != null ? `Efectivo, pagas con ${cop(pedido.paga_con)}` : 'Efectivo, valor exacto'}
          </Text>
        </View>
        <View style={[styles.info, styles.fila]}>
          <Icon name={pedido.tipo_entrega === 'recoger' ? 'tienda' : 'ubicacion'} size={13} color={c.muted} />
          <Text style={styles.infoTxt}>
            {pedido.tipo_entrega === 'recoger' ? `${pedido.desde_casa ? 'Recoger donde el vendedor' : 'Recoger en la tienda'}${pedido.negocio_direccion ? `: ${pedido.negocio_direccion}` : ''}` : pedido.direccion_entrega}
          </Text>
        </View>
        {!!pedido.entrega_indicaciones && (
          <Text style={styles.indicaciones}>Indicaciones: {pedido.entrega_indicaciones}</Text>
        )}
      </FadeInView>

      {/* Al final, para cuando algo no salió bien. */}
      <View style={styles.card}>
        <Text style={styles.cardTitulo}>¿Problemas con tu pedido?</Text>
        <Text style={styles.lineaTxt}>Si algo no salió como esperabas, cuéntanos y lo revisamos.</Text>
        <ReportarPedido id={pedido.id} objetivos={pedido.domiciliario ? ['negocio', 'domiciliario'] : ['negocio']} />
        {!!pedido.domiciliario && (
          <BloquearDomiciliario
            pedidoId={pedido.id}
            domiciliario={pedido.domiciliario}
            bloqueado={!!pedido.domiciliario_bloqueado}
            onBloqueado={() => cargarPedido()}
          />
        )}
        <BotonSoporte mensaje={`Hola, necesito ayuda con mi pedido #${pedido.codigo} de Vitrina.`} />
      </View>
    </ScrollTeclado>
    </DesplazableTutorial>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  titulo: { fontSize: 22, fontFamily: font.display, color: c.textStrong },
  sub: { color: c.muted, marginTop: 2, marginBottom: 16, fontFamily: font.medium },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  filaTienda: { marginTop: 4, marginBottom: 20 },
  tienda: { flexShrink: 1, color: c.muted, fontFamily: font.medium },
  actualizar: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: c.border,
  },
  actualizarTxt: { color: c.goldText, fontFamily: font.semibold, fontSize: 13 },
  card: { backgroundColor: c.surface, borderRadius: radius.md, padding: 16, marginBottom: 14, ...shadow.soft },
  estadoCard: { borderWidth: 1, borderColor: c.accent, padding: 18 },
  estadoCabecera: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  estadoIcono: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.accent,
  },
  estadoIconoListo: { backgroundColor: c.success },
  estadoTextos: { flex: 1 },
  estadoTitulo: { color: c.textStrong, fontFamily: font.display, fontSize: 21, lineHeight: 27 },
  estadoDetalle: { color: c.text, fontFamily: font.regular, fontSize: 15, lineHeight: 21, marginTop: 4 },
  estadoMapa: { marginTop: 14 },
  tenListo: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 14, padding: 12,
    borderRadius: radius.md, backgroundColor: c.successSoft,
  },
  tenListoTitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 16 },
  tenListoTxt: { color: c.text, fontFamily: font.regular, fontSize: 14, lineHeight: 20, marginTop: 2 },
  indicaciones: { color: c.muted, fontSize: 13, lineHeight: 18, marginTop: 6, fontFamily: font.regular },
  cardTitulo: { fontFamily: font.bold, color: c.text, marginBottom: 12 },
  nota: { color: c.goldText, fontSize: 13, marginTop: 6, fontFamily: font.medium },
  notaInline: { marginTop: 0 },
  domiFila: { marginTop: 6, flexWrap: 'wrap' },
  novedad: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: c.warningSoft,
    borderRadius: radius.sm, padding: 10, marginTop: 10,
  },
  novedadTxt: { flex: 1, color: c.warning, fontSize: 13, fontFamily: font.medium },
  linea: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  lineaTxt: { color: c.text, fontFamily: font.regular },
  lineaProducto: { flex: 1, marginRight: 12 },
  lineaDetalle: { color: c.muted, fontSize: 12, lineHeight: 17, marginTop: 1, fontFamily: font.regular },
  descuentoTxt: { color: c.success, fontFamily: font.semibold },
  subtotalRow: {
    flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, paddingTop: 8, paddingBottom: 3,
    borderTopWidth: 1, borderTopColor: c.border,
  },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: c.border },
  cancelado: { borderLeftWidth: 4, borderLeftColor: c.danger },
  canceladoTitulo: { fontFamily: font.bold, fontSize: 16, color: c.danger },
  canceladoTxt: { color: c.text, fontFamily: font.regular, fontSize: 14, marginTop: 8, lineHeight: 20 },
  canceladoNota: { color: c.muted, fontFamily: font.regular, fontSize: 12, marginTop: 6 },
  cancelarBtn: { alignSelf: 'flex-start', marginTop: 14 },
  cancelarTxt: { color: c.danger, fontFamily: font.semibold, fontSize: 14 },
  totalLabel: { fontFamily: font.bold, color: c.textStrong },
  infoTxt: { flex: 1, color: c.muted, fontSize: 13, fontFamily: font.regular },
  info: { color: c.muted, fontSize: 13, marginTop: 10, fontFamily: font.regular },
  error: { color: c.danger, backgroundColor: c.dangerSoft, padding: 12, borderRadius: radius.sm, margin: 16, fontFamily: font.medium },
}));
