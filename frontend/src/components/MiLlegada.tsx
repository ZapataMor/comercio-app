/**
 * «Mi llegada» en el Inicio del trabajador (módulo Personal de Vitrina
 * Gestión): una sola tarjeta que muestra lo que toca ahora y nada más.
 *
 * - Antes de llegar: su hora de entrada, su sede y un botón grande.
 * - Ya llegó: la hora (a tiempo o cuántos minutos tarde, sin regaños) y un
 *   botón discreto para marcar la salida.
 * - Terminó: un resumen corto del día.
 * - Descansa: cuándo vuelve, y un enlace por si igual vino a trabajar.
 *
 * Solo se muestra si el negocio lleva las llegadas (negocio.marca_llegada).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { getMiLlegada, marcarLlegada, marcarSalida, MiLlegada as Hoy } from '../api';
import { messageFromError } from '../formErrors';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { usePolling } from '../usePolling';
import { PressableScale } from './anim';
import Icon from './Icon';

type Props = { token: string; negocioId: number };

/** «Llegaste 7:24 a. m.» + cómo le fue con la hora. */
export function textoPuntualidad(hoy: Hoy): string | null {
  if (hoy.minutos_tarde === null) return null;
  return hoy.minutos_tarde > 0 ? `${hoy.minutos_tarde} min tarde` : 'A tiempo';
}

export default function MiLlegada({ token, negocioId }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const [hoy, setHoy] = useState<Hoy | null>(null);
  const [marcando, setMarcando] = useState(false);
  const negocioActual = useRef(negocioId);
  negocioActual.current = negocioId;

  const cargar = useCallback(() => {
    getMiLlegada(token, negocioId)
      .then(d => { if (negocioActual.current === negocioId) setHoy(d); })
      .catch(() => {});
  }, [token, negocioId]);

  // Al cambiar de negocio no se ve la del anterior. Cada minuto, por si cambia el día.
  useEffect(() => { setHoy(null); cargar(); }, [cargar]);
  usePolling(cargar, 60000);

  async function marcar(que: 'llegada' | 'salida') {
    setMarcando(true);
    try {
      const d = await (que === 'llegada' ? marcarLlegada : marcarSalida)(token, negocioId);
      setHoy(d.hoy);
      toast.exito(que === 'llegada' ? 'Llegada marcada' : 'Salida marcada', d.message);
    } catch (e) {
      toast.error('No se pudo marcar', messageFromError(e));
      cargar();
    } finally {
      setMarcando(false);
    }
  }

  if (!hoy) return null;
  const puntualidad = textoPuntualidad(hoy);

  return (
    <View style={styles.tarjeta} accessibilityRole="summary">
      {hoy.estado === 'por_marcar' && (
        <>
          <Text style={styles.titulo}>{hoy.entrada_esperada ? `Hoy entras a las ${hoy.entrada_esperada}` : 'Marca tu llegada'}</Text>
          {!!hoy.sede && <Text style={styles.detalle}>📍 {hoy.sede}</Text>}
          <PressableScale
            style={[styles.botonGrande, marcando && styles.botonOcupado]}
            disabled={marcando}
            accessibilityRole="button"
            accessibilityLabel="Marcar llegada"
            accessibilityState={{ busy: marcando }}
            onPress={() => marcar('llegada')}>
            {marcando ? <ActivityIndicator color={c.onBrand} /> : <Icon name="reloj" size={22} color={c.onBrand} />}
            <Text style={styles.botonGrandeTxt}>Marcar llegada</Text>
          </PressableScale>
        </>
      )}

      {(hoy.estado === 'trabajando' || hoy.estado === 'termino') && (
        <>
          <View style={styles.fila}>
            <View style={styles.circuloOk}><Icon name="check" size={22} color={c.success} /></View>
            <View style={styles.cuerpo}>
              <Text style={styles.titulo}>{hoy.estado === 'termino' ? 'Terminaste por hoy' : `Llegaste ${hoy.llegada}`}</Text>
              {hoy.estado === 'termino' ? (
                <Text style={styles.detalle}>Llegaste {hoy.llegada} · Saliste {hoy.salida}</Text>
              ) : (
                !!puntualidad && <Text style={[styles.detalle, hoy.minutos_tarde === 0 && styles.aTiempo]}>{puntualidad}</Text>
              )}
            </View>
          </View>
          {hoy.estado === 'trabajando' && (
            <PressableScale
              style={styles.botonSuave}
              disabled={marcando}
              accessibilityRole="button"
              accessibilityLabel="Marcar salida"
              accessibilityState={{ busy: marcando }}
              onPress={() => marcar('salida')}>
              {marcando ? <ActivityIndicator color={c.textStrong} /> : (
                <Text style={styles.botonSuaveTxt}>Marcar salida{hoy.salida_esperada ? ` · ${hoy.salida_esperada}` : ''}</Text>
              )}
            </PressableScale>
          )}
        </>
      )}

      {hoy.estado === 'descansa' && (
        <View style={styles.fila}>
          <View style={styles.circuloNeutro}><Icon name="cama" size={22} color={c.muted} /></View>
          <View style={styles.cuerpo}>
            <Text style={styles.titulo}>Hoy descansas</Text>
            {/* Sin punto final: la hora ya termina en «a. m.». */}
            {!!hoy.vuelve && <Text style={styles.detalle}>Vuelves {hoy.vuelve}</Text>}
            <PressableScale
              hitSlop={8}
              disabled={marcando}
              accessibilityRole="button"
              accessibilityLabel="Vine a trabajar hoy: marcar llegada"
              onPress={() => marcar('llegada')}>
              <Text style={styles.enlace}>{marcando ? 'Marcando…' : 'Vine a trabajar hoy ›'}</Text>
            </PressableScale>
          </View>
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  tarjeta: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 18, marginBottom: 14, gap: 12, ...shadow.low },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  cuerpo: { flex: 1, gap: 2 },
  titulo: { fontFamily: font.displaySemi, fontSize: 19, color: c.textStrong },
  detalle: { fontFamily: font.regular, fontSize: 14, color: c.muted },
  aTiempo: { color: c.success, fontFamily: font.semibold },
  circuloOk: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.successSoft, alignItems: 'center', justifyContent: 'center' },
  circuloNeutro: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' },
  botonGrande: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: c.brand, borderRadius: radius.md, paddingVertical: 18, marginTop: 2,
  },
  botonOcupado: { opacity: 0.8 },
  botonGrandeTxt: { fontFamily: font.bold, fontSize: 17, color: c.onBrand },
  botonSuave: { borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md, paddingVertical: 12, alignItems: 'center' },
  botonSuaveTxt: { fontFamily: font.semibold, fontSize: 15, color: c.textStrong },
  enlace: { fontFamily: font.semibold, fontSize: 14, color: c.goldText, marginTop: 6 },
}));
