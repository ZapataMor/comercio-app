import { createNavigationContainerRef } from '@react-navigation/native';
import { RootStackParamList } from './navTypes';
import { Usuario } from './api';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

/**
 * ¿Es comerciante? No hay un rol global: lo es quien es propietario de al
 * menos un negocio.
 */
export function esComerciante(user: Usuario): boolean {
  return !!user.negocios?.some(n => n.rol === 'propietario');
}

/**
 * Pantalla con la que arranca cada quien al abrir la app o iniciar sesión: el
 * conductor de Transporte ya aprobado en sus viajes (aunque tenga otros roles;
 * los demás los abre desde su menú), el domiciliario en "Mis entregas" (aunque también sea comerciante), quien es
 * dueño o trabajador de un negocio en el Inicio de ese negocio (con sus
 * permisos y sus tareas; ver NegocioContext), el cliente en Explorar y los
 * demás en el Inicio.
 */
export function rutaInicio(user: Usuario): 'Conductor' | 'Entregas' | 'Explorar' | 'Home' {
  const roles = user.roles ?? [];
  // Sin el dato (sesión guardada por una versión anterior) vale que registró su vehículo.
  if (user.conductor_aprobado ?? user.conductor) {
    return 'Conductor';
  }
  if (roles.includes('domiciliario')) {
    return 'Entregas';
  }
  if (esComerciante(user) || (user.negocios?.length ?? 0) > 0) {
    return 'Home';
  }
  return roles.includes('usuario') ? 'Explorar' : 'Home';
}

/** Abre "Mis entregas"; si ya está en el historial vuelve a ella, no apila otra. */
export function abrirEntregas() {
  navigationRef.navigate('Entregas', undefined, { pop: true });
}

/** Abre la pantalla del conductor sin apilar otra; con `aviso`, en sus solicitudes. */
export function abrirConductor(aviso?: number) {
  navigationRef.navigate('Conductor', aviso ? { aviso } : undefined, { pop: true });
}

type PushData = {
  tipo?: string;
  pedido_id?: string;
  negocio_id?: string;
  viaje_id?: string;
  salida_id?: string;
  empleo_id?: string;
  cotizacion_id?: string;
  solicitud_id?: string;
};

let pendingData: PushData | null = null;

function navigateFromData(data: PushData, user: Usuario) {
  if (data.tipo === 'cita_cliente') {
    navigationRef.navigate('MisCitas');
    return;
  }
  // Un negocio le mandó una cotización (o su trabajo quedó listo o entregado).
  if (data.tipo === 'cotizacion_cliente') {
    const id = Number(data.cotizacion_id);
    if (Number.isInteger(id) && id > 0) navigationRef.navigate('Cotizacion', { id });
    else navigationRef.navigate('MisCotizaciones');
    return;
  }
  if (data.tipo === 'cita_negocio') {
    const negocioId = Number(data.negocio_id);
    if (Number.isInteger(negocioId) && negocioId > 0) navigationRef.navigate('AgendaNegocio', { negocioId });
    return;
  }
  // Transporte: una oferta, el conductor llegó, el viaje terminó… o una solicitud cerca.
  // Empleos: alguien se postuló a mi vacante.
  if (data.tipo === 'empleo') {
    const empleoId = Number(data.empleo_id);
    if (Number.isInteger(empleoId) && empleoId > 0) navigationRef.navigate('Empleo', { id: empleoId });
    return;
  }
  if (data.tipo === 'viaje') {
    const viajeId = Number(data.viaje_id);
    if (Number.isInteger(viajeId) && viajeId > 0) navigationRef.navigate('Viaje', { id: viajeId });
    return;
  }
  // Un viaje programado: apartaron cupos, sale pronto, salió o se canceló.
  if (data.tipo === 'salida') {
    const salidaId = Number(data.salida_id);
    if (Number.isInteger(salidaId) && salidaId > 0) navigationRef.navigate('Salida', { id: salidaId });
    return;
  }
  if (data.tipo === 'viaje_solicitud' || data.tipo === 'conductor_aprobacion') {
    abrirConductor(Date.now());
    return;
  }
  // Revisaron mis datos para ser domiciliario.
  if (data.tipo === 'domiciliario_aprobacion') {
    navigationRef.navigate('SerDomiciliario');
    return;
  }
  // Listas de mercado: a quien la publicó le llegan ofertas; a la tienda, una
  // lista cerca (o que eligieron otra); y si la eligieron, el pedido.
  if (data.tipo === 'solicitud_cliente') {
    const id = Number(data.solicitud_id);
    if (Number.isInteger(id) && id > 0) navigationRef.navigate('Consulta', { id });
    return;
  }
  if (data.tipo === 'solicitud_negocio') {
    const id = Number(data.solicitud_id);
    const negocioId = Number(data.negocio_id);
    if (Number.isInteger(id) && id > 0 && Number.isInteger(negocioId) && negocioId > 0) navigationRef.navigate('ResponderConsulta', { id, negocioId });
    return;
  }
  if (data.tipo === 'solicitud_elegida') {
    const pedidoId = Number(data.pedido_id);
    const negocioId = Number(data.negocio_id);
    if (Number.isFinite(pedidoId)) navigationRef.navigate('ComercioPedidoDetalle', { pedidoId, negocioId: Number.isFinite(negocioId) ? negocioId : undefined });
    return;
  }
  // La pregunta del cierre es un modal encima de cualquier pantalla: no se navega.
  if (data.tipo === 'confirmar_cierre') {
    return;
  }

  const roles = user.roles ?? [];
  const pedidoId = Number(data.pedido_id);
  if (data.tipo === 'precio_carrito' || data.tipo === 'carrito_por_vencer') { navigationRef.navigate('Carrito'); return; }

  if (data.tipo === 'estado_pedido' && roles.includes('usuario') && Number.isFinite(pedidoId)) {
    navigationRef.navigate('PedidoDetalle', { id: pedidoId });
    return;
  }

  // Llega a todos los miembros del negocio (no depende de un rol global).
  if (data.tipo === 'nuevo_pedido' && Number.isFinite(pedidoId)) {
    const negocioId = Number(data.negocio_id);
    navigationRef.navigate('ComercioPedidoDetalle', {
      pedidoId,
      negocioId: Number.isFinite(negocioId) ? negocioId : undefined,
    });
    return;
  }

  // Un pedido de mi negocio pasó el tiempo que dije: confirmar y pedir más minutos.
  if (data.tipo === 'preparacion_atrasada' && Number.isFinite(pedidoId)) {
    const negocioId = Number(data.negocio_id);
    navigationRef.navigate('ComercioPedidoDetalle', {
      pedidoId,
      negocioId: Number.isFinite(negocioId) ? negocioId : undefined,
      masTiempo: true,
    });
    return;
  }

  // El cliente canceló un pedido de uno de mis negocios.
  if (['pedido_cancelado', 'pedido_negocio_actualizado', 'reembolso_solicitado'].includes(data.tipo ?? '') && Number.isFinite(pedidoId)) {
    const negocioId = Number(data.negocio_id);
    navigationRef.navigate('ComercioPedidoDetalle', {
      pedidoId,
      negocioId: Number.isFinite(negocioId) ? negocioId : undefined,
    });
    return;
  }

  // Me asignaron una tarea (o alguien del equipo no ha llegado): el Inicio de ese negocio.
  if (data.tipo === 'tarea_asignada' || data.tipo === 'llegadas_pendientes') {
    const negocioId = Number(data.negocio_id);
    navigationRef.navigate('Home', Number.isInteger(negocioId) && negocioId > 0 ? { negocioId } : undefined, { pop: true });
    return;
  }

  if (data.tipo === 'invitacion_trabajo' || data.tipo === 'negocio_aprobacion') {
    navigationRef.navigate('MisNegocios');
    return;
  }

  // Alguien tocó «Llamar al 123» en un viaje: el tablero lo muestra arriba.
  if (data.tipo === 'emergencia_viaje' && roles.includes('administrador')) {
    navigationRef.navigate('AdminTablero');
    return;
  }

  // Un conductor de Transporte espera la revisión del administrador.
  if (data.tipo === 'conductor_por_aprobar' && roles.includes('administrador')) {
    navigationRef.navigate('AdminConductores');
    return;
  }

  // Un negocio nuevo espera la revisión del administrador.
  if (data.tipo === 'negocio_por_aprobar' && roles.includes('administrador')) {
    navigationRef.navigate('AdminNegocios', { porRevisar: true });
    return;
  }

  if (['pedido_disponible', 'entrega_actualizada'].includes(data.tipo ?? '') && roles.includes('domiciliario')) {
    abrirEntregas();
    return;
  }

  if (roles.includes('usuario')) {
    navigationRef.navigate('MisPedidos');
  } else {
    navigationRef.navigate(rutaInicio(user));
  }
}

export function abrirNotificacion(data: PushData, user?: Usuario) {
  if (!user || !navigationRef.isReady()) {
    pendingData = data;
    return;
  }

  navigateFromData(data, user);
}

export function procesarNotificacionPendiente(user?: Usuario) {
  if (!pendingData || !user || !navigationRef.isReady()) {
    return;
  }

  const data = pendingData;
  pendingData = null;
  navigateFromData(data, user);
}

/**
 * Pantallas que se ven sin cuenta (catálogo a la vista). Si a quien explora se
 * le pide la cuenta en una de ellas, al entrar vuelve ahí.
 */
const RUTAS_DE_VUELTA = new Set(['Negocio', 'Propiedad', 'Resenas']);

let destinoTrasEntrar: { name: string; params?: object } | null = null;

/** Lleva al login recordando lo que estaba viendo, para volver tras entrar. */
export function irAEntrar() {
  if (!navigationRef.isReady()) return;
  const actual = navigationRef.getCurrentRoute();
  destinoTrasEntrar = actual && RUTAS_DE_VUELTA.has(actual.name) ? { name: actual.name, params: actual.params } : null;
  navigationRef.navigate('Login');
}

/** Ya con la sesión abierta: abre lo que estaba viendo sin cuenta (una vez). */
export function abrirDestinoTrasEntrar(user?: Usuario) {
  const destino = destinoTrasEntrar;
  destinoTrasEntrar = null;
  // Esas pantallas son del cliente: el navegador solo las tiene con ese rol.
  if (!destino || !user?.roles.includes('usuario') || !navigationRef.isReady()) return;
  (navigationRef.navigate as (name: string, params?: object) => void)(destino.name, destino.params);
}
