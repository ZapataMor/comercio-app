/**
 * Viajes que la gente pide para más tarde («recógeme mañana a las 5»), en la
 * pantalla del conductor: los que ya tomó y los que siguen libres para su
 * vehículo. Se ven sin estar en línea; tomar uno es comprometerse a ir por el
 * precio del pasajero (si no puede, lo suelta desde el viaje).
 */
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { AgendadosConductor as Agendados, getAgendadosConductor, tomarAgendado, Viaje } from '../api';
import { useAuth } from '../AuthContext';
import { messageFromError } from '../formErrors';
import { navigationRef } from '../RootNavigation';
import { cuandoTexto } from '../salidas';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { useLecturaEnFoco } from '../useLectura';
import { usePolling } from '../usePolling';
import { distanciaTexto, duracionTexto, paradaTexto, pesos, primerNombre } from '../viajes';
import { PressableScale } from './anim';
import Icon from './Icon';

export default function AgendadosConductor() {
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const { auth } = useAuth();
  const token = auth!.token;
  const [viajes, setViajes] = useState<Agendados>({ libres: [], mios: [] });
  const [tomando, setTomando] = useState<number | null>(null);

  const cargar = useCallback(() => {
    getAgendadosConductor(token)
      .then(setViajes)
      .catch(() => {});
  }, [token]);
  useLecturaEnFoco(cargar);
  usePolling(cargar, 60000, ['viajes']);

  async function tomar(v: Viaje) {
    if (tomando) return;
    setTomando(v.id);
    try {
      await tomarAgendado(token, v.id);
      toast.exito('¡El viaje es tuyo!', `${cuandoTexto(v.programado_para!)}. Te lo recordamos una hora antes.`);
    } catch (e) {
      toast.error('No se pudo tomar', messageFromError(e));
    } finally {
      setTomando(null);
      cargar();
    }
  }

  return (
    <>
      {viajes.mios.length > 0 && (
        <>
          <Text style={styles.titulo}>Te comprometiste a llevar</Text>
          {viajes.mios.map(v => (
            <PressableScale
              key={v.id}
              style={styles.mio}
              scaleTo={0.98}
              onPress={() => navigationRef.navigate('Viaje', { id: v.id })}
              accessibilityRole="button"
              accessibilityLabel={`${cuandoTexto(v.programado_para!)}, a ${v.destino.texto}. Ver el viaje`}>
              <Icon name="reloj" size={20} color={c.goldText} />
              <View style={styles.lleno}>
                <Text style={styles.cuando}>{cuandoTexto(v.programado_para!)}</Text>
                <Text style={styles.detalle} numberOfLines={1}>{`${v.pasajero ? `${primerNombre(v.pasajero.nombre)} · ` : ''}a ${v.destino.texto}`}</Text>
              </View>
              <Text style={styles.precio}>{pesos(v.precio_final ?? v.precio_ofrecido)}</Text>
              <Icon name="chevron" size={16} color={c.chevron} />
            </PressableScale>
          ))}
        </>
      )}

      {viajes.libres.length > 0 && (
        <>
          <Text style={styles.titulo}>Para más tarde</Text>
          <Text style={styles.detalle}>Ya pidieron estos viajes. El primero que lo tome se lo queda.</Text>
          {viajes.libres.map(v => (
            <View key={v.id} style={styles.libre}>
              <View style={styles.fila}>
                <Text style={[styles.cuando, styles.lleno]}>{cuandoTexto(v.programado_para!)}</Text>
                <Text style={styles.precio}>{pesos(v.precio_ofrecido)}</Text>
              </View>
              <View style={[styles.fila, styles.dato]}>
                <Icon name="usuario" size={16} color={c.goldText} />
                <Text style={[styles.datoTxt, styles.lleno]} numberOfLines={2}>{v.origen.texto || 'Punto de recogida en el mapa'}</Text>
              </View>
              {!!v.parada && (
                <View style={[styles.fila, styles.dato]}>
                  <Icon name="ubicacion" size={16} color={c.goldText} />
                  <Text style={[styles.datoTxt, styles.lleno]} numberOfLines={2}>{paradaTexto(v.parada)}</Text>
                </View>
              )}
              <View style={[styles.fila, styles.dato]}>
                <Icon name="bandera" size={16} color={c.goldText} />
                <Text style={[styles.datoTxt, styles.lleno]} numberOfLines={2}>{v.destino.texto}</Text>
              </View>
              <Text style={styles.detalle}>{`${distanciaTexto(v.distancia_m)} · ${duracionTexto(v.duracion_s)} de viaje`}</Text>
              {!!v.notas && <Text style={styles.detalle}>{v.notas}</Text>}
              <PressableScale style={styles.tomar} onPress={() => tomar(v)} disabled={!!tomando} accessibilityRole="button">
                {tomando === v.id ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.tomarTxt}>Tomarlo por {pesos(v.precio_ofrecido)}</Text>}
              </PressableScale>
            </View>
          ))}
        </>
      )}
    </>
  );
}

const useStyles = makeStyles(c => ({
  lleno: { flex: 1 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 18, marginTop: 22 },
  mio: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, padding: 14, borderRadius: radius.md, backgroundColor: c.accentSoft },
  libre: { marginTop: 12, padding: 16, borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
  cuando: { color: c.textStrong, fontFamily: font.bold, fontSize: 16 },
  precio: { color: c.goldText, fontFamily: font.bold, fontSize: 17 },
  dato: { marginTop: 8 },
  datoTxt: { color: c.text, fontFamily: font.semibold, fontSize: 15 },
  detalle: { color: c.muted, fontFamily: font.regular, fontSize: 14, lineHeight: 20, marginTop: 4 },
  tomar: { marginTop: 12, minHeight: 50, borderRadius: radius.md, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center' },
  tomarTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
}));
