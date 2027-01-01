/**
 * La sesión se guarda cifrada, lo de versiones anteriores se cifra solo al
 * leerlo, y cerrar sesión gana aunque se esté cifrando.
 * @format
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules } from 'react-native';
import { borrarSeguro, guardarSeguro, leerSeguro } from '../src/almacenSeguro';

const cofre = {
  cifrar: jest.fn(async (clave: string, texto: string) => `${clave}|${[...texto].reverse().join('')}`),
  descifrar: jest.fn(async (clave: string, cifrado: string) => {
    if (!cifrado.startsWith(`${clave}|`)) throw new Error('otra clave');
    return [...cifrado.slice(clave.length + 1)].reverse().join('');
  }),
  limpiarRestos: jest.fn(async () => null),
};
const crudo = () => AsyncStorage.getItem('sesion');

beforeEach(async () => {
  NativeModules.Cofre = cofre;
  await AsyncStorage.removeItem('sesion');
});
afterEach(() => {
  delete NativeModules.Cofre;
});

test('al actualizar, los restos se limpian una vez y después de cifrar todo', async () => {
  await AsyncStorage.setItem('sesion', 'a');
  await AsyncStorage.setItem('cuentas', 'b');
  cofre.limpiarRestos.mockImplementationOnce(async () => {
    expect(await crudo()).toMatch(/^cofre1:/);
    expect(await AsyncStorage.getItem('cuentas')).toMatch(/^cofre1:/);
    return null;
  });
  await Promise.all([leerSeguro('sesion'), leerSeguro('cuentas')]);
  await borrarSeguro('cuentas');
  await leerSeguro('sesion');
  expect(cofre.limpiarRestos).toHaveBeenCalledTimes(1);
  expect(await AsyncStorage.getItem('cofreLimpio')).toBe('1');
});

test('se guarda cifrada y se lee igual', async () => {
  await guardarSeguro('sesion', '{"token":"abc"}');
  expect(await crudo()).toMatch(/^cofre1:/);
  expect(await crudo()).not.toContain('token');
  expect(await leerSeguro('sesion')).toBe('{"token":"abc"}');
});

test('la de una versión anterior se lee y queda cifrada', async () => {
  await AsyncStorage.setItem('sesion', '{"token":"viejo"}');
  expect(await leerSeguro('sesion')).toBe('{"token":"viejo"}');
  expect(await crudo()).toMatch(/^cofre1:/);
  expect(await leerSeguro('sesion')).toBe('{"token":"viejo"}');
});

test('borrar mientras se cifra no deja la sesión guardada', async () => {
  let terminar!: (v: string) => void;
  cofre.cifrar.mockImplementationOnce(() => new Promise(r => { terminar = r; }));
  const guardando = guardarSeguro('sesion', 'x');
  const borrando = borrarSeguro('sesion');
  await Promise.resolve();
  await new Promise<void>(r => setImmediate(() => r()));
  terminar('tarde');
  await Promise.all([guardando, borrando]);
  expect(await crudo()).toBeNull();
});

test('si no puede cifrar o no hay módulo, la guarda como siempre; si no abre, no hay sesión', async () => {
  cofre.cifrar.mockRejectedValueOnce(new Error('sin llave'));
  await guardarSeguro('sesion', 'x');
  expect(await crudo()).toBe('x');
  delete NativeModules.Cofre;
  await guardarSeguro('sesion', 'y');
  expect(await leerSeguro('sesion')).toBe('y');
  NativeModules.Cofre = cofre;
  await AsyncStorage.setItem('sesion', 'cofre1:dañado');
  expect(await leerSeguro('sesion')).toBeNull();
});
