// Rutas de navegación de la app (React Navigation - native stack).
import { ComercioPedido, Coordenadas, DestinoViaje, EleccionCaracteristica, ItemLista, ModoRuta, Negocio, PerfilGoogle, PersonaViaje, PuntoViaje, ProduccionMaterial, ProduccionPorHacer, Propiedad, Servicio, Vehiculo } from './api';

/** A dónde lleva «Cómo llegar» (pantalla Ruta). */
export type DestinoRuta = {
  punto: Coordenadas;
  nombre: string;
  /** Qué pin se dibuja en el destino. */
  tipo: 'negocio' | 'entrega' | 'propiedad' | 'actividad';
  /** Dirección en texto (se muestra debajo del nombre). */
  detalle?: string | null;
  /** Foto del negocio para su pin. */
  imagen?: string | null;
};

/** Catálogo que ve el cliente en Explorar (la barra de abajo y su menú «Más»). */
export type SeccionCatalogo = 'productos' | 'servicios' | 'propiedades' | 'empleos' | 'transporte' | 'actividades';

export type RootStackParamList = {
  /** Vitrina pública: anuncios para quien abre la app sin cuenta. */
  Escaparate: undefined;
  Login: undefined;
  Register: undefined;
  // Últimos pasos del registro con Google (cuenta nueva): nombre, política y clave.
  RegistroGoogle: { idToken: string; perfil: PerfilGoogle };
  // Una vez, tras registrarse: «Completa tu cuenta» (correo o celular, opcionales).
  CompletarCuenta: undefined;
  /** negocioId: abre el Inicio en ese negocio (p. ej. al tocar el aviso de una tarea). */
  Home: { negocioId?: number } | undefined;
  // Datos personales de la cuenta: ver y modificar, y eliminar la cuenta (se
  // abre desde el menú del ícono de usuario de la topbar).
  MiInformacion: undefined;
  // Negocios (cualquier usuario puede tener o trabajar en varios).
  // Lista de mis negocios + invitaciones recibidas + crear otro.
  MisNegocios: undefined;
  // Aprobar con un código la entrada al panel web del negocio y cerrar sesiones web.
  EntrarWeb: undefined;
  // Datos del negocio activo; `nuevo` abre directo el formulario de creación.
  MiTienda: { nuevo?: boolean } | undefined;
  // Catálogo del negocio activo: lista de productos + "Añadir producto".
  MisProductos: undefined;
  MisServicios: undefined;
  // Producción (Vitrina Gestión): registrar desde el teléfono lo que se hizo.
  Produccion: undefined;
  ProduccionEtapa: { produccion: ProduccionPorHacer; materiales: ProduccionMaterial[] };
  // Miembros e invitaciones del negocio activo.
  Equipo: undefined;
  // Dónde recibe transferencias el negocio activo (Nequi, llave, banco, QR).
  CuentasPago: undefined;
  AgendarCita: {
    negocioId: number;
    negocioNombre: string;
    servicio: Pick<Servicio, 'id' | 'nombre' | 'duracion_minutos' | 'entrega_minutos' | 'precio' | 'personalizacion'>;
    // Lo que ya eligió en la ficha del servicio.
    elecciones?: EleccionCaracteristica[];
    presencial?: boolean;
    // Desde Mis citas: mueve esa cita en vez de pedir una nueva.
    reprogramar?: { citaId: number; fecha: string; profesionalId: number | null };
  };
  MisCitas: undefined;
  // Las cotizaciones que los negocios le mandan al celular del cliente.
  MisCotizaciones: undefined;
  Cotizacion: { id: number; titulo?: string };
  // Lista de entrada a Mis propiedades, actividades, vacantes, postulaciones y citas.
  MiEspacio: undefined;
  AgendaNegocio: { negocioId?: number } | undefined;
  // `negocioId`: desde un push, el pedido puede ser de otro negocio que no es el activo.
  /** masTiempo: desde el aviso de atraso, abre la pregunta de cuánto más tardará. */
  ComercioPedidoDetalle: { pedido?: ComercioPedido; pedidoId?: number; negocioId?: number; masTiempo?: boolean };
  // Historial de pedidos del negocio activo (pestañas) y ventas de hoy.
  PedidosNegocio: undefined;
  // Cliente
  Explorar: { seccion?: SeccionCatalogo } | undefined;
  // Búsqueda en pantalla aparte. `filtroId`: la categoría (Productos) o el
  // tipo de negocio (Servicios) que estaba elegido en Explorar.
  // consulta: texto que llega ya escrito (p. ej. desde una sección de servicios que aún está vacía).
  Buscar: { seccion: 'productos' | 'servicios'; filtroId?: number | null; consulta?: string };
  // Todos los servicios generales de la ciudad, por grupo.
  MasServicios: undefined;
  // Los servicios de los negocios en una de esas secciones. `buscar`: su palabra para la búsqueda.
  ServiciosSeccion: { id: number; nombre: string; buscar?: string };
  // Mapa de negocios; `admin` suma a los domiciliarios en vivo.
  Mapa: { admin?: boolean } | undefined;
  // Propiedades: mapa con sus propios filtros, detalle, y las que publico.
  MapaPropiedades: undefined;
  // «Cómo llegar» dentro de la app: ruta por calles con indicaciones.
  // `modo`: con cuál arranca; `elegirModo`: deja cambiar entre moto y a pie.
  Ruta: { destino: DestinoRuta; modo?: ModoRuta; elegirModo?: boolean };
  // `vuelo` y `previa`: como en Negocio, al entrar desde Explorar.
  Propiedad: { id: number; titulo: string; vuelo?: boolean; previa?: Propiedad };
  MisPropiedades: undefined;
  // Actividades para reunirse: detalle (con «Me uno»), las que organizo y el formulario.
  Actividad: { id: number; titulo: string };
  MisActividades: undefined;
  // Sin `id`: publicar una nueva.
  EditarActividad: { id?: number } | undefined;
  // Empleos: la vacante (con «Me postulo»), las que publiqué, el formulario y mis postulaciones.
  Empleo: { id: number; titulo?: string };
  MisEmpleos: undefined;
  // Sin `id`: publicar una nueva.
  EditarEmpleo: { id?: number } | undefined;
  MisPostulaciones: undefined;
  // Transporte: pedir un viaje (con el vehículo ya elegido), el viaje de
  // principio a fin (pasajero o conductor) y el modo conductor.
  /** `destino`: ya elegido, va directo al vehículo. `abrir: 'buscar'`: con el buscador listo para escribir. `persona`: viaja alguien más, y dónde se recoge. */
  PedirViaje:
    | {
        vehiculo?: Vehiculo;
        destino?: DestinoViaje;
        parada?: PuntoViaje;
        abrir?: 'buscar';
        persona?: PersonaViaje & { origen: Coordenadas; origenTexto: string };
      }
    | undefined;
  Viaje: { id: number };
  // `aviso`: tocó la notificación de una solicitud (cambia con cada una).
  Conductor: { aviso?: number } | undefined;
  // Lo que ha ganado el conductor, por semana o por mes.
  Ganancias: undefined;
  // Viajes programados con cupos (la lista está en Transporte): uno, y publicar (conductor).
  Salida: { id: number };
  /** `inicial`: la ruta que alguien espera, o el regreso de un viaje con lo mismo de la ida. */
  PublicarSalida: { inicial?: { origen?: string; destino?: string; fecha?: string; cupos?: number; precio?: number; notas?: string; dias?: number[]; regreso?: boolean } } | undefined;
  // Enviar la placa, las fotos y la cédula para ser domiciliario, y ver en qué va.
  SerDomiciliario: undefined;
  // Lista de mercado: escribirla (con `lista` al pedir otra vez), verla con sus
  // ofertas, y del lado de la tienda la bandeja y cotizar una.
  ConsultarMercado: { lista?: ItemLista[] } | undefined;
  Consulta: { id: number };
  ConsultasNegocio: { negocioId?: number } | undefined;
  ResponderConsulta: { id: number; negocioId: number };
  // Sin `id`: publicar una nueva.
  EditarPropiedad: { id?: number } | undefined;
  // `productoId` opcional: al entrar desde una búsqueda de producto, el catálogo
  // resalta y hace scroll hasta ese producto.
  // `vuelo`: su foto viene volando desde la tarjeta de Explorar o de Buscar (VueloPortada).
  // `previa`: lo que ya se sabe de la tienda, para pintar su cabecera sin esperar al catálogo.
  Negocio: { id: number; nombre: string; imagen?: string | null; vuelo?: boolean; previa?: Negocio; productoId?: number; servicioId?: number; seccion?: 'productos' | 'servicios' };
  // Detalle de un producto del catálogo; `abierto`: si el negocio recibe pedidos.
  // Reseñas de una tienda o, con `productoId`, de uno de sus productos.
  Resenas: { negocioId: number; titulo: string; productoId?: number };
  Carrito: undefined;
  Checkout: undefined;
  /** `nueva`: abre de una vez el formulario si aún no hay ninguna guardada. */
  MisDirecciones: { nueva?: boolean } | undefined;
  MisPedidos: undefined;
  PedidoDetalle: { id: number };
  // Admin
  AdminTablero: undefined;
  AdminUsuarios: undefined;
  AdminNegocios: { porRevisar?: boolean } | undefined;
  // Pedidos en curso y cierre manual de los que se atascan.
  AdminPedidos: undefined;
  AdminReportes: undefined;
  // Barrios sugeridos por clientes, pendientes de aprobación.
  AdminBarrios: undefined;
  AdminConductores: undefined;
  // Confiabilidad de domiciliarios y negocios (vetados, en riesgo, eventos).
  AdminReputacion: undefined;
  AdminResenas: undefined;
  // Domiciliario: "Mis entregas", con las disponibles y las que lleva en curso.
  Entregas: undefined;
  // Domiciliario: entregas que ya completé (paginadas).
  PedidosEntregados: undefined;
};
