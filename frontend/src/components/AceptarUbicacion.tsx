/**
 * Antes de pedir el permiso de Android, el domiciliario o conductor ve qué
 * ubicación se comparte, con quién y cuándo (también con la app cerrada) y lo
 * acepta. Google Play exige este aviso propio con un «sí» expreso. Sale la
 * primera vez que le toca compartir (al ponerse en turno o en línea) y queda
 * guardado por cuenta en el teléfono (ver ubicacion.ts).
 */
import React, { useState } from 'react';
import { ActivityIndicator, Linking, Modal, ScrollView, Text, View } from 'react-native';
import { Usuario } from '../api';
import { WEB_URL } from '../config';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { aceptarUbicacion, posponerUbicacion, usePreguntaUbicacion } from '../ubicacion';
import { PressableScale } from './anim';
import Icon from './Icon';

export default function AceptarUbicacion({ user }: { user: Usuario }) {
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const visible = usePreguntaUbicacion();
  const [guardando, setGuardando] = useState(false);

  const domiciliario = user.roles.includes('domiciliario');
  const conductor = !!user.conductor;

  async function aceptar() {
    if (guardando) return;
    setGuardando(true);
    try {
      await aceptarUbicacion(user.id);
    } catch {
      toast.error('No se pudo guardar', 'Inténtalo de nuevo.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={posponerUbicacion}>
      <View style={styles.fondo}>
        <View style={styles.tarjeta} accessibilityViewIsModal>
          <ScrollView contentContainerStyle={styles.contenido}>
            <View style={styles.icono}>
              <Icon name="ubicacion" size={28} color={c.goldText} />
            </View>
            <Text style={styles.titulo}>Tu ubicación mientras trabajas</Text>
            <Text style={styles.texto}>
              Vitrina recoge y comparte tu <Text style={styles.fuerte}>ubicación precisa</Text>,{' '}
              <Text style={styles.fuerte}>incluso con la app cerrada o sin usarla</Text>, para:
            </Text>
            {domiciliario && (
              <Text style={styles.punto}>
                • Que el cliente y el negocio vean por dónde va el pedido: mientras estás en turno, llevas una entrega o
                le debes dinero a un negocio.
              </Text>
            )}
            {(conductor || !domiciliario) && (
              <Text style={styles.punto}>
                • Mostrarte viajes cercanos y que el pasajero, y la familia a la que le mande el enlace, vean por dónde
                vas: mientras estás en línea o llevas a un pasajero.
              </Text>
            )}
            <Text style={styles.texto}>
              Verás una notificación fija todo el tiempo que se comparta. Después de aceptar, Android te pedirá el
              permiso.
            </Text>
            <PressableScale
              onPress={() => Linking.openURL(`${WEB_URL}/privacidad`).catch(() => {})}
              accessibilityRole="link"
              hitSlop={8}>
              <Text style={styles.enlace}>Política de privacidad</Text>
            </PressableScale>

            <PressableScale style={styles.aceptar} onPress={aceptar} disabled={guardando} accessibilityRole="button" accessibilityLabel="Aceptar y compartir">
              {guardando ? <ActivityIndicator color={c.onAccent} /> : <Text style={styles.aceptarTxt}>Aceptar y compartir</Text>}
            </PressableScale>
            <PressableScale style={styles.ahoraNo} onPress={posponerUbicacion} disabled={guardando} accessibilityRole="button" accessibilityLabel="Ahora no">
              <Text style={styles.ahoraNoTxt}>Ahora no</Text>
            </PressableScale>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  fondo: { flex: 1, backgroundColor: c.scrim, justifyContent: 'center', padding: 24 },
  tarjeta: { backgroundColor: c.surface, borderRadius: radius.xl, maxHeight: '90%', overflow: 'hidden' },
  contenido: { padding: 24 },
  icono: {
    alignSelf: 'center',
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.accentSoft,
    marginBottom: 14,
  },
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 22, lineHeight: 28, textAlign: 'center' },
  texto: { color: c.text, fontFamily: font.regular, fontSize: 15, lineHeight: 22, marginTop: 12 },
  fuerte: { fontFamily: font.bold, color: c.textStrong },
  punto: { color: c.text, fontFamily: font.regular, fontSize: 15, lineHeight: 22, marginTop: 8, paddingLeft: 6 },
  enlace: { color: c.goldText, fontFamily: font.semibold, fontSize: 14, marginTop: 12 },
  aceptar: {
    backgroundColor: c.accent,
    borderRadius: radius.md,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 20,
    ...shadow.gold,
  },
  aceptarTxt: { color: c.onAccent, fontFamily: font.bold, fontSize: 16 },
  ahoraNo: { paddingVertical: 13, alignItems: 'center', marginTop: 6 },
  ahoraNoTxt: { color: c.text, fontFamily: font.semibold, fontSize: 15 },
}));
