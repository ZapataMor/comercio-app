/**
 * Mis negocios y el NEGOCIO ACTIVO.
 *
 * Modelo unificado: una persona puede ser propietaria de varios negocios y
 * trabajadora de otros. La app gestiona uno a la vez (el "activo"), que se
 * recuerda entre sesiones. Lo usan a la vez:
 *  - el switch Abierto/Cerrado de la topbar (Inicio),
 *  - el panel del negocio en el Inicio (productos, pedidos, equipo),
 *  - "Mi Tienda" (ver/crear/editar) y "Mis negocios" (cambiar de negocio).
 *
 * Así no hay copias distintas que se desincronicen.
 *
 * Al abrir la app o iniciar sesión, el comerciante (propietario de algún
 * negocio) arranca en el primero que creó; quien solo trabaja en negocios
 * ajenos, en el último que gestionó.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  actualizarNegocio,
  cambiarEstadoNegocio,
  crearNegocio,
  getMisNegocios,
  Negocio,
  NegocioInput,
  Usuario,
} from './api';
import { useAuth } from './AuthContext';
import { useAvisosEnVivo } from './usePolling';

const CLAVE_ACTIVO = 'negocio_activo';

/** El primer negocio que creé: el más antiguo (id más bajo) de los que soy propietario. */
function primeroPropio(lista: Negocio[]): Negocio | undefined {
  return lista
    .filter(n => n.rol === 'propietario')
    .reduce<Negocio | undefined>((primero, n) => (!primero || n.id < primero.id ? n : primero), undefined);
}

/** Lo que la sesión guardada recuerda de mis negocios (Usuario.negocios). */
function resumen(lista: Negocio[]): NonNullable<Usuario['negocios']> {
  return lista.map(n => ({ id: n.id, nombre: n.nombre, rol: n.rol ?? 'trabajador' }));
}

/** ¿La sesión ya recuerda estos negocios, con el mismo nombre y mi rol? */
function mismosNegocios(a: Usuario['negocios'], b: Usuario['negocios']): boolean {
  return (
    !!a &&
    !!b &&
    a.length === b.length &&
    a.every(n => b.some(r => r.id === n.id && r.nombre === n.nombre && r.rol === n.rol))
  );
}

type NegocioContextType = {
  /** Todos los negocios donde soy miembro activo (con mi rol). */
  negocios: Negocio[];
  /** El negocio que se está gestionando ahora (null si no tengo ninguno). */
  negocio: Negocio | null;
  /** ¿Soy propietario del negocio activo? (solo él edita datos e invita). */
  esPropietario: boolean;
  /** Mi código público, para que otros negocios me inviten. */
  codigoPublico: string | null;
  cargando: boolean;
  recargar: () => Promise<void>;
  /** Cambia el negocio activo. */
  seleccionar: (id: number) => void;
  /** Crea un negocio nuevo y lo deja como activo. */
  crear: (input: NegocioInput, imagenUri?: string) => Promise<Negocio>;
  /** Actualiza el negocio activo (solo lo que venga). `imagenUri` sube/reemplaza la foto. */
  guardar: (input: Partial<NegocioInput>, imagenUri?: string) => Promise<Negocio>;
  /** Abrir/cerrar rápido (optimista). */
  setAbierto: (abierto: boolean) => Promise<void>;
};

const NegocioContext = createContext<NegocioContextType>({
  negocios: [],
  negocio: null,
  esPropietario: false,
  codigoPublico: null,
  cargando: false,
  recargar: async () => {},
  seleccionar: () => {},
  crear: async () => {
    throw new Error('NegocioProvider no montado');
  },
  guardar: async () => {
    throw new Error('NegocioProvider no montado');
  },
  setAbierto: async () => {},
});

export function NegocioProvider({ children }: { children: React.ReactNode }) {
  const { auth, actualizarUsuario } = useAuth();
  const token = auth?.token ?? null;

  const [negocios, setNegocios] = useState<Negocio[]>([]);
  // Sesión (token) de la que es la lista que llegó del servidor; null mientras
  // no llega. Es una ref y no un estado para que, al pasar directo de una
  // cuenta a otra (AuthContext), quede en null antes de que la lista de la
  // anterior se pueda guardar en la sesión de la nueva.
  const listaDe = useRef<string | null>(null);
  const tokenVigente = useRef(token);
  tokenVigente.current = token;
  const [activoId, setActivoId] = useState<number | null>(null);
  const [codigoPublico, setCodigoPublico] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  const seleccionar = useCallback((id: number) => {
    setActivoId(id);
    AsyncStorage.setItem(CLAVE_ACTIVO, String(id)).catch(() => {});
  }, []);

  const recargar = useCallback(async () => {
    if (!token) {
      listaDe.current = null;
      setNegocios([]);
      setActivoId(null);
      setCodigoPublico(null);
      return;
    }
    setCargando(true);
    try {
      const [{ negocios: lista, codigoPublico: codigo }, guardado] = await Promise.all([
        getMisNegocios(token),
        AsyncStorage.getItem(CLAVE_ACTIVO).catch(() => null),
      ]);
      // Respuesta de una cuenta de la que ya se salió: no es de esta sesión.
      if (tokenVigente.current !== token) return;
      listaDe.current = token;
      setNegocios(lista);
      setCodigoPublico(codigo);
      // Conserva el activo si sigue siendo mío. Al abrir la app o iniciar
      // sesión (aún no hay activo) toma el primero que creé; sin negocios
      // propios, el último que gestioné. Si no (me quitaron), el primero de
      // la lista.
      setActivoId(prev => {
        const preferido = prev ?? primeroPropio(lista)?.id ?? (guardado ? Number(guardado) : null);
        return lista.some(n => n.id === preferido) ? preferido : lista[0]?.id ?? null;
      });
    } catch {
      // Silencioso: si falla, los negocios quedan como estaban.
    } finally {
      if (tokenVigente.current === token) setCargando(false);
    }
  }, [token]);

  // Carga inicial (y al cambiar de sesión). Al pasar directo de una cuenta a
  // otra, los negocios de la anterior no se muestran mientras llegan los nuevos.
  useEffect(() => {
    listaDe.current = null;
    setActivoId(null);
    setNegocios([]);
    setCodigoPublico(null);
    recargar();
  }, [recargar]);

  // En vivo: otro miembro abre o cierra, el horario lo cierra solo, me dan o
  // quitan permisos, me sacan del equipo... Todos los teléfonos lo ven ya.
  useAvisosEnVivo(
    token
      ? a =>
          a.tema === 'negocios' ||
          (a.tema === 'negocio' && (a.negocio_id == null || negocios.some(n => n.id === a.negocio_id)))
      : null,
    recargar,
  );

  // La sesión guardada recuerda mis negocios: con ellos se decide en qué
  // pantalla arranco la próxima vez que abra la app (rutaInicio), sin
  // esperar a que la lista llegue del servidor.
  useEffect(() => {
    if (!auth || listaDe.current !== auth.token) {
      return;
    }
    const actuales = resumen(negocios);
    if (!mismosNegocios(actuales, auth.user.negocios)) {
      actualizarUsuario({ ...auth.user, negocios: actuales });
    }
  }, [auth, negocios, actualizarUsuario]);

  const negocio = useMemo(
    () => negocios.find(n => n.id === activoId) ?? null,
    [negocios, activoId],
  );

  /** Reemplaza un negocio de la lista conservando mi rol en él. */
  const reemplazar = useCallback((actualizado: Negocio) => {
    setNegocios(lista =>
      lista.map(n => (n.id === actualizado.id ? { ...n, ...actualizado, rol: actualizado.rol ?? n.rol } : n)),
    );
  }, []);

  const crear = useCallback(
    async (input: NegocioInput, imagenUri?: string) => {
      if (!token) {
        throw new Error('Sesión no válida.');
      }
      const nuevo = await crearNegocio(token, input, imagenUri);
      setNegocios(lista => [...lista, nuevo].sort((a, b) => a.nombre.localeCompare(b.nombre)));
      seleccionar(nuevo.id);
      return nuevo;
    },
    [token, seleccionar],
  );

  const guardar = useCallback(
    async (input: Partial<NegocioInput>, imagenUri?: string) => {
      if (!token || !negocio) {
        throw new Error('No hay un negocio seleccionado.');
      }
      const guardado = await actualizarNegocio(token, negocio.id, input, imagenUri);
      reemplazar(guardado);
      return guardado;
    },
    [negocio, token, reemplazar],
  );

  const setAbierto = useCallback(
    async (abierto: boolean) => {
      if (!token || !negocio) {
        return;
      }
      // Conserva el estado hasta que el servidor valide los pedidos pendientes.
      reemplazar(await cambiarEstadoNegocio(token, negocio.id, abierto));
    },
    [negocio, token, reemplazar],
  );

  const valor = useMemo(
    () => ({
      negocios,
      negocio,
      esPropietario: negocio?.rol === 'propietario',
      codigoPublico,
      cargando,
      recargar,
      seleccionar,
      crear,
      guardar,
      setAbierto,
    }),
    [negocios, negocio, codigoPublico, cargando, recargar, seleccionar, crear, guardar, setAbierto],
  );

  return <NegocioContext.Provider value={valor}>{children}</NegocioContext.Provider>;
}

export const useNegocio = () => useContext(NegocioContext);
