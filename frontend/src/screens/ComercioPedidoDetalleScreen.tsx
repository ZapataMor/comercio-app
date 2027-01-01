import CargaMascota from '../components/mascota/CargaMascota';
import { useLectura } from '../useLectura';
import { textoCantidad } from '../cantidades';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { detenerAlarma } from '../alarmaPedidos';
import {
  tienePermiso,
  aceptarPedido,
  cancelarPedidoNegocio,
  ComercioPedido,
  confirmarDinero,
  confirmarRecogida,
  entregarEnTienda,
  confirmarDevolucion,
  informarFaltante,
  DineroEstado,
  getPedidoNegocio,
  marcarPedidoListo,
  pedirMasTiempo,
  textoCancelacion,
  volverAOfrecerPedido,
  avisarSinDomiciliario,
} from '../api';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import BotonesContacto from '../components/BotonesContacto';
import { PedirCodigo } from '../components/CodigoPedido';
import { useConfirmar } from '../components/Confirmacion';
import Icon from '../components/Icon';
import { haceCuanto, MapaSeguimiento, NotaEnVivo } from '../components/Mapa';
import MotivoCancelacion from '../components/MotivoCancelacion';
import InformarFaltante from '../components/InformarFaltante';
import MinutosPreparacion, { horaListo, minutosHasta } from '../components/MinutosPreparacion';
import { RevisarPago } from '../components/PagoTransferencia';
import { DevolucionNegocio } from '../components/Devolucion';
import ReportarPedido from '../components/ReportarPedido';
import BotonSoporte from '../components/BotonSoporte';
import { NivelBadge } from '../components/Reputacion';
import { useNegocio } from '../NegocioContext';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { avisarCambioDesdePush, usePolling } from '../usePolling';
import { ScrollTeclado } from '../components/EspacioTeclado';

type Props = NativeStackScreenProps<RootStackParamList, 'ComercioPedidoDetalle'>;

function cop(n: number) {
  return '$' + Math.round(n).toLocaleString('es-CO');
}

/** Qué está haciendo el domiciliario que se ve en el mapa. */
function notaDomiciliario(estado: string) {
  if (estado === 'tomado') return 'El domiciliario viene a recoger';
  if (estado === 'entregado') return 'Falta que te entregue el dinero';
  return 'El domiciliario lleva el pedido';
}

export default function ComercioPedidoDetalleScreen({ route, navigation }: Props) {
  const { c, estadoColor, modo } = useTheme();
  const amarillo = { fondo: estadoColor('aceptado').bg, borde: AMARILLO[modo].borde, fuerte: c.accent, sobreFuerte: c.onAccent };
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth!.token;
  const toast = useToast();
  const confirmar = useConfirmar();
  const { negocio, negocios } = useNegocio();
  // Desde un push el pedido puede ser de un negocio que no es el activo.
  const negocioId = route.params.negocioId ?? negocio?.id ?? null;
  const puedePedidos = tienePermiso(negocios?.find(n => n.id === negocioId) ?? (negocio?.id === negocioId ? negocio : null), 'gestionar_pedidos');
  const [pedido, setPedido] = useState<ComercioPedido | null>(route.params.pedido ?? null);
  // Para recoger: sin domiciliario; el cliente pasa por él y dicta su código.
  const paraRecoger = pedido?.tipo_entrega === 'recoger';
  const [cargando, setCargando] = useState(!route.params.pedido);
  const [enviando, setEnviando] = useState(false);
  const pedidoId = route.params.pedido?.id ?? route.params.pedidoId ?? null;

  const recargar = useCallback(async () => {
    if (puedePedidos && pedidoId && negocioId) {
      setPedido(await getPedidoNegocio(token, negocioId, pedidoId));
    }
  }, [negocioId, pedidoId, token, puedePedidos]);

  // Puede venir de una lista vieja o de un push: se trae el estado real.
  useLectura(() => {
    recargar()
      .catch(e => toast.error('No se pudo cargar', e instanceof Error ? e.message : 'Error'))
      .finally(() => setCargando(false));
  }, [recargar, toast]);

  // Mientras siga en curso se refresca cada 10 s: otro del equipo pudo
  // atenderlo, el cliente cancelarlo, y se ve dónde viene el domiciliario.
  // Entregado se sigue su rastro mientras falte confirmar el dinero.
  usePolling(() => {
    // Cancelado ya no cambia, salvo una devolución que aún espera respuesta.
    if (pedido?.estado === 'cancelado' && !['solicitado', 'devuelto', 'no_recibido'].includes(pedido.reembolso?.estado ?? '')) return;
    if (pedido?.estado === 'entregado' && !pedido.domiciliario_ubicacion) return;
    recargar().catch(() => {});
  }, 10000, a => (a.tema === 'pedidos' || a.tema === 'ubicacion') && a.id === pedidoId);

  // Rechazar (pendiente) o cancelar (aceptado, o listo y nadie lo tomó), con motivo.
  const [cancelando, setCancelando] = useState(false);
  const [enviandoCancelacion, setEnviandoCancelacion] = useState(false);
  const [faltante, setFaltante] = useState(false);
  // Al aceptar se dice en cuántos minutos estará listo; si se pasa, cuántos más.
  const [minutosModo, setMinutosModo] = useState<'aceptar' | 'mas' | null>(null);
  const [errorMinutos, setErrorMinutos] = useState<string | null>(null);

  // Desde el aviso de atraso: se abre directo la pregunta de cuánto más tardará.
  const pidioMasTiempo = useRef(false);
  useEffect(() => {
    if (route.params.masTiempo && !pidioMasTiempo.current && pedido?.preparacion_atrasada) {
      pidioMasTiempo.current = true;
      setErrorMinutos(null);
      setMinutosModo('mas');
    }
  }, [route.params.masTiempo, pedido?.preparacion_atrasada]);

  /** No hay un producto: se marca cuál y, si quiere, qué le ofrece en su lugar. */
  async function enviarFaltante(datos: { items: number[]; ofrecidos: number[]; motivo?: string }) {
    if (!pedido || !negocioId) return;
    setEnviando(true);
    try {
      await informarFaltante(token, negocioId, pedido.id, datos);
      setFaltante(false);
      await detenerAlarma(pedido.id);
      // El mensaje de pedido nuevo se quita ya, sin esperar la próxima consulta.
      avisarCambioDesdePush();
      await recargar();
      toast.info('Cliente avisado', datos.ofrecidos.length ? 'Le mostramos lo que le ofreces. Espera su elección.' : 'Espera su nueva elección o cancelación.');
    } catch (e) {
      toast.error('No se pudo avisar', e instanceof Error ? e.message : 'Error');
    } finally {
      setEnviando(false);
    }
  }

  function onDevolucion() {
    if (!pedido || !negocioId) return;
    confirmar({ icono: 'caja', titulo: '¿Recibiste el pedido de vuelta?', texto: 'Confirma únicamente cuando el domiciliario haya devuelto el pedido al comercio. Esta acción cierra la devolución.', textoBoton: 'Confirmar devolución',
      accion: async () => {
        try { await confirmarDevolucion(token, negocioId, pedido.id); await recargar(); toast.exito('Devolución confirmada'); }
        catch (e) { toast.error('No se pudo confirmar', e instanceof Error ? e.message : 'Error'); }
      },
    });
  }

  async function confirmarCancelacion(motivo: string) {
    if (!pedido || !negocioId) return;
    setEnviandoCancelacion(true);
    try {
      await cancelarPedidoNegocio(token, negocioId, pedido.id, motivo);
      await detenerAlarma(pedido.id);
      avisarCambioDesdePush();
      setCancelando(false);
      toast.exito('Pedido cancelado', 'Le avisamos al cliente.');
      navigation.goBack();
    } catch (e) {
      setCancelando(false);
      toast.error('No se pudo cancelar', e instanceof Error ? e.message : 'Error');
    } finally {
      setEnviandoCancelacion(false);
    }
  }

  function pedirMinutos(pregunta: 'aceptar' | 'mas') {
    setErrorMinutos(null);
    setMinutosModo(pregunta);
  }

  /** Aceptar con los minutos de preparación, o pedir más minutos si se atrasó. */
  async function onMinutos(minutos: number) {
    if (!pedido || !negocioId || !minutosModo) {
      return;
    }
    setEnviando(true);
    setErrorMinutos(null);
    try {
      if (minutosModo === 'aceptar') {
        await aceptarPedido(token, negocioId, pedido.id, minutos);
        await detenerAlarma(pedido.id);
        avisarCambioDesdePush();
        toast.exito('Pedido aceptado', `Le dijimos al cliente que estará listo en ${minutos} min.`);
      } else {
        toast.exito('Le avisamos al cliente', await pedirMasTiempo(token, negocioId, pedido.id, minutos));
      }
      setMinutosModo(null);
      await recargar();
    } catch (e) {
      setErrorMinutos(e instanceof Error ? e.message : 'Inténtalo de nuevo.');
      recargar().catch(() => {});
    } finally {
      setEnviando(false);
    }
  }

  /** Si el código no es correcto, el error lo muestra el mismo campo. */
  async function onRecogido(codigo: string) {
    if (!pedido || !negocioId) {
      return;
    }
    await confirmarRecogida(token, negocioId, pedido.id, codigo);
    await recargar();
    toast.exito('El domiciliario recogió el pedido', 'Ya va en camino donde el cliente.');
  }

  /** Para recoger: el cliente dicta su código y el pedido queda entregado. */
  async function onEntregadoEnTienda(codigo: string) {
    if (!pedido || !negocioId) {
      return;
    }
    await entregarEnTienda(token, negocioId, pedido.id, codigo);
    await recargar();
    toast.exito('Pedido entregado', 'El cliente ya tiene su pedido.');
  }

  async function onListo() {
    if (!pedido || !negocioId) {
      return;
    }
    setEnviando(true);
    try {
      await marcarPedidoListo(token, negocioId, pedido.id);
      // Se queda en el pedido: cuando llegue el domiciliario, aquí mismo se
      // escribe su código (y también sale en el Inicio).
      await recargar();
      toast.exito('Pedido listo', paraRecoger
        ? 'Le avisamos al cliente. Cuando pase por él, pídele su código y escríbelo aquí.'
        : 'Cuando llegue el domiciliario, pídele su código y escríbelo aquí.');
    } catch (e) {
      toast.error('No se pudo marcar listo', e instanceof Error ? e.message : 'Error');
    } finally {
      setEnviando(false);
    }
  }

  /** Nadie tomó el domicilio a tiempo: volver a avisar o contarle al cliente. */
  async function onSinDomiciliario(accion: 'volver' | 'cliente') {
    if (!pedido || !negocioId) {
      return;
    }
    setEnviando(true);
    try {
      const msg = accion === 'volver'
        ? await volverAOfrecerPedido(token, negocioId, pedido.id)
        : await avisarSinDomiciliario(token, negocioId, pedido.id);
      await recargar();
      toast.exito(accion === 'volver' ? 'Avisamos de nuevo' : 'Le avisamos al cliente', msg);
    } catch (e) {
      toast.error('No se pudo enviar el aviso', e instanceof Error ? e.message : 'Error');
      recargar().catch(() => {});
    } finally {
      setEnviando(false);
    }
  }

  async function enviarDinero(estado: DineroEstado) {
    if (!pedido || !negocioId) {
      return;
    }
    try {
      const msg = await confirmarDinero(token, negocioId, pedido.id, estado);
      setPedido({
        ...pedido,
        dinero_estado: estado,
        puede_confirmar_dinero: estado !== 'recibido' && pedido.estado === 'entregado',
        // Con el dinero recibido se acaba el seguimiento.
        domiciliario_ubicacion: estado === 'recibido' ? null : pedido.domiciliario_ubicacion,
      });
      toast.exito('Registrado', msg);
    } catch (e) {
      toast.error('No se pudo', e instanceof Error ? e.message : 'Error');
    }
  }

  function onDinero(estado: DineroEstado) {
    if (estado === 'recibido') {
      enviarDinero(estado);
      return;
    }
    // Acusar al domiciliario le baja mucho la confiabilidad: se confirma.
    confirmar({
      icono: 'efectivo',
      titulo: estado === 'no_recibido' ? '¿No te entregó el dinero?' : '¿Te entregó menos dinero?',
      texto:
        estado === 'no_recibido'
          ? 'Es una falta grave: le baja mucho el nivel al domiciliario y, si se repite, queda vetado.'
          : 'Le bajará el nivel de confiabilidad al domiciliario.',
      textoBoton: 'Sí, reportar',
      textoCancelar: 'Cancelar',
      peligro: true,
      accion: () => enviarDinero(estado),
    });
  }

  if (!puedePedidos) {
    return <View style={styles.centro}><Text>No tienes permiso para manejar los pedidos de este negocio.</Text></View>;
  }

  if (cargando) {
    return (
      <View style={styles.centro}>
        <CargaMascota accion="empacar" texto="Revisando el pedido" />
      </View>
    );
  }

  if (!pedido) {
    return (
      <View style={styles.centro}>
        <Text style={styles.nota}>No se pudo abrir este pedido.</Text>
      </View>
    );
  }

  const ec = estadoColor(pedido.estado);
  // Por transferencia no se prepara hasta confirmar que llegó el dinero.
  const esperaPago = pedido.metodo_pago === 'transferencia' && pedido.pago?.estado !== 'confirmado';
  const clienteYaPago = pedido.pago?.estado === 'informado' || pedido.pago?.estado === 'confirmado';

  return (
    <ScrollTeclado style={styles.container} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      {/* Cancelado por transferencia: devolverle el dinero al cliente. */}
      {!!pedido.reembolso?.estado && !!negocioId && (
        <DevolucionNegocio
          token={token}
          negocioId={negocioId}
          pedidoId={pedido.id}
          reembolso={pedido.reembolso}
          onCambio={() => { recargar().catch(() => {}); }}
        />
      )}
      <FadeInView style={styles.card}>
        <View style={styles.head}>
          <Text style={styles.pid}>Pedido #{pedido.codigo}</Text>
          <Text style={[styles.badge, { backgroundColor: ec.bg, color: ec.fg }]}>
            {pedido.estado_label}
          </Text>
        </View>

        {/* Arriba de todo: es lo primero que se necesita cuando llega el domiciliario. */}
        {paraRecoger && pedido.estado === 'listo' && (
          <PedirCodigo
            titulo="Entregar al cliente"
            ayuda={`El cliente pasa por él. Pídele su código y escríbelo aquí.${pedido.metodo_pago === 'efectivo' ? ` Cóbrale ${cop(pedido.total)} en efectivo.` : ''}`}
            textoBoton="Confirmar entrega"
            onConfirmar={onEntregadoEnTienda}
          />
        )}

        {pedido.estado === 'tomado' && (
          <PedirCodigo
            titulo="Entregar al domiciliario"
            ayuda={pedido.domicilio_lo_entrega_negocio
              ? `Pídele su código y escríbelo aquí. Entrégale también ${cop(pedido.costo_domicilio ?? 0)} del domicilio: el cliente te lo pagó en la transferencia.`
              : 'Pídele su código y escríbelo aquí para confirmar que es quien debe llevarse el pedido.'}
            textoBoton="Confirmar recogida"
            onConfirmar={onRecogido}
          />
        )}

        <View style={styles.bloque}>
          <Text style={styles.bloqueTitulo}>Cliente</Text>
          <View style={styles.filaInfo}>
            <Icon name="usuario" size={15} color={c.textStrong} />
            <Text style={styles.cliente}>{pedido.cliente ?? 'Cliente'}</Text>
          </View>
          <View style={styles.filaInfo}>
            <Icon name={paraRecoger ? 'tienda' : 'ubicacion'} size={15} color={c.text} />
            <Text style={styles.linea}>{paraRecoger ? `Recoge en ${(negocios?.find(n => n.id === negocioId) ?? negocio)?.desde_casa ? 'tu casa' : 'la tienda'} (sin domicilio)` : pedido.direccion_entrega}</Text>
          </View>
          {!!pedido.entrega_indicaciones && (
            <View style={styles.filaInfo}>
              <Icon name="mapa" size={15} color={c.text} />
              <Text style={styles.linea}>Indicaciones: {pedido.entrega_indicaciones}</Text>
            </View>
          )}
          {!!pedido.telefono_contacto && (
            <View style={styles.filaInfo}>
              <Icon name="telefono" size={15} color={c.text} />
              <Text style={styles.linea}>{pedido.telefono_contacto}</Text>
            </View>
          )}
          {pedido.estado !== 'cancelado' && pedido.estado !== 'entregado' && (
            <BotonesContacto
              telefono={pedido.telefono_contacto}
              mensaje={`Hola, te escribimos de ${negocio?.nombre ?? 'tu tienda'} por tu pedido #${pedido.codigo} de Vitrina.`}
              etiquetaLlamar="Llamar al cliente"
            />
          )}
          <View style={styles.filaInfo}>
            <Icon name="tarjeta" size={15} color={c.text} />
            <Text style={styles.linea}>
              Pago: {pedido.metodo_pago === 'transferencia'
                ? 'transferencia'
                : `efectivo contra entrega${pedido.paga_con != null ? `, paga con $${Math.round(pedido.paga_con).toLocaleString('es-CO')}` : ', valor exacto'}`}
            </Text>
          </View>
          {!!pedido.domiciliario && (
            <View style={styles.filaInfo}>
              <Icon name="moto" size={15} color={c.text} />
              <Text style={styles.linea}>Domiciliario: {pedido.domiciliario}</Text>
              <NivelBadge reputacion={pedido.domiciliario_reputacion} />
            </View>
          )}
          <BotonesContacto
            telefono={pedido.domiciliario_telefono}
            mensaje={`Hola, te escribimos de ${negocio?.nombre ?? 'la tienda'} por el pedido #${pedido.codigo}.`}
            etiquetaLlamar="Llamar al domiciliario"
          />
          {/* Dónde va, hasta recibir el dinero (o hasta la entrega si ya estaba pagado). */}
          {!!pedido.domiciliario_ubicacion && (
            <View style={styles.mapa}>
              <MapaSeguimiento
                alto={200}
                domiciliario={pedido.domiciliario_ubicacion}
                negocio={
                  negocio?.lat != null && negocio?.lng != null && negocio.id === negocioId
                    ? { punto: { lat: negocio.lat, lng: negocio.lng }, nombre: negocio.nombre, imagen: negocio.imagen }
                    : null
                }
              />
              <NotaEnVivo
                texto={`${notaDomiciliario(pedido.estado)} · ubicación ${haceCuanto(pedido.domiciliario_ubicacion.hace_segundos)}`}
              />
            </View>
          )}
          {pedido.estado === 'cancelado' && (
            <View style={styles.novedad}>
              <Icon name="cerrar" size={15} color={c.danger} />
              <Text style={[styles.novedadTxt, { color: c.danger }]}>{textoCancelacion(pedido)}</Text>
            </View>
          )}
          {!!pedido.novedad && pedido.estado !== 'entregado' && (
            <View style={styles.novedad}>
              <Icon name="alerta" size={15} color={c.warning} />
              <Text style={styles.novedadTxt}>Novedad del domiciliario: {pedido.novedad}</Text>
            </View>
          )}
        </View>

        <View style={styles.bloque}>
          <Text style={styles.bloqueTitulo}>
            Lo que pidió · {pedido.items.length} {pedido.items.length === 1 ? 'producto' : 'productos'}
          </Text>
          {/* Cada producto en su recuadro y con su color: es lo que hay que
              preparar y no se puede confundir con los datos del cliente. */}
          {pedido.items.map((it, idx) => {
            return (
              <View key={idx} style={[styles.item, { backgroundColor: amarillo.fondo, borderColor: amarillo.borde, borderLeftColor: amarillo.fuerte }]}>
                <View style={[styles.itemCant, { backgroundColor: amarillo.fuerte }]}>
                  <Text style={[styles.itemCantTxt, { color: amarillo.sobreFuerte }]}>{textoCantidad(it)}</Text>
                </View>
                <View style={styles.itemTexto}>
                  <Text style={styles.itemNombre}>{it.nombre}</Text>
                  {!!it.detalle && (
                    <View style={[styles.itemDetalle, { borderColor: amarillo.fuerte }]}>
                      <Icon name="alerta" size={13} color={c.danger} />
                      <Text style={styles.itemDetalleTxt}>{it.detalle}</Text>
                    </View>
                  )}
                </View>
              </View>
            );
          })}
        </View>

        {pedido.subtotal != null && (
          <View style={styles.desglose}>
            {!!pedido.descuento && (
              <Text style={styles.linea}>Descuento {pedido.descuento.texto.replace('Cliente', 'cliente')}: −{cop(pedido.descuento.valor)}</Text>
            )}
            <Text style={styles.linea}>Productos (para el negocio): {cop(pedido.subtotal)}</Text>
            {!paraRecoger && <Text style={styles.linea}>Domicilio: {cop(pedido.costo_domicilio ?? 0)}</Text>}
          </View>
        )}
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total que paga el cliente</Text>
          <Text style={styles.totalValor}>{cop(pedido.total)}</Text>
        </View>
        {pedido.debe_domicilio ? (
          <Text style={[styles.notaIzq, { color: c.danger }]}>El domiciliario dice que no le diste {cop(pedido.costo_domicilio ?? 0)} del domicilio. Págaselo: el cliente ya te lo pagó en la transferencia. Cuando lo reciba, él lo confirma en su app.</Text>
        ) : pedido.domicilio_lo_entrega_negocio && pedido.estado !== 'cancelado' && (
          <Text style={styles.notaIzq}>Por transferencia el cliente te paga todo: al recoger, entrégale al domiciliario {cop(pedido.costo_domicilio ?? 0)} del domicilio.</Text>
        )}
      </FadeInView>

      {/* Transferencia: confirmar que el dinero llegó antes de preparar. */}
      {!!pedido.pago && !!negocioId && ['pendiente', 'aceptado'].includes(pedido.estado) && (
        <View style={{ marginTop: 14 }}>
          <RevisarPago
            token={token}
            negocioId={negocioId}
            pedidoId={pedido.id}
            estado={pedido.estado}
            total={pedido.total}
            pago={pedido.pago}
            onRevisado={() => { recargar().catch(() => {}); }}
          />
        </View>
      )}

      <MotivoCancelacion
        visible={cancelando}
        obligatorio
        titulo={pedido.estado === 'pendiente' ? 'Rechazar pedido' : 'Cancelar pedido'}
        explicacion={
          pedido.cancelar_penaliza
            ? 'Ya pasaron más de 5 minutos desde que lo aceptaste: cancelarlo baja tu confiabilidad. El cliente verá el motivo.'
            : clienteYaPago
              ? 'El cliente verá el motivo y recibirá un aviso. Como ya te transfirió, deberás devolverle el dinero: la devolución aparecerá en este pedido.'
              : 'El cliente verá el motivo y recibirá un aviso. No se le cobra nada.'
        }
        motivos={pedido.motivos_cancelacion ?? []}
        textoBoton={pedido.estado === 'pendiente' ? 'Rechazar pedido' : 'Cancelar pedido'}
        enviando={enviandoCancelacion}
        onCerrar={() => setCancelando(false)}
        onConfirmar={confirmarCancelacion}
      />

      <MinutosPreparacion
        pedido={minutosModo ? {
          id: pedido.id,
          codigo: pedido.codigo,
          minutos: minutosModo === 'aceptar'
            ? pedido.minutos_preparacion
            : (pedido.minutos_preparacion ?? 0) + (pedido.minutos_extra ?? 0),
          atrasado: !!pedido.preparacion_atrasada,
          listoA: pedido.listo_prometido_at,
        } : null}
        modo={minutosModo ?? 'aceptar'}
        enviando={enviando}
        error={errorMinutos}
        onCerrar={() => setMinutosModo(null)}
        onConfirmar={onMinutos}
      />

      {!!negocioId && (
        <InformarFaltante
          visible={faltante}
          pedido={pedido}
          token={token}
          negocioId={negocioId}
          enviando={enviando}
          onCerrar={() => setFaltante(false)}
          onConfirmar={enviarFaltante}
        />
      )}
      {!!pedido.faltante_motivo && (
        <View style={styles.card}>
          <Text style={styles.novedadTxt}>Esperando la elección del cliente: {pedido.faltante_motivo}</Text>
          {!!pedido.faltante_ofrecidos?.length && (
            <Text style={styles.nota}>
              Le ofreciste: {pedido.faltante_ofrecidos.map(p => `${p.nombre} (${cop(p.precio)})`).join(', ')}.
            </Text>
          )}
        </View>
      )}
      {/* Antes de aceptar o rechazar (o ya aceptado), puede decir qué no tiene y ofrecer otra cosa. */}
      {['pendiente', 'aceptado'].includes(pedido.estado) && !clienteYaPago && (
        <PressableScale style={styles.btnRechazar} onPress={() => setFaltante(true)}>
          <Text style={styles.btnRechazarTxt}>{pedido.faltante_motivo ? 'Cambiar lo que le avisaste' : 'No tengo un producto'}</Text>
        </PressableScale>
      )}
      {pedido.puede_confirmar_devolucion && <PressableScale style={styles.btn} onPress={onDevolucion}><Text style={styles.btnTxt}>Confirmar devolución al comercio</Text></PressableScale>}

      {/* Efectivo: el negocio dice si el domiciliario le entregó el dinero
          (sube o baja su nivel de confiabilidad). */}
      {!!pedido.efectivo_ocupado_at && pedido.dinero_estado !== 'recibido' && (
        <View style={styles.card}><Text style={styles.novedadTxt}>El domiciliario está un poco ocupado y pronto vendrá a entregar el efectivo de este pedido.</Text></View>
      )}
      {pedido.puede_confirmar_dinero ? (
        <FadeInView delay={60} style={[styles.card, styles.dineroCard]}>
          <View style={styles.filaInfo}>
            <Icon name="efectivo" size={18} color={c.accent} />
            <Text style={styles.dineroTitulo}>¿{pedido.domiciliario} te entregó los {cop(pedido.subtotal ?? pedido.total - (pedido.costo_domicilio ?? 0))} de los productos?</Text>
          </View>
          <Text style={styles.dineroSub}>El domiciliario conserva el valor del domicilio y te entrega el valor de los productos. Confirma solo cuando recibas ese dinero. Afecta su nivel de confiabilidad.</Text>
          <View style={styles.dineroFila}>
            <PressableScale style={[styles.dineroBtn, { backgroundColor: c.success }]} onPress={() => onDinero('recibido')}>
              <Text style={styles.dineroBtnTxt}>Sí, completo</Text>
            </PressableScale>
          </View>
          {!pedido.dinero_estado && <View style={styles.dineroFila}>
            <PressableScale style={[styles.dineroBtn, styles.dineroBtnBorde]} onPress={() => onDinero('incompleto')}>
              <Text style={[styles.dineroBtnTxt, { color: c.warning }]}>Incompleto</Text>
            </PressableScale>
            <PressableScale style={[styles.dineroBtn, styles.dineroBtnBorde]} onPress={() => onDinero('no_recibido')}>
              <Text style={[styles.dineroBtnTxt, { color: c.danger }]}>No me lo entregó</Text>
            </PressableScale>
          </View>}
        </FadeInView>
      ) : pedido.dinero_estado ? (
        <View style={styles.filaNota}>
          <Icon
            name={pedido.dinero_estado === 'recibido' ? 'check' : 'alerta'}
            size={16}
            color={pedido.dinero_estado === 'recibido' ? c.success : c.danger}
          />
          <Text style={[styles.nota, styles.notaInline]}>
            {pedido.dinero_estado === 'recibido'
              ? 'Dinero recibido completo'
              : pedido.dinero_estado === 'incompleto'
                ? 'Reportaste dinero incompleto'
                : 'Reportaste que no te entregó el dinero'}
          </Text>
        </View>
      ) : null}

      {pedido.estado === 'pendiente' ? (
        <PressableScale style={styles.btn} onPress={() => pedirMinutos('aceptar')} disabled={enviando}>
          {enviando ? (
            <ActivityIndicator color={c.onBrand} />
          ) : (
            <Text style={styles.btnTxt}>Aceptar pedido</Text>
          )}
        </PressableScale>
      ) : pedido.estado === 'aceptado' && esperaPago ? (
        <View style={styles.filaNota}>
          <Icon name="candado" size={16} color={c.muted} />
          <Text style={[styles.nota, styles.notaInline]}>Podrás marcarlo listo cuando confirmes el pago.</Text>
        </View>
      ) : pedido.estado === 'aceptado' ? (
        <>
          {/* Lo que prometió al aceptar; si se pasó, confirma y pide más minutos. */}
          {pedido.preparacion_atrasada ? (
            <FadeInView style={[styles.card, styles.atrasoCard]}>
              <View style={styles.filaInfo}>
                <Icon name="reloj" size={18} color={c.warning} />
                <Text style={styles.dineroTitulo}>Pasó el tiempo que dijiste</Text>
              </View>
              <Text style={styles.dineroSub}>
                {pedido.listo_prometido_at
                  ? // La hora ya termina en «a. m.» o «p. m.»: no lleva otro punto.
                    `Dijiste que estaría listo a las ${horaListo(pedido.listo_prometido_at)}`
                  : `Dijiste que estaría listo en ${(pedido.minutos_preparacion ?? 0) + (pedido.minutos_extra ?? 0)} min.`}
                {' '}Si lo sigues preparando, dinos cuánto más tardarás: se lo contamos al cliente.
              </Text>
              <PressableScale style={styles.btn} onPress={() => pedirMinutos('mas')} disabled={enviando}>
                <Text style={styles.btnTxt}>Sí, lo estoy preparando</Text>
              </PressableScale>
            </FadeInView>
          ) : pedido.listo_prometido_at ? (
            <View style={styles.filaNota}>
              <Icon name="reloj" size={16} color={c.muted} />
              <Text style={[styles.nota, styles.notaInline]}>
                Dijiste que estaría listo a las {horaListo(pedido.listo_prometido_at)} (faltan {minutosHasta(pedido.listo_prometido_at)} min).
              </Text>
            </View>
          ) : null}
          <PressableScale style={styles.btn} onPress={onListo} disabled={enviando || !!pedido.faltante_motivo}>
            {enviando ? (
              <ActivityIndicator color={c.onBrand} />
            ) : (
              <Text style={styles.btnTxt}>{paraRecoger ? 'Marcar listo: avisar al cliente' : 'Marcar listo para recoger'}</Text>
            )}
          </PressableScale>
          {!!pedido.listo_prometido_at && !pedido.preparacion_atrasada && (
            <PressableScale style={styles.masTiempo} onPress={() => pedirMinutos('mas')} disabled={enviando}>
              <Text style={styles.masTiempoTxt}>Necesito más tiempo</Text>
            </PressableScale>
          )}
        </>
      ) : pedido.estado === 'listo' && !paraRecoger && pedido.oferta_vencida ? (
        <FadeInView delay={60} style={[styles.card, styles.dineroCard]}>
          <View style={styles.filaInfo}>
            <Icon name="moto" size={18} color={c.accent} />
            <Text style={styles.dineroTitulo}>Ningún domiciliario tomó el pedido</Text>
          </View>
          <Text style={styles.dineroSub}>
            {pedido.sin_domiciliario_avisado
              ? 'Ya le avisaste al cliente que no hay domiciliario. Puedes volver a avisar a los domiciliarios cuando quieras.'
              : 'Pasaron 10 minutos y nadie lo tomó. Vuelve a avisar a los domiciliarios o cuéntale al cliente que ahora no hay domiciliario disponible.'}
          </Text>
          <PressableScale style={styles.btn} onPress={() => onSinDomiciliario('volver')} disabled={enviando}>
            {enviando ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.btnTxt}>Volver a avisar a domiciliarios</Text>}
          </PressableScale>
          <PressableScale style={[styles.dineroBtn, styles.dineroBtnBorde, styles.btnSecundario]} onPress={() => onSinDomiciliario('cliente')} disabled={enviando}>
            <Text style={[styles.dineroBtnTxt, { color: c.textStrong }]}>
              {pedido.sin_domiciliario_avisado ? 'Avisar al cliente otra vez' : 'Avisar al cliente que no hay domiciliario'}
            </Text>
          </PressableScale>
        </FadeInView>
      ) : pedido.estado === 'listo' ? (
        <View style={styles.filaNota}>
          <Icon name="reloj" size={16} color={c.muted} />
          <Text style={[styles.nota, styles.notaInline]}>
            {paraRecoger
              ? 'Esperando que el cliente pase por él…'
              : pedido.segundos_oferta
                ? `Esperando que un domiciliario lo tome (el aviso dura ${Math.max(1, Math.ceil(pedido.segundos_oferta / 60))} min más)…`
                : 'Esperando que un domiciliario lo tome…'}
          </Text>
        </View>
      ) : pedido.estado === 'tomado' ? null : pedido.estado === 'entregado' ? (
        <View style={styles.filaNota}>
          <Icon name="check" size={16} color={c.success} />
          <Text style={[styles.nota, styles.notaInline, { color: c.success }]}>Entregado al cliente</Text>
        </View>
      ) : pedido.estado === 'cancelado' ? null : (
        <View style={styles.filaNota}>
          <Icon name="moto" size={16} color={c.muted} />
          <Text style={[styles.nota, styles.notaInline]}>{pedido.estado_label}</Text>
        </View>
      )}

      {pedido.puede_cancelar && (
        <PressableScale style={styles.btnRechazar} onPress={() => setCancelando(true)}>
          <Text style={styles.btnRechazarTxt}>
            {pedido.estado === 'pendiente'
              ? 'Rechazar pedido'
              : pedido.estado === 'aceptado'
                ? 'Cancelar pedido'
                : 'Cancelar (nadie lo ha tomado)'}
          </Text>
        </PressableScale>
      )}
      <ReportarPedido id={pedido.id} objetivos={pedido.domiciliario ? ['cliente', 'domiciliario'] : ['cliente']} />
      <BotonSoporte mensaje={`Hola, soy del negocio y necesito ayuda con el pedido #${pedido.codigo} de Vitrina.`} />
    </ScrollTeclado>
  );
}

/**
 * Recuadros de productos: el amarillo claro de la etiqueta «En preparación»
 * con el acento de los botones de llamar y WhatsApp.
 */
const AMARILLO = {
  dia: { borde: '#F1DE93' },
  noche: { borde: '#4E4630' },
};

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  mapa: { marginTop: 12 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg, padding: 20 },
  card: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 18, ...shadow.soft },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  pid: { fontFamily: font.extra, color: c.textStrong, fontSize: 18 },
  badge: { fontSize: 11, fontFamily: font.bold, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, overflow: 'hidden' },
  bloque: { borderTopWidth: 1, borderTopColor: c.border, paddingTop: 12, marginTop: 12 },
  bloqueTitulo: { fontSize: 12, fontFamily: font.bold, color: c.mutedSoft, marginBottom: 6, textTransform: 'uppercase' },
  cliente: { fontFamily: font.bold, color: c.textStrong, fontSize: 15 },
  linea: { color: c.text, fontSize: 14, flex: 1, fontFamily: font.regular },
  filaInfo: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 5 },
  filaNota: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 16 },
  notaInline: { marginTop: 0, flexShrink: 1 },
  // Fondo y borde de color desde que se monta (el color llega en línea).
  item: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 8,
    paddingVertical: 12, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1, borderLeftWidth: 5,
  },
  // Sin ancho fijo: «2 porciones» no se parte en «por/ción».
  itemCant: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, marginTop: 1 },
  itemCantTxt: { fontFamily: font.extra, fontSize: 14 },
  itemTexto: { flex: 1, gap: 6 },
  itemNombre: { color: c.textStrong, fontSize: 17, lineHeight: 23, fontFamily: font.bold },
  // Lo que el negocio debe preparar distinto: que no se pase por alto.
  itemDetalle: {
    flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5,
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm, borderWidth: 1, backgroundColor: c.surface,
  },
  itemDetalleTxt: { flexShrink: 1, color: c.textStrong, fontSize: 14, lineHeight: 19, fontFamily: font.semibold },
  desglose: { borderTopWidth: 1, borderTopColor: c.border, paddingTop: 10, marginTop: 12, gap: 2 },
  btnRechazar: {
    marginTop: 14, borderWidth: 1, borderColor: c.danger, borderRadius: radius.md,
    paddingVertical: 13, alignItems: 'center',
  },
  btnRechazarTxt: { color: c.danger, fontFamily: font.bold, fontSize: 15 },
  totalRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    borderTopWidth: 1, borderTopColor: c.border, paddingTop: 14, marginTop: 14,
  },
  totalLabel: { fontFamily: font.bold, color: c.textStrong, fontSize: 16 },
  totalValor: { fontFamily: font.extra, color: c.textStrong, fontSize: 18 },
  btn: { backgroundColor: c.brand, borderRadius: radius.md, paddingVertical: 16, alignItems: 'center', marginTop: 16, ...shadow.soft },
  btnTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
  nota: { textAlign: 'center', color: c.muted, marginTop: 16, fontSize: 14, fontFamily: font.regular },
  notaIzq: { color: c.goldText, marginTop: 10, fontSize: 13, lineHeight: 18, fontFamily: font.medium },
  novedad: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: c.warningSoft,
    borderRadius: radius.sm, padding: 10, marginTop: 10,
  },
  novedadTxt: { flex: 1, color: c.warning, fontSize: 13, fontFamily: font.medium },
  dineroCard: { marginTop: 14, borderWidth: 1, borderColor: c.accentSoft },
  atrasoCard: { marginTop: 14, borderWidth: 1, borderColor: c.warning, backgroundColor: c.warningSoft },
  masTiempo: { alignSelf: 'center', paddingVertical: 12, paddingHorizontal: 16, marginTop: 4 },
  masTiempoTxt: { color: c.goldText, fontFamily: font.bold, fontSize: 14 },
  dineroTitulo: { flex: 1, fontFamily: font.bold, color: c.textStrong, fontSize: 15 },
  dineroSub: { color: c.muted, fontSize: 13, marginTop: 6, fontFamily: font.regular },
  dineroFila: { flexDirection: 'row', gap: 8, marginTop: 10 },
  dineroBtn: { flex: 1, borderRadius: radius.sm, paddingVertical: 12, alignItems: 'center' },
  dineroBtnBorde: { borderWidth: 1, borderColor: c.borderStrong },
  btnSecundario: { flex: 0, marginTop: 10, paddingVertical: 14 },
  dineroBtnTxt: { color: c.onBrand, fontFamily: font.bold },
}));
