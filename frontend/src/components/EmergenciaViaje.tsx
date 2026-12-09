/**
 * «Emergencia» durante un viaje: llamar al 123, mandarle a un familiar dónde
 * voy y con quién, o escribirle a Vitrina. Con la placa a la vista, para
 * dictarla por teléfono.
 */
import React, { useState } from 'react';
import { ActivityIndicator, Linking, Modal, Share, Text, View } from 'react-native';
import { avisarEmergenciaViaje, Coordenadas, Viaje } from '../api';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { miUbicacion, permisoUbicacion } from '../ubicacion';
import { mensajeCompartir, vehiculo, vehiculoDescripcion } from '../viajes';
import { PressableScale } from './anim';
import Icon from './Icon';

/** Lo que se espera al GPS antes de mandar el mensaje sin él. */
const ESPERA_GPS_MS = 4000;

/** Dónde va: mi GPS o, si no responde o viaja otra persona, el del conductor. */
async function dondeVa(v: Viaje): Promise<Coordenadas | null> {
  const conductor = v.conductor?.ubicacion ?? null;
  if (v.para) return conductor;
  try {
    const permiso = await permisoUbicacion(false);
    if (permiso !== 'precisa') return conductor;
    return await Promise.race([miUbicacion(), new Promise<Coordenadas | null>(r => setTimeout(() => r(conductor), ESPERA_GPS_MS))]);
  } catch {
    return conductor;
  }
}

export default function EmergenciaViaje({ viaje: v, token, visible, onCerrar, onSoporte }: { viaje: Viaje; token: string; visible: boolean; onCerrar: () => void; onSoporte?: () => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const [enviando, setEnviando] = useState(false);

  function llamar() {
    // Primero la llamada: sin internet también tiene que servir.
    Linking.openURL('tel:123').catch(() => toast.error('Marca 123', 'No se pudo abrir el teléfono.'));
    avisarEmergenciaViaje(token, v.id).catch(() => {});
  }

  async function familiar() {
    if (enviando) return;
    setEnviando(true);
    const aqui = await dondeVa(v);
    setEnviando(false);
    Share.share({ message: mensajeCompartir(v, aqui) }).catch(() => {});
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCerrar}>
      <View style={styles.fondo}>
        <View style={styles.caja} accessibilityViewIsModal>
          <Text style={styles.titulo}>¿Necesitas ayuda?</Text>
          {v.soy === 'pasajero' && !!v.conductor && (
            <Text style={styles.datos}>
              {`${vehiculo(v.conductor.vehiculo).texto} ${vehiculoDescripcion(v.conductor)}\n${v.conductor.nombre}`}
            </Text>
          )}
          <PressableScale style={styles.llamar} onPress={llamar} accessibilityRole="button">
            <Icon name="telefono" size={24} color={c.surface} strokeWidth={2.2} />
            <Text style={styles.llamarTxt}>Llamar al 123</Text>
          </PressableScale>
          {!!v.policia && (
            <PressableScale style={styles.otro} onPress={() => Linking.openURL(`tel:${v.policia!.telefono}`).catch(() => {})} accessibilityRole="button">
              <Text style={styles.otroTxt}>Llamar a la {v.policia.nombre}</Text>
            </PressableScale>
          )}
          <PressableScale style={styles.otro} onPress={familiar} disabled={enviando} accessibilityRole="button">
            {enviando ? <ActivityIndicator color={c.text} /> : <Text style={styles.otroTxt}>Avisar a un familiar</Text>}
          </PressableScale>
          {!!onSoporte && (
            <PressableScale style={styles.otro} onPress={onSoporte} accessibilityRole="button">
              <Text style={styles.otroTxt}>Escribir a Vitrina</Text>
            </PressableScale>
          )}
          <Text style={styles.nota}>Al llamar al 123 también le avisamos a Vitrina, pero quien te ayuda en el momento es el 123.</Text>
          <PressableScale style={styles.cerrar} onPress={onCerrar} accessibilityRole="button">
            <Text style={styles.cerrarTxt}>Estoy bien, cerrar</Text>
          </PressableScale>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles(c => ({
  fondo: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.6)' },
  caja: { borderRadius: radius.xl, backgroundColor: c.surface, padding: 20 },
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 25, textAlign: 'center' },
  datos: { color: c.textStrong, fontFamily: font.semibold, fontSize: 17, lineHeight: 24, textAlign: 'center', marginTop: 8 },
  llamar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 66, marginTop: 18, borderRadius: radius.md, backgroundColor: c.danger },
  llamarTxt: { color: c.surface, fontFamily: font.bold, fontSize: 22 },
  otro: { minHeight: 56, marginTop: 12, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, borderWidth: 1, borderColor: c.borderStrong },
  otroTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 18 },
  nota: { color: c.text, fontFamily: font.regular, fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 14 },
  cerrar: { alignSelf: 'center', padding: 14, marginTop: 4 },
  cerrarTxt: { color: c.goldText, fontFamily: font.semibold, fontSize: 17 },
}));
