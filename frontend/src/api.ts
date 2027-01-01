import { Platform } from 'react-native';
import { solicitar, ErrorRed, TIEMPO_SUBIDA_MS } from './red';
import { comprimirFoto } from './fotos';
import { API_URL } from './config';
import { recordarTarifa } from './tarifaRecordada';
import type { OpcionesLinea } from './opcionesProducto';

/** Rol de una persona DENTRO de un negocio (no es un rol global). */
export type RolNegocio = 'propietario' | 'trabajador';

export type PermisosNegocio = {
  modificar_inventario: boolean;
  gestionar_pedidos: boolean;
  cambiar_estado: boolean;
  administrador: boolean;
};

export function tienePermiso(negocio: Negocio | null | undefined, permiso: keyof PermisosNegocio): boolean {
  return !!negocio && (negocio.rol === 'propietario' || !!negocio.permisos?.administrador || !!negocio.permisos?.[permiso]);
}

export type Usuario = {
  id: number;
  /** Nombre(s). Los apellidos van aparte. */
  name: string;
  apellidos?: string | null;
  /** Puede faltar si la persona se registró con su celular. */
  email: string | null;
  roles: string[];
  direccion?: string | null;
  barrio?: string | null;
  telefono?: string | null;
  /** Celular confirmado por WhatsApp: sirve para entrar y recuperar la clave. */
  telefono_verificado?: boolean;
  /** Código que la persona comparte para que un negocio la invite (ej. "U34F4D"). */
  codigo_publico?: string | null;
  /** Negocios donde es miembro activo, con su rol en cada uno. */
  negocios?: { id: number; nombre: string; rol: RolNegocio }[];
  /** Domiciliario: si está en turno (le llegan los avisos de pedidos). */
  en_turno?: boolean;
  /** Pidió ser domiciliario: en qué va la revisión. */
  registro_domiciliario?: 'pendiente' | 'rechazado' | 'aprobado' | null;
  /** Transporte: registró un vehículo para llevar pasajeros. */
  conductor?: boolean;
  /** Y el administrador ya lo aprobó: arranca en sus viajes. */
  conductor_aprobado?: boolean;
  /** Tiene una cuenta de Google conectada para entrar con ella. */
  google?: boolean;
  /** Tiene clave de 4 números. */
  tiene_pin?: boolean;
};

/**
 * Nombre para mostrar de cada tipo de cuenta. Toda cuenta nueva es Cliente
 * (rol 'usuario'); el domiciliario es un cliente que además reparte.
 */
const TIPOS_CUENTA: Record<string, string> = {
  administrador: 'Administrador',
  usuario: 'Cliente',
  domiciliario: 'Domiciliario',
};

export function nombreTipoCuenta(rol: string): string {
  return TIPOS_CUENTA[rol] ?? rol;
}

/** Una página de una lista paginada del backend. */
/** `total`: cuántos hay en todas las páginas (solo en las listas que lo envían). */
export type Pagina<T> = { items: T[]; pagina: number; ultima_pagina: number; total?: number };

export type LoginResponse = {
  user: Usuario;
  token: string;
  /**
   * Token del teléfono de confianza: con él, en este teléfono se entra solo
   * con la clave («Continuar como»). AuthContext lo guarda por cuenta.
   */
  dispositivo?: string;
};

/**
 * Nivel de confiabilidad (0–100) de un negocio o un domiciliario. Sube cuando
 * cumple (a tiempo, completo, entrega el dinero) y baja cuando falla; por
 * debajo de 30, o con dos faltas graves, queda vetado.
 */
export type NivelReputacion = 'nuevo' | 'excelente' | 'confiable' | 'regular' | 'riesgo' | 'vetado';

export type Reputacion = {
  puntaje: number;
  nivel: NivelReputacion;
  nivel_label: string;
  /** Pedidos que ya cuentan para el puntaje. */
  pedidos: number;
  vetado: boolean;
  motivo_veto: string | null;
};

/** Algo que subió o bajó el puntaje (con su pedido y motivo). */
/** Estrellas de una tienda o un producto (`promedio` es null sin reseñas). */
export type ResumenResenas = {
  promedio: number | null;
  total: number;
  /** Cuántas reseñas hay de cada nota (solo en la lista de reseñas). */
  distribucion?: { estrellas: number; cantidad: number }[];
};

export type EventoReputacion = {
  id: number;
  motivo: string;
  descripcion: string;
  puntos: number;
  grave: boolean;
  origen: 'sistema' | 'cliente' | 'negocio' | 'admin';
  comentario: string | null;
  pedido_id: number | null;
  anulado: boolean;
  fecha: string;
};

/** Cliente preferencial de un negocio: su nivel y lo que le rebajan en ESA tienda. */
export type DescuentoCliente = { nivel: string; porcentaje: number; texto: string };

/** Lo que se le rebajó a un pedido por ser cliente preferencial (el subtotal ya viene rebajado). */
export type DescuentoPedido = { nivel: string; porcentaje: number; valor: number; texto: string };

/** Lo que se rebaja de unos productos con ese porcentaje, al peso (como lo calcula el servidor). */
export function rebajaCliente(productos: number, porcentaje?: number | null): number {
  return porcentaje ? Math.round((productos * porcentaje) / 100) : 0;
}

export type Negocio = {
  permisos?: PermisosNegocio;
  /** Revisión del administrador (solo en «mis negocios»): rechazado trae el motivo. */
  aprobacion?: { estado: EstadoAprobacion; motivo: string | null };
  /** ¿Ve «Producción»? (módulo de Vitrina Gestión encendido y permiso para registrar lo que se hace). */
  puede_producir?: boolean;
  /** ¿Ve la tarjeta para marcar su llegada? (módulo Personal encendido y es trabajador del negocio). */
  marca_llegada?: boolean;
  id: number;
  nombre: string;
  /** Otros nombres con que lo buscan («barbería» para una peluquería). */
  nombres_alternos?: string[];
  descripcion: string | null;
  /** Tipo de negocio: Restaurante, Almacén de ropa, Panadería, etc. */
  categoria: string | null;
  categorias: string[];
  direccion: string | null;
  /** Barrio de Maicao donde queda (null en negocios de antes de pedirlo). */
  barrio?: string | null;
  telefono: string | null;
  /** Sin sesión: el servidor no manda precios, si está abierto, horario, ubicación ni contacto (llegan en null). */
  limitado?: boolean;
  activo: boolean;
  desactivado?: boolean;
  estado_texto?: 'Abierto' | 'Cerrado' | 'Almorzando';
  imagen?: string | null; // ruta relativa "/storage/negocios/x.jpg"
  imagen_tarjeta?: string | null;
  /** Minutos que el negocio promete tardar en tener listo un pedido. */
  tiempo_preparacion?: number;
  /** ¿Lleva pedidos a domicilio? false = solo para recoger en la tienda. */
  hace_domicilios?: boolean;
  /** Trabaja bajo pedido desde su casa: su dirección y su punto no son públicos (llegan en null). */
  desde_casa?: boolean;
  reputacion?: Reputacion;
  resenas?: ResumenResenas;
  /** Horario semanal: abre y cierra solo a esas horas. */
  horario?: HorarioSemana | null;
  /** "Hoy de 7:00 a. m. a 8:00 p. m." / "Hoy no abre" / 24/7: "Atiende las 24 horas, todos los días" (null sin horario). */
  horario_hoy?: string | null;
  /** Cerrado: "Abre mañana a las 6:30 a. m." (null si está abierto o no tiene horario). */
  abre_texto?: string | null;
  /** Lo que falta para que el horario lo cierre, solo si son 10 minutos o menos. */
  minutos_para_cerrar?: number | null;
  /** Hoy es festivo: rige el horario de festivos ('fes'). */
  festivo_hoy?: boolean;
  /** Mi rol en este negocio (solo en las rutas de "mis negocios"). */
  rol?: RolNegocio | null;
  /** Pin en el mapa (null = aún no lo ha fijado). */
  /** Si soy cliente preferencial de ESTA tienda (solo las que tienen el módulo): mi nivel y porcentaje. */
  mi_descuento?: DescuentoCliente | null;
  lat?: number | null;
  lng?: number | null;
};

/** Un punto del mapa. */
export type Coordenadas = { lat: number; lng: number };

/** Posición del domiciliario; `hace_segundos` = cuándo la reportó. */
export type UbicacionEnVivo = Coordenadas & { hace_segundos: number };

export type DiaSemana = 'lun' | 'mar' | 'mie' | 'jue' | 'vie' | 'sab' | 'dom';
/** Los 7 días y 'fes': el horario de los festivos, que esos días reemplaza al del día. */
export type ClaveHorario = DiaSemana | 'fes';
/** null = ese día no abre. Horas "HH:MM" (24 h); si cierra <= abre, cierra al día siguiente. */
export type FranjaHorario = { abre: string; cierra: string; almuerzo?: { inicio: string; fin: string } | null };
/** `siempre`: abierto 24/7 (los días van en null y no se cierra solo). */
export type HorarioSemana = Record<ClaveHorario, FranjaHorario | null> & { siempre?: boolean };

/** "Calle 12 #8-30 · Centro": la dirección con el barrio, si lo tiene. Quien trabaja en su casa solo dice el barrio. */
export function direccionConBarrio(n: { direccion?: string | null; barrio?: string | null; desde_casa?: boolean }): string {
  return [n.desde_casa ? 'Bajo pedido, desde su casa' : n.direccion, n.barrio].filter(Boolean).join(' · ');
}

export type Categoria = { id: number; nombre: string; productos?: number };

/**
 * Categoría GLOBAL del catálogo (Comida, Bebidas...). La crea el
 * administrador; el comerciante marca varias por producto (opcionales) y el
 * cliente filtra la búsqueda por ellas. No confundir con `Categoria`, las
 * secciones del menú de un negocio.
 */
export type CategoriaCatalogo = { id: number; nombre: string; nombres_alternos?: string[] };
export type TipoNegocio = { id: number; nombre: string; slug: string };

/**
 * Tipo GLOBAL de producto (Comida, Medicamento, Herramienta...), pre-creado
 * por la app. Define la sección de atributos del formulario: la pregunta
 * (atributo_label), el texto del botón de añadir y las sugerencias.
 */
export type TipoProducto = {
  id: number;
  nombre: string;
  slug: string;
  atributo_label: string;
  atributo_boton: string;
  sugerencias: string[] | null;
  /** Solo los tipos que manejan colores (ropa y calzado). */
  sugerencias_colores?: string[] | null;
};

export type Producto = {
  id: number;
  /** Sin sesión: el servidor no manda precios, si está abierto, horario, ubicación ni contacto (llegan en null). */
  limitado?: boolean;
  nombre: string;
  descripcion: string | null;
  precio: number;
  precio_token?: string;
  precio_vence_at?: string;
  tipo_venta?: string; // 'cantidad' | 'peso' | ...
  unidad_medida?: string; // 'unidad' | 'kg' | 'libra' | ...
  precio_formateado?: string; // ej. "$3.200 c/u" o "$8.900 / kg"
  imagen?: string | null; // ruta relativa "/storage/productos/x.jpg"
  imagen_tarjeta?: string | null;
  disponible: boolean;
  /** ¿Se lleva a domicilio? false = solo para recoger en la tienda. */
  domicilio?: boolean;
  /** Minutos que tarda normalmente en estar listo: prepararlo si es comida, empacarlo si no. */
  minutos_preparacion?: number | null;
  resenas?: ResumenResenas;
  categoria: Categoria | null;
  /** Otros nombres con que lo buscan («bolígrafo» para un lapicero). */
  nombres_alternos?: string[];
  /** Categorías globales (Comida, Bebidas...). */
  categorias_catalogo?: { id: number; nombre: string }[];
  /** Ingredientes, usos, tallas... según el tipo de producto. */
  atributos?: string[];
  /** Colores disponibles (ropa y calzado). */
  colores?: string[];
  /** Comida: de los ingredientes, los que el cliente no puede quitar. */
  ingredientes_fijos?: string[];
  /** Comida: extras que se piden aparte, con su precio por porción (0 = gratis). */
  extras?: ExtraProducto[];
  /** Porciones con sabor que reparte el cliente; null si no se eligen. */
  sabores?: SaboresProducto | null;
  /** Lo que el negocio deja elegir (color, relleno, mensaje…), en cualquier tipo de producto. */
  personalizacion?: Caracteristica[] | null;
  /** Tipo global; null en productos creados antes de existir esta función. */
  tipo_producto?: { id: number; nombre: string; slug: string; atributo_label: string } | null;
};

/** Un extra que ofrece un plato: "Porción de papas", $3.000 cada una. */
export type ExtraProducto = {
  nombre: string;
  precio: number;
  /** «Bola adicional»: por cada una el cliente elige un sabor más. */
  con_sabor?: boolean;
};

export type Sabor = { nombre: string; disponible: boolean };
/** Cómo se llama cada porción: «Elige 3 bolas». */
export type UnidadSabor = 'bola' | 'porcion' | 'sabor';

/** Lo que el cliente reparte al pedir el producto: 3 bolas entre los sabores que hay. */
export type SaboresProducto = {
  lista_id: number;
  lista: string;
  porciones: number;
  unidad: UnidadSabor;
  opciones: Sabor[];
};

/** Una opción de una característica: «Nutella», + $6.000. */
export type OpcionCaracteristica = {
  nombre: string;
  /** Lo que suma al precio (0 = nada). null sin sesión: no se ven precios. */
  precio: number | null;
  /** false = se acabó por ahora. */
  disponible: boolean;
};

/** Algo que el negocio deja elegir en un producto o servicio: «Relleno», «Color», «Mensaje en la torta». */
export type Caracteristica = {
  nombre: string;
  /** Elige una, elige varias o escribe lo que quiere. */
  tipo: 'una' | 'varias' | 'texto';
  obligatoria: boolean;
  /** Solo en «varias»: cuántas puede elegir (null = las que quiera). */
  maximo: number | null;
  opciones: OpcionCaracteristica[];
};

/** Lo que el cliente eligió (o escribió) en una característica. */
export type EleccionCaracteristica = {
  caracteristica: string;
  opciones?: { nombre: string; precio: number }[];
  texto?: string;
};

/** Lista de sabores del negocio; la misma sirve para varios productos. */
export type ListaSabores = { id: number; nombre: string; sabores: Sabor[]; productos: number };

/** Negocio tal como aparece en la lista de "Explorar". */
export type NegocioLista = {
  id: number;
  /** Sin sesión: el servidor no manda precios, si está abierto, horario, ubicación ni contacto (llegan en null). */
  limitado?: boolean;
  nombre: string;
  descripcion: string | null;
  /** Tipo de negocio: Restaurante, Almacén de ropa, Panadería, etc. */
  categoria: string | null;
  categorias: string[];
  direccion: string | null;
  barrio?: string | null;
  imagen?: string | null;
  productos: number;
  servicios?: number;
  abierto: boolean;
  estado_texto?: string;
  /** "Hoy de 7:00 a. m. a 8:00 p. m." si el negocio tiene horario. */
  horario_hoy?: string | null;
  /** Cerrado: "Abre mañana a las 6:30 a. m." (null si está abierto o no tiene horario). */
  abre_texto?: string | null;
  tiempo_preparacion?: number;
  hace_domicilios?: boolean;
  /** Trabaja bajo pedido desde su casa: su dirección y su punto no son públicos (llegan en null). */
  desde_casa?: boolean;
  reputacion?: Reputacion;
  resenas?: ResumenResenas;
  /** En una búsqueda: coincide por nombre o tipo (tolerando errores), no solo por lo que vende. */
  coincide_nombre?: boolean | null;
};

/**
 * Convierte la ruta relativa de imagen del backend (ej "/storage/...") en una
 * URL completa usando la API_URL. Devuelve undefined si no hay imagen, para
 * poder usarla directo en `source={{ uri }}` (Image no pinta nada si es undefined).
 */
export function imagenUrl(path?: string | null): string | undefined {
  if (!path) return undefined;
  if (path.startsWith('http')) return path;
  return `${API_URL}${path}`;
}

/** Las tarjetas y el vuelo al carrito comparten la descarga. La ficha conserva la foto grande. */
export function imagenTarjetaUrl(item?: Pick<Producto, 'imagen_tarjeta' | 'imagen'> | null): string | undefined {
  return imagenUrl(item?.imagen_tarjeta ?? item?.imagen);
}

/** Error de API que conserva el código HTTP (para distinguir 404, 422, etc.). */
export type ApiValidationErrors = Record<string, string[]>;

function validationErrors(data: any): ApiValidationErrors | undefined {
  if (!data?.errors || typeof data.errors !== 'object') return undefined;
  return data.errors as ApiValidationErrors;
}

function firstValidationMessage(errors?: ApiValidationErrors): string | undefined {
  if (!errors) return undefined;
  return (Object.values(errors)[0] as string[] | undefined)?.[0];
}

export class ApiError extends Error {
  status: number;
  errors?: ApiValidationErrors;
  /** Cuerpo de la respuesta, para los errores que traen datos (p. ej. el nuevo total). */
  data?: any;
  constructor(message: string, status: number, errors?: ApiValidationErrors, data?: any) {
    super(message);
    this.status = status;
    this.errors = errors;
    this.data = data;
    // El administrador apagó el módulo mientras la app lo mostraba (ver modulos.ts).
    if (status === 403 && data?.codigo === 'modulo_apagado' && typeof data.modulo === 'string') {
      alModuloApagado?.(data.modulo);
    }
  }
}

let alModuloApagado: ((modulo: string) => void) | null = null;
/** Para modulos.ts: qué hacer cuando el servidor responde que un módulo está apagado. */
export function escucharModuloApagado(fn: (modulo: string) => void) {
  alModuloApagado = fn;
}

/**
 * Aviso para AuthContext cuando el backend rechaza un token (401): esa sesión
 * ya no existe en el servidor (token revocado, base re-sembrada, otro backend…).
 * Recibe el token rechazado para no cerrar una sesión más nueva por una
 * petición vieja que llegó tarde.
 */
let onTokenRechazado: ((token: string) => void) | null = null;

export function alRechazarToken(cb: ((token: string) => void) | null) {
  onTokenRechazado = cb;
}

/** Modelo del teléfono, para que la persona reconozca sus teléfonos de confianza. */
function nombreDispositivo(): string | undefined {
  const c = Platform.constants as { Brand?: string; Model?: string } | undefined;
  const nombre = [c?.Brand, c?.Model].filter(Boolean).join(' ').trim();
  return nombre ? nombre.slice(0, 80) : undefined;
}

/** El backend pide un código de WhatsApp porque es la primera vez que se entra en este teléfono. */
export type CodigoAcceso = CodigoEnviado & { requiere_codigo: true; telefono: string };

/**
 * Entrar con el celular verificado y la clave de 4 números (POST /api/login).
 * En un teléfono de confianza (`dispositivo`) devuelve la sesión; en uno
 * nuevo devuelve `requiere_codigo` y el backend envía un código por WhatsApp
 * (ver confirmarCodigoAcceso). Con la clave bloqueada falla con 423 y
 * `data.codigo === 'clave_bloqueada'`.
 */
export function entrarConClave(telefono: string, pin: string, dispositivo?: string | null): Promise<LoginResponse | CodigoAcceso> {
  return publicPostDatos('/api/login', { telefono, pin, ...(dispositivo ? { dispositivo } : {}) }, 'No se pudo iniciar sesión.');
}

/** Segundo paso en un teléfono nuevo: el código de WhatsApp. El teléfono queda de confianza. */
export function confirmarCodigoAcceso(telefono: string, pin: string, codigo: string): Promise<LoginResponse> {
  return publicPostDatos(
    '/api/login/codigo',
    { telefono, pin, codigo, nombre_dispositivo: nombreDispositivo() },
    'No se pudo confirmar el código.',
  );
}

/**
 * «Continuar como»: el teléfono de confianza dice de qué cuenta es; falta la
 * clave. Si el teléfono ya no la recuerda falla con `data.codigo === 'dispositivo_desconocido'`.
 */
export function entrarEnDispositivo(dispositivo: string, pin: string): Promise<LoginResponse> {
  return publicPostDatos('/api/login', { dispositivo, pin }, 'No se pudo iniciar sesión.');
}

/**
 * Registro de una cuenta nueva contra POST /api/register.
 * Modelo unificado: no se elige rol. Toda cuenta nace como cliente y luego
 * puede crear sus negocios (o unirse a otros) desde "Mis negocios".
 * Devuelve usuario + token, o lanza Error con el mensaje del backend.
 */
export async function register(body: {
  name: string;
  apellidos: string;
  /** Opcional: la app lo pide después («Completa tu cuenta»). */
  email?: string | null;
  /** Clave de 4 números: con ella y el celular se entra. */
  pin: string;
  /** Opcionales: la dirección se pide en el primer pedido. */
  direccion?: string;
  barrio?: string;
  telefono: string;
  /** Token de verificarTelefono(): el número se confirmó por WhatsApp. */
  verificacion: string;
  // Autorización del tratamiento de datos (Ley 1581); el backend la exige.
  acepta_terminos: boolean;
}): Promise<LoginResponse> {
  let res: Response;
  try {
    res = await solicitar(`${API_URL}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        ...body,
        // El backend exige confirmar la clave (regla 'confirmed').
        pin_confirmation: body.pin,
        nombre_dispositivo: nombreDispositivo(),
      }),
    });
  } catch (error) {
    if (error instanceof ErrorRed) throw error;
    throw new Error('No se pudo conectar con el servidor. ¿Está corriendo la API?');
  }

  const data = await res.json().catch(() => ({} as any));

  if (!res.ok) {
    // El backend puede devolver errores de validación en data.errors.
    const errors = validationErrors(data);
    throw new ApiError(firstValidationMessage(errors) ?? data?.message ?? 'No se pudo crear la cuenta.', res.status, errors);
  }

  return data as LoginResponse;
}

// ---------- Entrar con Google ----------

/** Datos de Google para completar el registro (cuenta nueva). */
export type PerfilGoogle = { name: string; apellidos: string; email: string };

/**
 * Respuesta de POST /api/google: la sesión; `requiere_pin` si la cuenta ya
 * existe y falta su clave (se vuelve a llamar con el mismo token y `pin`); o
 * `nuevo` si esa cuenta de Google aún no tiene cuenta en Vitrina (falta
 * aceptar la política, revisar el nombre y crear la clave).
 */
export type RespuestaGoogle =
  | (LoginResponse & { nuevo?: undefined; requiere_pin?: undefined })
  | { requiere_pin: true; nuevo?: undefined; user: { id: number; name: string; apellidos?: string | null } }
  | { nuevo: true; requiere_pin?: undefined; perfil: PerfilGoogle };

/**
 * Entra con el «ID token» que Google le dio a la app (src/google.ts), con la
 * clave si ya la pidió (`pin`). Con `registro` (política aceptada, nombre,
 * apellidos y clave nueva) crea la cuenta. Si el correo ya tiene cuenta sin
 * Google conectado falla con 409 y `data.codigo === 'correo_existente'`.
 */
export async function entrarConGoogle(
  idToken: string,
  extra?: { pin?: string; dispositivo?: string | null; registro?: { name: string; apellidos: string; acepta_terminos: true; pin: string } },
): Promise<RespuestaGoogle> {
  const registro = extra?.registro ? { ...extra.registro, pin_confirmation: extra.registro.pin } : {};
  return publicPostDatos(
    '/api/google',
    {
      id_token: idToken,
      ...(extra?.pin ? { pin: extra.pin } : {}),
      ...(extra?.dispositivo ? { dispositivo: extra.dispositivo } : {}),
      ...registro,
      nombre_dispositivo: nombreDispositivo(),
    },
    'No se pudo entrar con Google.',
  );
}

/** «¿Olvidaste tu clave?» con Google: clave nueva (también la desbloquea) y entra. */
export function restablecerClaveConGoogle(idToken: string, pin: string): Promise<LoginResponse & { message: string }> {
  return publicPostDatos(
    '/api/password/google',
    { id_token: idToken, pin, pin_confirmation: pin, nombre_dispositivo: nombreDispositivo() },
    'No se pudo cambiar la clave.',
  );
}

/** Conecta una cuenta de Google a la cuenta con que se entró. */
export async function conectarGoogle(token: string, idToken: string): Promise<{ message: string; user: Usuario }> {
  const d = await authSend('POST', '/api/perfil/google', token, { id_token: idToken });
  return { message: d.message as string, user: d.user as Usuario };
}

/** Deja de entrar con Google (pide la clave y el celular verificado). */
export async function desconectarGoogle(token: string, pin: string): Promise<{ message: string; user: Usuario }> {
  const d = await authSend('DELETE', '/api/perfil/google', token, { pin });
  return { message: d.message as string, user: d.user as Usuario };
}

// ---------- Clave de 4 números (con sesión) ----------

/** Cambia la clave (pide la actual). Cierra las sesiones abiertas en otros teléfonos. */
export async function guardarClave(token: string, pin: string, pinActual: string): Promise<{ message: string; user: Usuario }> {
  const d = await authSend('POST', '/api/perfil/clave', token, { pin, pin_confirmation: pin, pin_actual: pinActual });
  return { message: d.message as string, user: d.user as Usuario };
}

/** Revisa la clave antes de una acción en dos pasos (cuenta como un intento). */
export async function comprobarClave(token: string, pin: string): Promise<void> {
  await authSend('POST', '/api/perfil/clave/comprobar', token, { pin });
}

/** ¿El error es de la clave (equivocada o bloqueada)? */
export function esErrorDeClave(e: unknown): boolean {
  return e instanceof ApiError && (e.status === 423 || !!e.errors?.pin || !!e.errors?.pin_actual);
}

/** ¿La clave quedó bloqueada por intentos fallidos? */
export function claveBloqueada(e: unknown): boolean {
  return e instanceof ApiError && e.status === 423;
}

// ---------- ¿Olvidaste tu clave? (sin sesión) ----------

/** POST público (sin token) con cuerpo JSON. Devuelve todo el cuerpo de la respuesta. */
async function publicPostDatos(path: string, body: any, porDefecto: string): Promise<any> {
  let res: Response;
  try {
    res = await solicitar(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (error) {
    if (error instanceof ErrorRed) throw error;
    throw new Error('No se pudo conectar con el servidor.');
  }
  const data = await res.json().catch(() => ({} as any));
  if (!res.ok) {
    const errors = validationErrors(data);
    const mensaje = res.status === 429 ? 'Demasiados intentos. Espera un minuto.' : data?.message;
    throw new ApiError(firstValidationMessage(errors) ?? mensaje ?? porDefecto, res.status, errors, data);
  }
  return data;
}

/**
 * Respuesta al pedir un código. `codigo_prueba` solo llega en local mientras
 * el backend no envía WhatsApp de verdad (WHATSAPP_DRIVER=log).
 */
export type CodigoEnviado = { message: string; espera?: number; codigo_prueba?: string };

/** Deja el celular en 10 dígitos (quita espacios, guiones y el +57). */
export function limpiarCelular(texto: string): string {
  return texto.replace(/\D/g, '').replace(/^57(?=3\d{9}$)/, '');
}

/**
 * Envía por WhatsApp un código de 6 números al celular verificado (la
 * respuesta no dice si el número tiene cuenta).
 */
export function pedirCodigoClave(telefono: string): Promise<CodigoEnviado> {
  return publicPostDatos('/api/password/codigo', { telefono: limpiarCelular(telefono) }, 'No se pudo enviar el código.');
}

/** Clave nueva con el código de WhatsApp (también la desbloquea). Entra directamente. */
export function restablecerClave(telefono: string, codigo: string, pin: string): Promise<LoginResponse & { message: string }> {
  return publicPostDatos(
    '/api/password/restablecer',
    { telefono: limpiarCelular(telefono), codigo, pin, pin_confirmation: pin, nombre_dispositivo: nombreDispositivo() },
    'No se pudo cambiar la clave.',
  );
}

// ---------- Confirmar el celular con un código por WhatsApp ----------

/** Registro: envía el código al celular (falla si el número ya tiene cuenta). */
export function pedirCodigoRegistro(telefono: string): Promise<CodigoEnviado> {
  return publicPostDatos('/api/telefono/codigo', { telefono }, 'No se pudo enviar el código.');
}

/** Registro: confirma el código y devuelve el token `verificacion` que pide register(). */
export async function verificarTelefonoRegistro(telefono: string, codigo: string): Promise<string> {
  const d = await publicPostDatos('/api/telefono/verificar', { telefono, codigo }, 'No se pudo confirmar el código.');
  return d.verificacion as string;
}

/**
 * Mi información: envía el código al número que se quiere verificar. Cambiar
 * el celular ya verificado pide la clave (`pin`).
 */
export async function pedirCodigoTelefonoPerfil(token: string, telefono: string, pin?: string): Promise<CodigoEnviado> {
  return (await authSend('POST', '/api/perfil/telefono/codigo', token, { telefono, ...(pin ? { pin } : {}) })) as CodigoEnviado;
}

/** Mi información: confirma el código; el número queda guardado y verificado. */
export async function verificarTelefonoPerfil(token: string, telefono: string, codigo: string): Promise<Usuario> {
  const d = await authSend('POST', '/api/perfil/telefono/verificar', token, { telefono, codigo });
  return d.user as Usuario;
}

// ---------- Barrios (Maicao) ----------

export type Barrio = { id: number; nombre: string };

/**
 * Lista pública de barrios aprobados de Maicao (para el selector de barrio).
 * No requiere token: se usa en el registro, antes de iniciar sesión.
 */
export async function getBarrios(): Promise<Barrio[]> {
  let res: Response;
  try {
    res = await solicitar(`${API_URL}/api/barrios`, {
      headers: { Accept: 'application/json' },
    });
  } catch (error) {
    if (error instanceof ErrorRed) throw error;
    throw new Error('No se pudo conectar con el servidor.');
  }
  const data = await res.json().catch(() => ({} as any));
  if (!res.ok) {
    throw new ApiError(data?.message ?? 'No se pudo cargar la lista de barrios.', res.status);
  }
  return (data.barrios ?? []) as Barrio[];
}

/**
 * Más o menos dónde queda un barrio (promedio de sus negocios y propiedades
 * públicos), para abrir ahí el mapa de la dirección. null si no se sabe; un
 * fallo de red también da null: el mapa abre igual.
 */
export async function getCentroBarrio(nombre: string): Promise<Coordenadas | null> {
  try {
    const res = await solicitar(`${API_URL}/api/barrios/centro?nombre=${encodeURIComponent(nombre)}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const c = data?.centro;
    return c && Number.isFinite(c.lat) && Number.isFinite(c.lng) ? { lat: c.lat, lng: c.lng } : null;
  } catch {
    return null;
  }
}

/**
 * GET con el token Sanctum. Lanza ApiError con el código HTTP. Con token vacío
 * va sin sesión: así lee el catálogo quien explora sin cuenta (el servidor deja
 * ver negocios, productos, reseñas y propiedades sin entrar).
 */
async function authGet(path: string, token: string): Promise<any> {
  let res: Response;
  try {
    res = await solicitar(`${API_URL}${path}`, {
      headers: token ? { Accept: 'application/json', Authorization: `Bearer ${token}` } : { Accept: 'application/json' },
    });
  } catch (error) {
    if (error instanceof ErrorRed) throw error;
    throw new Error('No se pudo conectar con el servidor.');
  }
  const data = await res.json().catch(() => ({} as any));
  if (!res.ok) {
    if (res.status === 401 && token) onTokenRechazado?.(token);
    const errors = validationErrors(data);
    throw new ApiError(firstValidationMessage(errors) ?? data?.message ?? 'Error en la petición.', res.status, errors, data);
  }
  return data;
}

/**
 * Canales en vivo que esta sesión debe escuchar (ver src/enVivo.ts) y mis
 * datos actuales: si el admin me cambió el rol o entré a un equipo, la sesión
 * se pone al día con esto.
 */
export async function getCanalesEnVivo(
  token: string,
): Promise<{ publicos: string[]; privados: string[]; user: Usuario }> {
  const d = await authGet('/api/en-vivo/canales', token);
  return { publicos: d.publicos ?? [], privados: d.privados ?? [], user: d.user as Usuario };
}

/** POST/PUT autenticado con cuerpo JSON. */
async function authSend(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, token: string, body?: any): Promise<any> {
  let res: Response;
  try {
    res = await solicitar(`${API_URL}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    if (error instanceof ErrorRed) throw error;
    throw new Error('No se pudo conectar con el servidor.');
  }
  const data = await res.json().catch(() => ({} as any));
  if (!res.ok) {
    if (res.status === 401) onTokenRechazado?.(token);
    // Si hay errores de validación, mostramos el primero (más útil que el genérico).
    const errors = validationErrors(data);
    throw new ApiError(firstValidationMessage(errors) ?? data?.message ?? 'Error en la petición.', res.status, errors, data);
  }
  return data;
}

/** Un archivo elegido en el teléfono para subirlo tal cual (una hoja de vida en PDF, por ejemplo). */
export type ArchivoElegido = { uri: string; nombre: string; tipo: string };

/**
 * Envío multipart/form-data autenticado, para subir archivos (imágenes).
 * Como PHP no parsea archivos en peticiones PUT reales, los "PUT" se simulan
 * con POST + campo `_method=PUT` (method spoofing de Laravel).
 * NO fijamos Content-Type: fetch pone el boundary correcto solo.
 */
async function authUpload(
  metodo: 'POST' | 'PUT',
  path: string,
  token: string,
  campos: Record<string, any>,
  imagenUri?: string,
  imagenesUri?: string[],
  archivos?: Record<string, string>,
  documentos?: Record<string, ArchivoElegido>,
): Promise<any> {
  // Las fotos se achican en el teléfono antes de subirlas (ver src/fotos.ts).
  if (imagenUri) imagenUri = await comprimirFoto(imagenUri);
  if (imagenesUri) imagenesUri = await Promise.all(imagenesUri.map(comprimirFoto));
  if (archivos) {
    archivos = Object.fromEntries(
      await Promise.all(Object.entries(archivos).map(async ([campo, uri]) => [campo, await comprimirFoto(uri)] as const)),
    );
  }
  const form = new FormData();
  if (metodo === 'PUT') {
    form.append('_method', 'PUT');
  }
  // Una lista de objetos va campo por campo, a cualquier profundidad: extras[0][nombre],
  // personalizacion[0][opciones][1][precio].
  const agregarCampo = (k: string, v: any) => {
    if (v === undefined) return;
    if (Array.isArray(v)) v.forEach((item, i) => agregarCampo(item && typeof item === 'object' ? `${k}[${i}]` : `${k}[]`, item));
    else if (v && typeof v === 'object') Object.entries(v).forEach(([campo, valor]) => agregarCampo(`${k}[${campo}]`, valor));
    else if (typeof v === 'boolean') form.append(k, v ? '1' : '0');
    else form.append(k, v === null ? '' : String(v)); // '' -> null en el backend
  };
  Object.entries(campos).forEach(([k, v]) => agregarCampo(k, v));
  if (imagenUri) {
    const nombre = imagenUri.split('/').pop() || 'foto.jpg';
    const ext = (nombre.split('.').pop() || 'jpg').toLowerCase();
    const tipo = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
    // En React Native el archivo se adjunta como {uri, name, type}.
    form.append('imagen', { uri: imagenUri, name: nombre, type: tipo } as any);
  }

  for (const [indice, uri] of (imagenesUri ?? []).entries()) {
    form.append(`imagenes[${indice}]`, { uri, name: `trabajo-${indice}.jpg`, type: 'image/jpeg' } as any);
  }

  for (const [campo, uri] of Object.entries(archivos ?? {})) {
    form.append(campo, { uri, name: `${campo}.jpg`, type: 'image/jpeg' } as any);
  }
  // Documentos (PDF, Word…): van tal cual, sin pasar por el compresor de fotos.
  for (const [campo, doc] of Object.entries(documentos ?? {})) {
    form.append(campo, { uri: doc.uri, name: doc.nombre, type: doc.tipo } as any);
  }
  let res: Response;
  try {
    res = await solicitar(`${API_URL}${path}`, {
      method: 'POST', // siempre POST; el PUT real se simula con _method
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      body: form,
    }, TIEMPO_SUBIDA_MS);
  } catch (error) {
    if (error instanceof ErrorRed) throw error;
    throw new Error('No se pudo conectar con el servidor.');
  }
  const data = await res.json().catch(() => ({} as any));
  if (!res.ok) {
    if (res.status === 401) onTokenRechazado?.(token);
    // El servidor web corta lo que pasa de su límite antes de llegar a Laravel (sin JSON).
    if (res.status === 413) throw new ApiError('Las fotos pesan demasiado. Prueba con menos fotos o más livianas.', 413);
    const errors = validationErrors(data);
    throw new ApiError(firstValidationMessage(errors) ?? data?.message ?? 'Error en la petición.', res.status, errors, data);
  }
  return data;
}

// ---------- Perfil personal (cualquier rol) ----------

/** Datos editables del perfil de la PERSONA (no del negocio). */
export type PerfilInput = {
  name: string;
  apellidos?: string | null;
  /** Vacío solo si la cuenta entra con su celular verificado. */
  email: string;
  /** Datos de contacto: obligatorios para clientes, opcionales para el resto. */
  direccion?: string;
  barrio?: string;
  telefono?: string;
};

/** Actualiza mi perfil personal. Devuelve el usuario ya actualizado. */
export async function actualizarPerfil(token: string, body: PerfilInput): Promise<Usuario> {
  const d = await authSend('PUT', '/api/perfil', token, body);
  return d.user as Usuario;
}

export type FotoDomiciliario = 'persona' | 'placa' | 'frente' | 'lado' | 'atras' | 'cedula_frente' | 'cedula_atras';

/** Lo que envié para ser domiciliario. El administrador lo revisa en la web. */
export type RegistroDomiciliario = {
  placa: string;
  estado: 'pendiente' | 'rechazado' | 'aprobado';
  /** Qué me pidieron corregir. */
  motivo: string | null;
  /** Enlaces firmados (ver imagenUrl). */
  fotos: Record<FotoDomiciliario, string>;
};

type EstadoRegistroDomiciliario = { registro: RegistroDomiciliario | null; user: Usuario };

/** Mi registro de domiciliario (null si no lo he enviado) y mi cuenta al día. */
export function getRegistroDomiciliario(token: string): Promise<EstadoRegistroDomiciliario> {
  return authGet('/api/perfil/domiciliario', token);
}

/** Pedir ser domiciliario, o corregir: solo viajan las fotos nuevas. */
export function enviarRegistroDomiciliario(
  token: string,
  placa: string,
  fotos: Partial<Record<FotoDomiciliario, string>>,
): Promise<EstadoRegistroDomiciliario & { message: string }> {
  const archivos = Object.fromEntries(Object.entries(fotos).map(([k, uri]) => [`foto_${k}`, uri]));
  return authUpload('POST', '/api/perfil/domiciliario', token, { placa }, undefined, undefined, archivos);
}

/**
 * El domiciliario deja de repartir y queda solo como cliente (o retira su
 * solicitud si aún espera la revisión). Se borran su placa y sus fotos.
 * Falla con 409 si tiene entregas en curso.
 */
export async function dejarDeSerDomiciliario(token: string): Promise<{ message: string; user: Usuario }> {
  const d = await authSend('DELETE', '/api/perfil/domiciliario', token);
  return { message: d.message as string, user: d.user as Usuario };
}

/**
 * Elimina la cuenta (anonimiza los datos). Se confirma con la clave de 4
 * números. Puede fallar con 409 si hay pedidos o entregas en curso.
 */
export async function eliminarCuenta(token: string, pin: string): Promise<void> {
  await authSend('DELETE', '/api/cuenta', token, { pin });
}

// ---------- Cliente: ubicaciones ----------

export type FotosDireccion = Partial<Record<'frente' | 'izquierda' | 'derecha', string>>;

export type ClienteDireccion = {
  fotos?: FotosDireccion;
  id: number;
  nombre?: string | null;
  direccion: string;
  barrio: string;
  /** Cómo llegar, en palabras del cliente ("frente a la tienda La 14"). */
  indicaciones?: string | null;
  es_principal: boolean;
  /** Las direcciones antiguas pueden carecer de punto; deben completarse antes de pedir. */
  lat?: number | null;
  lng?: number | null;
};

/** Dirección con punto obligatorio y tres fotos; al editar se conservan las fotos existentes. */
export type DatosDireccion = {
  fotos?: FotosDireccion;
  direccion: string;
  barrio: string;
  indicaciones?: string | null;
  nombre?: string | null;
  lat?: number | null;
  lng?: number | null;
};

export async function getClienteDirecciones(token: string): Promise<ClienteDireccion[]> {
  const d = await authGet('/api/cliente/direcciones', token);
  return (d.direcciones ?? []) as ClienteDireccion[];
}

function archivosDireccion(fotos?: FotosDireccion): Record<string, string> {
  return Object.fromEntries(Object.entries(fotos ?? {}).filter(([, uri]) => !uri.startsWith('/api/')).map(([tipo, uri]) => [`foto_${tipo}`, uri]));
}

export async function crearClienteDireccion(
  token: string,
  body: DatosDireccion,
): Promise<ClienteDireccion> {
  const { fotos, ...campos } = body;
  const d = await authUpload('POST', '/api/cliente/direcciones', token, campos, undefined, undefined, archivosDireccion(fotos));
  return d.direccion as ClienteDireccion;
}

export async function editarClienteDireccion(
  token: string, id: number, body: DatosDireccion,
): Promise<ClienteDireccion> {
  const { fotos, ...campos } = body;
  const d = await authUpload('PUT', `/api/cliente/direcciones/${id}`, token, campos, undefined, undefined, archivosDireccion(fotos));
  return d.direccion as ClienteDireccion;
}

export async function marcarDireccionPrincipal(token: string, id: number): Promise<ClienteDireccion[]> {
  const d = await authSend('PUT', `/api/cliente/direcciones/${id}/principal`, token);
  return d.direcciones;
}

export async function eliminarClienteDireccion(token: string, id: number): Promise<ClienteDireccion[]> {
  const d = await authSend('DELETE', `/api/cliente/direcciones/${id}`, token);
  return d.direcciones;
}

// ---------- Mis negocios (modelo unificado: propietario o trabajador) ----------
//
// Toda la gestión va contra /api/negocios/{negocioId}/...: una persona puede
// tener varios negocios y trabajar en otros. El backend autoriza por la
// membresía en ESE negocio, no por un rol global.

/** Negocios donde soy miembro activo (con mi rol) + mi código público. */
export async function getMisNegocios(
  token: string,
): Promise<{ negocios: Negocio[]; codigoPublico: string | null }> {
  const data = await authGet('/api/negocios/mios', token);
  return {
    negocios: (data.negocios ?? []) as Negocio[],
    codigoPublico: data.codigo_publico ?? null,
  };
}

/** Productos de un negocio mío. Sin opciones trae la primera página (15). */
export async function getProductos(
  token: string,
  negocioId: number,
  opts?: { porPagina?: number },
): Promise<Producto[]> {
  const qs = opts?.porPagina ? `?por_pagina=${opts.porPagina}` : '';
  const data = await authGet(`/api/negocios/${negocioId}/productos${qs}`, token);
  return (data.data ?? []) as Producto[];
}

// ---------- Crear / editar un negocio ----------

/** Datos editables del negocio. `categoria` es obligatoria al crear. */
export type NegocioInput = {
  nombre: string;
  descripcion?: string | null;
  categoria?: string | null;
  categorias?: string[];
  /** Otros nombres con que lo buscan. `null` los borra. */
  nombres_alternos?: string[] | null;
  direccion?: string | null;
  barrio?: string;
  telefono?: string | null;
  activo?: boolean;
  tiempo_preparacion?: number;
  /** ¿Lleva pedidos a domicilio? */
  hace_domicilios?: boolean;
  /** Trabaja desde su casa: exige el punto, que solo ve quien va a recoger o tiene cita. */
  desde_casa?: boolean;
  /** null = sin horario (solo el switch Abierto/Cerrado). */
  horario?: HorarioSemana | null;
  /** Pin en el mapa; null en ambos lo quita. */
  lat?: number | null;
  lng?: number | null;
};

/**
 * El horario viaja como texto JSON: el formulario con foto es multipart y ahí
 * no caben objetos anidados (el backend lo convierte de vuelta).
 */
function cuerpoNegocio(body: Partial<NegocioInput>): Record<string, any> {
  const { horario, ...resto } = body;
  return horario === undefined ? resto : { ...resto, horario: JSON.stringify(horario) };
}

/** Crea un negocio nuevo (quedo como propietario). Con `imagenUri` sube la foto. */
export async function crearNegocio(
  token: string,
  body: NegocioInput,
  imagenUri?: string,
): Promise<Negocio> {
  const datos = cuerpoNegocio(body);
  const d = imagenUri
    ? await authUpload('POST', '/api/negocios', token, datos, imagenUri)
    : await authSend('POST', '/api/negocios', token, datos);
  return d.negocio as Negocio;
}

/** Actualiza un negocio (solo el propietario). Con `imagenUri` reemplaza la foto. */
export async function actualizarNegocio(
  token: string,
  negocioId: number,
  /** Solo lo que cambia: el servidor conserva lo demás. */
  body: Partial<NegocioInput>,
  imagenUri?: string,
): Promise<Negocio> {
  const datos = cuerpoNegocio(body);
  const d = imagenUri
    ? await authUpload('PUT', `/api/negocios/${negocioId}`, token, datos, imagenUri)
    : await authSend('PUT', `/api/negocios/${negocioId}`, token, datos);
  return d.negocio as Negocio;
}

/**
 * Abrir/cerrar el negocio rápidamente (switch de la topbar).
 * Reutiliza `activo`: cerrado = no visible para los clientes en Explorar.
 */
export async function cambiarEstadoNegocio(
  token: string,
  negocioId: number,
  activo: boolean,
): Promise<Negocio> {
  const d = await authSend('PUT', `/api/negocios/${negocioId}`, token, { activo });
  return d.negocio as Negocio;
}

// ---------- Catálogo del negocio: CRUD de productos ----------

/** Datos editables de un producto. */
export type ProductoInput = {
  nombre: string;
  descripcion?: string | null;
  /** En pesos colombianos, entero: sin puntos ni comas. */
  precio: number;
  tipo_venta?: string;
  unidad_medida?: string;
  disponible?: boolean;
  /** false = solo para recoger en la tienda. */
  domicilio?: boolean;
  /** Minutos que tarda en estar listo (prepararlo o empacarlo): obligatorio al crear. */
  minutos_preparacion?: number;
  /** Tipo global (Comida, Medicamento...): obligatorio al crear. */
  tipo_producto_id?: number;
  /** Ingredientes, usos, tallas... `null` los borra (lista vacía). */
  atributos?: string[] | null;
  colores?: string[] | null;
  /** Comida: ingredientes que el cliente no puede quitar. */
  ingredientes_fijos?: string[] | null;
  /** Comida: extras con su precio por porción. */
  extras?: ExtraProducto[] | null;
  /** Lista de la que el cliente elige sabores (null = no elige) y cuántas porciones trae. */
  lista_sabores_id?: number | null;
  porciones_sabor?: number | null;
  unidad_sabor?: UnidadSabor | null;
  /** Lo que el cliente elige (color, relleno…). `null` lo borra. */
  personalizacion?: Caracteristica[] | null;
  /** Otros nombres («bolígrafo» para un lapicero). `null` los borra. */
  nombres_alternos?: string[] | null;
  /** Ids de categorías globales (opcionales, varias). `null` las quita. */
  categorias_catalogo?: number[] | null;
};

/**
 * Categorías globales visibles. `uso: 'filtro'` trae solo las que hoy
 * encuentran algo (para los botones de la búsqueda); sin él, todas (para el
 * formulario de producto).
 */
export async function getCategoriasCatalogo(token: string, uso?: 'filtro'): Promise<CategoriaCatalogo[]> {
  const data = await authGet(`/api/categorias-catalogo${uso ? `?uso=${uso}` : ''}`, token);
  return (data.categorias ?? []) as CategoriaCatalogo[];
}

/** Filtros de la búsqueda del cliente (los botones bajo la barra). */
export type FiltrosBusqueda = {
  /** Solo negocios abiertos ahora (y sus productos). */
  abierto?: boolean;
  /** Categoría global (Comida, Bebidas...). */
  categoriaCatalogoId?: number | null;
  /** «Negocios»: el texto se busca solo en el nombre del negocio, no en lo que vende. */
  porNombre?: boolean;
};

function paramsFiltros(params: URLSearchParams, filtros?: FiltrosBusqueda) {
  if (filtros?.abierto) params.set('abierto', '1');
  if (filtros?.categoriaCatalogoId != null) params.set('categoria_catalogo_id', String(filtros.categoriaCatalogoId));
  if (filtros?.porNombre) params.set('por', 'nombre');
}

/** Tipos globales de producto con su configuración de atributos. */
export async function getTiposProducto(token: string): Promise<TipoProducto[]> {
  const data = await authGet('/api/tipos-producto', token);
  return (data.tipos_producto ?? []) as TipoProducto[];
}

export async function crearProducto(
  token: string,
  negocioId: number,
  body: ProductoInput,
  imagenUri?: string,
): Promise<Producto> {
  const path = `/api/negocios/${negocioId}/productos`;
  const d = imagenUri
    ? await authUpload('POST', path, token, body, imagenUri)
    : await authSend('POST', path, token, body);
  return d.producto as Producto;
}

export async function actualizarProducto(
  token: string,
  negocioId: number,
  id: number,
  body: ProductoInput,
  imagenUri?: string,
): Promise<Producto> {
  const path = `/api/negocios/${negocioId}/productos/${id}`;
  const d = imagenUri
    ? await authUpload('PUT', path, token, body, imagenUri)
    : await authSend('PUT', path, token, body);
  return d.producto as Producto;
}

/** Agotado o de nuevo a la venta, de un toque desde la lista (sin abrir el formulario). */
export async function cambiarDisponibleProducto(token: string, negocioId: number, id: number, disponible: boolean): Promise<Producto> {
  const d = await authSend('PUT', `/api/negocios/${negocioId}/productos/${id}`, token, { disponible });
  return d.producto as Producto;
}

export async function eliminarProducto(token: string, negocioId: number, id: number): Promise<void> {
  await authSend('DELETE', `/api/negocios/${negocioId}/productos/${id}`, token);
}

// ---------- Listas de sabores del negocio ----------

export async function getListasSabores(token: string, negocioId: number): Promise<ListaSabores[]> {
  const d = await authGet(`/api/negocios/${negocioId}/sabores`, token);
  return (d.listas ?? []) as ListaSabores[];
}

/** Crea la lista (sin `id`) o guarda sus cambios. */
export async function guardarListaSabores(
  token: string,
  negocioId: number,
  datos: { nombre?: string; sabores?: Sabor[] },
  id?: number | null,
): Promise<ListaSabores> {
  const path = `/api/negocios/${negocioId}/sabores`;
  const d = id ? await authSend('PUT', `${path}/${id}`, token, datos) : await authSend('POST', path, token, datos);
  return d.lista as ListaSabores;
}

/** «Se acabó la fresa»: sale al instante de todos los productos que usan la lista. */
export async function cambiarDisponibleSabor(token: string, negocioId: number, id: number, nombre: string, disponible: boolean): Promise<ListaSabores> {
  const d = await authSend('PUT', `/api/negocios/${negocioId}/sabores/${id}/disponible`, token, { nombre, disponible });
  return d.lista as ListaSabores;
}

export async function eliminarListaSabores(token: string, negocioId: number, id: number): Promise<void> {
  await authSend('DELETE', `/api/negocios/${negocioId}/sabores/${id}`, token);
}

// ---------- Pago por transferencia ----------

export type TipoCuentaPago = 'llave' | 'nequi' | 'daviplata' | 'bancolombia' | 'banco' | 'qr';

/** Una cuenta donde el negocio recibe transferencias. */
export type CuentaPago = {
  id: number;
  tipo: TipoCuentaPago;
  /** «Nequi», «Banco de Bogotá», «Llave», «Código QR»… */
  nombre: string;
  banco: string | null;
  /** Celular, número de cuenta o llave (null si es solo QR). */
  numero: string | null;
  tipo_cuenta: 'ahorros' | 'corriente' | null;
  titular: string;
  /** Imagen del código QR ("/storage/..."). */
  qr: string | null;
};

/**
 * En qué va un pago por transferencia: el cliente debe pagar, avisó que
 * pagó, el negocio confirmó que le llegó o no lo encuentra.
 */
export type PagoEstado = 'por_pagar' | 'informado' | 'confirmado' | 'no_llego';

export type PagoPedido = {
  estado: PagoEstado | null;
  /** La cuenta en la que el cliente dice que pagó. */
  cuenta: CuentaPago | null;
  /** Ruta protegida de la foto del comprobante (con el token). */
  comprobante: string | null;
  informado_at: string | null;
  confirmado_at: string | null;
  no_llego_at: string | null;
};

export type PagoCliente = PagoPedido & {
  /** Cuentas del negocio, solo mientras el cliente tiene que pagar. */
  cuentas: CuentaPago[];
  puede_informar: boolean;
};

export type PagoNegocio = PagoPedido & { puede_confirmar: boolean };

/** Las cuentas de pago de un negocio (las edita el propietario o un administrador). */
export async function getCuentasPago(token: string, negocioId: number): Promise<{ cuentas: CuentaPago[]; puede_editar: boolean; maximo: number }> {
  const d = await authGet(`/api/negocios/${negocioId}/cuentas-pago`, token);
  return { cuentas: (d.cuentas ?? []) as CuentaPago[], puede_editar: !!d.puede_editar, maximo: d.maximo ?? 6 };
}

export type CuentaPagoForm = {
  tipo: TipoCuentaPago;
  titular: string;
  numero?: string | null;
  banco?: string | null;
  tipo_cuenta?: 'ahorros' | 'corriente' | null;
  /** Imagen del QR recién elegida (URI local). */
  qrUri?: string;
  quitar_qr?: boolean;
};

/** Crea (sin id) o edita una cuenta de pago. Pide la clave de 4 números (`pin`). */
export async function guardarCuentaPago(token: string, negocioId: number, form: CuentaPagoForm, pin: string, id?: number): Promise<CuentaPago> {
  const { qrUri, ...campos } = form;
  const d = await authUpload('POST', `/api/negocios/${negocioId}/cuentas-pago${id ? `/${id}` : ''}`, token, { ...campos, pin }, undefined, undefined, qrUri ? { qr: qrUri } : undefined);
  return d.cuenta as CuentaPago;
}

/** Borra una cuenta de pago. Pide la clave de 4 números. */
export async function eliminarCuentaPago(token: string, negocioId: number, id: number, pin: string): Promise<void> {
  await authSend('DELETE', `/api/negocios/${negocioId}/cuentas-pago/${id}`, token, { pin });
}

/** El cliente avisa que ya pagó: en qué cuenta y, si quiere, la foto del comprobante. */
export async function informarPago(token: string, pedidoId: number, cuentaId: number, comprobanteUri?: string | null): Promise<string> {
  const d = await authUpload('POST', `/api/pedidos/${pedidoId}/pago`, token, { cuenta_id: cuentaId }, undefined, undefined, comprobanteUri ? { comprobante: comprobanteUri } : undefined);
  return d.message as string;
}

/** El negocio revisó su cuenta: el dinero llegó (confirmado) o no lo encuentra. */
export async function revisarPago(token: string, negocioId: number, pedidoId: number, estado: 'confirmado' | 'no_llego'): Promise<string> {
  const d = await authSend('PUT', `/api/negocios/${negocioId}/pedidos/${pedidoId}/pago`, token, { estado });
  return d.message as string;
}

/** Pedidos recibidos por un negocio mío. */
export type ComercioPedido = {
  reembolso_solicitado?: boolean;
  faltante_motivo?: string | null;
  /** Lo que no hay y lo que se le ofreció al cliente en su lugar. */
  faltante_items?: FaltanteItem[] | null;
  faltante_ofrecidos?: ProductoOfrecido[] | null;
  puede_confirmar_devolucion?: boolean;
  id: number;
  /** Lo que ven las personas; el id solo sirve para las rutas. */
  codigo: string;
  estado: string;
  estado_label: string;
  fecha?: string;
  /** Lo del negocio (productos); el domicilio es aparte. */
  subtotal?: number;
  /** Cliente preferencial: lo que se le rebajó (el subtotal ya viene rebajado). */
  descuento?: DescuentoPedido | null;
  costo_domicilio?: number;
  total: number;
  metodo_pago: string;
  /** 'recoger': el cliente pasa por él y dicta su código en la tienda. */
  tipo_entrega?: TipoEntrega;
  /** Solo transferencia: en qué va el pago y si el negocio puede confirmarlo. */
  pago?: PagoNegocio | null;
  /** Cancelado por transferencia: la devolución al cliente. */
  reembolso?: ReembolsoPedido | null;
  /** Por transferencia el negocio le entrega el domicilio al domiciliario al recoger. */
  domicilio_lo_entrega_negocio?: boolean;
  /** El domiciliario dijo al salir que no le diste el domicilio. */
  debe_domicilio?: boolean;
  direccion_entrega: string;
  entrega_indicaciones?: string | null;
  /** Efectivo: con qué billete paga el cliente (null = el valor exacto). */
  paga_con?: number | null;
  telefono_contacto: string | null;
  cliente: string | null;
  domiciliario: string | null;
  /** Solo mientras el domiciliario lleva el pedido. */
  domiciliario_telefono?: string | null;
  domiciliario_reputacion?: Reputacion | null;
  cancelado_por?: CanceladoPor | null;
  motivo_cancelacion?: string | null;
  /** El comercio puede cancelar antes de marcar listo, con motivo escrito. */
  puede_cancelar?: boolean;
  /** Ya pasó el tiempo libre: cancelarlo le baja la confiabilidad al negocio. */
  cancelar_penaliza?: boolean;
  motivos_cancelacion?: string[];
  /** Sin aceptar: lo que suelen tardar sus productos. Aceptado: lo que dijo el negocio al aceptarlo. */
  minutos_preparacion?: number | null;
  /** Minutos que el negocio pidió de más sobre lo que prometió. */
  minutos_extra?: number;
  /** Para cuándo queda listo con lo prometido y lo pedido de más (solo mientras se prepara). */
  listo_prometido_at?: string | null;
  /** Se pasó del tiempo: hay que confirmar que se prepara y cuántos minutos más. */
  preparacion_atrasada?: boolean;
  /** Domicilio listo: segundos que les quedan a los domiciliarios para tomarlo. */
  segundos_oferta?: number | null;
  /** Nadie lo tomó a tiempo: el negocio vuelve a avisar o le cuenta al cliente. */
  oferta_vencida?: boolean;
  /** Ya se le avisó al cliente que no hay domiciliario. */
  sin_domiciliario_avisado?: boolean;
  /** Dónde va el domiciliario mientras viene a recoger (estado "tomado"). */
  domiciliario_ubicacion?: UbicacionEnVivo | null;
  /** Justificación del domiciliario si se está demorando. */
  novedad?: string | null;
  /** Solo efectivo: lo que el negocio dijo del dinero. */
  efectivo_ocupado_at?: string | null;
  dinero_estado?: DineroEstado | null;
  puede_confirmar_dinero?: boolean;
  items: PedidoItem[];
};

export type DineroEstado = 'recibido' | 'incompleto' | 'no_recibido';

/** Quién canceló un pedido; 'sistema': nadie del negocio respondió a tiempo. */
export type CanceladoPor = 'cliente' | 'negocio' | 'sistema' | 'administrador' | 'cliente_no_encontrado';

/** Qué pasó con un pedido cancelado, contado al equipo del negocio. */
export function textoCancelacion(p: { cancelado_por?: CanceladoPor | null; motivo_cancelacion?: string | null }): string {
  const quien = {
    cliente: 'El cliente lo canceló',
    sistema: 'Venció: nadie lo aceptó a tiempo',
    negocio: 'Lo cancelaron ustedes',
    administrador: 'Vitrina lo cerró',
    cliente_no_encontrado: 'El cliente no fue encontrado; el comercio recibió la devolución',
  }[p.cancelado_por ?? 'negocio'];
  return p.motivo_cancelacion ? `${quien}: ${p.motivo_cancelacion}` : `${quien}.`;
}

/** Pedido que nadie ha aceptado: de aquí sale la alarma con la app abierta. */
export type PedidoPorAceptar = {
  id: number;
  /** Lo que ven las personas; el id solo sirve para las rutas. */
  codigo: string;
  negocio_id: number;
  negocio: string | null;
  total: number;
  /** Lo que le queda antes de vencer. */
  segundos: number;
  /** Lo que suelen tardar sus productos: se sugiere al aceptar. */
  minutos_preparacion?: number | null;
  /**
   * Vende comida: el pedido sale en un aviso grande para aceptarlo ya. Las
   * demás tiendas lo ven en un mensaje arriba que abre el pedido.
   */
  de_comida?: boolean;
};

/** Cierre del horario automático que el dueño debe confirmar. */
export type CierrePorConfirmar = {
  id: number;
  nombre: string;
  /** "8:00 p. m." */
  cierra_texto: string;
  segundos: number;
  /** HH:mm. Se acepta una hora después de `ahora` y hasta `hasta` (puede pasar de medianoche). */
  cierra?: string;
  ahora?: string;
  hasta?: string;
};

export async function getCierresPorConfirmar(token: string): Promise<CierrePorConfirmar[]> {
  const d = await authGet('/api/negocios/mios/por-cerrar', token);
  return (d.cierres ?? []) as CierrePorConfirmar[];
}

/** `hora` null: sí cierra a la hora del horario. "21:30": cierra a esa, solo hoy. */
export async function confirmarCierre(token: string, negocioId: number, hora: string | null): Promise<void> {
  await authSend('PUT', `/api/negocios/mios/${negocioId}/cierre`, token, { hora });
}

/** Pedidos sin aceptar de todos mis negocios. */
export async function getPedidosPorAceptar(token: string): Promise<PedidoPorAceptar[]> {
  const d = await authGet('/api/negocios/mios/por-aceptar', token);
  return (d.pedidos ?? []) as PedidoPorAceptar[];
}

export async function getPedidosComercio(token: string, negocioId: number): Promise<ComercioPedido[]> {
  const d = await authGet(`/api/negocios/${negocioId}/pedidos`, token);
  return (d.pedidos ?? []) as ComercioPedido[];
}

/** Aceptar un pedido en espera: el negocio se compromete a prepararlo. */
/** Acepta el pedido diciendo en cuántos minutos estará listo. */
export async function aceptarPedido(token: string, negocioId: number, id: number, minutosPreparacion: number): Promise<void> {
  await authSend('PUT', `/api/negocios/${negocioId}/pedidos/${id}/aceptar`, token, { minutos_preparacion: minutosPreparacion });
}

/** Se pasó del tiempo: confirma que lo sigue preparando y cuántos minutos más necesita. */
export async function pedirMasTiempo(token: string, negocioId: number, id: number, minutos: number): Promise<string> {
  const d = await authSend('PUT', `/api/negocios/${negocioId}/pedidos/${id}/mas-tiempo`, token, { minutos });
  return d.message as string;
}

export async function marcarPedidoListo(token: string, negocioId: number, id: number): Promise<void> {
  await authSend('PUT', `/api/negocios/${negocioId}/pedidos/${id}/listo`, token);
}

/** Nadie tomó el domicilio a tiempo: volver a avisar a los domiciliarios en turno. */
export async function volverAOfrecerPedido(token: string, negocioId: number, id: number): Promise<string> {
  const d = await authSend('PUT', `/api/negocios/${negocioId}/pedidos/${id}/volver-a-ofrecer`, token);
  return d.message as string;
}

/** Nadie tomó el domicilio a tiempo: avisarle al cliente que no hay domiciliario. */
export async function avisarSinDomiciliario(token: string, negocioId: number, id: number): Promise<string> {
  const d = await authSend('PUT', `/api/negocios/${negocioId}/pedidos/${id}/sin-domiciliario`, token);
  return d.message as string;
}

/** Pedido para recoger: el cliente pasó por él y dictó su código. */
export async function entregarEnTienda(token: string, negocioId: number, id: number, codigo: string): Promise<void> {
  await authSend('PUT', `/api/negocios/${negocioId}/pedidos/${id}/entregar-en-tienda`, token, { codigo });
}

/** Entregarle el pedido al domiciliario, con el código que él dicta. */
export async function confirmarRecogida(token: string, negocioId: number, id: number, codigo: string): Promise<void> {
  await authSend('PUT', `/api/negocios/${negocioId}/pedidos/${id}/recogido`, token, { codigo });
}

/** Pestañas del historial de pedidos del negocio. */
/** `vencidos`: nadie del negocio los aceptó a tiempo (los canceló el sistema). */
export type GrupoPedidos = 'en_espera' | 'en_curso' | 'entregados' | 'cancelados' | 'vencidos';

export type PedidosNegocioPagina = {
  pedidos: ComercioPedido[];
  pagina: number;
  ultima_pagina: number;
  total: number;
};

/** Historial paginado (20 por página) de un grupo de pedidos del negocio. */
export function getPedidosNegocio(
  token: string,
  negocioId: number,
  grupo: GrupoPedidos,
  pagina = 1,
): Promise<PedidosNegocioPagina> {
  return authGet(`/api/negocios/${negocioId}/pedidos?grupo=${grupo}&page=${pagina}`, token);
}

/** Un pedido del negocio (p. ej. al abrirlo desde una notificación). */
export function getPedidoNegocio(token: string, negocioId: number, id: number): Promise<ComercioPedido> {
  return authGet(`/api/negocios/${negocioId}/pedidos/${id}`, token);
}

/** Resumen de hoy: pedidos, entregados, cancelados y ventas (sin domicilios). */
export type ResumenNegocio = {
  pedidos: number;
  en_curso: number;
  entregados: number;
  cancelados: number;
  /** Vencidos hoy porque nadie los aceptó a tiempo (aparte de los cancelados). */
  vencidos?: number;
  ventas: number;
};

export function getResumenNegocio(token: string, negocioId: number): Promise<ResumenNegocio> {
  return authGet(`/api/negocios/${negocioId}/pedidos/resumen`, token);
}

/** El comercio rechaza o cancela antes de marcar listo, con motivo obligatorio. */
export async function cancelarPedidoNegocio(token: string, negocioId: number, id: number, motivo?: string): Promise<void> {
  await authSend('PUT', `/api/negocios/${negocioId}/pedidos/${id}/cancelar`, token, { motivo: motivo || null });
}

/** Pedido en efectivo: ¿el domiciliario le entregó el dinero al negocio? */
export async function confirmarDinero(
  token: string,
  negocioId: number,
  id: number,
  estado: DineroEstado,
): Promise<string> {
  const d = await authSend('PUT', `/api/negocios/${negocioId}/pedidos/${id}/dinero`, token, { estado });
  return d.message as string;
}

export type ReputacionDetalle = {
  reputacion: Reputacion;
  eventos: EventoReputacion[];
  tiempo_preparacion?: number;
  /** Solo domiciliarios: promedio de caritas (null si nadie lo ha calificado). */
  caritas?: CaritasPromedio | null;
};

// ---------- Equipo del negocio (miembros e invitaciones enviadas) ----------

export type MiembroNegocio = {
  codigo_publico?: string | null;
  permisos: PermisosNegocio;
  id: number;
  name: string;
  rol: RolNegocio;
  activo: boolean;
  es_yo: boolean;
};

export type InvitacionEnviada = { id: number; nombre: string | null; fecha: string };

export async function getEquipo(
  token: string,
  negocioId: number,
): Promise<{ miembros: MiembroNegocio[]; pendientes: InvitacionEnviada[] }> {
  const d = await authGet(`/api/negocios/${negocioId}/miembros`, token);
  return {
    miembros: (d.miembros ?? []) as MiembroNegocio[],
    pendientes: (d.invitaciones_pendientes ?? []) as InvitacionEnviada[],
  };
}

/** Código público EXACTO → nombre de la persona (para confirmar antes de invitar). */
export async function resolverCodigo(
  token: string,
  negocioId: number,
  codigo: string,
): Promise<{ name: string; codigo_publico: string }> {
  const d = await authSend('POST', `/api/negocios/${negocioId}/resolver-codigo`, token, { codigo });
  return d.usuario;
}

/** Invita por código (solo propietario). Devuelve el mensaje del backend. */
export async function invitarTrabajador(token: string, negocioId: number, codigo: string, permisos: PermisosNegocio): Promise<string> {
  const d = await authSend('POST', `/api/negocios/${negocioId}/invitar`, token, { codigo, permisos });
  return d.message as string;
}

export async function cancelarInvitacion(token: string, negocioId: number, id: number): Promise<void> {
  await authSend('DELETE', `/api/negocios/${negocioId}/invitaciones/${id}`, token);
}

export async function quitarMiembro(token: string, negocioId: number, userId: number): Promise<void> {
  await authSend('DELETE', `/api/negocios/${negocioId}/miembros/${userId}`, token);
}

/** Un trabajador renuncia al negocio. */
export async function salirDelNegocio(token: string, negocioId: number): Promise<void> {
  await authSend('POST', `/api/negocios/${negocioId}/salir`, token);
}

// ---------- Invitaciones de trabajo recibidas ----------

export type InvitacionRecibida = {
  id: number;
  negocio: string | null;
  invitado_por: string | null;
  fecha: string;
};

export async function getInvitaciones(token: string): Promise<InvitacionRecibida[]> {
  const d = await authGet('/api/invitaciones', token);
  return (d.invitaciones ?? []) as InvitacionRecibida[];
}

/** Acepta: quedo como trabajador. Devuelve el id del negocio al que entré. */
export async function aceptarInvitacion(token: string, id: number): Promise<number> {
  const d = await authSend('PUT', `/api/invitaciones/${id}/aceptar`, token);
  return d.negocio.id as number;
}

export async function rechazarInvitacion(token: string, id: number): Promise<void> {
  await authSend('PUT', `/api/invitaciones/${id}/rechazar`, token);
}

// ---------- Vitrina Gestión: entrar al panel web del negocio (ADR-005) ----------

export type AccesoWebDisponible = { disponible: boolean; negocios: { id: number; nombre: string }[]; url: string };
export type ConsultaAccesoWeb = { codigo: string; navegador: string; creado_hace_segundos: number };
export type SesionWeb = { id: number; navegador: string; ip: string | null; desde: string | null; ultimo_uso: string | null };

/** ¿Alguno de mis negocios tiene el panel web encendido? */
export async function getAccesoWeb(token: string): Promise<AccesoWebDisponible> {
  return (await authGet('/api/acceso-web', token)) as AccesoWebDisponible;
}

/** Paso 1: desde qué navegador se quiere entrar con este código. */
export async function consultarAccesoWeb(token: string, codigo: string): Promise<ConsultaAccesoWeb> {
  return (await authSend('POST', '/api/acceso-web/consultar', token, { codigo })) as ConsultaAccesoWeb;
}

/** Paso 2: aprobar; el navegador entra solo. Devuelve el mensaje para mostrar. */
export async function aprobarAccesoWeb(token: string, codigo: string): Promise<string> {
  const d = await authSend('POST', '/api/acceso-web/aprobar', token, { codigo });
  return d.mensaje as string;
}

export async function getSesionesWeb(token: string): Promise<SesionWeb[]> {
  const d = await authGet('/api/acceso-web/sesiones', token);
  return (d.data ?? []) as SesionWeb[];
}

export async function cerrarSesionWeb(token: string, id: number): Promise<void> {
  await authSend('DELETE', `/api/acceso-web/sesiones/${id}`, token);
}

// ---------- Cliente: explorar negocios y ver catálogo ----------

/** Página del listado de negocios (50 por página). */
export type TarjetaNegocio = Pick<NegocioLista, 'id' | 'limitado' | 'nombre' | 'imagen' | 'abierto' | 'estado_texto' | 'abre_texto' | 'resenas'>
  // Con lo que la tienda pinta su cabecera al abrir (un servidor anterior no lo manda).
  & Partial<Pick<NegocioLista, 'descripcion' | 'categoria' | 'categorias' | 'direccion' | 'barrio' | 'horario_hoy' | 'tiempo_preparacion' | 'hace_domicilios' | 'desde_casa'>>;
export type NegociosPagina<T = NegocioLista> = {
  negocios: T[];
  pagina: number;
  ultimaPagina: number;
  total: number;
};

/**
 * Todos los negocios registrados (abiertos y cerrados), paginados de 50 en 50.
 * Si se pasa `buscar`, filtra por nombre/descr./productos.
 */
export async function getNegocios<V extends 'tarjetas' | 'completa' = 'completa'>(
  token: string,
  buscar?: string,
  pagina = 1,
  tipoNegocioId?: number | null,
  seccion?: 'productos' | 'servicios',
  filtros?: FiltrosBusqueda,
  vista?: V,
): Promise<NegociosPagina<V extends 'tarjetas' ? TarjetaNegocio : NegocioLista>> {
  const params = new URLSearchParams();
  if (vista === 'tarjetas') params.set('vista', vista);
  if (buscar && buscar.trim()) params.set('buscar', buscar.trim());
  if (pagina > 1) params.set('page', String(pagina));
  if (tipoNegocioId != null) params.set('tipo_negocio_id', String(tipoNegocioId));
  if (seccion) params.set('seccion', seccion);
  paramsFiltros(params, filtros);
  const q = params.toString() ? `?${params.toString()}` : '';
  const data = await authGet(`/api/negocios${q}`, token);
  const negocios = (data.negocios ?? []) as NegocioLista[];
  return {
    negocios,
    pagina: data.meta?.pagina ?? 1,
    ultimaPagina: data.meta?.ultima_pagina ?? 1,
    total: data.meta?.total ?? negocios.length,
  };
}

/** Negocio como marcador del mapa. */
export type NegocioMapa = Coordenadas & {
  id: number;
  nombre: string;
  categoria: string | null;
  /** Todos sus tipos de negocio (Panadería, Peluquería...), para filtrar el mapa. */
  tipos?: string[];
  direccion: string | null;
  imagen?: string | null;
  abierto: boolean;
  estado_texto?: string;
  horario_hoy?: string | null;
};

/** Tienda en un anuncio de la vitrina pública. */
export type NegocioEscaparate = Pick<NegocioLista, 'id' | 'nombre' | 'descripcion' | 'categoria' | 'barrio' | 'imagen' | 'productos' | 'servicios' | 'abierto' | 'estado_texto' | 'resenas'>;

/** Servicio en un anuncio de la vitrina pública (foto del trabajo o del negocio). */
export type ServicioEscaparate = {
  id: number;
  nombre: string;
  descripcion: string | null;
  precio: number | null;
  duracion_minutos: number | null;
  entrega_minutos?: number | null;
  imagen: string | null;
  negocio: { id: number; nombre: string };
};

/**
 * Vitrina pública: lo que ve quien abre la app sin cuenta, en forma de
 * anuncios. En `destacados`, los primeros `vendidos` productos son lo más
 * vendido (en orden) y el resto completa al azar; `mas_vendidos` es false si
 * aún no hay ventas. Va sin precios, sin ubicación y sin decir quién está
 * abierto: eso se ve al iniciar sesión.
 */
export type Escaparate = {
  destacados: { mas_vendidos: boolean; vendidos: number; productos: ProductoConNegocio[] };
  comidas: ProductoConNegocio[];
  negocios: NegocioEscaparate[];
  servicios: ServicioEscaparate[];
  propiedades: PropiedadResumen[];
  actividades: ActividadResumen[];
  empleos: EmpleoResumen[];
};

/** Los anuncios de la vitrina pública (sin cuenta; cada vez en otro orden). */
export async function getEscaparate(): Promise<Escaparate> {
  const d = await authGet('/api/escaparate', '');
  return {
    destacados: {
      mas_vendidos: !!d.destacados?.mas_vendidos,
      vendidos: Number(d.destacados?.vendidos ?? 0),
      productos: d.destacados?.productos ?? [],
    },
    comidas: d.comidas ?? [],
    negocios: d.negocios ?? [],
    servicios: d.servicios ?? [],
    propiedades: d.propiedades ?? [],
    actividades: d.actividades ?? [],
    empleos: d.empleos ?? [],
  };
}

/** Todos los negocios que ya fijaron su pin (para el mapa). */
export async function getNegociosMapa(token: string): Promise<NegocioMapa[]> {
  const d = await authGet('/api/negocios/mapa', token);
  return (d.negocios ?? []) as NegocioMapa[];
}

/** Producto de la búsqueda del cliente, con el negocio que lo vende. */
export type ProductoConNegocio = Producto & {
  negocio: { id: number; nombre: string; abierto: boolean; estado_texto?: string };
};

/**
 * Servicio general de la ciudad (plomería, latonería…), no el de una tienda.
 * Es una sección: al tocarla salen los servicios que los negocios pusieron en ella.
 * `buscar` es lo que se escribe si se quiere buscar en los negocios.
 */
export type ServicioGeneral = { id: number; nombre: string; icono: string; buscar: string };
export type ServiciosGenerales = {
  /** «Servicios más pedidos»: hasta siete, en el orden del administrador. */
  destacados: ServicioGeneral[];
  /** «Más servicios»: todos, por grupo. */
  grupos: { clave: string; nombre: string; servicios: ServicioGeneral[] }[];
};

export async function getServiciosGenerales(token: string): Promise<ServiciosGenerales> {
  const data = await authGet('/api/servicios-generales', token);
  return { destacados: data.destacados ?? [], grupos: data.grupos ?? [] };
}

/** Servicio de un negocio en la lista de una sección. */
export type ServicioDeSeccion = {
  id: number;
  /** Sin sesión: el servidor no manda precios, si está abierto, horario, ubicación ni contacto (llegan en null). */
  limitado?: boolean;
  nombre: string;
  descripcion: string;
  precio: number | null;
  duracion_minutos: number;
  entrega_minutos?: number | null;
  imagen: string | null;
  negocio: { id: number; nombre: string; barrio: string | null; abierto: boolean; estado_texto?: string; resenas?: ResumenResenas };
};

/** Los servicios que los negocios ofrecen en una sección, por páginas (primero los abiertos). */
export async function getServiciosDeSeccion(
  token: string,
  id: number,
  pagina = 1,
): Promise<{ servicios: ServicioDeSeccion[]; ultimaPagina: number; total: number }> {
  const data = await authGet(`/api/servicios-generales/${id}/servicios${pagina > 1 ? `?page=${pagina}` : ''}`, token);
  const servicios = (data.servicios ?? []) as ServicioDeSeccion[];
  return { servicios, ultimaPagina: data.meta?.ultima_pagina ?? 1, total: data.meta?.total ?? servicios.length };
}

export async function getTiposNegocio(token: string, seccion?: 'productos' | 'servicios'): Promise<TipoNegocio[]> {
  const data = await authGet(`/api/tipos-negocio${seccion ? `?seccion=${seccion}` : ''}`, token);
  return (data.categorias ?? []) as TipoNegocio[];
}

/**
 * Búsqueda de productos para el cliente. Devuelve los productos disponibles de
 * negocios abiertos que coinciden con `buscar`, ordenados por relevancia (de la
 * coincidencia más cercana a la más lejana). Sin texto devuelve lista vacía.
 */
export async function buscarProductos(
  token: string,
  buscar: string,
  tipoNegocioId?: number | null,
  todos = false,
  filtros?: FiltrosBusqueda,
): Promise<ProductoConNegocio[]> {
  const texto = buscar.trim();
  if (!texto && tipoNegocioId == null && filtros?.categoriaCatalogoId == null && !todos) return [];
  const params = new URLSearchParams();
  if (texto) params.set('buscar', texto);
  if (todos) params.set('todos', '1');
  if (tipoNegocioId != null) params.set('tipo_negocio_id', String(tipoNegocioId));
  paramsFiltros(params, { ...filtros, porNombre: false });
  const data = await authGet(`/api/productos?${params.toString()}`, token);
  return (data.productos ?? []) as ProductoConNegocio[];
}

/** Lo esencial de la tienda que vende el producto de una vista previa. */
export type NegocioVistaPrevia = {
  id: number;
  /** Sin sesión: el servidor no manda precios, si está abierto, horario, ubicación ni contacto (llegan en null). */
  limitado?: boolean;
  nombre: string;
  categoria: string | null;
  barrio: string | null;
  imagen: string | null;
  abierto: boolean;
  estado_texto?: string;
  abre_texto?: string | null;
  hace_domicilios: boolean;
  tiempo_preparacion?: number | null;
  resenas?: ResumenResenas;
};

/**
 * Vista previa de un producto de la búsqueda: el producto, su tienda y otros
 * productos de esa misma tienda (los más parecidos primero).
 */
export async function getVistaProducto(
  token: string,
  id: number,
): Promise<{ producto: Producto; negocio: NegocioVistaPrevia; relacionados: Producto[] }> {
  const data = await authGet(`/api/productos/${id}`, token);
  return {
    producto: data.producto as Producto,
    negocio: data.negocio as NegocioVistaPrevia,
    relacionados: (data.relacionados ?? []) as Producto[],
  };
}

/** Productos por página de la tienda (igual que el servidor). */
export const PRODUCTOS_POR_PAGINA = 30;

export type PaginacionCatalogo = { pagina: number; ultima_pagina: number; por_pagina: number; total: number };
/** Sección de la tienda con cuántos productos tiene en total (id null = sin categoría). */
export type SeccionTienda = { id: number | null; nombre: string | null; cantidad: number };

/**
 * Catálogo de un negocio (negocio + productos disponibles), ordenado por
 * sección y nombre. Sin opciones trae todos los productos. Con `pagina`,
 * `paginas` o `productoId` los trae por páginas de PRODUCTOS_POR_PAGINA; con
 * `ids`, solo esos (lo que hay en el carrito).
 */
export type OpcionesCatalogo = {
  pagina?: number;
  paginas?: number;
  productoId?: number | null;
  servicioId?: number | null;
  ids?: number[];
  seccion?: 'productos' | 'servicios';
};

export async function getCatalogo(
  token: string,
  id: number,
  opciones: OpcionesCatalogo = {},
): Promise<{ negocio: Negocio; productos: Producto[]; servicios: Servicio[]; paginacion: PaginacionCatalogo | null; secciones: SeccionTienda[] | null }> {
  const params = new URLSearchParams();
  const seccion = opciones.ids ? 'productos' : opciones.seccion;
  if (seccion) params.set('seccion', seccion);
  if (opciones.ids) {
    // Sin productos que revisar basta con uno que no existe: llega solo el negocio.
    params.set('ids', opciones.ids.length ? opciones.ids.join(',') : '0');
  } else if (opciones.pagina != null || opciones.paginas != null || opciones.productoId != null || opciones.servicioId != null) {
    params.set('por_pagina', String(PRODUCTOS_POR_PAGINA));
    if (opciones.pagina != null) params.set('pagina', String(opciones.pagina));
    if (opciones.paginas != null) params.set('paginas', String(opciones.paginas));
    if (opciones.productoId != null) params.set('producto_id', String(opciones.productoId));
    if (opciones.servicioId != null) params.set('servicio_id', String(opciones.servicioId));
  }
  const qs = params.toString();
  const data = await authGet(`/api/negocios/${id}${qs ? `?${qs}` : ''}`, token);
  return {
    negocio: data.negocio as Negocio,
    productos: (data.productos ?? []) as Producto[],
    servicios: data.servicios ?? [],
    paginacion: ((seccion === 'servicios' ? data.servicios_paginacion : data.productos_paginacion) ?? null) as PaginacionCatalogo | null,
    secciones: (data.secciones ?? null) as SeccionTienda[] | null,
  };
}

export type EstadoNegocio = Pick<Negocio, 'activo' | 'horario_hoy' | 'estado_texto' | 'abre_texto'> & {
  /** Tiene cuentas para recibir transferencias. */
  acepta_transferencia?: boolean;
};

/** Si la tienda sigue abierta, sin pedir todo el catálogo: es lo que se refresca seguido. */
export async function getEstadoNegocio(token: string, id: number): Promise<EstadoNegocio> {
  return (await authGet(`/api/negocios/${id}/estado`, token)) as EstadoNegocio;
}

/**
 * El cliente entró a ver la tienda. El servidor no cuenta al equipo del
 * negocio ni a quien vuelve a entrar a los pocos minutos.
 */
export async function registrarVisita(token: string, negocioId: number): Promise<void> {
  await authSend('POST', `/api/negocios/${negocioId}/visita`, token);
}

export type ConteoVisitas = { visitas: number; personas: number };

/** Visitas a la tienda y personas distintas, por periodo (solo el administrador). */
export type VisitasNegocio = {
  hoy: ConteoVisitas;
  semana: ConteoVisitas;
  mes: ConteoVisitas;
  total: ConteoVisitas;
  actividad?: {
    inicio: string;
    hoy: string;
    ventas: Record<string, number>;
    vistas: Record<string, number>;
  };
};

export async function getVisitasNegocio(token: string, negocioId: number): Promise<VisitasNegocio> {
  const data = await authGet(`/api/negocios/${negocioId}/visitas`, token);
  return data.visitas as VisitasNegocio;
}

/** Un plato que el cliente ya pidió varias veces con los mismos ajustes. */
export type RecetaPreferida = {
  producto: Producto;
  opciones: Pick<OpcionesLinea, 'sin' | 'extras' | 'sabores' | 'elecciones'>;
  /** En cuántos pedidos entregados. */
  veces: number;
};

/** Recetas preferidas del cliente en esta tienda. */
export async function getRecetasPreferidas(token: string, negocioId: number): Promise<RecetaPreferida[]> {
  const data = await authGet(`/api/negocios/${negocioId}/recetas-preferidas`, token);
  return (data.recetas ?? []) as RecetaPreferida[];
}

// ---------- Admin ----------

export type AdminStats = {
  reportes_pendientes?: number;
  usuarios: number;
  negocios: number;
  negocios_activos: number;
  productos: number;
  pedidos_en_curso?: number;
  servicios?: number;
  domiciliarios_vetados?: number;
  negocios_vetados?: number;
  resenas_reportadas?: number;
  /** Negocios nuevos esperando la revisión del administrador. */
  negocios_por_aprobar?: number;
  /** Conductores de Transporte esperando revisión. */
  conductores_por_aprobar?: number;
  emergencias_sin_atender?: number;
  /** Pesos cobrados en pedidos entregados (incluye domicilio). */
  ventas_hoy?: number;
  ventas_mes?: number;
  ventas_total?: number;
  entregados_hoy?: number;
  entregados_mes?: number;
  entregados_total?: number;
  cancelados_hoy?: number;
  citas_hoy?: number;
  citas_por_confirmar?: number;
  citas_proximas?: number;
  citas_completadas?: number;
};

export type AdminUsuario = {
  id: number;
  name: string;
  email: string;
  rol: string;
  /** Cuenta bloqueada por un admin (no puede iniciar sesión). */
  suspendido?: boolean;
  motivo_suspension?: string | null;
};

export type AdminUsuariosResp = {
  roles: string[];
  rol_actual: string;
  conteos: Record<string, number>;
  usuarios: AdminUsuario[];
  pagina: number;
  ultima_pagina: number;
};

export type AdminNegocio = {
  estado_texto?: string;
  id: number;
  nombre: string;
  dueno: string | null;
  productos: number;
  servicios?: number;
  activo: boolean;
  vetado?: boolean;
  /** Su único dueño eliminó la cuenta: ya no se ve en la app. */
  archivado?: boolean;
  /** Revisión del administrador: el público solo ve los aprobados. */
  aprobacion?: EstadoAprobacion;
  rechazo_motivo?: string | null;
  creado?: string | null;
  direccion?: string | null;
  barrio?: string | null;
  telefono?: string | null;
  categoria?: string | null;
  imagen?: string | null;
};

export type EstadoAprobacion = 'pendiente' | 'rechazado' | 'aprobado';

/** Domiciliario en el mapa del administrador. */
export type DomiciliarioMapa = {
  id: number;
  nombre: string;
  en_turno: boolean;
  /** Lleva un pedido en este momento. */
  en_entrega: boolean;
  ubicacion: UbicacionEnVivo;
};

export async function getDomiciliariosMapa(token: string): Promise<DomiciliarioMapa[]> {
  const d = await authGet('/api/admin/mapa/domiciliarios', token);
  return (d.domiciliarios ?? []) as DomiciliarioMapa[];
}

export function getAdminStats(token: string): Promise<AdminStats> {
  return authGet('/api/admin/stats', token);
}

/** Un pedido visto por el administrador (para destrabar los que se atascan). */
export type AdminPedido = {
  id: number;
  codigo: string;
  estado: string;
  estado_label: string;
  fecha: string;
  minutos_sin_cambios: number;
  total: number;
  metodo_pago: string;
  direccion_entrega: string;
  telefono_contacto: string | null;
  negocio: string | null;
  negocio_telefono: string | null;
  cliente: string | null;
  domiciliario: string | null;
  domiciliario_telefono: string | null;
  domiciliario_suspendido: boolean;
  novedad: string | null;
};

/** Pedidos en curso, los más antiguos primero (20 por página). */
export async function getAdminPedidos(token: string, pagina = 1): Promise<Pagina<AdminPedido>> {
  const d = await authGet(`/api/admin/pedidos?page=${pagina}`, token);
  return { items: d.pedidos ?? [], pagina: d.pagina, ultima_pagina: d.ultima_pagina, total: d.total };
}

/** Cierra a mano un pedido en curso; devuelve el mensaje del servidor. */
export async function cerrarPedidoAdmin(
  token: string,
  id: number,
  resultado: 'entregado' | 'cancelado',
  motivo: string,
): Promise<string> {
  const d = await authSend('PUT', `/api/admin/pedidos/${id}/cerrar`, token, { resultado, motivo });
  return d.message as string;
}

/** Usuarios de un rol, 30 por página, con búsqueda por nombre o correo. */
export function getAdminUsuarios(token: string, rol: string, buscar = '', pagina = 1): Promise<AdminUsuariosResp> {
  return authGet(`/api/admin/usuarios?rol=${rol}&buscar=${encodeURIComponent(buscar)}&page=${pagina}`, token);
}

/** Bloquear una cuenta (no puede iniciar sesión; sus sesiones se cierran). */
export async function suspenderUsuario(token: string, id: number, motivo: string): Promise<string> {
  const d = await authSend('PUT', `/api/admin/usuarios/${id}/suspender`, token, { motivo });
  return d.message as string;
}

export async function reactivarUsuario(token: string, id: number): Promise<string> {
  const d = await authSend('PUT', `/api/admin/usuarios/${id}/reactivar`, token);
  return d.message as string;
}

/** Crea un cliente o domiciliario: entra a la app con su celular y la clave de 4 números que se le da. */
export async function crearUsuario(
  token: string,
  body: { name: string; telefono: string; pin: string; rol: string },
): Promise<void> {
  await authSend('POST', '/api/admin/usuarios', token, body);
}

export async function cambiarRol(token: string, id: number, rol: string): Promise<void> {
  await authSend('PUT', `/api/admin/usuarios/${id}/rol`, token, { rol });
}

/** Todos los negocios (o solo los por revisar), 30 por página, con búsqueda por nombre. */
export async function getAdminNegocios(
  token: string,
  buscar = '',
  pagina = 1,
  aprobacion?: EstadoAprobacion,
): Promise<Pagina<AdminNegocio> & { por_aprobar: number }> {
  const filtro = aprobacion ? `&aprobacion=${aprobacion}` : '';
  const d = await authGet(`/api/admin/negocios?buscar=${encodeURIComponent(buscar)}&page=${pagina}${filtro}`, token);
  return {
    items: (d.negocios ?? []) as AdminNegocio[],
    pagina: d.pagina ?? 1,
    ultima_pagina: d.ultima_pagina ?? 1,
    por_aprobar: d.por_aprobar ?? 0,
  };
}

/** Publica un negocio nuevo; devuelve el mensaje del servidor. */
export async function aprobarNegocio(token: string, id: number): Promise<string> {
  const d = await authSend('PUT', `/api/admin/negocios/${id}/aprobar`, token);
  return d.message as string;
}

/** No lo publica: el dueño recibe el motivo para corregirlo. */
export async function rechazarNegocio(token: string, id: number, motivo: string): Promise<string> {
  const d = await authSend('PUT', `/api/admin/negocios/${id}/rechazar`, token, { motivo });
  return d.message as string;
}

/** El dueño ya corrigió lo que le pidieron: vuelve a la revisión. */
export async function pedirRevisionNegocio(token: string, negocioId: number): Promise<string> {
  const d = await authSend('POST', `/api/negocios/${negocioId}/revision`, token);
  return d.message as string;
}

/** Barrio sugerido por un cliente, pendiente de que el admin lo apruebe. */
export type BarrioPendiente = {
  id: number;
  nombre: string;
  sugerido_por: string | null;
  fecha: string | null;
};

export async function getBarriosPendientes(token: string): Promise<BarrioPendiente[]> {
  const d = await authGet('/api/admin/barrios/pendientes', token);
  return (d.barrios ?? []) as BarrioPendiente[];
}

/** Aprueba un barrio sugerido: entra a la lista pública del selector. */
export async function aprobarBarrio(token: string, id: number): Promise<void> {
  await authSend('PUT', `/api/admin/barrios/${id}/aprobar`, token);
}

/** Rechaza (elimina) la sugerencia. El usuario conserva el texto que escribió. */
export async function rechazarBarrio(token: string, id: number): Promise<void> {
  await authSend('DELETE', `/api/admin/barrios/${id}`, token);
}

export type TipoReputacion = 'domiciliario' | 'negocio';

/** Domiciliario o negocio en la lista de reputación del admin. */
export type SujetoReputacion = {
  id: number;
  nombre: string;
  /** Email del domiciliario o dueño del negocio. */
  detalle: string | null;
  reputacion: Reputacion;
};

export type AdminReputacionResp = {
  tipo: TipoReputacion;
  sujetos: SujetoReputacion[];
  vetados: number;
  en_riesgo: number;
};

export type FiltroResenas = 'reportadas' | 'ocultas' | 'todas';

/** Una reseña tal como la revisa el admin. */
export type ResenaAdmin = {
  id: number;
  autor: string;
  estrellas: number;
  comentario: string | null;
  fecha: string;
  negocio: string | null;
  /** Null si la reseña es de la tienda. */
  producto: string | null;
  oculta: boolean;
  respuesta: string | null;
  /** Reportes sin atender, por motivo. */
  reportes: { motivo: string; cantidad: number }[];
  /** Lo que han hecho los admins, de lo más reciente a lo más antiguo. */
  historial: { accion: 'ocultar' | 'restaurar' | 'descartar'; motivo: string | null; admin: string | null; fecha: string }[];
};

export type PaginaResenasAdmin = {
  resenas: ResenaAdmin[];
  reportadas: number;
  ocultas: number;
  pagina: number;
  ultima_pagina: number;
};

export function getAdminResenas(token: string, filtro: FiltroResenas, pagina = 1): Promise<PaginaResenasAdmin> {
  return authGet(`/api/admin/resenas?filtro=${filtro}&page=${pagina}`, token);
}

/** Quita la reseña de lo público y del promedio. */
export async function ocultarResena(token: string, id: number, motivo: string): Promise<void> {
  await authSend('PUT', `/api/admin/resenas/${id}/ocultar`, token, { motivo });
}

export async function restaurarResena(token: string, id: number, motivo: string): Promise<void> {
  await authSend('PUT', `/api/admin/resenas/${id}/restaurar`, token, { motivo });
}

/** La reseña se queda publicada y sale de las reportadas. */
export async function descartarReportesResena(token: string, id: number): Promise<void> {
  await authSend('PUT', `/api/admin/resenas/${id}/descartar-reportes`, token);
}

/** Vetados primero, luego del peor al mejor puntaje. */
export function getAdminReputacion(token: string, tipo: TipoReputacion): Promise<AdminReputacionResp> {
  return authGet(`/api/admin/reputacion?tipo=${tipo}`, token);
}

export function getAdminReputacionDetalle(token: string, tipo: TipoReputacion, id: number): Promise<ReputacionDetalle> {
  return authGet(`/api/admin/reputacion/${tipo}/${id}`, token);
}

/** Anula un evento injusto (el puntaje se recalcula y puede levantar el veto). */
export async function anularEventoReputacion(token: string, eventoId: number): Promise<Reputacion> {
  const d = await authSend('PUT', `/api/admin/reputacion/eventos/${eventoId}/anular`, token);
  return d.reputacion as Reputacion;
}

/** Veto manual del admin (aunque el puntaje esté bien), con su motivo. */
export async function suspenderSujeto(
  token: string,
  tipo: TipoReputacion,
  id: number,
  motivo: string,
): Promise<Reputacion> {
  const d = await authSend('PUT', `/api/admin/reputacion/${tipo}/${id}/suspender`, token, { motivo });
  return d.reputacion as Reputacion;
}

/** Segunda oportunidad: quita el veto y deja el puntaje en "En riesgo". */
export async function levantarVeto(token: string, tipo: TipoReputacion, id: number): Promise<Reputacion> {
  const d = await authSend('PUT', `/api/admin/reputacion/${tipo}/${id}/levantar-veto`, token);
  return d.reputacion as Reputacion;
}

// ---------- Push notifications ----------

export async function registrarDeviceToken(token: string, fcmToken: string): Promise<void> {
  await authSend('POST', '/api/device-tokens', token, {
    token: fcmToken,
    plataforma: Platform.OS === 'ios' ? 'ios' : 'android',
  });
}

export async function eliminarDeviceToken(token: string, fcmToken: string): Promise<void> {
  await authSend('DELETE', '/api/device-tokens', token, { token: fcmToken });
}

// ---------- Domiciliario (pedidos) ----------

export type PedidoItem = {
  /** Línea del pedido: con ella el negocio marca cuál no tiene. */
  id?: number;
  producto_id?: number | null;
  nombre: string;
  cantidad: number;
  unidad_medida?: string;
  /** Lo que eligió el cliente: "Talla M · Negro", "Sin lechuga · Extra queso". */
  detalle?: string | null;
};

export type Pedido = {
  efectivo_pendiente?: boolean;
  efectivo_ocupado_at?: string | null;
  puede_avisar_ocupado?: boolean;
  llegada_at?: string | null;
  segundos_para_reportar_ausencia?: number | null;
  id: number;
  /** Lo que ven las personas; el id solo sirve para las rutas. */
  codigo: string;
  estado: string;
  estado_label: string;
  subtotal: number;
  costo_domicilio: number;
  total: number;
  /** Lo que se le cobra al cliente al entregar (0 si pagó por transferencia). */
  cobrar: number;
  /** Con qué billete paga el cliente (null = el valor exacto): el cambio que llevo. */
  paga_con?: number | null;
  /** Pagado por transferencia: el negocio me entrega el domicilio al recoger. */
  domicilio_lo_entrega_negocio?: boolean;
  /** Antes de salir debo decir si el negocio me dio el domicilio. */
  pide_confirmar_domicilio?: boolean;
  domicilio_recibido?: boolean | null;
  /** Dije que no me lo dieron y aún no me lo pagan. */
  negocio_debe_domicilio?: boolean;
  metodo_pago: string;
  minutos_recogida: number | null;
  /** Lo dicto al negocio para que me entregue el pedido (solo si lo tomé y no lo he recogido). */
  codigo_recogida?: string | null;
  /** "dd/mm/aaaa hh:mm" en que lo entregué (solo los entregados). */
  fecha_entrega?: string | null;
  direccion_entrega: string;
  /** El barrio de la entrega: lo ve antes de tomar el pedido (la dirección exacta, después). */
  barrio_entrega?: string | null;
  /** Cómo llegar, en palabras del cliente (solo mientras lo llevo). */
  entrega_indicaciones?: string | null;
  /** Punto exacto de la entrega, si el cliente lo fijó (solo mientras lo llevo). */
  entrega_ubicacion?: Coordenadas | null;
  entrega_fotos?: FotosDireccion | null;
  /** Solo cuando el pedido es mío y lo estoy llevando. */
  telefono_contacto: string | null;
  /** Justificación que reporté para una demora. */
  novedad?: string | null;
  negocio: {
    nombre: string;
    direccion: string | null;
    /** Es la casa del vendedor: antes de tomarlo, `direccion` solo dice el barrio y no llega el punto. */
    desde_casa?: boolean;
    telefono?: string | null;
    /** Foto del negocio, para su pin en el mapa. */
    imagen?: string | null;
    /** Pin del negocio, para "Cómo llegar". */
    lat?: number | null;
    lng?: number | null;
  } | null;
  cliente: { name: string } | null;
  items: PedidoItem[];
};

/** `vetado`: mi cuenta está suspendida y no puedo tomar pedidos nuevos. */
export async function getDisponibles(
  token: string,
): Promise<{ pedidos: Pedido[]; vetado: boolean; en_turno: boolean; compartir_ubicacion: boolean; bloqueado_por_efectivo: boolean }> {
  const d = await authGet('/api/domiciliario/disponibles', token);
  return {
    pedidos: (d.pedidos ?? []) as Pedido[],
    vetado: !!d.vetado,
    bloqueado_por_efectivo: !!d.bloqueado_por_efectivo,
    en_turno: !!d.en_turno,
    compartir_ubicacion: !!d.compartir_ubicacion,
  };
}

/** Entrar / salir de turno: solo en turno llegan los avisos de pedidos listos. */
export async function cambiarTurno(token: string, enTurno: boolean): Promise<string> {
  const d = await authSend('PUT', '/api/domiciliario/turno', token, { en_turno: enTurno });
  return d.message as string;
}

/**
 * Mi posición (GPS) para el mapa. Devuelve false si ya no debo compartirla
 * (fuera de turno y sin entregas, y fuera de línea sin viajes).
 */
export async function enviarUbicacion(token: string, punto: Coordenadas): Promise<boolean> {
  // La misma posición sirve al domiciliario y al conductor de Transporte.
  const d = await authSend('PUT', '/api/ubicacion', token, punto);
  return !!d.compartir;
}

// ---------- «Cómo llegar» dentro de la app ----------

/** moto: por calles en vehículo (respeta los sentidos). pie: caminando. */
export type ModoRuta = 'moto' | 'pie';

/** Ícono de cada indicación (lo decide el backend según la maniobra). */
export type IconoPaso = 'salida' | 'llegada' | 'derecha' | 'izquierda' | 'recto' | 'vuelta' | 'glorieta';

export type PasoRuta = {
  /** "Gira a la derecha por la Carrera 15". */
  texto: string;
  icono: IconoPaso;
  calle: string | null;
  /** A cuántos metros del inicio de la ruta está esta maniobra. */
  en_m: number;
  punto: Coordenadas;
};

export type Ruta = {
  modo: ModoRuta;
  distancia_m: number;
  duracion_s: number;
  /** La línea para dibujar, en [lng, lat] (GeoJSON). */
  linea: [number, number][];
  pasos: PasoRuta[];
};

/**
 * Ruta por calles desde `desde` hasta `hasta` (OSRM en el backend). Va por
 * POST para que la posición no quede en los registros del servidor.
 */
export function calcularRuta(token: string, desde: Coordenadas, hasta: Coordenadas, modo: ModoRuta): Promise<Ruta> {
  return authSend('POST', '/api/ruta', token, {
    desde_lat: desde.lat,
    desde_lng: desde.lng,
    hasta_lat: hasta.lat,
    hasta_lng: hasta.lng,
    modo,
  });
}

/** Mi nivel de confiabilidad como domiciliario y sus últimos eventos. */
export function getMiReputacion(token: string): Promise<ReputacionDetalle> {
  return authGet('/api/domiciliario/reputacion', token);
}

/** Justificar una demora (lluvia, tráfico...) de una entrega en curso. */
export async function avisarOcupado(token: string, id: number): Promise<void> {
  await authSend('PUT', `/api/domiciliario/pedidos/${id}/ocupado`, token);
}

export async function reportarNovedad(token: string, id: number, novedad: string): Promise<void> {
  await authSend('PUT', `/api/domiciliario/pedidos/${id}/novedad`, token, { novedad });
}

export async function getMisEntregas(token: string): Promise<Pedido[]> {
  const d = await authGet('/api/domiciliario/entregas', token);
  return (d.pedidos ?? []) as Pedido[];
}

/** Mis entregas completadas (la más reciente primero), 20 por página. */
export async function getHistorialEntregas(token: string, pagina = 1): Promise<Pagina<Pedido>> {
  const d = await authGet(`/api/domiciliario/historial?page=${pagina}`, token);
  return {
    items: (d.pedidos ?? []) as Pedido[],
    pagina: d.pagina ?? 1,
    ultima_pagina: d.ultima_pagina ?? 1,
    total: d.total ?? 0,
  };
}

/** Tomar un pedido prometiendo recogerlo en `minutos` (1 a 20). */
export async function tomarPedido(token: string, id: number, minutos: number): Promise<void> {
  await authSend('PUT', `/api/domiciliario/pedidos/${id}/tomar`, token, { minutos_recogida: minutos });
}

/** Devolver un pedido tomado: solo antes de recogerlo. */
export async function soltarPedido(token: string, id: number): Promise<void> {
  await authSend('PUT', `/api/domiciliario/pedidos/${id}/soltar`, token);
}

/** Salir con el pedido. Por transferencia, digo antes si el negocio me dio el domicilio. */
export async function marcarEnCamino(token: string, id: number, domicilioRecibido?: boolean): Promise<void> {
  await authSend('PUT', `/api/domiciliario/pedidos/${id}/en-camino`, token,
    domicilioRecibido === undefined ? undefined : { domicilio_recibido: domicilioRecibido });
}

/** El negocio ya me pagó el domicilio que me debía. */
export async function confirmarDomicilioRecibido(token: string, id: number): Promise<void> {
  await authSend('PUT', `/api/domiciliario/pedidos/${id}/domicilio-recibido`, token);
}

/** Confirmar la entrega con el código que da el cliente. */
export async function confirmarEntrega(token: string, id: number, codigo: string): Promise<void> {
  await authSend('PUT', `/api/domiciliario/pedidos/${id}/entregado`, token, { codigo });
}

// ---------- Cliente: pedidos (carrito → confirmar → seguimiento) ----------

export type MiPedido = {
  id: number;
  /** Lo que ven las personas; el id solo sirve para las rutas. */
  codigo: string;
  estado: string;
  estado_label: string;
  tipo_entrega?: TipoEntrega;
  total: number;
  negocio: string | null;
  fecha: string;
  cancelado_por?: CanceladoPor | null;
  /** Entregado y aún sin calificar (dentro del plazo). */
  por_calificar?: boolean;
  /** Entregado y sin ninguna reseña (dentro del plazo). */
  por_resenar?: boolean;
};

/** Problema que el cliente puede reportar al calificar. */
export type OpcionProblema = { clave: string; label: string };

/** Nota de 1 (carita muy brava) a 5 (muy feliz). */
export type NotaCarita = 1 | 2 | 3 | 4 | 5;

/** Lo que el cliente califica del domiciliario con caritas (amabilidad, rapidez...). */
export type AspectoCaritas = {
  clave: string;
  nombre: string;
  /** Pregunta corta debajo del nombre ("¿Cómo te trató?"). */
  ayuda: string;
  /** Texto de cada carita, de la 1 a la 5. */
  caritas: string[];
};

/** Una carita que el cliente ya dio. */
export type CaritaDada = { clave: string; nombre: string; nota: NotaCarita; texto: string };

export type CalificacionPedido = {
  /** null desde que el cliente solo califica al domiciliario. */
  negocio_ok: boolean | null;
  negocio_problemas: string[];
  domiciliario_ok: boolean | null;
  /** null en calificaciones de antes de las caritas. */
  domiciliario_caritas?: CaritaDada[] | null;
  domiciliario_problemas: string[];
  comentario: string | null;
};

/** Reseña pública de una tienda o un producto. */
export type ResenaPublica = {
  id: number;
  /** Nombre e inicial del apellido. */
  autor: string;
  estrellas: number;
  comentario: string | null;
  fecha: string;
  /** Lo que contestó el propietario de la tienda. */
  respuesta: RespuestaResena | null;
  /** La escribió quien la está viendo. */
  propia: boolean;
  /** Quien la está viendo ya la reportó. */
  reportada: boolean;
  /** Quien la está viendo es propietario y aún no ha respondido. */
  puede_responder: boolean;
};

export type RespuestaResena = { texto: string; fecha: string };

export type MotivoReporte = 'ofensiva' | 'falsa' | 'spam' | 'otro';

export type PaginaResenas = {
  resumen: ResumenResenas;
  items: ResenaPublica[];
  pagina: number;
  ultima_pagina: number;
};

/** Lo que el cliente opinó en su pedido (`estrellas` null: aún no lo reseña). */
export type OpinionPedido = { estrellas: number | null; comentario: string | null };

export type ResenaDeProducto = OpinionPedido & {
  producto_id: number;
  nombre: string;
  imagen: string | null;
};

export type ResenasPedido = {
  tienda: OpinionPedido | null;
  productos: ResenaDeProducto[];
  /** Último día para reseñar o corregir (dd/mm/aaaa). */
  hasta: string;
};

type NuevaOpinion = { estrellas: number; comentario: string | null };

export type NuevaResena = {
  tienda?: NuevaOpinion;
  productos?: (NuevaOpinion & { producto_id: number })[];
};

export type NuevaCalificacion = {
  negocio_ok?: boolean;
  negocio_problemas?: string[];
  /** { amabilidad: 5, rapidez: 4, estado_producto: 5 }; no hace falta si nunca llegó. */
  domiciliario_caritas?: Record<string, NotaCarita>;
  /** Solo lo grave: nunca llegó, llegó abierto, cobró de más. */
  domiciliario_problemas?: string[];
  comentario?: string;
};

/** Promedio de caritas que los clientes le dan a un domiciliario. */
export type CaritasPromedio = {
  calificaciones: number;
  aspectos: { clave: string; nombre: string; promedio: number | null; votos: number }[];
};

export type SeguimientoPedido = {
  reembolso_solicitado?: boolean;
  negocio_id?: number;
  faltante_motivo?: string | null;
  faltante_version?: string | null;
  /** Lo que el negocio no tiene y lo que te ofrece en su lugar. */
  faltante_items?: FaltanteItem[] | null;
  faltante_ofrecidos?: ProductoOfrecido[] | null;
  cliente_no_encontrado_at?: string | null;
  /** El negocio avisó que no consiguió domiciliario para el pedido listo. */
  sin_domiciliario?: boolean;
  id: number;
  /** Lo que ven las personas; el id solo sirve para las rutas. */
  codigo: string;
  estado: string;
  estado_label: string;
  estados: string[];
  estado_index: number;
  /** Productos (ya con el descuento, si hay) + domicilio = total. */
  subtotal: number;
  /** Cliente preferencial: lo que se le rebajó. */
  descuento?: DescuentoPedido | null;
  costo_domicilio: number;
  total: number;
  metodo_pago: string;
  /** Efectivo: con qué billete dije que pago (null = el valor exacto). */
  paga_con?: number | null;
  /** Solo transferencia: cuentas del negocio y en qué va mi pago. */
  pago?: PagoCliente | null;
  /** Cancelado por transferencia: la devolución de mi dinero. */
  reembolso?: ReembolsoPedido | null;
  /** 'recoger': paso por él a la tienda y doy mi código allá. */
  tipo_entrega?: TipoEntrega;
  /** Para recoger: dirección de la tienda. Si es la casa del vendedor, solo llega con el pedido listo. */
  negocio_direccion?: string | null;
  /** El vendedor trabaja desde su casa. */
  desde_casa?: boolean;
  direccion_entrega: string;
  entrega_indicaciones?: string | null;
  minutos_recogida: number | null;
  /** Para cuándo dijo la tienda que lo tendría listo (solo mientras lo prepara). */
  listo_prometido_at?: string | null;
  /** Minutos que la tienda pidió de más. */
  minutos_extra?: number;
  fecha?: string;
  negocio: string | null;
  negocio_telefono?: string | null;
  negocio_reputacion?: Reputacion | null;
  domiciliario: string | null;
  /** ¿Ya bloqueé a este domiciliario? */
  domiciliario_bloqueado?: boolean;
  /** Solo mientras el domiciliario lleva el pedido. */
  domiciliario_telefono?: string | null;
  /** Se lo doy al domiciliario al recibir el pedido (solo mientras me lo llevan). */
  codigo_entrega?: string | null;
  cancelado_por?: CanceladoPor | null;
  motivo_cancelacion?: string | null;
  /** El domiciliario aún no sale en camino: el cliente puede cancelar. */
  puede_cancelar?: boolean;
  motivos_cancelacion?: string[];
  domiciliario_reputacion?: Reputacion | null;
  /** Dónde va el domiciliario (solo desde que recoge hasta que entrega). */
  domiciliario_ubicacion?: UbicacionEnVivo | null;
  negocio_ubicacion?: Coordenadas | null;
  /** Mi puerta en el mapa, si la dirección del pedido tenía punto. */
  entrega_ubicacion?: Coordenadas | null;
  entrega_fotos?: FotosDireccion | null;
  /** En cuánto llega el domiciliario (aprox., por distancia); solo en camino. */
  minutos_estimados?: number | null;
  /** El domiciliario avisó que llegó a la puerta (solo en camino). */
  llegada_at?: string | null;
  /** Justificación del domiciliario si se está demorando. */
  novedad?: string | null;
  items: (PedidoItem & { precio: number; producto_id?: number | null; opciones?: OpcionesLinea })[];
  puede_calificar?: boolean;
  opciones_problemas?: { negocio: OpcionProblema[]; domiciliario: OpcionProblema[] } | null;
  aspectos_domiciliario?: AspectoCaritas[] | null;
  calificacion?: CalificacionPedido | null;
  puede_resenar?: boolean;
  resenas?: ResenasPedido | null;
};

export type TipoEntrega = 'domicilio' | 'recoger';

export type NuevoPedido = {
  negocio_id: number;
  items: ({ producto_id: number; cantidad: number; precio_token?: string } & OpcionesLinea)[];
  metodo_pago: string;
  /** Efectivo: con qué billete paga (null = el valor exacto). */
  paga_con?: number | null;
  /** A domicilio (por defecto) o para recoger en la tienda (sin dirección ni domicilio). */
  tipo_entrega?: TipoEntrega;
  direccion_entrega?: string;
  /** Dirección guardada elegida: el servidor copia de ahí el punto en el mapa. */
  direccion_id?: number | null;
  telefono_contacto: string;
  /** Identifica el intento: reintentar con la misma no crea otro pedido. */
  clave_intento?: string;
  /** Total que vio el cliente; si ya cambió, el servidor responde TotalCambio. */
  total_esperado?: number;
};

export async function crearPedido(token: string, body: NuevoPedido): Promise<number> {
  const d = await authSend('POST', '/api/pedidos', token, body);
  if (!Number.isSafeInteger(d.id) || d.id <= 0) throw new Error('No se pudo comprobar la recepción del pedido. Se volverá a consultar el mismo envío.');
  return d.id as number;
}

/** Le cuenta al servidor qué hay en el carrito: así avisa si cambia el precio de algo. */
export async function sincronizarCarrito(token: string, items: { producto_id: number; precio_token: string }[]): Promise<void> {
  await authSend('PUT', '/api/carrito', token, { items });
}

export type ObjetivoReporte = 'cliente' | 'negocio' | 'domiciliario';
export type ReportePedido = {
  id: number; pedido_id: number; codigo: string; objetivo: ObjetivoReporte; tipo: string;
  motivo: string; fecha: string; resuelto: boolean; resolucion: string | null; estado_pedido: string;
  cliente: string | null; cliente_id: number; negocio: string | null; negocio_id: number;
  domiciliario: string | null; domiciliario_id: number | null;
};
export async function reportarPedido(token: string, id: number, objetivo: ObjetivoReporte, motivo: string): Promise<void> {
  await authSend('POST', `/api/pedidos/${id}/reporte`, token, { objetivo, motivo });
}
export async function getReportesPedidos(token: string, pagina = 1, estado = 'pendientes'): Promise<Pagina<ReportePedido>> {
  const d = await authGet(`/api/admin/reportes?page=${pagina}&estado=${estado}`, token);
  return { items: d.reportes ?? [], pagina: d.pagina, ultima_pagina: d.ultima_pagina, total: d.total };
}
export async function resolverReportePedido(token: string, id: number, resolucion: string): Promise<void> {
  await authSend('PUT', `/api/admin/reportes/${id}/resolver`, token, { resolucion });
}
export async function registrarLlegada(token: string, id: number): Promise<void> {
  await authSend('PUT', `/api/domiciliario/pedidos/${id}/llegada`, token);
}
export async function clienteNoEncontrado(token: string, id: number): Promise<void> {
  await authSend('PUT', `/api/domiciliario/pedidos/${id}/cliente-no-encontrado`, token);
}
export async function confirmarDevolucion(token: string, negocioId: number, id: number): Promise<void> {
  await authSend('PUT', `/api/negocios/${negocioId}/pedidos/${id}/devolucion`, token);
}
/** Línea del pedido que el negocio no tiene. */
export type FaltanteItem = { item_id: number; nombre: string };

/** Producto que el negocio ofrece en lugar de uno que no tiene. */
export type ProductoOfrecido = {
  id: number;
  nombre: string;
  precio: number;
  imagen: string | null;
  unidad_medida?: string | null;
  /** Misma sección o nombre parecido a lo que falta (solo en la lista para elegir). */
  parecido?: boolean;
};

/** Cuántos productos se pueden ofrecer en un aviso. */
export const MAX_OFRECIDOS = 8;

/**
 * Avisa al cliente que no hay algo. Con `items` (líneas del pedido) el motivo
 * es opcional; `ofrecidos` son productos para ofrecer en su lugar.
 */
export async function informarFaltante(
  token: string,
  negocioId: number,
  id: number,
  datos: { motivo?: string; items?: number[]; ofrecidos?: number[] },
): Promise<void> {
  await authSend('PUT', `/api/negocios/${negocioId}/pedidos/${id}/faltante`, token, datos);
}

/** Productos para ofrecer en lugar de las líneas que faltan: los parecidos primero. */
export async function getProductosParecidos(token: string, negocioId: number, id: number, items: number[]): Promise<ProductoOfrecido[]> {
  const q = items.map(i => `items[]=${i}`).join('&');
  const d = await authGet(`/api/negocios/${negocioId}/pedidos/${id}/parecidos${q ? `?${q}` : ''}`, token);
  return (d.productos ?? []) as ProductoOfrecido[];
}
export async function ajustarMiPedido(token: string, id: number, items: NuevoPedido['items'], total: number, version: string): Promise<void> {
  await authSend('PUT', `/api/pedidos/${id}/ajuste`, token, { items, total_esperado: total, faltante_version: version });
}
export async function reasignarCita(token: string, negocioId: number, id: number, profesionalId: number): Promise<Cita> {
  const d = await authSend('PUT', `/api/negocios/${negocioId}/citas/${id}/reasignar`, token, { profesional_id: profesionalId });
  return d.cita;
}
export async function eliminarNegocio(token: string, negocioId: number): Promise<void> {
  await authSend('DELETE', `/api/negocios/${negocioId}`, token);
}

export async function desactivarNegocio(token: string, negocioId: number, desactivado: boolean): Promise<Negocio> {
  const d = await authSend('PUT', `/api/negocios/${negocioId}/desactivacion`, token, { desactivado });
  return d.negocio;
}

/** Lo que responde el servidor cuando el total ya no es el que vio el cliente. */
export type TotalCambio = {
  total: number;
  costo_domicilio: number;
  precios: { producto_id: number; precio: number }[];
};

/** Si el error es "el total cambió", sus datos; si no, null. */
export function totalCambio(e: unknown): TotalCambio | null {
  return e instanceof ApiError && e.status === 409 && e.data?.codigo === 'total_cambio' ? (e.data as TotalCambio) : null;
}

/** Clave única de un intento de compra. */
export function nuevaClaveIntento(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}${Math.random().toString(36).slice(2, 12)}`;
}

/** Mis pedidos (más recientes primero), 20 por página. */
export async function getMisPedidos(token: string, pagina = 1): Promise<Pagina<MiPedido>> {
  const d = await authGet(`/api/pedidos?page=${pagina}`, token);
  return { items: (d.pedidos ?? []) as MiPedido[], pagina: d.pagina ?? 1, ultima_pagina: d.ultima_pagina ?? 1 };
}

export async function getPedido(token: string, id: number): Promise<SeguimientoPedido> {
  return authGet(`/api/pedidos/${id}`, token);
}

/** El cliente cancela antes de en camino; si ya fue recogido, requiere devolución. */
export async function cancelarMiPedido(token: string, id: number, motivo?: string): Promise<void> {
  await authSend('POST', `/api/pedidos/${id}/cancelar`, token, { motivo: motivo || null });
}

// ---------- Domiciliarios bloqueados ----------

/** Un domiciliario que bloqueé (solo el nombre que vi en el pedido). */
export type BloqueoDomiciliario = { id: number; nombre: string; desde: string | null };

/** Bloquea al domiciliario de un pedido mío: no vuelve a llevarme pedidos ni ve los que me llevó. */
export async function bloquearDomiciliario(token: string, pedidoId: number): Promise<string> {
  const d = await authSend('POST', `/api/pedidos/${pedidoId}/bloquear-domiciliario`, token);
  return d.message as string;
}

export async function getBloqueosDomiciliario(token: string): Promise<BloqueoDomiciliario[]> {
  const d = await authGet('/api/bloqueos', token);
  return (d.bloqueos ?? []) as BloqueoDomiciliario[];
}

export async function desbloquearDomiciliario(token: string, id: number): Promise<string> {
  const d = await authSend('DELETE', `/api/bloqueos/${id}`, token);
  return d.message as string;
}

// ---------- Ajustes de la plataforma ----------

/** Soporte de Vitrina por WhatsApp (sin número, la app no muestra el botón). */
export type Soporte = { whatsapp: string | null; horario: string; en_horario: boolean };

/** Lee el soporte; también sin sesión (token vacío). */
export async function getSoporte(token: string): Promise<Soporte> {
  const d = await authGet('/api/ajustes', token);
  const s = d?.soporte ?? {};
  return {
    whatsapp: typeof s.whatsapp === 'string' && s.whatsapp ? s.whatsapp : null,
    horario: typeof s.horario === 'string' ? s.horario : '',
    en_horario: !!s.en_horario,
  };
}

/** Tarifa de domicilio vigente (COP), para mostrar el total en el checkout. */
export async function getTarifaDomicilio(token: string): Promise<number> {
  const d = await authGet('/api/ajustes', token);
  const tarifa = Number(d.tarifa_domicilio);
  if (!['string', 'number'].includes(typeof d.tarifa_domicilio) || String(d.tarifa_domicilio).trim() === '' || !Number.isFinite(tarifa) || tarifa < 0) {
    throw new Error('No se pudo consultar una tarifa de domicilio válida.');
  }
  return tarifa;
}

/**
 * Módulos (catálogos) que el administrador dejó encendidos en el panel web.
 * Uno que el servidor no nombra (versión vieja) se toma como encendido.
 */
export async function getModulos(token: string): Promise<Record<string, boolean>> {
  const d = await authGet('/api/ajustes', token);
  // Es la misma respuesta: la tienda ya sabe cuánto vale el domicilio al abrir.
  const tarifa = d?.tarifa_domicilio;
  if ((typeof tarifa === 'number' || (typeof tarifa === 'string' && tarifa.trim() !== '')) && Number(tarifa) >= 0) recordarTarifa(Number(tarifa));
  const m = d?.modulos;
  if (!m || typeof m !== 'object') return {};
  return Object.fromEntries(Object.entries(m).map(([clave, activo]) => [clave, activo !== false]));
}

/** Admin: cambiar la tarifa de domicilio (aplica a los pedidos nuevos). */
export async function actualizarTarifaDomicilio(token: string, tarifa: number): Promise<number> {
  const d = await authSend('PUT', '/api/admin/ajustes', token, { tarifa_domicilio: tarifa });
  return Number(d.tarifa_domicilio ?? tarifa);
}

/** Reseñas de una tienda o, con `productoId`, de uno de sus productos. */
export async function getResenas(
  token: string,
  negocioId: number,
  { productoId, pagina = 1 }: { productoId?: number; pagina?: number } = {},
): Promise<PaginaResenas> {
  const producto = productoId ? `&producto_id=${productoId}` : '';
  const d = await authGet(`/api/negocios/${negocioId}/resenas?page=${pagina}${producto}`, token);
  return { resumen: d.resumen, items: d.resenas, pagina: d.pagina, ultima_pagina: d.ultima_pagina };
}

/** Avisar al admin que una reseña no debería estar publicada. */
export async function reportarResena(token: string, id: number, motivo: MotivoReporte): Promise<string> {
  const d = await authSend('POST', `/api/resenas/${id}/reporte`, token, { motivo });
  return d.message as string;
}

/** El propietario responde una reseña; solo se puede una vez. */
export async function responderResena(token: string, id: number, respuesta: string): Promise<RespuestaResena> {
  const d = await authSend('POST', `/api/resenas/${id}/respuesta`, token, { respuesta });
  return d.respuesta as RespuestaResena;
}

/** Publicar o corregir las reseñas de un pedido entregado. */
export async function resenarPedido(token: string, id: number, body: NuevaResena): Promise<string> {
  const d = await authSend('POST', `/api/pedidos/${id}/resenas`, token, body);
  return d.message as string;
}

/** Calificar un pedido entregado: ¿el negocio y el domiciliario cumplieron? */
export async function calificarPedido(token: string, id: number, body: NuevaCalificacion): Promise<string> {
  const d = await authSend('POST', `/api/pedidos/${id}/calificacion`, token, body);
  return d.message as string;
}

export type Servicio = { id: number; limitado?: boolean; nombre: string; descripcion: string; disponible?: boolean; duracion_minutos?: number; precio?: number | null; permite_citas?: boolean; galeria?: string[] | null;
  /** Cuánto demora en entregar el trabajo, aparte de la cita; null si termina ahí. */
  entrega_minutos?: number | null;
  /** Lo que el negocio deja elegir (tamaño, color, estilo…); null si nada. */
  personalizacion?: Caracteristica[] | null;
  /** Secciones de la ciudad donde el negocio lo puso (solo en las listas del negocio). */
  secciones?: { id: number; nombre: string }[];
};
/** Tarea que el negocio me asignó desde el panel web (Inicio de la app). */
export type TareaAsignada = {
  id: number;
  titulo: string;
  descripcion: string | null;
  /** AAAA-MM-DD o null si no tiene fecha. */
  fecha: string | null;
  urgente: boolean;
  estado: 'pendiente' | 'en_curso' | 'hecha';
  atrasada: boolean;
  hecha_at: string | null;
  asignada_por: string | null;
  pedido: { id: number; codigo: string; estado: string } | null;
};

/** Mis tareas por hacer en este negocio y las que hice hoy. */
export async function getMisTareas(token: string, negocioId: number): Promise<TareaAsignada[]> {
  return (await authGet(`/api/negocios/${negocioId}/mis-tareas`, token)).tareas ?? [];
}

export async function cambiarEstadoTarea(token: string, negocioId: number, id: number, estado: TareaAsignada['estado']): Promise<TareaAsignada> {
  return (await authSend('PATCH', `/api/negocios/${negocioId}/mis-tareas/${id}`, token, { estado })).tarea;
}

/** Mi llegada de hoy en este negocio (tarjeta del Inicio del trabajador). Las horas vienen como «7:30 a. m.». */
export type MiLlegada = {
  estado: 'por_marcar' | 'trabajando' | 'termino' | 'descansa';
  sede: string | null;
  /** «7:00 a. m.»: todavía es muy temprano para marcar la llegada (se puede desde media hora antes de su entrada). */
  marca_desde: string | null;
  entrada_esperada: string | null;
  salida_esperada: string | null;
  llegada: string | null;
  salida: string | null;
  /** 0 = a tiempo; null = ese día no tenía hora de entrada. */
  minutos_tarde: number | null;
  /** Ya llegó y falta más de una hora para su salida: antes de marcarla se le pregunta si ya se va. */
  salida_temprano: boolean;
  /** «mañana a las 7:30 a. m.» cuando hoy descansa. */
  vuelve: string | null;
  /** Por qué descansa un día que le tocaba: «Festivo: Navidad» o «Vacaciones hasta el 19 de diciembre». */
  razon: string | null;
  /** Un día anterior (de esta semana) en el que no marcó la salida: se le pregunta a qué hora salió. */
  olvido: SalidaOlvidada | null;
  /** Su sede pide el código de la pantalla: el botón abre la cámara en vez de marcar. */
  con_codigo?: boolean;
};

export type SalidaOlvidada = {
  id: number;
  /** «ayer» o «el viernes 27». */
  dia: string;
  /** Hora de llegada de ese día, como «7:24 a. m.». */
  llegada: string;
  /** La salida de su horario: «17:30» y «5:30 p. m.» (null si no tenía). */
  salida_esperada: string | null;
  salida_esperada_texto: string | null;
  /** «07:24»: la salida tiene que ser después de esto. */
  desde: string;
};

/** «Olvidé marcar la salida»: a qué hora salió ese día («17:30»). */
export async function decirSalidaOlvidada(token: string, negocioId: number, llegadaId: number, hora: string): Promise<{ hoy: MiLlegada; message: string }> {
  return authSend('POST', `/api/negocios/${negocioId}/mi-llegada/${llegadaId}/salida-olvidada`, token, { hora });
}

export async function getMiLlegada(token: string, negocioId: number): Promise<MiLlegada> {
  return (await authGet(`/api/negocios/${negocioId}/mi-llegada`, token)).hoy;
}

export async function marcarLlegada(token: string, negocioId: number): Promise<{ hoy: MiLlegada; message: string }> {
  return authSend('POST', `/api/negocios/${negocioId}/mi-llegada`, token);
}

export async function marcarSalida(token: string, negocioId: number): Promise<{ hoy: MiLlegada; message: string }> {
  return authSend('POST', `/api/negocios/${negocioId}/mi-llegada/salida`, token);
}

/** Marcar la llegada o la salida con el código escaneado en la pantalla de la sede (el negocio sale del código). */
export async function marcarConCodigo(
  token: string,
  codigo: string,
  accion: 'llegada' | 'salida',
): Promise<{ hoy: MiLlegada; message: string; negocio_id: number }> {
  return authSend('POST', '/api/llegada-con-codigo', token, { codigo, accion });
}

/** Un material del negocio (Inventario y producción) para usar en una producción. */
export type ProduccionMaterial = {
  id: number;
  nombre: string;
  rasgos: string;
  /** Lo que hay ahora en el inventario. */
  hay: number;
  unidad_uno: string;
  unidad_varios: string;
};

/** Un material de una producción por hacer: lo que se usa y lo normal del modelo. */
export type ProduccionLinea = ProduccionMaterial & {
  cantidad: number;
  /** Lo predeterminado del modelo para esa cantidad; null si se añadió aparte. */
  normal: number | null;
  /** Lo normal de una unidad (para recalcular si cambia cuántas se hacen). */
  por_unidad: number | null;
};

export type EstadoProduccion = 'por_hacer' | 'terminada' | 'publicada' | 'encargo' | 'pedido';

export type ProduccionRegistro = {
  id: number;
  nombre: string;
  cantidad: number;
  texto: string;
  estado: EstadoProduccion;
  estado_texto: string;
  origen: 'manual' | 'pedido';
  quien: string | null;
  nota: string | null;
  anulada: boolean;
  falto: boolean;
  fecha: string;
};

/** Etapa 1: se dijo que se hará; sus materiales se ajustan con − y +. */
export type ProduccionPorHacer = ProduccionRegistro & {
  modelo: { id: number; nombre: string } | null;
  materiales: ProduccionLinea[];
};

/** Modelo con materiales predeterminados («una reja: 6 varillas y 1 galón de pintura»). */
export type ModeloProduccion = {
  id: number;
  nombre: string;
  /** Para cuántos alcanza lo que hay; null si no tiene materiales. */
  alcanza: number | null;
  /** «6 unidades de Varilla 3/8», … */
  materiales: string[];
};

export type ProduccionResumen = {
  por_hacer: ProduccionPorHacer[];
  /** Terminadas que esperan su nombre (se les pone en la web). */
  para_nombrar: number;
  recientes: ProduccionRegistro[];
  modelos: ModeloProduccion[];
  materiales: ProduccionMaterial[];
};

/** Lo que está por hacer, los modelos para empezar otra y lo último que se terminó. */
export async function getProduccion(token: string, negocioId: number): Promise<ProduccionResumen> {
  return await authGet(`/api/negocios/${negocioId}/produccion`, token);
}

/** «Se hará»: de un modelo (sus materiales salen ya puestos) o sin modelo, con su nombre. */
export async function crearProduccion(
  token: string,
  negocioId: number,
  datos: { modeloId?: number; nombre?: string; cantidad?: number },
): Promise<{ message: string; produccion: ProduccionPorHacer }> {
  return await authSend('POST', `/api/negocios/${negocioId}/produccion`, token, {
    modelo_id: datos.modeloId ?? null, nombre: datos.nombre || null, cantidad: datos.cantidad ?? 1,
  });
}

/**
 * Guarda cuántas se hacen y sus materiales. Con `terminar` además los
 * descuenta del inventario; si falta material lanza ApiError 422 con
 * `data.faltantes` ([{nombre, falta}]) y con `aunqueFalte` descuenta lo que haya.
 */
export async function guardarProduccion(
  token: string,
  negocioId: number,
  id: number,
  datos: { cantidad: number; nota?: string; materiales: { articulo_id: number; cantidad: number }[]; terminar?: boolean; aunqueFalte?: boolean },
): Promise<{ message: string; produccion: ProduccionRegistro | ProduccionPorHacer }> {
  return await authSend('PUT', `/api/negocios/${negocioId}/produccion/${id}`, token, {
    cantidad: datos.cantidad, nota: datos.nota || null, materiales: datos.materiales,
    terminar: !!datos.terminar, aunque_falte: !!datos.aunqueFalte,
  });
}

/** Cancela una producción por hacer (todavía no se había descontado nada). */
export async function cancelarProduccion(token: string, negocioId: number, id: number): Promise<{ message: string }> {
  return await authSend('DELETE', `/api/negocios/${negocioId}/produccion/${id}`, token);
}

export async function getServicios(token: string, negocioId: number): Promise<Servicio[]> {
  return (await authGet(`/api/negocios/${negocioId}/servicios`, token)).servicios;
}
export async function guardarServicio(token: string, negocioId: number, datos: Omit<Servicio, 'id' | 'secciones'> & { secciones: number[] }, id?: number, nuevasImagenes?: string[]): Promise<Servicio> {
  const { galeria, secciones, ...campos } = datos;
  return (await authUpload(id ? 'PUT' : 'POST', `/api/negocios/${negocioId}/servicios${id ? `/${id}` : ''}`, token, { ...campos, secciones: JSON.stringify(secciones), conservar_imagenes: JSON.stringify(galeria ?? []) }, undefined, nuevasImagenes)).servicio;
}
/** Mostrarlo u ocultarlo a los clientes: lo que no se manda (precio, fotos, secciones) queda como estaba. */
export async function cambiarVisibleServicio(token: string, negocioId: number, s: Servicio, disponible: boolean): Promise<void> {
  await authSend('PUT', `/api/negocios/${negocioId}/servicios/${s.id}`, token, { nombre: s.nombre, descripcion: s.descripcion, disponible });
}
export async function eliminarServicio(token: string, negocioId: number, id: number): Promise<void> {
  await authSend('DELETE', `/api/negocios/${negocioId}/servicios/${id}`, token);
}

export type Cita = {
  id: number; negocio_id: number; negocio_nombre: string; servicio_nombre: string;
  profesional_id: number | null; profesional_nombre: string; cliente_nombre: string; cliente_telefono: string | null;
  estado: 'pendiente' | 'confirmada' | 'rechazada' | 'cancelada' | 'vencida' | 'completada' | 'no_asistio';
  origen: 'app' | 'presencial'; fecha: string; hora: string; hora_fin: string; fecha_fin: string;
  confirmar_antes_de: string | null; notas: string | null; motivo: string | null;
  /** Cómo quiere el servicio, una línea por característica, y lo que vale así (null: el del servicio). */
  detalle?: string[]; precio?: number | null;
  /** En cuánto entrega el trabajo, contado desde la cita; null si termina ahí. */
  entrega_minutos?: number | null;
  llegada_at: string | null;
  /** Persona que recibe el servicio cuando el cliente la pidió para otra. */
  a_nombre_de: string | null; servicio_id: number | null;
  /** Solo en las del cliente: atiende en su casa. La dirección llega con la cita confirmada. */
  desde_casa?: boolean; negocio_direccion?: string | null; negocio_ubicacion?: Coordenadas | null;
};
export type DisponibilidadCitas = {
  /** null: «Cualquiera», el negocio asigna a quien esté libre. */
  fecha: string; profesional_id: number | null; profesionales: { id: number; nombre: string }[]; horas: string[]; duracion_minutos: number; entrega_minutos?: number | null; mensaje: string | null;
  /** Citas vigentes de quien consulta ese día en el negocio, y el máximo permitido. */
  citas_del_dia?: number; max_citas_dia?: number;
  /** Los de ahora mismo: el servicio pudo cambiar desde que se abrió. */
  precio?: number | null; personalizacion?: Caracteristica[];
};
export type NuevaCita = { servicio_id: number; profesional_id: number | null; fecha: string; hora: string; notas?: string; cliente_nombre?: string; cliente_telefono?: string; a_nombre_de?: string; elecciones?: EleccionCaracteristica[] };
export type PaginaCitas = { citas: Cita[]; pagina: number; ultima_pagina: number };
/**
 * `profesionalId`: 'cualquiera' une las horas de todo el equipo; sin él, el primer profesional.
 * `citaId`: al reprogramar, esa cita no ocupa su horario ni cuenta para el límite diario.
 */
export async function getDisponibilidadCitas(token: string, negocioId: number, servicioId: number, fecha: string, profesionalId?: number | 'cualquiera', citaId?: number): Promise<DisponibilidadCitas> {
  const quien = profesionalId === 'cualquiera' ? '&cualquiera=1' : profesionalId ? `&profesional_id=${profesionalId}` : '';
  return authGet(`/api/negocios/${negocioId}/disponibilidad?servicio_id=${servicioId}&fecha=${fecha}${quien}${citaId ? `&cita_id=${citaId}` : ''}`, token);
}
/** Mueve la cita a otra fecha, hora o profesional; vuelve a quedar pendiente de confirmación. */
export async function reprogramarCita(token: string, id: number, datos: { profesional_id: number | null; fecha: string; hora: string }): Promise<Cita> {
  return (await authSend('PUT', `/api/citas/${id}/reprogramar`, token, datos)).cita;
}
export async function solicitarCita(token: string, negocioId: number, datos: NuevaCita, presencial = false): Promise<Cita> {
  return (await authSend('POST', `/api/negocios/${negocioId}/${presencial ? 'citas' : 'solicitudes-cita'}`, token, datos)).cita;
}
export async function getCitas(token: string, negocioId?: number, pagina = 1, fecha?: string): Promise<PaginaCitas> {
  return authGet(`${negocioId ? `/api/negocios/${negocioId}/citas` : '/api/citas'}?page=${pagina}${fecha ? `&fecha=${fecha}` : ''}`, token);
}
export async function actualizarCita(token: string, negocioId: number, id: number, estado: Cita['estado'], motivo?: string): Promise<Cita> {
  return (await authSend('PUT', `/api/negocios/${negocioId}/citas/${id}`, token, { estado, motivo })).cita;
}
export async function cancelarCita(token: string, id: number): Promise<Cita> {
  return (await authSend('POST', `/api/citas/${id}/cancelar`, token)).cita;
}
export async function registrarLlegadaCita(token: string, negocioId: number, id: number): Promise<Cita> {
  return (await authSend('POST', `/api/negocios/${negocioId}/citas/${id}/llegada`, token)).cita;
}

// --- Mis cotizaciones: las que un negocio le manda al celular del cliente (Pedidos a la medida) ---
export type EstadoCotizacion = 'enviada' | 'aprobada' | 'rechazada' | 'vencida';
export type TrabajoCotizacion = {
  estado: 'por_empezar' | 'en_produccion' | 'listo' | 'entregado';
  texto: string;
  entregado_at: string | null;
  garantia_hasta: string | null;
  en_garantia: boolean;
};
export type CotizacionCliente = {
  id: number;
  codigo: string;
  titulo: string;
  total: number;
  estado: EstadoCotizacion;
  estado_texto: string;
  /** Enviada y sin vencer: se puede aprobar o rechazar. */
  puede_responder: boolean;
  enviada_at: string | null;
  valida_hasta: string | null;
  entrega_estimada: string | null;
  negocio: { id: number; nombre: string; imagen: string | null; telefono: string | null };
  /** Después de aprobada: cómo va el trabajo. */
  trabajo: TrabajoCotizacion | null;
  // Solo en el detalle:
  descripcion?: string | null;
  medidas?: string | null;
  lineas?: { descripcion: string; cantidad: number; precio: number; subtotal: number }[];
  fotos?: string[];
  notas?: string | null;
  garantia_texto?: string;
  garantia_meses?: number;
  aprobada_at?: string | null;
  rechazada_at?: string | null;
  motivo_rechazo?: string | null;
  respondida_en_app?: boolean;
};
export async function getMisCotizaciones(token: string): Promise<CotizacionCliente[]> {
  return (await authGet('/api/mis-cotizaciones', token)).cotizaciones;
}
/** Abrirla le avisa al negocio que ya la viste. */
export async function getMiCotizacion(token: string, id: number): Promise<CotizacionCliente> {
  return (await authGet(`/api/mis-cotizaciones/${id}`, token)).cotizacion;
}
export async function responderCotizacion(
  token: string,
  id: number,
  accion: 'aprobar' | 'rechazar',
  motivo?: string,
): Promise<{ message: string; cotizacion: CotizacionCliente }> {
  return authSend('POST', `/api/mis-cotizaciones/${id}/${accion}`, token, motivo ? { motivo } : undefined);
}

export async function actualizarPermisosMiembro(token: string, negocioId: number, userId: number, permisos: PermisosNegocio): Promise<void> {
  await authSend('PUT', `/api/negocios/${negocioId}/miembros/${userId}/permisos`, token, { permisos });
}

// --- Propiedades: casas en venta o alquiler y patios para eventos ---

export type TipoPropiedad = 'venta' | 'alquiler' | 'eventos';

/** Lo que muestran la tarjeta del listado y el pin del mapa. */
export type PropiedadResumen = Coordenadas & {
  id: number;
  /** Sin sesión: el servidor no manda precios, si está abierto, horario, ubicación ni contacto (llegan en null). */
  limitado?: boolean;
  tipo: TipoPropiedad;
  titulo: string;
  /** Pesos: precio de venta, canon mensual o valor por evento. */
  precio: number;
  negociable: boolean;
  direccion: string;
  barrio: string;
  habitaciones: number | null;
  banos: number | null;
  area_m2: number | null;
  /** Patios: cuántas personas caben. */
  capacidad: number | null;
  foto: string | null;
  publicada_at: string | null;
};

export type Propiedad = PropiedadResumen & {
  descripcion: string;
  estrato: number | null;
  caracteristicas: string[];
  condiciones: string | null;
  contacto_nombre: string;
  contacto_telefono: string;
  galeria: string[];
  disponible: boolean;
  es_mia: boolean;
  actualizada_at: string | null;
};

/** En la lista va casi todo el detalle, menos el contacto (un servidor anterior solo manda el resumen). */
export type PropiedadLista = PropiedadResumen
  & Partial<Pick<Propiedad, 'descripcion' | 'estrato' | 'caracteristicas' | 'condiciones' | 'galeria' | 'disponible' | 'es_mia'>>;

export type FiltrosPropiedades = { tipo?: TipoPropiedad | null; buscar?: string; precioMax?: number | null; habitaciones?: number | null };
export type PaginaPropiedades = { propiedades: PropiedadLista[]; pagina: number; ultimaPagina: number; total: number };

export async function getPropiedades(token: string, filtros: FiltrosPropiedades = {}, pagina = 1): Promise<PaginaPropiedades> {
  const params = new URLSearchParams();
  if (filtros.tipo) params.set('tipo', filtros.tipo);
  if (filtros.buscar?.trim()) params.set('buscar', filtros.buscar.trim());
  if (filtros.precioMax) params.set('precio_max', String(filtros.precioMax));
  if (filtros.habitaciones) params.set('habitaciones', String(filtros.habitaciones));
  if (pagina > 1) params.set('page', String(pagina));
  const q = params.toString();
  const d = await authGet(`/api/propiedades${q ? `?${q}` : ''}`, token);
  const propiedades = (d.propiedades ?? []) as PropiedadLista[];
  return {
    propiedades,
    pagina: d.meta?.pagina ?? 1,
    ultimaPagina: d.meta?.ultima_pagina ?? 1,
    total: d.meta?.total ?? propiedades.length,
  };
}

/** Todas las publicadas, para el mapa de propiedades. */
export async function getPropiedadesMapa(token: string): Promise<PropiedadResumen[]> {
  return ((await authGet('/api/propiedades/mapa', token)).propiedades ?? []) as PropiedadResumen[];
}

/** Categoría de un lugar cercano (la comparten los del administrador y los negocios). */
export type CategoriaCercano =
  | 'supermercado' | 'tienda' | 'salud' | 'gasolinera' | 'llanteria' | 'peluqueria' | 'comida'
  | 'ferreteria' | 'banco' | 'colegio' | 'transporte' | 'parque' | 'iglesia' | 'otro';

/**
 * Lugar a menos de 5 cuadras de una propiedad. `referencia`: lo puso el
 * administrador (un D1, una gasolinera) y solo se ve; `negocio`: tiene
 * cuenta en Vitrina y se puede abrir.
 */
export type LugarCercano = Coordenadas & {
  clave: string;
  origen: 'referencia' | 'negocio';
  id: number;
  nombre: string;
  categoria: CategoriaCercano;
  categoria_texto: string;
  detalle: string | null;
  imagen?: string | null;
  distancia_m: number;
};

export type CercanosPropiedad = { metrosCuadra: number; maxCuadras: number; lugares: LugarCercano[] };

/** «¿Qué hay cerca?»: todo lo que está a menos de 5 cuadras, del más cercano al más lejano. */
export async function getCercanosPropiedad(token: string, id: number): Promise<CercanosPropiedad> {
  const d = await authGet(`/api/propiedades/${id}/cercanos`, token);
  return {
    metrosCuadra: Number(d.metros_cuadra) || 100,
    maxCuadras: Number(d.max_cuadras) || 5,
    lugares: (d.lugares ?? []) as LugarCercano[],
  };
}

export type OpcionesPropiedad = { caracteristicas: Record<TipoPropiedad, string[]>; max_fotos: number };
export async function getOpcionesPropiedad(token: string): Promise<OpcionesPropiedad> {
  return (await authGet('/api/propiedades/opciones', token)) as OpcionesPropiedad;
}

export async function getPropiedad(token: string, id: number): Promise<Propiedad> {
  return (await authGet(`/api/propiedades/${id}`, token)).propiedad as Propiedad;
}

export async function getMisPropiedades(token: string): Promise<Propiedad[]> {
  return ((await authGet('/api/propiedades/mias', token)).propiedades ?? []) as Propiedad[];
}

/** Lo que se envía al publicar o editar (las fotos nuevas van aparte). */
export type DatosPropiedad = Omit<
  Propiedad,
  'id' | 'foto' | 'publicada_at' | 'actualizada_at' | 'es_mia'
>;

/**
 * Publica o edita una propiedad y sube sus fotos nuevas DE A UNA: varias
 * fotos del celular en una sola petición pasan del límite del servidor. Con
 * los datos va solo la primera foto nueva, y únicamente si no queda ninguna
 * guardada (sin fotos no se publica). Devuelve cuántas fotos no se subieron:
 * la propiedad igual queda guardada.
 */
export async function guardarPropiedad(
  token: string,
  datos: DatosPropiedad,
  id?: number,
  nuevasFotos: string[] = [],
  /** Para mostrar «Subiendo foto 2 de 4»: (fotos ya enviadas, total). */
  onAvance?: (hechas: number, total: number) => void,
): Promise<{ propiedad: Propiedad; fotosFallidas: number }> {
  const { galeria, caracteristicas, ...campos } = datos;
  const conDatos = galeria.length === 0 ? nuevasFotos.slice(0, 1) : [];
  onAvance?.(0, nuevasFotos.length);
  const d = await authUpload(
    id ? 'PUT' : 'POST',
    `/api/propiedades${id ? `/${id}` : ''}`,
    token,
    { ...campos, caracteristicas: JSON.stringify(caracteristicas), conservar_imagenes: JSON.stringify(galeria) },
    undefined,
    conDatos,
  );
  let propiedad = d.propiedad as Propiedad;
  let fotosFallidas = 0;
  let hechas = conDatos.length;
  for (const uri of nuevasFotos.slice(conDatos.length)) {
    onAvance?.(hechas++, nuevasFotos.length);
    try {
      const r = await authUpload('POST', `/api/propiedades/${propiedad.id}/fotos`, token, {}, undefined, undefined, { foto: uri });
      propiedad = r.propiedad as Propiedad;
    } catch {
      fotosFallidas++;
    }
  }
  return { propiedad, fotosFallidas };
}

/** Ocultar (vendida, alquilada o en pausa) o volver a publicar. */
export async function cambiarDisponibilidadPropiedad(token: string, id: number, disponible: boolean): Promise<Propiedad> {
  return (await authSend('PUT', `/api/propiedades/${id}/disponibilidad`, token, { disponible })).propiedad as Propiedad;
}

export async function eliminarPropiedad(token: string, id: number): Promise<void> {
  await authSend('DELETE', `/api/propiedades/${id}`, token);
}

// --- Actividades: planes para reunirse (trote, bicicleta, baile, carreras…) ---

export type TipoActividad = 'trote' | 'bicicleta' | 'baile' | 'carreras' | 'otra';

/** Lo que muestra la tarjeta del listado. */
export type ActividadResumen = {
  id: number;
  /** Sin sesión: el servidor no manda precios, si está abierto, horario, ubicación ni contacto (llegan en null). */
  limitado?: boolean;
  tipo: TipoActividad;
  titulo: string;
  /** Una sola vez: 'AAAA-MM-DD'. Cada semana: null. */
  fecha: string | null;
  /** Cada semana: días 1 = lunes … 7 = domingo. Una sola vez: null. */
  dias: number[] | null;
  /** 'HH:MM' (24 horas). */
  hora: string;
  /** Próxima vez que se hace (ISO), para «Hoy», «Mañana»… */
  proxima: string | null;
  lugar: string;
  barrio: string | null;
  lat: number | null;
  lng: number | null;
  /** Pesos por persona; null = gratis. */
  precio: number | null;
  /** null = sin límite. */
  cupo: number | null;
  participantes: number;
  foto: string | null;
  /** ¿Esta sesión tocó «Me uno»? */
  me_uni: boolean;
};

export type Actividad = ActividadResumen & {
  descripcion: string;
  contacto_nombre: string;
  contacto_telefono: string;
  activa: boolean;
  ya_paso: boolean;
  es_mia: boolean;
  /** Solo para quien organiza. */
  lista_participantes: { id: number; nombre: string }[] | null;
  publicada_at: string | null;
};

export type PaginaActividades = { actividades: ActividadResumen[]; pagina: number; ultimaPagina: number; total: number };

export async function getActividades(
  token: string,
  filtros: { tipo?: TipoActividad | null; buscar?: string } = {},
  pagina = 1,
): Promise<PaginaActividades> {
  const params = new URLSearchParams();
  if (filtros.tipo) params.set('tipo', filtros.tipo);
  if (filtros.buscar?.trim()) params.set('buscar', filtros.buscar.trim());
  if (pagina > 1) params.set('page', String(pagina));
  const q = params.toString();
  const d = await authGet(`/api/actividades${q ? `?${q}` : ''}`, token);
  const actividades = (d.actividades ?? []) as ActividadResumen[];
  return {
    actividades,
    pagina: d.meta?.pagina ?? pagina,
    ultimaPagina: d.meta?.ultima_pagina ?? pagina,
    total: d.meta?.total ?? actividades.length,
  };
}

export async function getActividad(token: string, id: number): Promise<Actividad> {
  return (await authGet(`/api/actividades/${id}`, token)).actividad as Actividad;
}

export async function getMisActividades(token: string): Promise<Actividad[]> {
  return ((await authGet('/api/actividades/mias', token)).actividades ?? []) as Actividad[];
}

/** Lo que se envía al publicar o editar. */
export type DatosActividad = {
  tipo: TipoActividad;
  titulo: string;
  descripcion: string;
  /** true: cada semana (días); false: una sola vez (fecha). */
  repite: boolean;
  fecha: string | null;
  dias: number[] | null;
  hora: string;
  lugar: string;
  barrio: string | null;
  lat: number | null;
  lng: number | null;
  precio: number | null;
  cupo: number | null;
  contacto_nombre: string;
  contacto_telefono: string;
  activa?: boolean;
};

/**
 * Publica o edita una actividad. `fotoNueva`: la foto elegida del teléfono;
 * `quitarFoto`: borrar la que tenía.
 */
export async function guardarActividad(
  token: string,
  datos: DatosActividad,
  id?: number,
  fotoNueva?: string | null,
  quitarFoto = false,
): Promise<Actividad> {
  const { dias, ...campos } = datos;
  const d = await authUpload(
    id ? 'PUT' : 'POST',
    `/api/actividades${id ? `/${id}` : ''}`,
    token,
    { ...campos, dias: dias ? JSON.stringify(dias) : null, quitar_foto: quitarFoto },
    undefined,
    undefined,
    fotoNueva ? { foto: fotoNueva } : undefined,
  );
  return d.actividad as Actividad;
}

/** Pausar (o cancelar) y volver a publicar. */
export async function cambiarEstadoActividad(token: string, id: number, activa: boolean): Promise<Actividad> {
  return (await authSend('PUT', `/api/actividades/${id}/estado`, token, { activa })).actividad as Actividad;
}

export async function eliminarActividad(token: string, id: number): Promise<void> {
  await authSend('DELETE', `/api/actividades/${id}`, token);
}

/** «Me uno» (true) o «Ya no voy» (false). */
export async function unirmeActividad(token: string, id: number, unirme: boolean): Promise<Actividad> {
  return (await authSend(unirme ? 'POST' : 'DELETE', `/api/actividades/${id}/participantes`, token)).actividad as Actividad;
}

// --- Empleos: vacantes de trabajo en la ciudad ---

export type AreaEmpleo = 'ventas' | 'cocina' | 'domicilios' | 'oficios' | 'aseo' | 'oficina' | 'belleza' | 'otro';
export type JornadaEmpleo = 'completo' | 'medio' | 'dias' | 'turnos';
export type PeriodoPago = 'mes' | 'quincena' | 'semana' | 'dia' | 'turno' | 'hora';

/** Lo que muestra la tarjeta del listado. */
export type EmpleoResumen = {
  id: number;
  /** Sin sesión: el servidor no manda precios, si está abierto, horario, ubicación ni contacto (llegan en null). */
  limitado?: boolean;
  area: AreaEmpleo;
  titulo: string;
  /** Quién contrata: el negocio o la persona. */
  empresa: string;
  negocio_id: number | null;
  /** Foto del negocio, si se publicó a su nombre. */
  logo: string | null;
  jornada: JornadaEmpleo;
  /** Pesos por `periodo_pago`; null = a convenir. */
  salario: number | null;
  periodo_pago: PeriodoPago | null;
  barrio: string | null;
  vacantes: number;
  publicada_at: string | null;
  /** ¿Esta sesión se postuló? */
  me_postule: boolean;
};

/** Hoja de vida adjunta a una postulación: nombre del archivo y enlace temporal para abrirla. */
export type HojaVida = { nombre: string; url: string };

export type Postulado = {
  id: number;
  nombre: string;
  telefono: string;
  mensaje: string | null;
  hoja_vida?: HojaVida | null;
  fecha: string | null;
};

export type Empleo = EmpleoResumen & {
  descripcion: string;
  requisitos: string | null;
  lugar: string | null;
  contacto_nombre: string;
  contacto_telefono: string;
  activa: boolean;
  vencida: boolean;
  /** Hasta cuándo se ve sin renovarla (ISO). */
  vence_el: string | null;
  es_mia: boolean;
  /** Solo para quien publica. */
  postulaciones: number | null;
  lista_postulaciones: Postulado[] | null;
  /** Lo que dejé al postularme. */
  mi_postulacion: { telefono: string; mensaje: string | null; hoja_vida?: HojaVida | null; fecha: string | null } | null;
};

export type PaginaEmpleos = { empleos: EmpleoResumen[]; pagina: number; ultimaPagina: number; total: number };

export async function getEmpleos(
  token: string,
  filtros: { area?: AreaEmpleo | null; jornada?: JornadaEmpleo | null; buscar?: string } = {},
  pagina = 1,
): Promise<PaginaEmpleos> {
  const params = new URLSearchParams();
  if (filtros.area) params.set('area', filtros.area);
  if (filtros.jornada) params.set('jornada', filtros.jornada);
  if (filtros.buscar?.trim()) params.set('buscar', filtros.buscar.trim());
  if (pagina > 1) params.set('page', String(pagina));
  const q = params.toString();
  const d = await authGet(`/api/empleos${q ? `?${q}` : ''}`, token);
  const empleos = (d.empleos ?? []) as EmpleoResumen[];
  return {
    empleos,
    pagina: d.meta?.pagina ?? pagina,
    ultimaPagina: d.meta?.ultima_pagina ?? pagina,
    total: d.meta?.total ?? empleos.length,
  };
}

export async function getEmpleo(token: string, id: number): Promise<Empleo> {
  return (await authGet(`/api/empleos/${id}`, token)).empleo as Empleo;
}

/** «Mis vacantes»: las que publiqué. */
export async function getMisEmpleos(token: string): Promise<Empleo[]> {
  return ((await authGet('/api/empleos/mias', token)).empleos ?? []) as Empleo[];
}

/** «Mis postulaciones»: las vacantes a las que me postulé. */
export async function getMisPostulaciones(token: string): Promise<Empleo[]> {
  return ((await authGet('/api/empleos/postulaciones', token)).empleos ?? []) as Empleo[];
}

/** Lo que se envía al publicar o editar. */
export type DatosEmpleo = {
  area: AreaEmpleo;
  titulo: string;
  descripcion: string;
  requisitos: string | null;
  jornada: JornadaEmpleo;
  salario: number | null;
  periodo_pago: PeriodoPago | null;
  /** A nombre de un negocio que administro; null = particular. */
  negocio_id: number | null;
  empresa: string | null;
  lugar: string | null;
  barrio: string | null;
  vacantes: number;
  contacto_nombre: string;
  contacto_telefono: string;
  activa?: boolean;
};

export async function guardarEmpleo(token: string, datos: DatosEmpleo, id?: number): Promise<Empleo> {
  return (await authSend(id ? 'PUT' : 'POST', `/api/empleos${id ? `/${id}` : ''}`, token, datos)).empleo as Empleo;
}

/** Pausar (o ya se llenó) y volver a publicar; si estaba vencida, se renueva. */
export async function cambiarEstadoEmpleo(token: string, id: number, activa: boolean): Promise<Empleo> {
  return (await authSend('PUT', `/api/empleos/${id}/estado`, token, { activa })).empleo as Empleo;
}

export async function eliminarEmpleo(token: string, id: number): Promise<void> {
  await authSend('DELETE', `/api/empleos/${id}`, token);
}

/**
 * «Me postulo» con el celular donde me escriben, un mensaje corto y, si
 * quiero, mi hoja de vida. Postularme otra vez actualiza lo que dejé: sin
 * `hojaVida` la que ya subí se conserva.
 */
export async function postularmeEmpleo(
  token: string,
  id: number,
  telefono: string,
  mensaje: string | null,
  hojaVida?: ArchivoElegido,
): Promise<Empleo> {
  const ruta = `/api/empleos/${id}/postulacion`;
  const d = hojaVida
    ? await authUpload('POST', ruta, token, { telefono, mensaje }, undefined, undefined, undefined, { hoja_vida: hojaVida })
    : await authSend('POST', ruta, token, { telefono, mensaje });
  return d.empleo as Empleo;
}

/** Dirección completa para abrir una hoja de vida en el navegador del teléfono. */
export function hojaVidaUrl(hoja: HojaVida): string {
  return hoja.url.startsWith('http') ? hoja.url : `${API_URL}${hoja.url}`;
}

/** «Retirar postulación». null: la vacante ya no se ve (se pausó o venció). */
export async function retirarPostulacion(token: string, id: number): Promise<Empleo | null> {
  return ((await authSend('DELETE', `/api/empleos/${id}/postulacion`, token)).empleo ?? null) as Empleo | null;
}

// ---------- Transporte: viajes al estilo «propón tu precio» ----------

/** carga: camión o camioneta para acarreos y mudanzas. */
export type Vehiculo = 'moto' | 'motocarro' | 'taxi' | 'carro' | 'carga';

/**
 * buscando: los conductores cercanos lo ven y ofrecen. aceptado: el pasajero
 * eligió y el conductor va por él. en_sitio: el conductor llegó. en_curso: ya
 * van en camino. terminado: llegaron. cancelado: alguno canceló o nadie tomó.
 */
/** agendado: es para más tarde, con conductor o sin él todavía. */
export type EstadoViaje = 'agendado' | 'buscando' | 'aceptado' | 'en_sitio' | 'en_curso' | 'terminado' | 'cancelado';

export type PuntoViaje = Coordenadas & { texto: string | null };

export type ConductorViaje = {
  id: number;
  nombre: string;
  /** Solo cuando ya lo lleva (o va por él). */
  telefono: string | null;
  vehiculo: Vehiculo | null;
  marca: string | null;
  color: string | null;
  placa: string | null;
  /** Enlaces firmados (ver imagenUrl); null si aún no las sube. */
  foto_persona?: string | null;
  foto_vehiculo?: string | null;
  /** Promedio de 1 a 5; null si aún nadie lo califica. */
  estrellas: number | null;
  viajes: number;
  ubicacion?: UbicacionEnVivo | null;
};

export type PasajeroViaje = {
  id: number;
  /** A quien recoge el conductor. */
  nombre: string;
  telefono: string | null;
  estrellas: number | null;
  viajes: number;
  /** Quién lo pidió, si fue para otra persona. */
  pidio?: { nombre: string; telefono: string | null } | null;
};

/** La persona que viaja cuando el viaje lo pide alguien más. */
export type PersonaViaje = { nombre: string; telefono: string };

export type OfertaViaje = { id: number; precio: number; minutos: number; conductor: ConductorViaje; creada_at: string | null };

export type Viaje = {
  id: number;
  /** Cómo lo veo yo. */
  soy: 'pasajero' | 'conductor';
  estado: EstadoViaje;
  vehiculo: Vehiculo;
  origen: PuntoViaje;
  /** Pasa primero por aquí. */
  parada?: PuntoViaje | null;
  destino: PuntoViaje;
  distancia_m: number;
  duracion_s: number;
  precio_sugerido: number;
  precio_ofrecido: number;
  precio_final: number | null;
  precio_maximo: number;
  /** El primer conductor que acepte el precio se queda con el viaje. */
  automatico?: boolean;
  notas: string | null;
  expira_at: string | null;
  /** «Recógeme mañana a las 5»; null: es para ahora. */
  programado_para?: string | null;
  creado_at: string | null;
  aceptado_at: string | null;
  en_sitio_at: string | null;
  inicio_at: string | null;
  terminado_at: string | null;
  cancelado_at: string | null;
  cancelado_por: 'pasajero' | 'conductor' | 'sistema' | null;
  motivo_cancelacion: string | null;
  /** Para el pasajero que busca: las ofertas, la más barata primero. */
  ofertas: OfertaViaje[];
  conductor: ConductorViaje | null;
  /** Para el conductor. */
  pasajero: PasajeroViaje | null;
  /** Para quién lo pedí, si no soy yo. */
  para?: PersonaViaje | null;
  /** La estación de policía del municipio, para el botón «Emergencia». */
  policia?: { nombre: string; telefono: string } | null;
  /**
   * Enlace para que la familia siga el viaje en vivo desde el navegador, sin la
   * app. Existe con el conductor en camino y hasta una hora después de terminar.
   */
  seguimiento?: string | null;
  /** Las estrellas que yo di. */
  mis_estrellas: number | null;
  /** Para el conductor que mira una solicitud: lo que ya le ofrecí. */
  mi_oferta: { id: number; precio: number; minutos: number; estado: 'pendiente' | 'aceptada' | 'rechazada' | 'retirada' } | null;
  km_hasta_recogida: number | null;
};

export type CotizacionViaje = {
  distancia_m: number;
  duracion_s: number;
  /** [lng, lat] por calles; null si se estimó en línea recta. */
  linea: [number, number][] | null;
  precios: Record<Vehiculo, number>;
  minimos: Record<Vehiculo, number>;
  /** Lo que ya va sumado por ser de noche (0: nada). */
  recargo_noche_pct?: number;
  /** Los que no hacen este viaje (moto y motocarro, a otro municipio). */
  no_disponibles?: Vehiculo[];
};

/** incompleto: faltan sus fotos. pendiente: el administrador lo está revisando. */
export type RevisionConductor = 'incompleto' | 'pendiente' | 'rechazado' | 'aprobado';

export type ClaveDocumento = 'licencia' | 'soat' | 'tecnomecanica';

/** Un documento del conductor: la foto (solo para él y el administrador) y hasta cuándo vale. */
export type DocumentoConductor = {
  clave: ClaveDocumento;
  nombre: string;
  /** 'AAAA-MM-DD': vale hasta ese día, incluido. */
  vence: string | null;
  /** Días que le quedan (negativo: ya venció). */
  dias: number | null;
  /** no_aplica: técnico-mecánica de un vehículo nuevo. */
  estado: 'falta' | 'vigente' | 'por_vencer' | 'vencido' | 'no_aplica';
  foto: string | null;
};

export type MiConductor = {
  vehiculo: Vehiculo;
  marca: string;
  color: string;
  placa: string;
  foto_persona: string | null;
  foto_vehiculo: string | null;
  revision: RevisionConductor;
  /** Qué debe corregir, si lo rechazaron. */
  motivo: string | null;
  documentos?: DocumentoConductor[];
  tecnomecanica_nueva?: boolean;
  /** Renovó un documento y el administrador aún no lo mira (sigue trabajando). */
  documentos_por_revisar?: boolean;
  /** Aprobado y con los documentos al día. */
  puede_trabajar?: boolean;
  en_linea: boolean;
  estrellas: number | null;
  viajes: number;
  hoy: { viajes: number; ganado: number };
};

export type EstadoConductor = {
  conductor: MiConductor | null;
  viaje_actual: Viaje | null;
  compartir_ubicacion: boolean;
};

const puntosViaje = (origen: Coordenadas, destino: Coordenadas) => ({
  origen_lat: origen.lat,
  origen_lng: origen.lng,
  destino_lat: destino.lat,
  destino_lng: destino.lng,
});

/** Un sitio al que se va con un toque. `icono` lo decide el servidor (ver iconoSeguro). */
export type DestinoViaje = { nombre: string; detalle: string | null; icono: string; lat: number; lng: number; municipio?: boolean; direccion?: boolean; aproximado?: boolean; ciudad?: string | null; fuera?: boolean };

/** Lo que encuentra el buscador de los mapas. `aproximado`: hay que mover el pin hasta la puerta; `fuera`: queda en otra ciudad. */
export type LugarMapa = DestinoViaje;

const cercaDe = (p?: Coordenadas) => (p ? `&lat=${p.lat.toFixed(3)}&lng=${p.lng.toFixed(3)}` : '');

/** Direcciones («Calle 15 # 10-20»), sitios, barrios y negocios, para cualquier mapa y sin cuenta. */
export async function buscarEnMapa(texto: string, cerca?: Coordenadas): Promise<LugarMapa[]> {
  return ((await authGet(`/api/mapa/buscar?buscar=${encodeURIComponent(texto)}${cercaDe(cerca)}`, '')).resultados ?? []) as LugarMapa[];
}

export type DestinosViaje = { casa: DestinoViaje | null; recientes: DestinoViaje[]; lugares: DestinoViaje[]; municipios?: DestinoViaje[] };

/** Mi casa, mis últimos destinos y los sitios conocidos (sin cuenta, solo estos). */
export async function getDestinosViaje(token: string): Promise<DestinosViaje> {
  const d = await authGet('/api/viajes/destinos', token);
  return { casa: d.casa ?? null, recientes: d.recientes ?? [], lugares: d.lugares ?? [], municipios: d.municipios ?? [] };
}

/** Direcciones, sitios conocidos, barrios y negocios que se llaman así, primero los de la ciudad donde se está. */
export async function buscarDestinosViaje(token: string, texto: string, cerca?: Coordenadas): Promise<DestinoViaje[]> {
  return ((await authGet(`/api/viajes/destinos?buscar=${encodeURIComponent(texto)}${cercaDe(cerca)}`, token)).resultados ?? []) as DestinoViaje[];
}

/** Lo opcional del viaje. `para`: más tarde, «AAAA-MM-DD HH:mm». `parada`: pasa primero por ahí. */
export type ExtraViaje = { para?: string | null; parada?: PuntoViaje | null };

const datosExtra = (e: ExtraViaje) => ({ para: e.para ?? null, parada_lat: e.parada?.lat ?? null, parada_lng: e.parada?.lng ?? null });

/** Distancia, tiempo y precio sugerido en cada vehículo. */
export function cotizarViaje(token: string, origen: Coordenadas, destino: Coordenadas, extra: ExtraViaje = {}): Promise<CotizacionViaje> {
  return authSend('POST', '/api/viajes/cotizar', token, { ...puntosViaje(origen, destino), ...datosExtra(extra) });
}

export type DatosViaje = ExtraViaje & {
  vehiculo: Vehiculo;
  origen: Coordenadas;
  origenTexto: string;
  destino: Coordenadas;
  destinoTexto: string;
  precio: number;
  notas: string;
  /** Si viaja otra persona. */
  persona?: PersonaViaje | null;
};

export async function pedirViaje(token: string, d: DatosViaje): Promise<Viaje> {
  return (
    await authSend('POST', '/api/viajes', token, {
      ...puntosViaje(d.origen, d.destino),
      vehiculo: d.vehiculo,
      origen_texto: d.origenTexto.trim() || null,
      destino_texto: d.destinoTexto.trim(),
      precio: d.precio,
      notas: d.notas.trim() || null,
      ...datosExtra(d),
      parada_texto: d.parada?.texto?.trim() || null,
      // El primer conductor que acepte ese precio va por el pasajero.
      automatico: true,
      para_nombre: d.persona?.nombre ?? null,
      para_telefono: d.persona?.telefono ?? null,
    })
  ).viaje as Viaje;
}

/** Mi viaje de ahora como pasajero (o el último sin calificar), o null. */
export async function getViajeActual(token: string): Promise<Viaje | null> {
  return ((await authGet('/api/viajes/actual', token)).viaje ?? null) as Viaje | null;
}

/** Los que pedí para más tarde. */
export async function getViajesAgendados(token: string): Promise<Viaje[]> {
  return ((await authGet('/api/viajes/agendados', token)).viajes ?? []) as Viaje[];
}

/** Para el conductor: los de más tarde que nadie ha tomado y los que tomó él. */
export type AgendadosConductor = { libres: Viaje[]; mios: Viaje[] };

export async function getAgendadosConductor(token: string): Promise<AgendadosConductor> {
  const d = await authGet('/api/conductor/agendados', token);
  return { libres: d.libres ?? [], mios: d.mios ?? [] };
}

export async function tomarAgendado(token: string, id: number): Promise<Viaje> {
  return (await authSend('PUT', `/api/conductor/agendados/${id}/tomar`, token)).viaje as Viaje;
}

/** «Voy en camino», desde una hora antes. */
export async function salirAgendado(token: string, id: number): Promise<Viaje> {
  return (await authSend('PUT', `/api/conductor/agendados/${id}/salir`, token)).viaje as Viaje;
}

export async function getViaje(token: string, id: number): Promise<Viaje> {
  return (await authGet(`/api/viajes/${id}`, token)).viaje as Viaje;
}

export async function getHistorialViajes(token: string): Promise<Viaje[]> {
  return ((await authGet('/api/viajes/historial', token)).viajes ?? []) as Viaje[];
}

export async function subirPrecioViaje(token: string, id: number, precio: number): Promise<Viaje> {
  return (await authSend('PUT', `/api/viajes/${id}/precio`, token, { precio })).viaje as Viaje;
}

export async function aceptarOfertaViaje(token: string, id: number, ofertaId: number): Promise<Viaje> {
  return (await authSend('POST', `/api/viajes/${id}/ofertas/${ofertaId}/aceptar`, token)).viaje as Viaje;
}

export async function rechazarOfertaViaje(token: string, id: number, ofertaId: number): Promise<Viaje> {
  return (await authSend('POST', `/api/viajes/${id}/ofertas/${ofertaId}/rechazar`, token)).viaje as Viaje;
}

/** null: el conductor lo soltó y ya no es suyo. */
export async function cancelarViaje(token: string, id: number, motivo?: string): Promise<Viaje | null> {
  return ((await authSend('PUT', `/api/viajes/${id}/cancelar`, token, { motivo: motivo ?? null })).viaje ?? null) as Viaje | null;
}

export async function calificarViaje(token: string, id: number, estrellas: number): Promise<Viaje> {
  return (await authSend('PUT', `/api/viajes/${id}/calificar`, token, { estrellas })).viaje as Viaje;
}

/** Lo ganado por día en una semana o un mes. `antes`: el periodo anterior, a la misma altura. `horas`: pedidos por hora del día (24). */
export type GananciasConductor = {
  desde: string;
  hasta: string;
  ganado: number;
  viajes: number;
  antes: number;
  dias: { fecha: string; ganado: number; viajes: number }[];
  horas: number[];
};

export function getGananciasConductor(token: string, periodo: 'semana' | 'mes', atras: number): Promise<GananciasConductor> {
  return authGet(`/api/conductor/ganancias?periodo=${periodo}&atras=${atras}`, token);
}

/** Mi perfil de conductor (null si no lo soy) y el viaje que llevo. */
export function getConductor(token: string): Promise<EstadoConductor> {
  return authGet('/api/conductor', token);
}

export type DatosConductor = {
  vehiculo: Vehiculo;
  marca: string;
  color: string;
  placa: string;
  /** 'AAAA-MM-DD'. */
  licencia_vence: string;
  soat_vence: string;
  tecnomecanica_vence: string | null;
  /** Vehículo nuevo: todavía no le toca la técnico-mecánica. */
  tecnomecanica_nueva: boolean;
};

/** Las fotos son obligatorias la primera vez; después, solo la que cambie. */
export type FotosConductor = Partial<Record<'foto_persona' | 'foto_vehiculo' | 'foto_licencia' | 'foto_soat' | 'foto_tecnomecanica', string>>;

export function guardarConductor(token: string, d: DatosConductor, fotos: FotosConductor = {}): Promise<EstadoConductor & { message?: string }> {
  return authUpload('PUT', '/api/conductor', token, d, undefined, undefined, fotos as Record<string, string>);
}

export type AdminConductor = {
  id: number;
  nombre: string;
  telefono: string | null;
  vehiculo: Vehiculo;
  marca: string;
  color: string;
  placa: string;
  foto_persona: string | null;
  foto_vehiculo: string | null;
  en_linea: boolean;
  revision: RevisionConductor;
  motivo: string | null;
  documentos?: DocumentoConductor[];
  tecnomecanica_nueva?: boolean;
  documentos_por_revisar?: boolean;
};

export type EstadoAdminConductores = 'pendientes' | 'documentos' | 'aprobados' | 'rechazados';

export async function getAdminConductores(
  token: string,
  estado: EstadoAdminConductores,
  pagina = 1,
): Promise<Pagina<AdminConductor> & { por_aprobar: number; documentos_por_revisar: number }> {
  const d = await authGet(`/api/admin/conductores?estado=${estado}&page=${pagina}`, token);
  return {
    items: d.conductores ?? [],
    pagina: d.pagina ?? 1,
    ultima_pagina: d.ultima_pagina ?? 1,
    por_aprobar: d.por_aprobar ?? 0,
    documentos_por_revisar: d.documentos_por_revisar ?? 0,
  };
}

/** Los documentos que renovó un conductor aprobado están bien. */
export async function documentosConductorRevisados(token: string, id: number): Promise<string> {
  return (await authSend('PUT', `/api/admin/conductores/${id}/documentos-revisados`, token)).message as string;
}

export async function aprobarConductor(token: string, id: number): Promise<string> {
  return (await authSend('PUT', `/api/admin/conductores/${id}/aprobar`, token)).message as string;
}

/** Pedirle que corrija (o quitarle la aprobación): recibe el motivo. */
export async function rechazarConductor(token: string, id: number, motivo: string): Promise<string> {
  return (await authSend('PUT', `/api/admin/conductores/${id}/rechazar`, token, { motivo })).message as string;
}

export function dejarDeSerConductor(token: string): Promise<EstadoConductor & { message?: string }> {
  return authSend('DELETE', '/api/conductor', token);
}

export function conductorEnLinea(token: string, enLinea: boolean): Promise<EstadoConductor & { message?: string }> {
  return authSend('PUT', '/api/conductor/en-linea', token, { en_linea: enLinea });
}

export function getSolicitudesViaje(token: string): Promise<EstadoConductor & { solicitudes: Viaje[]; sin_ubicacion?: boolean }> {
  return authGet('/api/conductor/solicitudes', token);
}

/** Aceptar el precio del pasajero (el mismo) u ofrecer otro, y en cuántos minutos llego. */
/** Tocó «Llamar al 123»: Vitrina queda avisada. */
export async function avisarEmergenciaViaje(token: string, id: number): Promise<void> {
  await authSend('POST', `/api/viajes/${id}/emergencia`, token);
}

export async function ofertarViaje(token: string, id: number, precio: number, minutos: number): Promise<Viaje> {
  return (await authSend('PUT', `/api/conductor/solicitudes/${id}/oferta`, token, { precio, minutos })).viaje as Viaje;
}

export async function retirarOfertaViaje(token: string, id: number): Promise<void> {
  await authSend('DELETE', `/api/conductor/solicitudes/${id}/oferta`, token);
}

/** «Ya llegué», «Empezar viaje» y «Terminar viaje». */
export async function avanzarViaje(token: string, id: number, paso: 'llegue' | 'iniciar' | 'terminar'): Promise<Viaje> {
  return (await authSend('PUT', `/api/conductor/viajes/${id}/${paso}`, token)).viaje as Viaje;
}

// ---------- Transporte: viajes programados con cupos ----------

/** programada: se apartan cupos hasta la hora de salir. en_camino: el conductor tocó «Ya salimos». */
export type EstadoSalida = 'programada' | 'en_camino' | 'terminada' | 'cancelada';

/** Un viaje programado que publicó un conductor. En camión (carga) los cupos son espacios de carga. */
export type Salida = {
  id: number;
  soy_conductor: boolean;
  estado: EstadoSalida;
  /** Todavía se pueden apartar cupos. */
  abierta: boolean;
  vehiculo: Vehiculo;
  origen: string;
  destino: string;
  punto_encuentro: string;
  /** Con la hora de Colombia ya puesta (ver salidas.ts). */
  sale_at: string;
  cupos: number;
  apartados: number;
  restantes: number;
  precio_cupo: number;
  /** Sin iniciar sesión: el precio y el punto de encuentro llegan vacíos. */
  limitado?: boolean;
  notas: string | null;
  motivo_cancelacion: string | null;
  /** El enlace para seguirlo en vivo: solo quienes van, desde que salen (no viene en las listas). */
  seguimiento?: string | null;
  /** Se repite esos días de la semana (1 lunes a 7 domingo): solo para quien lo publicó. */
  serie?: { id: number; dias: number[] } | null;
  /** El viaje contrario del mismo conductor, si ya lo publicó (no viene en las listas). */
  regreso?: { id: number; sale_at: string; cupos: number; restantes: number } | null;
  /** El celular, solo para quien apartó. Sin cuenta no trae placa ni fotos. */
  conductor: ConductorViaje | null;
  /** `mis_estrellas`: las que le di al conductor. */
  mi_reserva: { cupos: number; notas: string | null; estado: 'confirmada' | 'cancelada'; mis_estrellas?: number | null } | null;
  /** Quienes apartaron: solo para el conductor, con las estrellas que les dio. */
  pasajeros: { id: number; nombre: string; telefono: string | null; cupos: number; notas: string | null; mis_estrellas?: number | null }[];
};

export type FiltrosSalidas = { tipo?: 'personas' | 'carga'; origen?: string; destino?: string; fecha?: string | null };

/** Las que vienen, la más próxima primero. `dias`: cuántas hay cada día con los mismos filtros. */
export async function getSalidas(token: string, f: FiltrosSalidas): Promise<{ salidas: Salida[]; dias: Record<string, number>; municipios: string[]; avisos?: AvisoSalida[] }> {
  const q = Object.entries(f).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&');
  return authGet(`/api/salidas${q ? `?${q}` : ''}`, token);
}

/** «Avísame si sale uno»: sin origen, destino o fecha es cualquiera. */
export type AvisoSalida = { id: number; tipo: 'personas' | 'carga'; origen: string | null; destino: string | null; fecha: string | null };

/** Cuánta gente espera un viaje en esa ruta, para el conductor. */
export type EsperaSalida = { origen: string | null; destino: string | null; fecha: string | null; personas: number };

export function avisarmeSalida(token: string, f: FiltrosSalidas): Promise<{ avisos: AvisoSalida[]; message?: string }> {
  return authSend('POST', '/api/salidas/avisos', token, { tipo: f.tipo, origen: f.origen || null, destino: f.destino || null, fecha: f.fecha || null });
}

export function quitarAvisoSalida(token: string, id: number): Promise<{ avisos: AvisoSalida[]; message?: string }> {
  return authSend('DELETE', `/api/salidas/avisos/${id}`, token);
}

export type MisSalidas = { publicadas: Salida[]; apartadas: Salida[]; municipios: string[]; cupos_maximos: Record<string, number>; esperan?: EsperaSalida[] };

export function getMisSalidas(token: string): Promise<MisSalidas> {
  return authGet('/api/salidas/mias', token);
}

export async function getSalida(token: string, id: number): Promise<Salida> {
  return (await authGet(`/api/salidas/${id}`, token)).salida as Salida;
}

type RespuestaSalida = Promise<{ salida: Salida; message?: string }>;

export type DatosSalida = { origen: string; destino: string; punto_encuentro: string; fecha: string; hora: string; cupos: number; precio_cupo: number; notas: string | null; /** Se repite cada semana esos días. */ dias?: number[] };

export function publicarSalida(token: string, d: DatosSalida): RespuestaSalida {
  return authSend('POST', '/api/salidas', token, d);
}

/** Deja de repetirse; los que ya tienen gente siguen. */
export function pararSerieSalida(token: string, serieId: number): Promise<{ message: string }> {
  return authSend('DELETE', `/api/salidas/series/${serieId}`, token);
}

/** Apartar cupos o cambiar cuántos tengo. */
export function apartarCupos(token: string, id: number, cupos: number, notas: string | null): RespuestaSalida {
  return authSend('PUT', `/api/salidas/${id}/reserva`, token, { cupos, notas });
}

export function soltarCupos(token: string, id: number): RespuestaSalida {
  return authSend('DELETE', `/api/salidas/${id}/reserva`, token);
}

export function cancelarSalida(token: string, id: number): RespuestaSalida {
  return authSend('PUT', `/api/salidas/${id}/cancelar`, token);
}

/** «Ya salimos» y «Terminar viaje». */
export function avanzarSalida(token: string, id: number, paso: 'salir' | 'terminar'): RespuestaSalida {
  return authSend('PUT', `/api/salidas/${id}/${paso}`, token);
}

/** El conductor dice a quién (`reservaId`); quien viajó califica al conductor. */
export function calificarSalida(token: string, id: number, estrellas: number, reservaId?: number): RespuestaSalida {
  return authSend('PUT', `/api/salidas/${id}/calificar`, token, { estrellas, reserva_id: reservaId ?? null });
}

// ---------- Devolución de una transferencia ----------

/**
 * solicitado: el cliente la pidió (o se abrió sola porque el negocio había
 * confirmado el pago); devuelto: el negocio la marcó devuelta; recibido: el
 * cliente confirmó; no_recibido: el cliente dice que no le llegó (vuelve al
 * negocio); rechazado: el negocio dice que nunca recibió ese pago.
 */
export type ReembolsoEstado = 'solicitado' | 'devuelto' | 'recibido' | 'no_recibido' | 'rechazado';

export type ReembolsoPedido = {
  estado: ReembolsoEstado | null;
  /** A dónde quiere el cliente que le devuelvan (texto libre). */
  cuenta: string | null;
  /** Lo que debería devolver: el total, o la mitad de los productos si el cliente no apareció. */
  monto_sugerido: number;
  regla_mitad: boolean;
  /** Lo que el negocio dice que devolvió. */
  monto: number | null;
  /** Ruta protegida de la foto del comprobante de la devolución. */
  comprobante: string | null;
  /** Por qué el negocio la rechazó. */
  motivo: string | null;
  solicitado_at: string | null;
  devuelto_at: string | null;
  rechazado_at: string | null;
  respondido_at: string | null;
  puede_rechazar: boolean;
  puede_solicitar: boolean;
  puede_cambiar_cuenta: boolean;
};

/** Pedir la devolución (o cambiar a dónde, si ya estaba pedida). */
export async function solicitarReembolso(token: string, id: number, cuenta: string): Promise<string> {
  const d = await authSend('POST', `/api/pedidos/${id}/reembolso`, token, { cuenta });
  return d.message as string;
}

/** El cliente dice si le llegó la devolución. */
export async function responderReembolso(token: string, id: number, recibido: boolean): Promise<string> {
  const d = await authSend('PUT', `/api/pedidos/${id}/reembolso/respuesta`, token, { recibido });
  return d.message as string;
}

/** El negocio la marca devuelta (monto y comprobante opcional) o la rechaza con motivo. */
export async function responderReembolsoNegocio(
  token: string,
  negocioId: number,
  id: number,
  datos: { estado: 'devuelto'; monto: number; comprobanteUri?: string | null } | { estado: 'rechazado'; motivo: string },
): Promise<string> {
  const campos = datos.estado === 'devuelto' ? { estado: 'devuelto', monto: datos.monto } : { estado: 'rechazado', motivo: datos.motivo };
  const foto = datos.estado === 'devuelto' && datos.comprobanteUri ? { comprobante: datos.comprobanteUri } : undefined;
  const d = await authUpload('POST', `/api/negocios/${negocioId}/pedidos/${id}/reembolso`, token, campos, undefined, undefined, foto);
  return d.message as string;
}

export type SolicitudReembolso = {
  id: number;
  codigo: string;
  negocio_id: number;
  negocio: string;
  cliente: string;
  telefono: string | null;
  fecha: string;
  estado: ReembolsoEstado | null;
  cuenta: string | null;
  /** Lo devuelto o, si aún no, lo que debería devolver. */
  monto: number;
};
export async function getReembolsos(token: string, pagina = 1): Promise<{ solicitudes: SolicitudReembolso[]; total: number; pagina: number; ultima_pagina: number }> {
  return authGet(`/api/negocios/mios/reembolsos?page=${pagina}`, token);
}

// ---------- Consultas abiertas («¿Qué necesitas?»): listas de mercado que cotizan las tiendas ----------

/** El servidor también conoce otros tipos; la app solo publica listas de mercado. */
export type TipoConsulta = 'mercado';

/** Un producto de la lista de mercado. */
export type ItemLista = { nombre: string; cantidad: number };

export type DatosConsulta = {
  /** La lista (cada línea de una oferta apunta a su posición con `item`). */
  lista: ItemLista[] | null;
  nota: string | null;
  /** Si la tienda puede ofrecer otra marca cuando no tiene la que pidió. */
  acepta_reemplazos: boolean;
};

/** Cuánto de la lista cubre una oferta. */
export type CoberturaLista = { tiene: number; de: number; faltan: string[]; reemplazos: number };

/** Un producto de una oferta: del catálogo (producto_id) o escrito a mano. */
export type LineaOferta = {
  producto_id: number | null;
  nombre: string;
  precio: number;
  cantidad: number;
  unidad_medida?: string;
  /** Mercado: a qué producto de la lista responde (su posición). */
  item?: number;
  /** Mercado: es otra marca o presentación de la que pidió. */
  reemplazo?: boolean;
};

/**
 * pendiente: espera a que la persona elija. elegida: de aquí salió el pedido.
 * no_elegida: eligió otra o se cerró. retirada: el negocio la quitó.
 * reportada: la persona la reportó.
 */
export type EstadoOfertaConsulta = 'pendiente' | 'elegida' | 'no_elegida' | 'retirada' | 'reportada';

export type OfertaConsulta = {
  id: number;
  /** 1 = la primera que llegó. */
  orden: number;
  estado: EstadoOfertaConsulta;
  negocio: {
    id: number;
    nombre: string;
    imagen: string | null;
    barrio: string | null;
    resenas: ResumenResenas;
    abierto: boolean;
    hace_domicilios: boolean;
    acepta_transferencia: boolean;
  };
  lineas: LineaOferta[];
  /** Mercado: cuánto de la lista tiene y qué le falta. */
  cobertura: CoberturaLista | null;
  subtotal: number;
  /** null = no hace domicilios (solo para recoger). */
  costo_domicilio: number | null;
  total: number;
  minutos: number;
  distancia_m: number;
  mensaje: string | null;
  creada_at: string | null;
};

/** abierta: recibe ofertas. elegida: ya hay pedido. vencida: pasó el tiempo. cancelada: la cerró la persona. */
export type EstadoConsulta = 'abierta' | 'elegida' | 'vencida' | 'cancelada';

/** Una consulta, como la ve quien la hizo. */
export type Consulta = {
  id: number;
  tipo: TipoConsulta;
  estado: EstadoConsulta;
  texto: string;
  datos: DatosConsulta;
  barrio: string | null;
  negocios_avisados: number;
  /** Las que dijeron «No lo tengo». */
  negocios_sin: number;
  max_ofertas: number;
  /** En el orden en que llegaron. */
  ofertas: OfertaConsulta[];
  oferta_id: number | null;
  pedido_id: number | null;
  expira_at: string;
  creada_at: string | null;
};

export type NuevaLista = {
  lista: ItemLista[];
  nota: string;
  aceptaReemplazos: boolean;
  direccionId: number;
};

/** Publica una lista de mercado: les llega a las tiendas abiertas cerca. */
export async function crearListaMercado(token: string, d: NuevaLista): Promise<Consulta> {
  const r = await authSend('POST', '/api/solicitudes', token, {
    tipo: 'mercado',
    lista: d.lista.map(i => ({ nombre: i.nombre.trim(), cantidad: i.cantidad })),
    nota: d.nota.trim() || null,
    acepta_reemplazos: d.aceptaReemplazos,
    direccion_id: d.direccionId,
    acepto_datos: true,
  });
  return r.solicitud as Consulta;
}

/** Cuántas tiendas abiertas recibirían la lista en esa dirección y qué venden, para sugerir al escribir. */
export async function getTiendasCerca(token: string, direccionId: number): Promise<{ tiendas: number; productos: string[] }> {
  return (await authGet(`/api/solicitudes/mercado/cerca?direccion_id=${direccionId}`, token)) as { tiendas: number; productos: string[] };
}

export async function getConsultas(token: string): Promise<Consulta[]> {
  return ((await authGet('/api/solicitudes', token)).solicitudes ?? []) as Consulta[];
}

export async function getConsulta(token: string, id: number): Promise<Consulta> {
  return (await authGet(`/api/solicitudes/${id}`, token)).solicitud as Consulta;
}

export type EleccionOferta = {
  metodoPago: 'efectivo' | 'transferencia';
  tipoEntrega: 'domicilio' | 'recoger';
  telefono: string;
  pagaCon?: number | null;
};

/** Elige una oferta: queda un pedido ya aceptado por la tienda. */
export async function elegirOfertaConsulta(token: string, id: number, ofertaId: number, e: EleccionOferta): Promise<{ consulta: Consulta; pedidoId: number; message: string }> {
  const d = await authSend('POST', `/api/solicitudes/${id}/ofertas/${ofertaId}/elegir`, token, {
    metodo_pago: e.metodoPago,
    tipo_entrega: e.tipoEntrega,
    telefono_contacto: e.telefono,
    paga_con: e.pagaCon ?? null,
  });
  return { consulta: d.solicitud as Consulta, pedidoId: d.pedido_id as number, message: d.message as string };
}

export async function reportarOfertaConsulta(token: string, id: number, ofertaId: number, motivo: string): Promise<Consulta> {
  return (await authSend('POST', `/api/solicitudes/${id}/ofertas/${ofertaId}/reportar`, token, { motivo })).solicitud as Consulta;
}

export async function cancelarConsulta(token: string, id: number): Promise<Consulta> {
  return (await authSend('PUT', `/api/solicitudes/${id}/cancelar`, token)).solicitud as Consulta;
}

// --- Lado del negocio ---

/**
 * abierta: puede ofrecer. te_eligieron: salió un pedido de su oferta.
 * eligio_otra: la persona eligió otra. cerrada: venció o la cancelaron.
 */
export type EstadoConsultaNegocio = 'abierta' | 'te_eligieron' | 'eligio_otra' | 'cerrada';

export type ProductoSugerido = {
  id: number;
  nombre: string;
  precio: number;
  imagen: string | null;
  unidad_medida: string | null;
  /** Mercado: cuántos hay que cobrar para cubrir lo que pidió (30 huevos = 1 panal). */
  cantidad?: number;
  /** Mercado: unidades que trae el paquete, si por eso cambió la cantidad. */
  trae?: number | null;
};

/** Una consulta como la ve el negocio: sin el nombre ni el celular de la persona. */
export type ConsultaNegocio = {
  id: number;
  estado: EstadoConsultaNegocio;
  texto: string;
  datos: DatosConsulta;
  barrio: string | null;
  distancia_m: number;
  descartada: boolean;
  /** Cuántas ofertas van (de todos los negocios). */
  ofertas: number;
  /** Ya no caben más ofertas. */
  llena: boolean;
  mi_oferta: {
    id: number;
    estado: EstadoOfertaConsulta;
    lineas: LineaOferta[];
    cobertura: CoberturaLista | null;
    subtotal: number;
    costo_domicilio: number | null;
    minutos: number;
    mensaje: string | null;
  } | null;
  pedido_id: number | null;
  sugeridos: ProductoSugerido[] | null;
  /** Mercado: cada producto de la lista con los de mi catálogo que se le parecen. */
  sugeridos_lista: { item: number; nombre: string; cantidad: number; productos: ProductoSugerido[] }[] | null;
  expira_at: string;
  creada_at: string | null;
};

export type BandejaConsultas = {
  recibe: boolean;
  abierto: boolean;
  por_responder: ConsultaNegocio[];
  respondidas: ConsultaNegocio[];
};

export async function getBandejaConsultas(token: string, negocioId: number): Promise<BandejaConsultas> {
  return (await authGet(`/api/negocios/${negocioId}/solicitudes`, token)) as BandejaConsultas;
}

export async function getConsultaNegocio(token: string, negocioId: number, id: number): Promise<{ consulta: ConsultaNegocio; costoDomicilio: number | null; minutos: number }> {
  const d = await authGet(`/api/negocios/${negocioId}/solicitudes/${id}`, token);
  return { consulta: d.solicitud as ConsultaNegocio, costoDomicilio: d.costo_domicilio ?? null, minutos: d.minutos as number };
}

/** Productos de mi catálogo que se llaman así (para ofrecer lo que no salió sugerido). */
export async function buscarProductosConsulta(token: string, negocioId: number, id: number, texto: string): Promise<ProductoSugerido[]> {
  const d = await authGet(`/api/negocios/${negocioId}/solicitudes/${id}?buscar=${encodeURIComponent(texto)}`, token);
  return (d.encontrados ?? []) as ProductoSugerido[];
}

export async function ofrecerConsulta(
  token: string,
  negocioId: number,
  id: number,
  lineas: { producto_id: number | null; nombre: string; precio: number; cantidad: number; item?: number; reemplazo?: boolean }[],
  mensaje: string,
): Promise<{ consulta: ConsultaNegocio; message: string }> {
  const d = await authSend('PUT', `/api/negocios/${negocioId}/solicitudes/${id}/oferta`, token, {
    lineas: lineas.map(l => ({
      ...(l.producto_id ? { producto_id: l.producto_id } : { nombre: l.nombre }),
      precio: l.precio,
      cantidad: l.cantidad,
      ...(l.item != null ? { item: l.item, reemplazo: !!l.reemplazo } : {}),
    })),
    mensaje: mensaje.trim() || null,
  });
  return { consulta: d.solicitud as ConsultaNegocio, message: d.message as string };
}

export async function retirarOfertaConsulta(token: string, negocioId: number, id: number): Promise<ConsultaNegocio> {
  return (await authSend('DELETE', `/api/negocios/${negocioId}/solicitudes/${id}/oferta`, token)).solicitud as ConsultaNegocio;
}

export async function descartarConsulta(token: string, negocioId: number, id: number): Promise<ConsultaNegocio> {
  return (await authSend('PUT', `/api/negocios/${negocioId}/solicitudes/${id}/descartar`, token)).solicitud as ConsultaNegocio;
}

/** Mis negocios que reciben consultas y cuántas esperan respuesta (para el Inicio). */
export type ConsultasDeMisNegocios = { negocio_id: number; nombre: string; abierto: boolean; tipos: TipoConsulta[]; por_responder: number }[];

export async function getConsultasDeMisNegocios(token: string): Promise<ConsultasDeMisNegocios> {
  return ((await authGet('/api/negocios/mios/consultas', token)).negocios ?? []) as ConsultasDeMisNegocios;
}
