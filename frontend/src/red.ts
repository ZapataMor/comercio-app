import NetInfo from '@react-native-community/netinfo';

export const TIEMPO_PETICION_MS = 20000;
/** Subir fotos (varios MB con datos móviles) tarda mucho más que una petición normal. */
export const TIEMPO_SUBIDA_MS = 120000;
type EstadoRed = { sinInternet: boolean; aviso: string };
let estado: EstadoRed = { sinInternet: false, aviso: '' };
const listeners = new Set<(value: EstadoRed) => void>();
function publicar(value: EstadoRed) {
  estado = value;
  listeners.forEach(listener => listener(value));
}
export function observarRed(listener: (value: EstadoRed) => void) {
  listeners.add(listener);
  listener(estado);
  return () => { listeners.delete(listener); };
}
/**
 * Cuánto debe durar un «sin internet» para creerlo. Al abrir la app (o al pasar
 * de Wi-Fi a datos) Android lo informa por un instante antes de confirmar la
 * red, y eso cancelaba la primera carga: «No pudimos cargar la vitrina».
 */
export const ESPERA_SIN_INTERNET_MS = 3000;
export function iniciarMonitorRed() {
  let espera: ReturnType<typeof setTimeout> | null = null;
  const cancelar = () => {
    if (espera) clearTimeout(espera);
    espera = null;
  };
  const dejar = NetInfo.addEventListener(info => {
    if (info.isConnected === false || info.isInternetReachable === false) {
      if (espera || estado.sinInternet) return;
      espera = setTimeout(() => {
        espera = null;
        publicar({ sinInternet: true, aviso: 'Sin internet. Revisa tus datos móviles o el Wi-Fi.' });
      }, ESPERA_SIN_INTERNET_MS);
      return;
    }
    cancelar();
    publicar({ sinInternet: false, aviso: '' });
  });
  return () => {
    cancelar();
    dejar();
  };
}
const reintentos = new Set<() => void>();
export function alReintentarRed(listener: () => void) {
  reintentos.add(listener);
  return () => { reintentos.delete(listener); };
}
export async function reintentarRed() {
  try {
    const info = await NetInfo.refresh();
    const sinInternet = info.isConnected === false || info.isInternetReachable === false;
    publicar({ sinInternet, aviso: sinInternet ? 'Sin internet. Revisa tus datos móviles o el Wi-Fi.' : '' });
    if (!sinInternet) reintentos.forEach(listener => listener());
  } catch {
    publicar({ ...estado, aviso: 'No pudimos comprobar la conexión. Inténtalo de nuevo.' });
  }
}
export class ErrorRed extends Error {}

// El plazo cubre también la descarga del cuerpo. La carrera garantiza el fin
// incluso si una implementación nativa no respeta AbortController.
export async function solicitar(url: string, options: RequestInit = {}, plazoMs = TIEMPO_PETICION_MS): Promise<Response> {
  if (estado.sinInternet) {
    throw new ErrorRed('Sin internet. Revisa tu conexión antes de intentarlo de nuevo.');
  }
  // Al enviar algo (un pedido, una cita) pudo quedar hecho aunque no llegara la
  // respuesta: se pide mirar antes de repetirlo. Al consultar no hace falta.
  const enviaba = !['GET', 'HEAD'].includes((options.method ?? 'GET').toUpperCase());
  const queHacer = enviaba ? 'Antes de repetirlo, mira si ya quedó hecho.' : 'Inténtalo de nuevo en un momento.';
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let dejarDeObservar: (() => void) | undefined;
  const fallo = (mensaje: string) => {
    publicar({ ...estado, aviso: mensaje });
    return new ErrorRed(mensaje);
  };
  try {
    return await Promise.race([
      (async () => {
        const response = await fetch(url, { ...options, signal: controller.signal });
        const cuerpo = await response.json().catch(error => {
          if (error instanceof SyntaxError && !response.ok) return {};
          throw error;
        });
        const data = cuerpo && typeof cuerpo === 'object' ? cuerpo : {};
        if (response.status === 429 && !data?.message) {
          data.message = 'Has realizado demasiadas solicitudes. Espera un minuto e inténtalo de nuevo.';
        }
        if ([502, 503, 504].includes(response.status)) {
          data.message = `Tuvimos un problema de nuestro lado. ${queHacer}`;
          publicar({ ...estado, aviso: data.message });
        }
        // Mantiene la interfaz usada por los consumidores sin volver a leer el cuerpo.
        return { ok: response.ok, status: response.status, headers: response.headers,
          json: async () => data } as Response;
      })(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(fallo(`Esto está tardando más de lo normal. ${queHacer}`));
          controller.abort();
        }, plazoMs);
        dejarDeObservar = observarRed(value => {
          if (value.sinInternet) {
            reject(new ErrorRed(enviaba
              ? 'Te quedaste sin internet. Cuando vuelva, mira si ya quedó hecho antes de repetirlo.'
              : 'Te quedaste sin internet. Revisa tus datos móviles o el Wi-Fi.'));
            controller.abort();
          }
        });
      }),
    ]);
  } catch (error) {
    if (error instanceof ErrorRed) throw error;
    throw fallo(enviaba
      ? 'No pudimos conectarnos. Revisa tu internet y, antes de repetirlo, mira si ya quedó hecho.'
      : 'No pudimos conectarnos. Revisa tu internet e inténtalo de nuevo.');
  } finally {
    if (timer) clearTimeout(timer);
    dejarDeObservar?.();
  }
}
