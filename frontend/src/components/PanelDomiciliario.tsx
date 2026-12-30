import ImagenConCarga from './ImagenConCarga';
import CargaMascota from './mascota/CargaMascota';
import { useLectura } from '../useLectura';
import { API_URL } from '../config';
import React, { Ref, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  ActivityIndicator,
  LayoutAnimation,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  confirmarEntrega,
  confirmarDomicilioRecibido,
  avisarOcupado,
  clienteNoEncontrado,
  registrarLlegada,
  getDisponibles,
  getMiReputacion,
  getMisEntregas,
  marcarEnCamino,
  Pedido,
  reportarNovedad,
  soltarPedido,
  tomarPedido,
} from '../api';
import { useAuth } from '../AuthContext';
import AvisoUbicacion from './AvisoUbicacion';
import { navigationRef } from '../RootNavigation';
import { Colores, font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { messageFromError } from '../formErrors';
import { textoCobro, textoEntrega } from '../ofertaTextos';
import { usePolling } from '../usePolling';
import { FadeInView, PressableScale } from './anim';
import BotonesContacto from './BotonesContacto';
import { PedirCodigo, VerCodigo } from './CodigoPedido';
import { useConfirmar } from './Confirmacion';
import { publicarMiReputacion } from './HeaderConfiabilidad';
import { publicarTurno, useTurno } from './HeaderTurno';
import Icon, { IconName } from './Icon';
import type { DestinoRuta } from '../navTypes';
import { comoLlegar } from '../comoLlegar';
import { MapaSeguimiento } from './Mapa';
import { useMiPosicion } from '../ubicacion';
import MinutosRecogida from './MinutosRecogida';
import { FondoAccesoEntregas } from './SaludoInicio';
import ReportarPedido from './ReportarPedido';
import { Objetivo } from '../tutorial/Objetivo';

/** Lo que "Mis entregas" le pide al panel: recargar al deslizar hacia abajo. */
export type PanelDomiciliarioRef = { recargar: () => Promise<void> };

type Props = {
  ref?: Ref<PanelDomiciliarioRef>;
  /** Al tomar un pedido: la pantalla sube hasta el panel para mostrarlo en curso. */
  onTomado?: () => void;
};

function cop(n: number) {
  return '$' + Math.round(n).toLocaleString('es-CO');
}

/**
 * A dónde lleva «Cómo llegar»: al negocio antes de recoger (o al devolver o
 * llevar el efectivo), luego al cliente. Con el punto en el mapa, la ruta se
 * traza dentro de la app; sin él, solo con la dirección, se abre Google Maps.
 */
function destinoEntrega(p: Pedido, haciaNegocio: boolean): DestinoRuta | string {
  if (haciaNegocio) {
    const n = p.negocio;
    return n?.lat != null && n?.lng != null
      ? { punto: { lat: n.lat, lng: n.lng }, nombre: n.nombre, tipo: 'negocio', detalle: n.direccion, imagen: n.imagen }
      : `${n?.direccion ?? n?.nombre ?? ''}, Maicao, La Guajira`;
  }
  return p.entrega_ubicacion
    ? { punto: p.entrega_ubicacion, nombre: p.cliente?.name ?? 'Cliente', tipo: 'entrega', detalle: p.direccion_entrega }
    : `${p.direccion_entrega}, Maicao, La Guajira`;
}

/**
 * Panel de "Mis entregas", debajo del saludo: arriba las entregas
 * que lleva (la última que tomó primero) y debajo los pedidos disponibles para
 * recoger. Al tomar uno, ese sube a "en curso" y los demás disponibles quedan
 * debajo.
 */
export default function PanelDomiciliario({ ref, onTomado }: Props) {
  const { c, estadoColor } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth!.token;
  const toast = useToast();
  const confirmar = useConfirmar();
  const [disponibles, setDisponibles] = useState<Pedido[]>([]);
  const [entregas, setEntregas] = useState<Pedido[]>([]);
  // Vetado = no puedo tomar pedidos nuevos (baja confiabilidad).
  const [bloqueadoEfectivo, setBloqueadoEfectivo] = useState(false);
  const [vetado, setVetado] = useState(false);
  const [cargando, setCargando] = useState(true);
  // Pedido que voy a tomar: abre el modal para elegir los minutos.
  const [porTomar, setPorTomar] = useState<Pedido | null>(null);
  const [tomando, setTomando] = useState(false);
  // Entrega cuyo estado estoy cambiando: su botón muestra que va en curso.
  const [avanzando, setAvanzando] = useState<number | null>(null);

  /** Disponibles y mis entregas en curso; de paso, mi nivel para la topbar. */
  const traer = useCallback(async () => {
    getMiReputacion(token)
      .then(r => publicarMiReputacion(token, r))
      .catch(() => {});
    const [d, e] = await Promise.all([getDisponibles(token), getMisEntregas(token)]);
    return { d, e };
  }, [token]);

  const finalizados = useRef(new Set<number>());
  const aplicar = useCallback(
    ({ d, e }: Listas) => {
      setDisponibles(d.pedidos);
      setVetado(d.vetado);
      setBloqueadoEfectivo(d.bloqueado_por_efectivo);
      // El turno se cambia con la moto de la topbar: ahí se muestra.
      publicarTurno(token, d.en_turno, d.vetado);
      setEntregas(e.map(p => finalizados.current.has(p.id) ? { ...p, estado: 'entregado', entrega_fotos: null, entrega_ubicacion: null, direccion_entrega: '' } : p));
    },
    [token],
  );

  // La pantalla de carga solo sale al entrar: después (acciones, push, cada
  // 15 s) las listas se actualizan en su sitio, sin taparlas.
  const cargar = useCallback(
    () =>
      traer()
        .then(aplicar)
        .catch(err => toast.error('No pudimos cargar tus pedidos', messageFromError(err)))
        .finally(() => setCargando(false)),
    [traer, aplicar, toast],
  );

  useLectura(() => {
    cargar();
  }, [cargar]);
  usePolling(() => cargar(), 15000, ['disponibles', 'pedidos', 'reputacion', 'perfil']);
  // Solo en turno se ven los pedidos disponibles: al cambiarlo con la moto se recarga.
  const { enTurno, cambiando: cambiandoTurno, cambiar: cambiarTurno } = useTurno();
  const turnoVisto = useRef(enTurno);
  useEffect(() => {
    if (cambiandoTurno || turnoVisto.current === enTurno) return;
    turnoVisto.current = enTurno;
    cargar();
  }, [enTurno, cambiandoTurno, cargar]);
  useImperativeHandle(ref, () => ({ recargar: cargar }), [cargar]);

  /**
   * Trae las listas tras una acción y aplica el cambio con una animación.
   * Devuelve false si no hubo red (el siguiente refresco lo pone al día).
   */
  async function actualizarAnimado(): Promise<boolean> {
    try {
      const datos = await traer();
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
      aplicar(datos);
      return true;
    } catch {
      return false;
    }
  }

  async function onTomar(minutos: number) {
    const pedido = porTomar;
    if (!pedido) return;
    setTomando(true);
    try {
      await tomarPedido(token, pedido.id, minutos);
    } catch (e) {
      // Puede que otro lo haya tomado: se cierra y se refresca la lista.
      toast.error('No pudiste tomar el pedido', messageFromError(e, 'Puede que otro domiciliario lo haya tomado primero.'));
      setTomando(false);
      setPorTomar(null);
      cargar();
      return;
    }

    // El que elegí sube a "en curso" (arriba) y los demás disponibles bajan.
    if (!(await actualizarAnimado())) {
      setDisponibles(prev => prev.filter(p => p.id !== pedido.id));
    }
    setTomando(false);
    setPorTomar(null);
    onTomado?.();
    toast.exito('Pedido tomado', `Ve por él: dijiste que llegas en ${minutos} min.`);
  }

  async function onOcupado(id: number) {
    setAvanzando(id);
    try {
      await avisarOcupado(token, id);
      await actualizarAnimado();
      toast.exito('Le avisamos a la tienda', 'Sabe que estás ocupado y que pronto le llevas el efectivo.');
    } catch (e) {
      toast.error('No pudimos avisarle a la tienda', messageFromError(e));
    } finally { setAvanzando(null); }
  }

  async function onEnCamino(id: number, domicilioRecibido?: boolean) {
    setAvanzando(id);
    try {
      await marcarEnCamino(token, id, domicilioRecibido);
      await actualizarAnimado();
    } catch (e) {
      toast.error('No pudimos marcar que saliste', messageFromError(e));
    } finally {
      setAvanzando(null);
    }
  }

  /** Por transferencia: el negocio no me dio el domicilio. Salgo igual y queda anotado. */
  function onSinDomicilio(pedido: Pedido) {
    confirmar({ icono: 'alerta', titulo: '¿No te dieron el domicilio?',
      texto: `Pídeselo al negocio antes de salir: el cliente ya pagó los ${cop(pedido.costo_domicilio)} por transferencia. Si de todas formas no te lo dan, sal con el pedido y quedará anotado que el negocio te lo debe.`,
      puntos: [
        { icono: 'tienda', texto: 'Le avisamos al negocio y queda el reporte para Vitrina.' },
        { icono: 'check', texto: 'Cuando te lo paguen, toca «Ya me lo pagaron».' },
      ],
      textoBoton: 'Salir sin el domicilio', textoCancelar: 'Volver a pedirlo',
      accion: () => onEnCamino(pedido.id, false),
    });
  }

  function onDomicilioPagado(pedido: Pedido) {
    confirmar({ icono: 'efectivo', titulo: '¿Ya te pagaron el domicilio?',
      texto: `Confirma solo si el negocio ya te dio los ${cop(pedido.costo_domicilio)}.`,
      textoBoton: 'Sí, ya me lo pagaron', textoCancelar: 'Todavía no',
      accion: async () => {
        try { await confirmarDomicilioRecibido(token, pedido.id); await actualizarAnimado(); toast.info('Domicilio pagado', 'Quedó anotado que la tienda ya te lo pagó.'); }
        catch (e) { toast.error('No pudimos guardarlo', messageFromError(e)); }
      },
    });
  }

  async function onLlegada(id: number) {
    setAvanzando(id);
    try { await registrarLlegada(token, id); await actualizarAnimado(); toast.info('Le avisamos al cliente que llegaste', 'Llámalo o escríbele. Si en 5 minutos no sale, podrás marcar «Cliente no encontrado».'); }
    catch (e) { toast.error('No pudimos avisar que llegaste', messageFromError(e)); }
    finally { setAvanzando(null); }
  }

  function onClienteAusente(pedido: Pedido) {
    confirmar({ icono: 'alerta', titulo: '¿Cliente no encontrado?',
      texto: 'Avisaremos al cliente y al comercio. Debes devolver el pedido al comercio y esperar a que confirmen la devolución.',
      textoBoton: 'Cliente no encontrado', textoCancelar: 'Seguir intentando',
      accion: async () => {
        try { await clienteNoEncontrado(token, pedido.id); setEntregas(prev => prev.filter(p => p.id !== pedido.id)); await actualizarAnimado(); }
        catch (e) { toast.error('No pudimos reportarlo', messageFromError(e)); }
      },
    });
  }

  /** Si el código no es correcto, el error lo muestra el mismo campo. */
  async function onEntregar(id: number, codigo: string) {
    const pedido = entregas.find(p => p.id === id);
    await confirmarEntrega(token, id, codigo);
    finalizados.current.add(id);
    setEntregas(prev => prev.map(p => p.id === id ? { ...p, estado: 'entregado', entrega_ubicacion: null, entrega_fotos: null, direccion_entrega: '' } : p));
    await actualizarAnimado();
    // En efectivo, el pedido sigue abierto hasta que la tienda recibe su parte.
    if (pedido?.metodo_pago === 'efectivo') {
      toast.exito('¡Entregaste el pedido!', `Ahora lleva ${cop(pedido.subtotal)} a la tienda. Te quedas con el domicilio.`);
    } else {
      toast.exito('¡Entregaste el pedido!', 'Listo, ya terminaste esta entrega.');
    }
  }

  /** Solo se puede antes de recogerlo: por eso se confirma. */
  function onSoltar(pedido: Pedido) {
    confirmar({
      icono: 'moto',
      titulo: '¿Soltar este pedido?',
      texto: 'Volverá a estar disponible para otros domiciliarios.',
      textoBoton: 'Soltar pedido',
      textoCancelar: 'Seguir con él',
      peligro: true,
      accion: async () => {
        try {
          await soltarPedido(token, pedido.id);
          setEntregas(prev => prev.filter(p => p.id !== pedido.id));
          await actualizarAnimado();
          toast.info('Soltaste el pedido', 'Ya lo pueden tomar otros domiciliarios.');
        } catch (e) {
          toast.error('No pudiste soltar el pedido', messageFromError(e));
          cargar();
        }
      },
    });
  }

  if (cargando) {
    return <CargaMascota accion="ruta" texto="Buscando entregas" compacto />;
  }

  return (
    <>
      {/* Sin ubicación el cliente no lo ve en el mapa: va antes que todo. */}
      <AvisoUbicacion />
      {/* Lo que ya tomé va arriba: los disponibles quedan debajo. */}
      {entregas.length > 0 && (
        <>
          <Text style={styles.seccion}>Mis entregas en curso</Text>
          {entregas.map((p, i) => {
            const ec = estadoColor(p.estado);
            // Antes de recoger (o al devolver / llevar el efectivo) el destino es el negocio.
            const haciaNegocio = ['tomado', 'devolviendo', 'entregado'].includes(p.estado);
            const pago = resumenPago(p, c);
            return (
              <FadeInView key={p.id} delay={i * 50}>
                <View style={styles.entrega}>
                  {/* Encabezado: número del pedido y su estado. */}
                  <View style={styles.entregaHead}>
                    <View style={styles.entregaIcono}>
                      <Icon name="moto" size={18} color={c.goldText} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.eyebrow}>Pedido</Text>
                      <Text style={styles.entregaCodigo}>#{p.codigo}</Text>
                    </View>
                    <Text style={[styles.badge, { backgroundColor: ec.bg, color: ec.fg }]}>{p.estado_label}</Text>
                  </View>
                  <Progreso estado={p.estado} />
                  {p.estado === 'tomado' && !!p.minutos_recogida && (
                    <View style={styles.prometidoChip}>
                      <Icon name="reloj" size={13} color={c.goldText} />
                      <Text style={styles.prometidoChipTxt}>Prometiste recogerlo en {p.minutos_recogida} min</Text>
                    </View>
                  )}

                  {/* Lo primero después del encabezado: el mapa con «¿Cómo llegar?» y
                      el código, que es lo que más usa en la calle. */}
                  <MapaEntrega pedido={p} haciaNegocio={haciaNegocio} />
                  {/* Ya recogido: salir va justo debajo de «¿Cómo llegar al cliente?». */}
                  {p.estado === 'recogido' && (p.pide_confirmar_domicilio ? <>
                    <Text style={styles.pregunta}>Antes de salir: ¿el negocio te dio {cop(p.costo_domicilio)} del domicilio?</Text>
                    <Boton
                      icon="moto"
                      texto="Sí, me lo dio. Salir"
                      cargando={avanzando === p.id}
                      onPress={() => onEnCamino(p.id, true)}
                    />
                    <PressableScale style={styles.ausente} disabled={avanzando === p.id} onPress={() => onSinDomicilio(p)}>
                      <Text style={styles.soltarTxt}>No me lo dio</Text>
                    </PressableScale>
                  </> : (
                    <Boton
                      icon="moto"
                      texto="Salir / En camino"
                      cargando={avanzando === p.id}
                      onPress={() => onEnCamino(p.id)}
                    />
                  ))}

                  {/* El negocio confirma la recogida escribiendo este código. */}
                  {p.estado === 'tomado' && !!p.codigo_recogida && (
                    <VerCodigo
                      titulo="Código de recogida"
                      codigo={p.codigo_recogida}
                      ayuda="Dáselo al negocio para que te entregue el pedido."
                    />
                  )}
                  {p.estado === 'en_camino' && (
                    <PedirCodigo
                      titulo="Código de entrega"
                      ayuda="Pídeselo al cliente cuando le entregues el pedido."
                      textoBoton="Confirmar entrega"
                      onConfirmar={codigo => onEntregar(p.id, codigo)}
                    />
                  )}

                  {/* Ruta: de dónde sale y a dónde va; resalta la parada a la que voy ahora. */}
                  <View style={styles.ruta}>
                    <Parada
                      icono="tienda"
                      etiqueta={`${p.estado === 'devolviendo' ? 'Devolver en' : 'Recoger en'}${p.negocio?.desde_casa ? ' · casa del vendedor' : ''}`}
                      titulo={p.negocio?.nombre ?? 'Negocio'}
                      detalle={p.negocio?.direccion ?? 'Sin dirección'}
                      activa={haciaNegocio}
                    />
                    <View style={styles.rutaLinea} />
                    <Parada
                      icono="casa"
                      etiqueta="Entregar a"
                      titulo={p.cliente?.name ?? 'Cliente'}
                      detalle={p.direccion_entrega
                        ? `${p.direccion_entrega}${p.entrega_indicaciones ? `\nIndicaciones: ${p.entrega_indicaciones}` : ''}`
                        : undefined}
                      activa={!haciaNegocio}
                      hecha={p.estado === 'entregado'}
                    />
                  </View>

                  {['tomado', 'recogido', 'en_camino'].includes(p.estado) && Object.entries(p.entrega_fotos ?? {}).map(([tipo, url]) => (
                    <View key={`${p.id}-${tipo}`} style={styles.foto}>
                      <Text style={styles.eyebrow}>{tipo === 'frente' ? 'Frente de la casa' : `Calle hacia la ${tipo}`}</Text>
                      <ImagenConCarga source={{ uri: `${API_URL}${url}`, headers: { Authorization: `Bearer ${token}` }, cache: 'reload' }} resizeMethod="resize" style={styles.fotoImg} resizeMode="cover" />
                    </View>
                  ))}

                  {/* Pago: qué hacer con el dinero, y el desglose debajo. */}
                  <View style={[styles.pago, { backgroundColor: pago.bg }]}>
                    <View style={styles.pagoFila}>
                      <View style={[styles.pagoIcono, { backgroundColor: c.surface }]}>
                        <Icon name={pago.icono} size={17} color={pago.fg} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.pagoTitulo, { color: pago.fg }]}>{pago.titulo}</Text>
                        <Text style={styles.pagoTexto}>{pago.texto}</Text>
                      </View>
                      {!!pago.monto && <Text style={[styles.pagoMonto, { color: pago.fg }]}>{pago.monto}</Text>}
                    </View>
                    {p.efectivo_pendiente && <>
                      <Text style={[styles.pagoNota, bloqueadoEfectivo && { color: c.danger }]}>{bloqueadoEfectivo
                        ? 'Con menos de 70 puntos debes liquidar el efectivo antes de tomar otro domicilio.'
                        : 'Puedes seguir tomando domicilios mientras entregas el efectivo pendiente.'}</Text>
                      {p.puede_avisar_ocupado && (
                        <PressableScale style={styles.ocupado} disabled={avanzando === p.id} onPress={() => onOcupado(p.id)}>
                          {avanzando === p.id ? <ActivityIndicator color={c.textStrong} /> : <>
                            <Icon name="reloj" size={15} color={c.textStrong} />
                            <Text style={styles.ocupadoTxt}>Estoy un poco ocupado</Text>
                          </>}
                        </PressableScale>
                      )}
                      {!!p.efectivo_ocupado_at && (
                        <View style={[styles.fila, { marginTop: 10 }]}>
                          <Icon name="check" size={14} color={c.success} />
                          <Text style={[styles.pagoNota, { marginTop: 0, flex: 1 }]}>Ya avisaste al negocio que estás ocupado y pronto llevarás el efectivo.</Text>
                        </View>
                      )}
                    </>}
                    <View style={styles.desglose}>
                      <View style={styles.desgloseFila}>
                        <Text style={styles.desgloseTxt}>Productos</Text>
                        <Text style={styles.desgloseValor}>{cop(p.subtotal ?? p.total)}</Text>
                      </View>
                      <View style={styles.desgloseFila}>
                        <Text style={styles.desgloseTxt}>Domicilio</Text>
                        <Text style={styles.desgloseValor}>{cop(p.costo_domicilio ?? 0)}</Text>
                      </View>
                    </View>
                  </View>

                  {/* Antes de recoger se coordina con el negocio; después, con el cliente. */}
                  <Text style={[styles.eyebrow, styles.bloqueTitulo]}>{haciaNegocio ? 'Contacto del negocio' : 'Contacto del cliente'}</Text>
                  {haciaNegocio ? (
                    <BotonesContacto
                      telefono={p.negocio?.telefono}
                      mensaje={`Hola, soy el domiciliario de Vitrina que va por el pedido #${p.codigo}.`}
                      etiquetaLlamar="Llamar al negocio"
                    />
                  ) : (
                    <BotonesContacto
                      telefono={p.telefono_contacto}
                      mensaje={`Hola, soy tu domiciliario de Vitrina con el pedido #${p.codigo}.`}
                      etiquetaLlamar="Llamar al cliente"
                    />
                  )}

                  {p.negocio_debe_domicilio && (
                    <Boton icon="efectivo" texto="Ya me pagaron el domicilio" color={c.success} onPress={() => onDomicilioPagado(p)} />
                  )}
                  {p.estado === 'en_camino' && (!p.llegada_at ? (
                    <Boton icon="ubicacion" texto="Llegué al destino" cargando={avanzando === p.id} onPress={() => onLlegada(p.id)} />
                  ) : <>
                    {(p.segundos_para_reportar_ausencia ?? 300) > 0 && <Text style={styles.ayuda}>Contacta al cliente. Podrás reportar su ausencia en {Math.ceil((p.segundos_para_reportar_ausencia ?? 300) / 60)} min.</Text>}
                    <PressableScale
                      style={[styles.ausente, p.segundos_para_reportar_ausencia !== 0 && { opacity: 0.45 }]}
                      disabled={p.segundos_para_reportar_ausencia !== 0}
                      onPress={() => onClienteAusente(p)}>
                      <Text style={styles.soltarTxt}>Cliente no encontrado</Text>
                    </PressableScale>
                  </>)}
                  {p.estado !== 'entregado' && <Novedad pedido={p} onReportada={() => cargar()} />}

                  {/* Acciones de excepción, aparte y discretas. */}
                  <View style={styles.pie}>
                    {p.estado === 'tomado' && (
                      <PressableScale style={styles.pieBtn} onPress={() => onSoltar(p)}>
                        <Text style={styles.soltarTxt}>Soltar pedido</Text>
                      </PressableScale>
                    )}
                    <ReportarPedido id={p.id} objetivos={['cliente', 'negocio']} discreto />
                  </View>
                </View>
              </FadeInView>
            );
          })}
        </>
      )}

      <Objetivo id="entregas.panel">
      <Text style={styles.seccion}>
        Pedidos disponibles{!vetado && disponibles.length > 0 ? ` (${disponibles.length})` : ''}
      </Text>
      </Objetivo>
      {vetado ? (
        <View style={styles.vetado}>
          <Icon name="alerta" size={18} color={c.danger} />
          <Text style={styles.vetadoTxt}>
            Tu cuenta de domiciliario está suspendida por baja confiabilidad, así que no puedes tomar pedidos nuevos.
            Termina las entregas que llevas; un administrador revisará tu caso.
          </Text>
        </View>
      ) : bloqueadoEfectivo ? (
        <Text style={styles.vetadoTxt}>Entrega el efectivo pendiente en los negocios y espera su confirmación para tomar otro domicilio. Tu confiabilidad es menor de 70 puntos.</Text>
      ) : !enTurno ? (
        <View style={styles.card}>
          <Text style={styles.pedidoId}>Estás fuera de turno</Text>
          <Text style={styles.lineaSub}>Entra en turno para ver los pedidos y que te lleguen los avisos.</Text>
          <PressableScale
            style={[styles.tomarBtn, styles.btnFila]}
            accessibilityRole="button"
            disabled={cambiandoTurno}
            onPress={() => cambiarTurno(true)}>
            {cambiandoTurno ? <ActivityIndicator size="small" color={c.onAccent} /> : <Icon name="moto" size={16} color={c.onAccent} />}
            <Text style={styles.tomarTxt}>Entrar en turno</Text>
          </PressableScale>
          <Text style={styles.turnoPista}>Para salir, mantén presionada la moto de arriba.</Text>
        </View>
      ) : disponibles.length === 0 ? (
        <Text style={styles.vacio}>No hay pedidos disponibles ahora.</Text>
      ) : (
        disponibles.map((p, i) => (
          <FadeInView key={p.id} delay={i * 50}>
            <DisponibleCard pedido={p} onTomar={() => setPorTomar(p)} />
          </FadeInView>
        ))
      )}

      {/* Módulo aparte con las entregas que ya completé. */}
      <PressableScale
        style={styles.entregados}
        onPress={() => navigationRef.isReady() && navigationRef.navigate('PedidosEntregados')}>
        <FondoAccesoEntregas />
        <Icon name="check" size={22} color={c.success} />
        <View style={{ flex: 1 }}>
          <Text style={styles.entregadosTitulo}>Pedidos entregados</Text>
          <Text style={styles.entregadosSub}>Revisa las entregas que ya completaste</Text>
        </View>
        <Icon name="chevron" size={20} color={c.chevron} />
      </PressableScale>

      <MinutosRecogida
        pedido={porTomar}
        enviando={tomando}
        onCerrar={() => setPorTomar(null)}
        onAceptar={onTomar}
      />
    </>
  );
}

/**
 * Mapa de la entrega: el negocio, la puerta del cliente y mi moto (la última
 * lectura del GPS que comparto), con «¿Cómo llegar?» debajo: la ruta dentro de
 * la app al negocio antes de recoger, luego al cliente.
 */
function MapaEntrega({ pedido: p, haciaNegocio }: { pedido: Pedido; haciaNegocio: boolean }) {
  const { c } = useTheme();
  const styles = useStyles();
  const posicion = useMiPosicion();
  const n = p.negocio;
  const negocio = n?.lat != null && n?.lng != null ? { punto: { lat: n.lat, lng: n.lng }, nombre: n.nombre, imagen: n.imagen } : null;
  const entrega = p.entrega_ubicacion ?? null;
  const yo = posicion ? { lat: posicion.lat, lng: posicion.lng, hace_segundos: Math.round((Date.now() - posicion.at) / 1000) } : null;

  return (
    <View style={styles.mapaEntrega}>
      {(negocio || entrega || yo) && (
        <View style={styles.mapaMarco}>
          <MapaSeguimiento alto={210} encuadrar domiciliario={yo} negocio={negocio} entrega={entrega} />
        </View>
      )}
      <PressableScale
        style={styles.comoLlegar}
        accessibilityRole="button"
        onPress={() => comoLlegar(destinoEntrega(p, haciaNegocio), { modo: 'moto' })}>
        <Icon name="mapa" size={18} color={c.onAccent} />
        <Text style={styles.comoLlegarTxt}>{haciaNegocio ? '¿Cómo llegar al negocio?' : '¿Cómo llegar al cliente?'}</Text>
      </PressableScale>
    </View>
  );
}

type Listas = { d: Awaited<ReturnType<typeof getDisponibles>>; e: Pedido[] };

/** Motivos rápidos para justificar una demora. */
const NOVEDADES = ['Lluvia fuerte', 'Tráfico o vía cerrada', 'Problema con la moto', 'El negocio no lo tenía listo', 'No encuentro la dirección'];

/**
 * Reportar una novedad de una entrega en curso: el cliente y el negocio la
 * ven, y una demora justificada no resta confiabilidad.
 */
function Novedad({ pedido, onReportada }: { pedido: Pedido; onReportada: () => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const toast = useToast();
  const [abierto, setAbierto] = useState(false);
  const [otra, setOtra] = useState('');

  async function enviar(texto: string) {
    if (!texto.trim()) return;
    try {
      await reportarNovedad(auth!.token, pedido.id, texto.trim());
      toast.exito('Novedad reportada', 'El cliente ya la puede ver.');
      setAbierto(false);
      setOtra('');
      onReportada();
    } catch (e) {
      toast.error('No pudimos reportar la novedad', messageFromError(e));
    }
  }

  return (
    <View>
      {!!pedido.novedad && (
        <View style={styles.novedadActual}>
          <Icon name="alerta" size={14} color={c.warning} />
          <Text style={styles.novedadActualTxt}>Novedad: {pedido.novedad}</Text>
        </View>
      )}
      {abierto ? (
        <View style={styles.novedadCaja}>
          <Text style={styles.minLabel}>¿Qué está pasando?</Text>
          <View style={styles.chips}>
            {NOVEDADES.map(n => (
              <PressableScale key={n} style={styles.chip} onPress={() => enviar(n)}>
                <Text style={styles.chipTxt}>{n}</Text>
              </PressableScale>
            ))}
          </View>
          <View style={styles.otraFila}>
            <TextInput
              style={styles.otraInput}
              value={otra}
              onChangeText={setOtra}
              placeholder="Otra cosa…"
              placeholderTextColor={c.mutedSoft}
              maxLength={255}
            />
            <PressableScale style={styles.otraBtn} onPress={() => enviar(otra)}>
              <Text style={styles.otraBtnTxt}>Enviar</Text>
            </PressableScale>
          </View>
          <PressableScale onPress={() => setAbierto(false)}>
            <Text style={styles.cancelar}>Cancelar</Text>
          </PressableScale>
        </View>
      ) : (
        <PressableScale style={styles.novedadLink} onPress={() => setAbierto(true)}>
          <Icon name="reloj" size={14} color={c.goldText} />
          <Text style={styles.novedadLinkTxt}>{pedido.novedad ? 'Cambiar novedad' : '¿Te vas a demorar? Reporta una novedad'}</Text>
        </PressableScale>
      )}
    </View>
  );
}

/** Qué hacer con el dinero de una entrega, con su tono de color. */
function resumenPago(p: Pedido, c: Colores): { titulo: string; texto: string; monto?: string; icono: IconName; fg: string; bg: string } {
  if (p.efectivo_pendiente) {
    return { titulo: 'Efectivo pendiente', texto: 'Entrégalo al negocio y espera su confirmación.', icono: 'efectivo', fg: c.warning, bg: c.warningSoft };
  }
  if (p.estado === 'devolviendo') {
    return { titulo: 'Devolución pendiente', texto: 'Devuelve el pedido al comercio y espera su confirmación para cerrar la entrega.', icono: 'caja', fg: c.info, bg: c.infoSoft };
  }
  if (p.cobrar > 0) {
    // Con qué billete dijo que paga: el cambio que hay que llevar.
    const texto = p.paga_con != null && p.paga_con > p.cobrar
      ? `En efectivo, al entregar. Paga con ${cop(p.paga_con)}: lleva ${cop(p.paga_con - p.cobrar)} de cambio.`
      : 'En efectivo, al entregar. Dijo que paga con el valor exacto.';
    return { titulo: 'Cobrar al cliente', texto, monto: cop(p.cobrar), icono: 'efectivo', fg: c.goldText, bg: c.accentSoft };
  }
  // Solo llega aquí con la transferencia ya confirmada por el negocio.
  const domicilio = p.domicilio_lo_entrega_negocio && p.costo_domicilio > 0
    ? p.negocio_debe_domicilio
      ? ` El negocio aún te debe ${cop(p.costo_domicilio)} del domicilio.`
      : p.domicilio_recibido
        ? ` El negocio te entregó ${cop(p.costo_domicilio)} del domicilio al recoger.`
        : ` Al recoger, el negocio te entrega ${cop(p.costo_domicilio)} del domicilio.`
    : '';
  return { titulo: 'No cobrar', texto: `Pagado por transferencia y confirmado por el negocio: no le cobres nada al cliente.${domicilio}`, icono: 'banco', fg: c.success, bg: c.successSoft };
}

const PASOS = [
  { estado: 'tomado', label: 'Tomado' },
  { estado: 'recogido', label: 'Recogido' },
  { estado: 'en_camino', label: 'En camino' },
  { estado: 'entregado', label: 'Entregado' },
];

/** Barra de pasos de la entrega; no se muestra en una devolución. */
function Progreso({ estado }: { estado: string }) {
  const styles = useStyles();
  const actual = PASOS.findIndex(s => s.estado === estado);
  if (actual < 0) return null;
  return (
    <View style={styles.pasos}>
      {PASOS.map((s, i) => (
        <View key={s.estado} style={{ flex: 1 }}>
          <View style={[styles.pasoBarra, i <= actual && styles.pasoBarraHecha]} />
          <Text style={[styles.pasoTxt, i === actual && styles.pasoTxtActual]} numberOfLines={1}>{s.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** Una parada de la ruta (negocio o cliente). */
function Parada({ icono, etiqueta, titulo, detalle, activa, hecha }: {
  icono: IconName; etiqueta: string; titulo: string; detalle?: string; activa: boolean; hecha?: boolean;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.parada}>
      <View style={[styles.paradaIcono, activa && styles.paradaIconoActiva, hecha && { backgroundColor: c.successSoft, borderColor: c.successSoft }]}>
        <Icon name={hecha ? 'check' : icono} size={15} color={hecha ? c.success : activa ? c.goldText : c.muted} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.eyebrow, activa && { color: c.goldText }]}>{etiqueta}</Text>
        <Text style={styles.paradaTitulo} numberOfLines={2}>{titulo}</Text>
        {!!detalle && <Text style={styles.paradaDetalle}>{detalle}</Text>}
      </View>
    </View>
  );
}

function Boton({
  texto,
  onPress,
  icon,
  color,
  cargando,
}: {
  texto: string;
  onPress: () => void;
  icon?: IconName;
  color?: string;
  /** Mientras se envía: ruedita dentro del botón (la tarjeta sigue a la vista). */
  cargando?: boolean;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <PressableScale
      style={[styles.btn, styles.btnFila, { backgroundColor: color ?? c.brand }]}
      onPress={onPress}
      disabled={cargando}>
      {cargando ? (
        <ActivityIndicator color={c.onBrand} />
      ) : (
        <>
          {icon && <Icon name={icon} size={16} color={c.onBrand} />}
          <Text style={styles.btnTxt}>{texto}</Text>
        </>
      )}
    </PressableScale>
  );
}

function DisponibleCard({ pedido, onTomar }: { pedido: Pedido; onTomar: () => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.card, styles.bordeAmbar]}>
      <View style={styles.cardHead}>
        <Text style={styles.pedidoId}>Pedido #{pedido.codigo}</Text>
        <Text style={styles.total}>{cop(pedido.total)}</Text>
      </View>
      <View style={[styles.linea, styles.fila]}>
        <Icon name="tienda" size={14} color={c.text} />
        <Text style={[styles.linea, { flex: 1 }]}>{pedido.negocio?.nombre}</Text>
      </View>
      <View style={[styles.lineaSub, styles.fila]}>
        <Icon name="ubicacion" size={13} color={c.mutedSoft} />
        <Text style={[styles.lineaSub, { flex: 1 }]}>{pedido.negocio?.direccion ?? 'Sin dirección'}</Text>
      </View>
      <View style={[styles.linea, styles.fila]}>
        <Icon name="casa" size={14} color={c.text} />
        <Text style={[styles.linea, { flex: 1 }]}>{textoEntrega(pedido)}</Text>
      </View>
      <Text style={styles.lineaSub}>
        {pedido.items.length} {pedido.items.length === 1 ? 'producto' : 'productos'} · Domicilio {cop(pedido.costo_domicilio ?? 0)} ·{' '}
        {pedido.metodo_pago === 'efectivo' ? textoCobro(pedido) : 'ya pagado'}
      </Text>
      {/* Abre el modal para elegir en cuántos minutos lo recojo. */}
      <PressableScale style={[styles.tomarBtn, styles.btnFila]} onPress={onTomar}>
        <Icon name="moto" size={16} color={c.onAccent} />
        <Text style={styles.tomarTxt}>Tomar pedido</Text>
      </PressableScale>
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  seccion: { fontSize: 16, fontFamily: font.displaySemi, color: c.textStrong, marginTop: 18, marginBottom: 8 },
  card: {
    backgroundColor: c.surface, borderRadius: radius.md, padding: 14, marginBottom: 10, ...shadow.low,
  },
  bordeAmbar: { borderLeftWidth: 4, borderLeftColor: c.accent },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  pedidoId: { fontSize: 15, fontFamily: font.bold, color: c.textStrong },
  total: { fontFamily: font.bold, color: c.textStrong },
  badge: {
    fontSize: 11, fontFamily: font.bold, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, overflow: 'hidden',
  },
  linea: { color: c.text, marginTop: 4, fontSize: 14, fontFamily: font.regular },
  lineaSub: { color: c.mutedSoft, marginTop: 4, fontSize: 13, fontFamily: font.regular },
  minLabel: { fontSize: 11, color: c.muted, marginBottom: 4, fontFamily: font.regular },
  tomarBtn: { backgroundColor: c.accent, borderRadius: radius.sm, paddingVertical: 13, marginTop: 12, ...shadow.gold },
  tomarTxt: { color: c.onAccent, fontFamily: font.bold },
  turnoPista: { color: c.muted, fontSize: 12, fontFamily: font.regular, textAlign: 'center', marginTop: 10 },
  soltarTxt: { color: c.danger, fontFamily: font.semibold, fontSize: 14 },
  btn: { borderRadius: radius.sm, paddingVertical: 13, alignItems: 'center', marginTop: 12 },
  btnFila: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  btnTxt: { color: c.onBrand, fontFamily: font.bold },
  vacio: { color: c.muted, fontSize: 14, fontFamily: font.regular },
  entregados: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, marginTop: 22, marginBottom: 12,
  },
  entregadosTitulo: { fontSize: 15, fontFamily: font.bold, color: c.textStrong },
  entregadosSub: { color: c.muted, fontSize: 13, marginTop: 2, fontFamily: font.regular },
  vetado: {
    flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: c.dangerSoft,
    borderRadius: radius.md, padding: 14,
  },
  vetadoTxt: { flex: 1, color: c.danger, fontFamily: font.medium, fontSize: 14, lineHeight: 20 },
  novedadActual: {
    flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.warningSoft,
    borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 7, marginTop: 10,
  },
  novedadActualTxt: { flex: 1, color: c.warning, fontSize: 13, fontFamily: font.medium },
  novedadLink: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, paddingVertical: 4 },
  novedadLinkTxt: { color: c.goldText, fontSize: 13, fontFamily: font.semibold },
  novedadCaja: { marginTop: 10, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.pill,
    paddingHorizontal: 12, paddingVertical: 7,
  },
  chipTxt: { color: c.text, fontSize: 13, fontFamily: font.medium },
  otraFila: { flexDirection: 'row', gap: 8, marginTop: 10 },
  otraInput: {
    flex: 1, borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.sm,
    paddingHorizontal: 12, paddingVertical: 8, color: c.textStrong, fontFamily: font.regular,
  },
  otraBtn: { backgroundColor: c.brand, borderRadius: radius.sm, paddingHorizontal: 16, justifyContent: 'center' },
  otraBtnTxt: { color: c.onBrand, fontFamily: font.bold },
  cancelar: { color: c.muted, fontSize: 13, marginTop: 10, fontFamily: font.medium },
  // Tarjeta de una entrega en curso.
  entrega: {
    backgroundColor: c.surface, borderRadius: radius.lg, padding: 16, marginBottom: 14,
    borderWidth: 1, borderColor: c.border, ...shadow.soft,
  },
  entregaHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  entregaIcono: {
    width: 40, height: 40, borderRadius: radius.pill, backgroundColor: c.accentSoft,
    alignItems: 'center', justifyContent: 'center',
  },
  entregaCodigo: { fontSize: 17, fontFamily: font.display, color: c.textStrong, letterSpacing: 0.3 },
  eyebrow: { fontSize: 11, fontFamily: font.semibold, color: c.muted, textTransform: 'uppercase', letterSpacing: 0.8 },
  bloqueTitulo: { marginTop: 16 },
  pasos: { flexDirection: 'row', gap: 6, marginTop: 16 },
  pasoBarra: { height: 4, borderRadius: radius.pill, backgroundColor: c.surface2 },
  pasoBarraHecha: { backgroundColor: c.accent },
  pasoTxt: { fontSize: 11, fontFamily: font.medium, color: c.mutedSoft, marginTop: 6 },
  pasoTxtActual: { color: c.textStrong, fontFamily: font.semibold },
  prometidoChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 12,
    backgroundColor: c.accentSoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5,
  },
  prometidoChipTxt: { color: c.goldText, fontSize: 12, fontFamily: font.semibold },
  ruta: { marginTop: 16, backgroundColor: c.surface2, borderRadius: radius.md, padding: 14 },
  rutaLinea: { width: 2, height: 14, marginLeft: 16, marginVertical: 4, borderRadius: 1, backgroundColor: c.borderStrong },
  parada: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  paradaIcono: {
    width: 34, height: 34, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.surface, borderWidth: 1, borderColor: c.border,
  },
  paradaIconoActiva: { backgroundColor: c.accentSoft, borderColor: c.accent },
  paradaTitulo: { fontSize: 15, fontFamily: font.semibold, color: c.textStrong, marginTop: 2 },
  paradaDetalle: { fontSize: 13, fontFamily: font.regular, color: c.muted, marginTop: 2, lineHeight: 18 },
  mapaEntrega: { marginTop: 16 },
  mapaMarco: { borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: c.border },
  comoLlegar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 10,
    backgroundColor: c.accent, borderRadius: radius.md, paddingVertical: 13, minHeight: 48, ...shadow.gold,
  },
  comoLlegarTxt: { color: c.onAccent, fontSize: 15, fontFamily: font.bold },
  foto: { marginTop: 14, gap: 6 },
  fotoImg: { width: '100%', height: 180, borderRadius: radius.md, backgroundColor: c.surface2 },
  pago: { marginTop: 12, borderRadius: radius.md, padding: 14 },
  pagoFila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pagoIcono: { width: 34, height: 34, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  pagoTitulo: { fontSize: 15, fontFamily: font.bold },
  pagoTexto: { fontSize: 13, fontFamily: font.regular, color: c.text, marginTop: 2, lineHeight: 18 },
  pagoMonto: { fontSize: 17, fontFamily: font.display },
  pagoNota: { fontSize: 13, fontFamily: font.medium, color: c.text, marginTop: 12, lineHeight: 18 },
  desglose: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: c.border, gap: 4 },
  desgloseFila: { flexDirection: 'row', justifyContent: 'space-between' },
  desgloseTxt: { fontSize: 13, fontFamily: font.regular, color: c.muted },
  desgloseValor: { fontSize: 13, fontFamily: font.semibold, color: c.textStrong },
  ocupado: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 12,
    backgroundColor: c.surface, borderRadius: radius.sm, paddingVertical: 11, minHeight: 44,
  },
  ocupadoTxt: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14 },
  ayuda: { color: c.muted, marginTop: 12, fontSize: 13, fontFamily: font.regular, textAlign: 'center' },
  pregunta: { color: c.text, marginTop: 14, fontSize: 14, fontFamily: font.semibold, textAlign: 'center' },
  ausente: {
    alignItems: 'center', paddingVertical: 11, marginTop: 8, borderRadius: radius.sm,
    borderWidth: 1, borderColor: c.danger,
  },
  pie: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', columnGap: 8,
    marginTop: 14, borderTopWidth: 1, borderTopColor: c.border,
  },
  pieBtn: { paddingVertical: 14, paddingHorizontal: 12 },
}));
