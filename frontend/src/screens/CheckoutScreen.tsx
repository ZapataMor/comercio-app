import { useLectura, useLecturaEnFoco } from '../useLectura';
import FotosDireccion, { FOTOS_OBLIGATORIAS, fotosCompletas } from '../components/FotosDireccion';
import { FotosDireccion as Fotos } from '../api';
import { barrioValido, limpiarIndicaciones, limpiarTextoDireccion, MAX_INDICACIONES } from '../direccion';
import CamposDireccion from '../components/CamposDireccion';
import { normalizarDireccion } from '../direccion';
import { direccionValida, errorDireccion, telefonoValido, errorTelefono } from '../direccion';
import EditarDireccion from '../components/EditarDireccion';
import SelectorUbicacion from '../components/SelectorUbicacion';
import { textoCantidad } from '../cantidades';
import { billetesPara } from '../billetes';
import { CommonActions } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useEnVivo } from '../usePolling';
import {
  ActivityIndicator,
  LayoutChangeEvent,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  ClienteDireccion,
  Coordenadas,
  DescuentoCliente,
  crearClienteDireccion,
  getCatalogo,
  getClienteDirecciones,
  getEstadoNegocio,
  getTarifaDomicilio,
  nuevaClaveIntento,
  rebajaCliente,
  TipoEntrega,
} from '../api';
import { useAuth } from '../AuthContext';
import { useCart } from '../CartContext';
import { usePedidoPendiente } from '../PedidoPendienteContext';
import { detalleOpciones, precioLinea } from '../opcionesProducto';
import { FadeInView, PressableScale } from '../components/anim';
import BarrioSelect from '../components/BarrioSelect';
import { useConfirmar } from '../components/Confirmacion';
import FieldError from '../components/FieldError';
import Icon from '../components/Icon';
import { descartarOnda, lanzarOnda, prepararOnda } from '../components/OndaAgua';
import PedidoEnviado from '../components/PedidoEnviado';
import { FieldErrors, fieldErrorsFromError, messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { useEstadoPantalla } from '../recordarPantallas';
import { font, makeStyles, radius, useTheme } from '../theme';
import { DesplazableTutorial, Objetivo, useDesplazableTutorial } from '../tutorial/Objetivo';
import { useToast } from '../Toast';

type Props = NativeStackScreenProps<RootStackParamList, 'Checkout'>;
type SeleccionUbicacion = number | 'nueva' | null;

function cop(n: number) {
  return '$' + Math.round(n).toLocaleString('es-CO');
}

function textoUbicacion(ubicacion: Pick<ClienteDireccion, 'direccion' | 'barrio'>) {
  return `${ubicacion.direccion} - Barrio ${ubicacion.barrio}`;
}

/** Orden en que se revisan los errores: el primero es al que se lleva al cliente. */
const ORDEN_ERRORES = ['ubicacion', 'nuevaDireccion', 'nuevoBarrio', 'indicaciones', 'mapa', 'fotos', 'telefono', 'pago', 'paga_con'];

export default function CheckoutScreen({ navigation }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  // El tutorial baja hasta el teléfono, el pago y el botón de confirmar.
  const tutorialScroll = useDesplazableTutorial();
  const { auth, actualizarUsuario } = useAuth();
  const cart = useCart();
  const envio = usePedidoPendiente();
  const toast = useToast();
  const pedirConfirmacion = useConfirmar();
  const [direcciones, setDirecciones] = useState<ClienteDireccion[]>([]);
  // Lo que va llenando sobrevive a una recarga de la app de desarrollo.
  const [seleccion, setSeleccion] = useEstadoPantalla<SeleccionUbicacion>('seleccion', null);
  const [cargandoDirecciones, setCargandoDirecciones] = useState(true);
  const [nuevaDireccion, setNuevaDireccion] = useEstadoPantalla('nuevaDireccion', '');
  const [nuevoBarrio, setNuevoBarrio] = useEstadoPantalla('nuevoBarrio', '');
  const [nuevoNombre, setNuevoNombre] = useEstadoPantalla('nuevoNombre', '');
  const [nuevasIndicaciones, setNuevasIndicaciones] = useEstadoPantalla('nuevasIndicaciones', '');
  const [fotos, setFotos] = useState<Fotos>({});
  const [nuevoPunto, setNuevoPunto] = useState<Coordenadas | null>(null);
  const [editandoDireccion, setEditandoDireccion] = useState<ClienteDireccion | null>(null);
  // Telefono guardado en el perfil del cliente (se pidio al registrarse).
  const telefonoGuardado = auth?.user.telefono?.trim() || null;
  const [usarOtroTelefono, setUsarOtroTelefono] = useEstadoPantalla('usarOtroTelefono', !telefonoGuardado);
  const [telefono, setTelefono] = useEstadoPantalla('telefono', '');
  const [pago, setPago] = useEstadoPantalla('pago', 'efectivo');
  // Efectivo: con qué billete paga (null = el valor exacto); «Otro valor» se escribe.
  const [pagaCon, setPagaCon] = useEstadoPantalla<number | null>('pagaCon', null);
  const [otroBillete, setOtroBillete] = useEstadoPantalla('otroBillete', false);
  const [textoBillete, setTextoBillete] = useEstadoPantalla('textoBillete', '');
  const [enviando, setEnviando] = useState(false);
  const [errores, setErrores] = useState<FieldErrors>({});
  // Tarifa vigente del domicilio (la confirma el servidor al crear el pedido).
  const [domicilio, setDomicilio] = useState<number | null>(null);
  const [tarifaFallo, setTarifaFallo] = useState(false);
  // A domicilio o para recoger en la tienda. Sin domicilio (la tienda no lo
  // hace o algún producto no se lleva) solo queda recoger.
  const [tipoEntrega, setTipoEntrega] = useEstadoPantalla<TipoEntrega>('tipoEntrega', 'domicilio');
  const [tienda, setTienda] = useState<{ haceDomicilios: boolean; direccion: string | null; descuento: DescuentoCliente | null } | null>(null);
  const sinDomicilio = cart.items.filter(i => i.domicilio === false);
  const motivoSinDomicilio = tienda && !tienda.haceDomicilios
    ? `${cart.negocioNombre ?? 'Esta tienda'} no hace domicilios.`
    : sinDomicilio.length
      ? `${sinDomicilio.length === 1 ? `«${sinDomicilio[0].nombre}» no se lleva` : `${sinDomicilio.length} productos no se llevan`} a domicilio.`
      : null;
  const aDomicilio = tipoEntrega === 'domicilio' && !motivoSinDomicilio;
  const costoEntrega = aDomicilio ? domicilio : 0;
  // Cliente preferencial de esta tienda: su porcentaje sobre los productos (no sobre el domicilio).
  const rebaja = rebajaCliente(cart.total, tienda?.descuento?.porcentaje);
  const totalConDomicilio = cart.total - rebaja + (costoEntrega ?? 0);
  const billetes = costoEntrega == null ? [] : billetesPara(totalConDomicilio);
  // Dónde queda cada parte del formulario, para llevar al cliente al primer error.
  const posiciones = useRef<Record<string, { y: number; dentroDe?: string }>>({});
  const anotar = (clave: string, dentroDe?: string) => (e: LayoutChangeEvent) => {
    posiciones.current[clave] = { y: e.nativeEvent.layout.y, dentroDe };
  };
  // Un mismo intento de compra conserva su clave aunque se reintente por un
  // corte de red: el servidor devuelve el pedido ya creado en vez de duplicarlo.
  const claveIntento = useRef(nuevaClaveIntento());
  const navegando = useRef<number | null>(null);
  const confirmadoAlEntrar = useRef(envio.confirmado?.id);
  const consumirConfirmado = envio.consumirConfirmado;
  // El pedido se envió desde aquí: mientras el servidor responde se queda el
  // formulario con el botón cargando; si tarda, pasa a «Enviando tu pedido».
  const [enviadoAqui, setEnviadoAqui] = useState(false);
  const [esperaLarga, setEsperaLarga] = useState(false);
  // Lo que muestra «¡Pedido enviado!»: se guarda al enviar, antes de vaciar el carrito.
  const resumenEnvio = useRef<{ total: number; entrega: TipoEntrega; pago: string } | null>(null);
  // De dónde sale la onda de agua: el centro del botón de confirmar.
  const botonRef = useRef<View>(null);
  const origenOnda = useRef<{ x: number; y: number } | null>(null);

  // Antes de pintar: la onda tapa la pantalla en el mismo cuadro en que el
  // carrito queda vacío. El detalle del pedido se abre detrás de «¡Pedido
  // enviado!» cuando la onda ya pasó: montar esas pantallas mientras cruza la
  // trababa en los teléfonos más lentos.
  useLayoutEffect(() => {
    const p = envio.confirmado;
    if (!p || navegando.current === p.id) return;
    consumirConfirmado();
    if (p.id === confirmadoAlEntrar.current) return;
    navegando.current = p.id;
    const resumen = resumenEnvio.current;
    lanzarOnda({
      origen: origenOnda.current,
      contenido: <PedidoEnviado negocio={p.negocioNombre} total={resumen?.total} entrega={resumen?.entrega} pago={resumen?.pago} />,
      trasLaOnda: () => navigation.dispatch(CommonActions.reset({ index: 2, routes: [
        { name: 'Explorar' },
        { name: 'MisPedidos' },
        { name: 'PedidoDetalle', params: { id: p.id } },
      ] })),
    });
  }, [envio.confirmado, navigation, consumirConfirmado]);

  const rechazado = !!envio.pendiente?.error;
  useEffect(() => {
    if (!rechazado) return;
    setEnviadoAqui(false);
    descartarOnda();
  }, [rechazado]);

  useEffect(() => {
    if (!enviadoAqui) return;
    const id = setTimeout(() => setEsperaLarga(true), 2500);
    return () => clearTimeout(id);
  }, [enviadoAqui]);

  const enEspera = envio.cargando || (!!envio.pendiente && (rechazado || !enviadoAqui || esperaLarga));
  // En «Enviando tu pedido» la onda sale de esa pantalla: se toma otra foto.
  const fotoDeEspera = enEspera && !!envio.pendiente && !rechazado;
  useEffect(() => {
    if (!fotoDeEspera) return;
    origenOnda.current = null;
    const id = setTimeout(prepararOnda, 400);
    return () => clearTimeout(id);
  }, [fotoDeEspera]);

  const cargarTarifa = useCallback(() => {
    if (!auth?.token) return;
    setTarifaFallo(false);
    getTarifaDomicilio(auth.token)
      .then(setDomicilio)
      .catch(() => {
        setDomicilio(null);
        setTarifaFallo(true);
      });
  }, [auth?.token]);

  useLectura(cargarTarifa, [cargarTarifa]);
  useEnVivo(['ajustes'], cargarTarifa);

  const negocioEntrega = cart.negocioId;
  useLectura(() => {
    if (!auth?.token || !negocioEntrega) return;
    // Solo se necesita el negocio: sin productos (ids vacío) la respuesta es liviana.
    getCatalogo(auth.token, negocioEntrega, { ids: [] })
      .then(r => setTienda({ haceDomicilios: r.negocio.hace_domicilios !== false, direccion: r.negocio.direccion ?? null, descuento: r.negocio.mi_descuento ?? null }))
      .catch(() => {});
  }, [auth?.token, negocioEntrega]);

  // Transferencia solo si el negocio dejó cuentas donde recibirla.
  const [aceptaTransferencia, setAceptaTransferencia] = useState<boolean | null>(null);
  const negocioCarrito = cart.negocioId;
  useLectura(() => {
    if (!auth?.token || !negocioCarrito) return;
    getEstadoNegocio(auth.token, negocioCarrito)
      .then(e => {
        setAceptaTransferencia(!!e.acepta_transferencia);
        if (!e.acepta_transferencia) setPago(p => (p === 'transferencia' ? 'efectivo' : p));
      })
      .catch(() => setAceptaTransferencia(null));
  }, [auth?.token, negocioCarrito]);

  /**
   * Marca los errores y lleva la pantalla hasta el primero, con un aviso: si
   * el error queda arriba y fuera de la vista, parece que el botón no hizo nada.
   */
  function mostrarErrores(campos: FieldErrors) {
    setErrores(campos);
    const primero = ORDEN_ERRORES.find(k => campos[k]) ?? Object.keys(campos)[0];
    if (!primero) return;
    toast.error('Falta algo para pedir', campos[primero]);
    const pos = posiciones.current[primero] ?? posiciones.current[primero === 'paga_con' ? 'pago' : 'ubicacion'];
    const base = pos?.dentroDe ? posiciones.current[pos.dentroDe]?.y ?? 0 : 0;
    tutorialScroll.scrollRef.current?.scrollTo({ y: Math.max(0, base + (pos?.y ?? 0) - 90), animated: true });
  }

  function limpiarError(campo: string) {
    setErrores(prev => {
      const next = { ...prev };
      delete next[campo];
      return next;
    });
  }

  useLecturaEnFoco(useCallback(() => {
    let activo = true;

    async function cargarDirecciones() {
      if (!auth?.token) return;
      try {
        const lista = await getClienteDirecciones(auth.token);
        if (!activo) return;
        setDirecciones(lista);
        const principal = lista.find(d => d.es_principal) ?? lista[0];
        setSeleccion(prev => prev === 'nueva' || lista.some(d => d.id === prev) ? prev : principal?.id ?? 'nueva');
      } catch (e) {
        if (activo) {
          setSeleccion('nueva');
          toast.error('No pudimos cargar tus direcciones', messageFromError(e, 'Intenta de nuevo.'));
        }
      } finally {
        if (activo) setCargandoDirecciones(false);
      }
    }

    cargarDirecciones();
    return () => {
      activo = false;
    };
  }, [auth?.token, toast, setSeleccion]));

  const ubicacionSeleccionada = useMemo(
    () => direcciones.find(d => d.id === seleccion) ?? null,
    [direcciones, seleccion],
  );

  const telefonoContacto = usarOtroTelefono ? telefono.trim() : telefonoGuardado ?? '';

  async function confirmar() {
    if (enviando || envio.pendiente || envio.cargando) return;
    setErrores({});
    if (!cart.items.length) {
      toast.info('Tu carrito está vacío', 'Agrega los productos que quieras pedir.');
      navigation.navigate('Carrito');
      return;
    }
    if (cart.cambiosPrecio?.length) return;
    // Sin la tarifa el total estaría incompleto: no se confirma a ciegas.
    if (aDomicilio && domicilio == null) {
      toast.error('Falta el costo del domicilio', 'No pudimos consultarlo. Revisa tu conexión e inténtalo de nuevo.');
      cargarTarifa();
      return;
    }
    let direccionEntrega = ubicacionSeleccionada?.direccion ?? '';
    // Todo lo que falta de una vez, en el orden de la pantalla.
    const faltan: FieldErrors = {};

    if (!aDomicilio) {
      direccionEntrega = '';
    } else if (seleccion === 'nueva') {
      if (!direccionValida(nuevaDireccion)) faltan.nuevaDireccion = errorDireccion;
      if (!barrioValido(nuevoBarrio)) faltan.nuevoBarrio = 'Elige tu barrio.';
      if (!nuevoPunto) faltan.mapa = 'Marca tu casa en el mapa: toca «Marcar mi casa en el mapa».';
      if (!fotosCompletas(fotos)) faltan.fotos = 'Añade las tres fotos de referencia.';
      direccionEntrega = normalizarDireccion(nuevaDireccion);
    } else if (ubicacionSeleccionada && (!direccionValida(ubicacionSeleccionada.direccion) || !barrioValido(ubicacionSeleccionada.barrio) || ubicacionSeleccionada.lat == null || ubicacionSeleccionada.lng == null || !fotosCompletas(ubicacionSeleccionada.fotos))) {
      setEditandoDireccion(ubicacionSeleccionada);
      faltan.ubicacion = FOTOS_OBLIGATORIAS ? 'Completa la dirección, el mapa y las tres fotos antes de pedir.' : 'Completa la dirección y el mapa antes de pedir.';
    } else if (!direccionEntrega) {
      faltan.ubicacion = 'Elige dónde te llevamos el pedido o agrega una dirección.';
    }
    if (!telefonoValido(telefonoContacto)) faltan.telefono = errorTelefono;
    if (pago === 'efectivo' && pagaCon != null && pagaCon < totalConDomicilio) {
      faltan.paga_con = `Ese valor no alcanza: el total es ${cop(totalConDomicilio)}. Elige otro billete o «Valor exacto».`;
    }
    if (Object.keys(faltan).length > 0) {
      mostrarErrores(faltan);
      return;
    }

    // Se pregunta en este momento: la pantalla pudo llevar un rato abierta. Sin
    // red no se detiene el pedido: el servidor decide al crearlo.
    setEnviando(true);
    const negocio = await getCatalogo(auth!.token, cart.negocioId!, { ids: [] })
      .then(r => r.negocio)
      .catch(() => null);
    setEnviando(false);

    if (negocio?.minutos_para_cerrar != null) {
      pedirConfirmacion({
        icono: 'reloj',
        titulo: 'La tienda cierra pronto',
        texto: `${negocio.nombre} cierra en ${negocio.minutos_para_cerrar} min. Es posible que tu pedido se cancele automáticamente porque la tienda cerrará pronto.`,
        textoBoton: 'Pedir de todos modos',
        textoCancelar: 'Volver',
        accion: () => enviarPedido(direccionEntrega),
      });
      return;
    }

    await enviarPedido(direccionEntrega);
  }

  async function enviarPedido(direccionEntrega: string) {
    setEnviando(true);
    try {
      // De la dirección elegida sale el punto en el mapa que se copia al pedido.
      let direccionId = typeof seleccion === 'number' ? seleccion : null;
      if (aDomicilio && seleccion === 'nueva') {
        const guardada = await crearClienteDireccion(auth!.token, {
          nombre: nuevoNombre.trim() || null,
          direccion: normalizarDireccion(nuevaDireccion),
          barrio: nuevoBarrio.trim(),
          indicaciones: nuevasIndicaciones.trim() || null,
          fotos,
          lat: nuevoPunto?.lat ?? null,
          lng: nuevoPunto?.lng ?? null,
        });
        setDirecciones(prev => [guardada, ...prev]);
        setSeleccion(guardada.id);
        direccionId = guardada.id;
      }

      // Se capturan antes de vaciar el carrito: se usan para rearmar la navegación.
      const negocioId = cart.negocioId!;
      const negocioNombre = cart.negocioNombre ?? '';
      resumenEnvio.current = { total: totalConDomicilio, entrega: aDomicilio ? 'domicilio' : 'recoger', pago };
      // Foto de la pantalla tal como está, para la onda que celebra el pedido.
      origenOnda.current = null;
      botonRef.current?.measureInWindow((x, y, w, h) => {
        if (w > 0) origenOnda.current = { x: x + w / 2, y: y + h / 2 };
      });
      prepararOnda();

      await envio.enviar({
        negocio_id: negocioId,
        items: cart.items.map(i => ({ producto_id: i.producto_id, cantidad: i.cantidad, precio_token: i.precio_token, ...i.opciones })),
        metodo_pago: pago,
        paga_con: pago === 'efectivo' ? pagaCon : null,
        tipo_entrega: aDomicilio ? 'domicilio' : 'recoger',
        ...(aDomicilio ? { direccion_entrega: direccionEntrega, direccion_id: direccionId } : {}),
        telefono_contacto: telefonoContacto,
        clave_intento: claveIntento.current,
        total_esperado: totalConDomicilio,
      }, negocioNombre);
      setEsperaLarga(false);
      setEnviadoAqui(true);

      // El backend guarda este teléfono en el perfil cuando no había uno;
      // se refleja en la sesión local para que aparezca en el próximo pedido.
      if (!telefonoGuardado) {
        actualizarUsuario({ ...auth!.user, telefono: telefonoContacto });
      }

    } catch (e) {
      descartarOnda();
      const campos = fieldErrorsFromError(e, {
        direccion: 'nuevaDireccion',
        barrio: 'nuevoBarrio',
        lat: 'mapa',
        lng: 'mapa',
        foto_frente: 'fotos',
        foto_izquierda: 'fotos',
        foto_derecha: 'fotos',
        direccion_entrega: 'ubicacion',
        direccion_id: 'ubicacion',
        telefono_contacto: 'telefono',
        metodo_pago: 'pago',
        tipo_entrega: 'ubicacion',
      });
      if (Object.keys(campos).length > 0) {
        mostrarErrores(campos);
      } else {
        toast.error('No se pudo confirmar', messageFromError(e, 'Error'));
      }
    } finally {
      setEnviando(false);
    }
  }

  if (enEspera) {
    return <View style={[styles.container, { padding: 24, justifyContent: 'center' }]}>
      {envio.errorCarga ? <>
        <Text style={styles.resumenTitulo}>No se pudieron consultar tus envíos guardados</Text>
        <Text style={styles.lineaTxt}>Necesitamos recuperar el estado del envío anterior antes de confirmar otro pedido.</Text>
        <TouchableOpacity onPress={envio.recargar}><Text style={styles.reintentar}>Reintentar</Text></TouchableOpacity>
      </> :
      envio.pendiente?.error ? <>
        <Text style={styles.resumenTitulo}>El pedido no fue aceptado</Text>
        <Text style={styles.lineaTxt}>{envio.pendiente.error}</Text>
        {envio.pendiente.productos?.map(p => (
          <View key={p.producto_id} style={styles.problema}>
            <Icon name="alerta" size={16} color={c.danger} />
            <Text style={styles.problemaTxt}>
              <Text style={styles.problemaNombre}>{cart.items.find(i => i.producto_id === p.producto_id)?.nombre ?? p.nombre}: </Text>
              {p.motivo}
            </Text>
          </View>
        ))}
        <TouchableOpacity style={[styles.btn, { marginTop: 16 }]} onPress={async () => {
          const problemas = await envio.revisar();
          claveIntento.current = nuevaClaveIntento();
          cargarTarifa();
          // Con productos señalados, se vuelve al carrito con cada uno marcado.
          if (problemas.length) {
            cart.marcarProblemas(problemas);
            navigation.navigate('Carrito');
          } else if (!cart.items.length) navigation.navigate('Carrito');
        }}><Text style={styles.btnTxt}>{envio.pendiente.productos?.length ? 'Revisar en el carrito' : 'Revisar pedido'}</Text></TouchableOpacity>
      </> : <>
        <ActivityIndicator color={c.accent} size="large" />
        <Text style={styles.resumenTitulo}>{envio.cargando ? 'Comprobando envíos guardados' : 'Enviando tu pedido'}</Text>
        <Text style={styles.lineaTxt}>Si se fue el internet, lo enviaremos al recuperar la conexión. Este intento queda guardado aunque cierres la app. Te avisaremos cuando el comercio lo reciba.</Text>
      </>}
    </View>;
  }

  return (
    <DesplazableTutorial value={tutorialScroll.valor}>
    <ScrollView
      ref={tutorialScroll.scrollRef}
      onScroll={tutorialScroll.onScroll}
      scrollEventThrottle={32}
      style={styles.container}
      contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
      <Objetivo id="checkout.resumen">
      <FadeInView style={styles.resumen}>
        <View style={[styles.resumenTitulo, styles.fila]}>
          <Icon name="tienda" size={15} color={c.text} />
          <Text style={[styles.resumenTitulo, { marginBottom: 0 }]}>{cart.negocioNombre}</Text>
        </View>
        {cart.items.map(i => {
          const detalle = detalleOpciones(i.opciones);
          return (
            <View key={i.linea} style={styles.linea}>
              <View style={styles.lineaProducto}>
                <Text style={styles.lineaTxt}>{textoCantidad(i)} {i.nombre}</Text>
                {!!detalle && <Text style={styles.lineaDetalle}>{detalle}</Text>}
              </View>
              <Text style={styles.lineaTxt}>{cop(precioLinea(i))}</Text>
            </View>
          );
        })}
        <View style={styles.subtotalRow}>
          <Text style={styles.lineaTxt}>Productos</Text>
          <Text style={styles.lineaTxt}>{cop(cart.total)}</Text>
        </View>
        {rebaja > 0 && (
          <View style={styles.linea}>
            <Text style={[styles.lineaTxt, styles.descuentoTxt]}>Tu descuento: cliente {tienda!.descuento!.nivel} ({tienda!.descuento!.porcentaje} %)</Text>
            <Text style={[styles.lineaTxt, styles.descuentoTxt]}>−{cop(rebaja)}</Text>
          </View>
        )}
        <View style={styles.linea}>
          <Text style={styles.lineaTxt}>{aDomicilio ? 'Domicilio' : 'Recoger en la tienda'}</Text>
          <Text style={styles.lineaTxt}>{!aDomicilio ? 'Sin costo' : domicilio == null ? (tarifaFallo ? 'Sin consultar' : '…') : cop(domicilio)}</Text>
        </View>
        {aDomicilio && tarifaFallo && (
          <TouchableOpacity onPress={cargarTarifa} accessibilityRole="button">
            <Text style={styles.reintentar}>No pudimos consultar el domicilio. Toca para reintentar.</Text>
          </TouchableOpacity>
        )}
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total a pagar</Text>
          <Text style={styles.totalValor}>{costoEntrega == null ? 'Pendiente de tarifa' : cop(totalConDomicilio)}</Text>
        </View>
      </FadeInView>
      </Objetivo>

      <Text style={styles.label}>¿Cómo recibes el pedido?</Text>
      <View style={styles.ubicaciones} accessibilityRole="radiogroup">
        <TouchableOpacity
          style={[styles.ubicacion, aDomicilio && styles.ubicacionOn, !!motivoSinDomicilio && styles.entregaApagada]}
          disabled={!!motivoSinDomicilio}
          onPress={() => { setTipoEntrega('domicilio'); limpiarError('ubicacion'); }}
          accessibilityRole="radio"
          accessibilityState={{ selected: aDomicilio, disabled: !!motivoSinDomicilio }}>
          <View style={styles.ubicacionIcono}>
            <Icon name={aDomicilio ? 'check' : 'moto'} size={18} color={aDomicilio ? c.onAccent : c.muted} />
          </View>
          <View style={styles.ubicacionTexto}>
            <Text style={[styles.ubicacionTitulo, aDomicilio && styles.ubicacionTituloOn]}>A domicilio</Text>
            <Text style={[styles.ubicacionDetalle, aDomicilio && styles.ubicacionDetalleOn]}>
              {motivoSinDomicilio ?? 'Un domiciliario te lo lleva.'}
            </Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.ubicacion, !aDomicilio && styles.ubicacionOn]}
          onPress={() => { setTipoEntrega('recoger'); limpiarError('ubicacion'); }}
          accessibilityRole="radio"
          accessibilityState={{ selected: !aDomicilio }}>
          <View style={styles.ubicacionIcono}>
            <Icon name={!aDomicilio ? 'check' : 'tienda'} size={18} color={!aDomicilio ? c.onAccent : c.muted} />
          </View>
          <View style={styles.ubicacionTexto}>
            <Text style={[styles.ubicacionTitulo, !aDomicilio && styles.ubicacionTituloOn]}>Recoger en la tienda</Text>
            <Text style={[styles.ubicacionDetalle, !aDomicilio && styles.ubicacionDetalleOn]}>
              {tienda?.direccion ? `Pasas por él a ${tienda.direccion}. ` : 'Pasas por él a la tienda. '}Sin costo de domicilio.
            </Text>
          </View>
        </TouchableOpacity>
      </View>

      {aDomicilio && <View onLayout={anotar('ubicacion')}>
      <Text style={styles.label}>¿Dónde te llevamos el pedido?</Text>
      {cargandoDirecciones ? (
        <View style={styles.cargandoUbicaciones}>
          <ActivityIndicator color={c.accent} />
        </View>
      ) : (
        // Todas en un mismo contenedor, separadas; cada una con su botón
        // «Editar» (se abre la edición encima de la pantalla).
        <Objetivo id="checkout.direccion" style={styles.direcciones}>
          {direcciones.map(d => {
            const activa = seleccion === d.id;
            const titulo = d.nombre || (d.es_principal ? 'Dirección principal' : 'Otra ubicación');
            return (
              <View key={d.id} style={[styles.ubicacion, styles.direccion, styles.direccionFila, activa && styles.ubicacionOn]}>
                <TouchableOpacity
                  style={styles.direccionToque}
                  onPress={() => {
                    setSeleccion(d.id);
                    limpiarError('ubicacion');
                  }}
                  onLongPress={() => setEditandoDireccion(d)}
                  delayLongPress={350}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: activa }}>
                  <View style={styles.ubicacionIcono}>
                    <Icon name={activa ? 'check' : 'ubicacion'} size={18} color={activa ? c.onAccent : c.muted} />
                  </View>
                  <View style={styles.ubicacionTexto}>
                    <Text style={[styles.ubicacionTitulo, activa && styles.ubicacionTituloOn]}>{titulo}</Text>
                    <Text style={[styles.ubicacionDetalle, activa && styles.ubicacionDetalleOn]}>
                      {textoUbicacion(d)}
                    </Text>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.editar, activa && styles.editarOn]}
                  hitSlop={6}
                  onPress={() => setEditandoDireccion(d)}
                  accessibilityRole="button"
                  accessibilityLabel={`Editar ${titulo}`}>
                  <Icon name="editar" size={15} color={activa ? c.onAccent : c.goldText} />
                  <Text style={[styles.editarTxt, activa && styles.editarTxtOn]}>Editar</Text>
                </TouchableOpacity>
              </View>
            );
          })}

          <TouchableOpacity
            style={[styles.ubicacion, styles.direccion, seleccion === 'nueva' && styles.ubicacionOn]}
            onPress={() => {
              setSeleccion('nueva');
              limpiarError('ubicacion');
            }}>
            <View style={styles.ubicacionIcono}>
              <Icon name={seleccion === 'nueva' ? 'check' : 'ubicacion'} size={18} color={seleccion === 'nueva' ? c.onAccent : c.muted} />
            </View>
            <View style={styles.ubicacionTexto}>
              <Text style={[styles.ubicacionTitulo, seleccion === 'nueva' && styles.ubicacionTituloOn]}>
                Agregar otra ubicación
              </Text>
              <Text style={[styles.ubicacionDetalle, seleccion === 'nueva' && styles.ubicacionDetalleOn]}>
                Guárdala para usarla en otros pedidos.
              </Text>
            </View>
          </TouchableOpacity>

        </Objetivo>
      )}
      <FieldError mensaje={errores.ubicacion} />
      </View>}
      {!aDomicilio && <FieldError mensaje={errores.ubicacion} />}

      {aDomicilio && seleccion === 'nueva' ? (
        <View style={styles.nuevaBox} onLayout={anotar('nueva')}>
          <Text style={styles.nuevaTitulo}>Nueva dirección</Text>
          <Text style={styles.label}>Nombre (opcional)</Text>
          <TextInput style={styles.input} value={nuevoNombre} onChangeText={v => setNuevoNombre(limpiarTextoDireccion(v))} maxLength={80} placeholder="Mi casa, Trabajo…" placeholderTextColor={c.mutedSoft} />
          <Text style={[styles.lineaDetalle, styles.ayudaCampo]}>Solo tú verás este nombre.</Text>
          <View onLayout={anotar('nuevaDireccion', 'nueva')}>
            <CamposDireccion value={nuevaDireccion} onChangeText={v => { setNuevaDireccion(v); limpiarError('nuevaDireccion'); }} />
            <FieldError mensaje={errores.nuevaDireccion} />
          </View>
          <View onLayout={anotar('nuevoBarrio', 'nueva')}>
            <Text style={styles.label}>Barrio *</Text>
            <BarrioSelect
              valor={nuevoBarrio}
              onSeleccionar={nombre => {
                setNuevoBarrio(nombre);
                limpiarError('nuevoBarrio');
              }}
              placeholder="Elige tu barrio"
            />
            <FieldError mensaje={errores.nuevoBarrio} />
          </View>
          <View onLayout={anotar('indicaciones', 'nueva')}>
            <Text style={styles.label}>Indicaciones para llegar (opcional)</Text>
            <TextInput
              style={[styles.input, styles.indicaciones]}
              value={nuevasIndicaciones}
              onChangeText={v => setNuevasIndicaciones(limpiarIndicaciones(v))}
              maxLength={MAX_INDICACIONES}
              multiline
              placeholder="Ej.: frente a la tienda La 14, casa azul de rejas blancas"
              placeholderTextColor={c.mutedSoft}
            />
            <Text style={[styles.lineaDetalle, styles.ayudaCampo]}>Lo verá el domiciliario. Sirve mucho si tu casa no tiene número.</Text>
          </View>
          <View style={styles.nuevoMapa} onLayout={anotar('mapa', 'nueva')}>
            <SelectorUbicacion
              tipo="entrega"
              valor={nuevoPunto}
              onCambiar={punto => {
                setNuevoPunto(punto);
                limpiarError('mapa');
              }}
              disabled={enviando}
              barrio={nuevoBarrio}
            />
            <FieldError mensaje={errores.mapa} />
          </View>
          <View onLayout={anotar('fotos', 'nueva')}>
            <FotosDireccion fotos={fotos} onChange={f => { setFotos(f); limpiarError('fotos'); }} token={auth!.token} disabled={enviando} />
            <FieldError mensaje={errores.fotos} />
          </View>
        </View>
      ) : null}

      <View onLayout={anotar('telefono')}>
      <Text style={styles.label}>Teléfono de contacto</Text>
      <Objetivo id="checkout.telefono" style={styles.ubicaciones}>
        {telefonoGuardado ? (
          <TouchableOpacity
            style={[styles.ubicacion, !usarOtroTelefono && styles.ubicacionOn]}
            onPress={() => {
              setUsarOtroTelefono(false);
              limpiarError('telefono');
            }}>
            <View style={styles.ubicacionIcono}>
              <Icon name={!usarOtroTelefono ? 'check' : 'telefono'} size={18} color={!usarOtroTelefono ? c.onAccent : c.muted} />
            </View>
            <View style={styles.ubicacionTexto}>
              <Text style={[styles.ubicacionTitulo, !usarOtroTelefono && styles.ubicacionTituloOn]}>
                Mi teléfono
              </Text>
              <Text style={[styles.ubicacionDetalle, !usarOtroTelefono && styles.ubicacionDetalleOn]}>
                {telefonoGuardado}
              </Text>
            </View>
          </TouchableOpacity>
        ) : null}

        {telefonoGuardado ? (
          <TouchableOpacity
            style={[styles.ubicacion, usarOtroTelefono && styles.ubicacionOn]}
            onPress={() => {
              setUsarOtroTelefono(true);
              limpiarError('telefono');
            }}>
            <View style={styles.ubicacionIcono}>
              <Icon name={usarOtroTelefono ? 'check' : 'telefono'} size={18} color={usarOtroTelefono ? c.onAccent : c.muted} />
            </View>
            <View style={styles.ubicacionTexto}>
              <Text style={[styles.ubicacionTitulo, usarOtroTelefono && styles.ubicacionTituloOn]}>
                Usar otro número
              </Text>
              <Text style={[styles.ubicacionDetalle, usarOtroTelefono && styles.ubicacionDetalleOn]}>
                Solo para este pedido.
              </Text>
            </View>
          </TouchableOpacity>
        ) : null}
      </Objetivo>

      {usarOtroTelefono ? (
        <TextInput style={styles.input} value={telefono} onChangeText={valor => {
          setTelefono(valor.replace(/[^0-9]/g, '').slice(0, 10));
          limpiarError('telefono');
        }} placeholder="3001234567" placeholderTextColor={c.mutedSoft} keyboardType="number-pad" maxLength={10} />
      ) : null}
      <FieldError mensaje={errores.telefono} />
      </View>

      <View onLayout={anotar('pago')}>
      <Text style={styles.label}>¿Cómo vas a pagar?</Text>
      <Objetivo id="checkout.pago" style={styles.pagos}>
        {[
          { v: 'efectivo', t: 'Efectivo', icon: 'efectivo' as const },
          { v: 'transferencia', t: 'Transferencia', icon: 'banco' as const },
        ].map(op => (
          <TouchableOpacity
            key={op.v}
            disabled={op.v === 'transferencia' && aceptaTransferencia === false}
            style={[styles.pago, pago === op.v && styles.pagoOn, op.v === 'transferencia' && aceptaTransferencia === false && styles.pagoNo]}
            onPress={() => {
              setPago(op.v);
              limpiarError('pago');
            }}>
            <Icon name={op.icon} size={20} color={pago === op.v ? c.onAccent : c.muted} />
            <Text style={[styles.pagoTxt, pago === op.v && styles.pagoTxtOn]}>{op.t}</Text>
          </TouchableOpacity>
        ))}
      </Objetivo>
      <FieldError mensaje={errores.pago ?? errores.metodo_pago} />
      {pago === 'transferencia' ? (
        <Text style={styles.pagoNota}>
          Cuando el negocio acepte tu pedido verás sus cuentas para pagar. Avísale en la app cuando transfieras: preparará tu pedido al confirmar que le llegó el dinero.
        </Text>
      ) : (
        <>
          {aceptaTransferencia === false && (
            <Text style={styles.pagoNota}>Este negocio aún no recibe transferencias.</Text>
          )}
          {domicilio != null && (
            <View style={styles.billete} onLayout={anotar('paga_con', 'pago')}>
              <Text style={styles.billeteTitulo}>¿Con qué billete vas a pagar?</Text>
              <Text style={styles.billeteAyuda}>{aDomicilio ? 'Así el domiciliario lleva el cambio.' : 'Así la tienda tiene listo tu cambio.'}</Text>
              <View style={styles.billetes}>
                {[
                  { valor: null as number | null, texto: 'Valor exacto' },
                  ...billetes.map(b => ({ valor: b as number | null, texto: cop(b) })),
                ].map(op => {
                  const elegido = !otroBillete && pagaCon === op.valor;
                  return (
                    <TouchableOpacity
                      key={op.texto}
                      style={[styles.billeteOpcion, elegido && styles.billeteOpcionOn]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: elegido }}
                      onPress={() => {
                        setOtroBillete(false);
                        setPagaCon(op.valor);
                        limpiarError('paga_con');
                      }}>
                      <Text style={[styles.billeteTxt, elegido && styles.billeteTxtOn]}>{op.texto}</Text>
                    </TouchableOpacity>
                  );
                })}
                <TouchableOpacity
                  style={[styles.billeteOpcion, otroBillete && styles.billeteOpcionOn]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: otroBillete }}
                  onPress={() => {
                    setOtroBillete(true);
                    const n = Number(textoBillete);
                    setPagaCon(n > 0 ? n : null);
                    limpiarError('paga_con');
                  }}>
                  <Text style={[styles.billeteTxt, otroBillete && styles.billeteTxtOn]}>Otro valor</Text>
                </TouchableOpacity>
              </View>
              {otroBillete && (
                <TextInput
                  style={[styles.input, styles.billeteInput]}
                  value={textoBillete}
                  onChangeText={v => {
                    const limpio = v.replace(/[^0-9]/g, '').slice(0, 7);
                    setTextoBillete(limpio);
                    setPagaCon(Number(limpio) > 0 ? Number(limpio) : null);
                    limpiarError('paga_con');
                  }}
                  keyboardType="number-pad"
                  placeholder={`Con cuánto pagas, ej.: ${billetes[0] ?? 50000}`}
                  placeholderTextColor={c.mutedSoft}
                  accessibilityLabel="Con cuánto dinero vas a pagar"
                />
              )}
              <FieldError mensaje={errores.paga_con} />
              <View style={styles.tenListo}>
                <Icon name="efectivo" size={18} color={c.success} />
                <Text style={styles.tenListoTxt}>
                  {pagaCon != null && pagaCon > totalConDomicilio
                    ? `Pagas con ${cop(pagaCon)}: te devuelven ${cop(pagaCon - totalConDomicilio)} de cambio.`
                    : `Ten listos ${cop(totalConDomicilio)} en efectivo ${aDomicilio ? 'para cuando llegue el domiciliario' : 'para pagar al recogerlo'}.`}
                </Text>
              </View>
            </View>
          )}
        </>
      )}
      </View>

      <Objetivo id="checkout.confirmar">
      <View ref={botonRef} collapsable={false}>
      <PressableScale style={styles.btn} onPress={confirmar} disabled={enviando || !!envio.pendiente || cargandoDirecciones || domicilio == null || cart.items.length === 0 || !!cart.cambiosPrecio?.length}>
        {enviando || !!envio.pendiente ? (
          <ActivityIndicator color={c.onAccent} />
        ) : (
          <Text style={styles.btnTxt}>
            {domicilio == null ? 'Confirmar pedido' : `Confirmar pedido - ${cop(totalConDomicilio)}`}
          </Text>
        )}
      </PressableScale>
      </View>
      </Objetivo>
    </ScrollView>
    {editandoDireccion && <EditarDireccion key={editandoDireccion.id} direccion={editandoDireccion} onCerrar={() => setEditandoDireccion(null)} onGuardada={d => {
      setDirecciones(prev => prev.map(v => v.id === d.id ? d : v));
      setEditandoDireccion(null);
    }} />}
    </DesplazableTutorial>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  resumen: { backgroundColor: c.surface, borderRadius: radius.md, padding: 16, marginBottom: 16, ...shadow.soft },
  resumenTitulo: { fontFamily: font.bold, color: c.text, marginBottom: 8 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  linea: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3, gap: 12 },
  lineaTxt: { color: c.text, fontFamily: font.regular, flexShrink: 1 },
  lineaProducto: { flex: 1, marginRight: 12 },
  reintentar: { color: c.danger, fontFamily: font.regular, fontSize: 13, paddingVertical: 6 },
  lineaDetalle: { color: c.muted, fontSize: 12, lineHeight: 17, marginTop: 1, fontFamily: font.regular },
  descuentoTxt: { color: c.success, fontFamily: font.semibold },
  subtotalRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, paddingTop: 8, paddingBottom: 3, borderTopWidth: 1, borderTopColor: c.border },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: c.border },
  totalLabel: { fontFamily: font.bold, color: c.textStrong },
  totalValor: { fontFamily: font.extra, color: c.textStrong },
  label: { fontSize: 15, fontFamily: font.bold, color: c.textStrong, marginBottom: 8, marginTop: 8 },
  input: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 12, color: c.textStrong, fontFamily: font.regular },
  cargandoUbicaciones: { backgroundColor: c.surface, borderRadius: radius.md, padding: 18, marginBottom: 12, alignItems: 'center' },
  ubicaciones: { gap: 10, marginBottom: 12 },
  ubicacion: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md, padding: 12, backgroundColor: c.surface },
  ubicacionOn: { borderColor: c.accent, backgroundColor: c.accentSoft },
  entregaApagada: { opacity: 0.55 },
  ubicacionIcono: { width: 24, alignItems: 'center' },
  ubicacionTexto: { flex: 1 },
  ubicacionTitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 14 },
  ubicacionTituloOn: { color: c.onAccent },
  ubicacionDetalle: { color: c.muted, fontFamily: font.regular, fontSize: 13, marginTop: 2 },
  ubicacionDetalleOn: { color: c.onAccent },
  direcciones: {
    gap: 8, marginBottom: 12, padding: 8, borderRadius: radius.lg,
    backgroundColor: c.surface, borderWidth: 1, borderColor: c.border,
  },
  direccion: { backgroundColor: c.bg, borderColor: c.border },
  direccionFila: { paddingVertical: 8, paddingRight: 8 },
  direccionToque: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  // Fondo y borde siempre puestos (solo cambia el color): Android dibuja sin
  // esquinas un fondo que se le agrega a una vista ya montada.
  editar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: c.borderStrong,
    backgroundColor: c.surface,
  },
  editarOn: { borderColor: c.onAccent, backgroundColor: c.accent },
  editarTxt: { color: c.goldText, fontFamily: font.semibold, fontSize: 14 },
  editarTxtOn: { color: c.onAccent },
  nuevaBox: {
    marginBottom: 12, padding: 14, borderRadius: radius.lg,
    backgroundColor: c.surface, borderWidth: 1, borderColor: c.border,
  },
  nuevaTitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 16, marginBottom: 4 },
  ayudaCampo: { marginTop: -6, marginBottom: 10, fontSize: 13 },
  indicaciones: { minHeight: 76, textAlignVertical: 'top' },
  billete: { marginTop: -8, marginBottom: 20 },
  billeteTitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  billeteAyuda: { color: c.muted, fontFamily: font.regular, fontSize: 13, marginTop: 2, marginBottom: 10 },
  billetes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  billeteOpcion: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: c.borderStrong,
    backgroundColor: c.surface,
  },
  billeteOpcionOn: { borderColor: c.accent, backgroundColor: c.accent },
  billeteTxt: { color: c.text, fontFamily: font.semibold, fontSize: 15 },
  billeteTxtOn: { color: c.onAccent },
  billeteInput: { marginTop: 10, marginBottom: 4, fontSize: 16 },
  tenListo: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, padding: 12,
    borderRadius: radius.md, backgroundColor: c.successSoft,
  },
  tenListoTxt: { flex: 1, color: c.textStrong, fontFamily: font.semibold, fontSize: 15, lineHeight: 21 },
  nuevoMapa: { marginTop: 10 },
  pagos: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  pagoNo: { opacity: 0.45 },
  pagoNota: { color: c.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 18, marginTop: -10, marginBottom: 18 },
  pago: { flex: 1, borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md, paddingVertical: 14, alignItems: 'center', gap: 4, backgroundColor: c.surface },
  pagoOn: { borderColor: c.accent, backgroundColor: c.accentSoft },
  pagoTxt: { color: c.muted, fontFamily: font.semibold },
  pagoTxtOn: { color: c.onAccent },
  btn: { backgroundColor: c.accent, borderRadius: radius.md, paddingVertical: 16, alignItems: 'center', ...shadow.gold },
  btnTxt: { color: c.onAccent, fontFamily: font.bold, fontSize: 16 },
  problema: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 10, padding: 10, borderRadius: radius.md, backgroundColor: c.dangerSoft },
  problemaTxt: { flex: 1, color: c.textStrong, fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
  problemaNombre: { fontFamily: font.bold },
}));
