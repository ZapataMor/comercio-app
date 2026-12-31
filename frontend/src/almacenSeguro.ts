/**
 * AsyncStorage para lo que abre la cuenta (la sesión y el token de confianza):
 * en Android se guarda cifrado con una llave del teléfono que no se puede
 * copiar (CofrePackage.kt). Lo guardado sin cifrar por versiones anteriores se
 * lee igual y queda cifrado al abrir la app: nadie tiene que volver a entrar.
 *
 * Donde no hay módulo (iOS, por ahora) o si el teléfono no logra cifrar, se
 * guarda como siempre en el espacio privado de la app: peor sería no dejar
 * entrar. Si lo cifrado ya no abre, es como no tener sesión.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules } from 'react-native';

type ModuloCofre = {
  cifrar: (clave: string, texto: string) => Promise<string>;
  descifrar: (clave: string, cifrado: string) => Promise<string>;
  limpiarRestos: () => Promise<null>;
};
const cofre = () => NativeModules.Cofre as ModuloCofre | undefined;

const MARCA = 'cofre1:';
/** Ya se quitaron del archivo los restos sin cifrar de versiones anteriores. */
const CLAVE_LIMPIO = 'cofreLimpio';

// Todo va en fila: si no, una sesión que se está cifrando podría guardarse
// después de haberla borrado al cerrar sesión.
let cola: Promise<unknown> = Promise.resolve();
function enFila<T>(tarea: () => Promise<T>): Promise<T> {
  const resultado = cola.then(tarea, tarea);
  cola = resultado.catch(() => {});
  return resultado;
}

async function escribir(clave: string, texto: string): Promise<void> {
  const cifrado = await cofre()?.cifrar(clave, texto).catch(() => null);
  await AsyncStorage.setItem(clave, cifrado ? MARCA + cifrado : texto);
}

export const guardarSeguro = (clave: string, texto: string) => enFila(() => escribir(clave, texto));

export const borrarSeguro = (clave: string) => enFila(() => AsyncStorage.removeItem(clave));

/** Una vez por teléfono; si no se pudo, se intenta al volver a abrir la app. */
let revisado = false;
async function limpiarUnaVez(): Promise<void> {
  if (!cofre() || (await AsyncStorage.getItem(CLAVE_LIMPIO))) return;
  await cofre()!.limpiarRestos();
  await AsyncStorage.setItem(CLAVE_LIMPIO, '1');
}

export const leerSeguro = (clave: string): Promise<string | null> =>
  enFila(async () => {
    if (!revisado) {
      revisado = true;
      // Queda de última en la fila: después de cifrar todo lo que se lee al arrancar.
      enFila(limpiarUnaVez).catch(() => {});
    }
    const guardado = await AsyncStorage.getItem(clave);
    if (!guardado) return null;
    if (guardado.startsWith(MARCA)) {
      return (await cofre()?.descifrar(clave, guardado.slice(MARCA.length)).catch(() => null)) ?? null;
    }
    if (cofre()) await escribir(clave, guardado).catch(() => {});
    return guardado;
  });
