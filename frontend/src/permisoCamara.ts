/** El permiso de la cámara, para leer códigos QR (EscanerQR) y tomar fotos (CamaraFoto). */
import { PermissionsAndroid, Platform } from 'react-native';

/** `nunca`: ya no se puede volver a preguntar, solo desde los ajustes del celular. */
export type PermisoCamara = 'preguntando' | 'si' | 'no' | 'nunca';

export async function pedirCamara(): Promise<PermisoCamara> {
  if (Platform.OS !== 'android') return 'si';
  const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA, {
    title: 'Usar la cámara',
    message: 'Vitrina usa la cámara solo para leer códigos QR y tomar las fotos que tú envías.',
    buttonPositive: 'Permitir',
    buttonNegative: 'Ahora no',
  });
  if (r === PermissionsAndroid.RESULTS.GRANTED) return 'si';
  return r === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN ? 'nunca' : 'no';
}
