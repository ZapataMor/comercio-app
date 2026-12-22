/**
 * La línea de tiempo de un pedido. Cuando avanza, el paso que termina recibe su
 * chulo, la línea se llena hacia el siguiente y ese se enciende. Al abrir la
 * pantalla se dibuja de arriba abajo hasta donde va.
 *
 * Los transform van siempre puestos: quitar uno animado a una vista viva cierra
 * la app en Android (RN 0.86).
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { font, makeStyles, useTheme } from '../theme';
import { useReducirMovimiento } from './escaparate/movimiento';
import Icon from './Icon';

const BOLITA = 28;
/** Lo que tarda la línea en llegar de un paso al siguiente (ms). */
const LLENADO = 420;
/** Al abrir la pantalla se dibuja más rápido: ya se sabe en qué va. */
const LLENADO_AL_ABRIR = 110;

type Props = {
  pasos: string[];
  /** El paso en el que va. */
  indice: number;
  /** Ya se entregó: el último también queda con su chulo. */
  terminado: boolean;
};

export default function PasosPedido({ pasos, indice, terminado }: Props) {
  // Desde dónde avanza (-1: apenas se abre). Los pasos lo leen antes de que cambie:
  // los efectos de los hijos corren primero.
  const desde = useRef(-1);
  useEffect(() => {
    desde.current = indice;
  }, [indice]);

  return (
    <View>
      {pasos.map((texto, i) => (
        <Paso
          key={`${i}-${texto}`}
          texto={texto}
          i={i}
          desde={desde}
          hecho={i < indice || (terminado && i === indice)}
          actual={!terminado && i === indice}
          ultimo={i === pasos.length - 1}
        />
      ))}
    </View>
  );
}

type PasoProps = {
  texto: string;
  i: number;
  desde: React.RefObject<number>;
  hecho: boolean;
  actual: boolean;
  ultimo: boolean;
};

function Paso({ texto, i, desde, hecho, actual, ultimo }: PasoProps) {
  const { c } = useTheme();
  const styles = useStyles();
  const reducido = useReducirMovimiento();
  const luz = useRef(new Animated.Value(0)).current;
  const chulo = useRef(new Animated.Value(0)).current;
  const linea = useRef(new Animated.Value(0)).current;
  const pulso = useRef(new Animated.Value(1)).current;
  const encendido = hecho || actual;

  useEffect(() => {
    if (reducido) {
      luz.setValue(encendido ? 1 : 0);
      return;
    }
    const abriendo = desde.current < 0;
    const espera = encendido
      ? abriendo ? i * LLENADO_AL_ABRIR : Math.max(0, i - desde.current) * LLENADO - 60
      : 0;
    const anim = Animated.spring(luz, { toValue: encendido ? 1 : 0, delay: Math.max(0, espera), friction: 6, tension: 120, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [encendido, reducido, i, desde, luz]);

  useEffect(() => {
    if (reducido) {
      chulo.setValue(hecho ? 1 : 0);
      linea.setValue(hecho ? 1 : 0);
      return;
    }
    const abriendo = desde.current < 0;
    const tramo = abriendo ? LLENADO_AL_ABRIR : LLENADO;
    const espera = hecho ? Math.max(0, i - Math.max(0, desde.current)) * tramo : 0;
    const anim = Animated.parallel([
      Animated.spring(chulo, { toValue: hecho ? 1 : 0, delay: espera, friction: 5, tension: 140, useNativeDriver: true }),
      Animated.timing(linea, { toValue: hecho ? 1 : 0, delay: espera, duration: tramo, easing: abriendo ? Easing.linear : Easing.inOut(Easing.cubic), useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [hecho, reducido, i, desde, chulo, linea]);

  // El paso actual late.
  useEffect(() => {
    if (!actual || reducido) return;
    const latido = Animated.loop(
      Animated.sequence([
        Animated.timing(pulso, { toValue: 1.16, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true, isInteraction: false }),
        Animated.timing(pulso, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true, isInteraction: false }),
      ]),
    );
    latido.start();
    return () => {
      latido.stop();
      Animated.timing(pulso, { toValue: 1, duration: 150, useNativeDriver: true }).start();
    };
  }, [actual, reducido, pulso]);

  return (
    <View style={styles.paso}>
      {!ultimo && (
        <View style={styles.via}>
          <Animated.View style={[styles.viaLlena, { transform: [{ scaleY: linea }] }]} />
        </View>
      )}
      <Animated.View style={[styles.bolita, { transform: [{ scale: pulso }] }]}>
        <View style={styles.punto} />
        <Animated.View style={[styles.luz, actual && styles.luzActual, {
          opacity: luz.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
          transform: [{ scale: luz }],
        }]}>
          <Animated.View style={[styles.puntoActual, { opacity: chulo.interpolate({ inputRange: [0, 0.4], outputRange: [1, 0], extrapolate: 'clamp' }) }]} />
          <Animated.View style={{
            opacity: chulo.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' }),
            transform: [
              { scale: chulo },
              { rotate: chulo.interpolate({ inputRange: [0, 1], outputRange: ['-50deg', '0deg'] }) },
            ],
          }}>
            <Icon name="check" size={14} color={c.onAccent} strokeWidth={2.6} />
          </Animated.View>
        </Animated.View>
      </Animated.View>
      <Text style={[styles.texto, encendido ? styles.textoOn : styles.textoOff]}>
        {texto}
        {actual ? '  · ahora' : ''}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  paso: { flexDirection: 'row', alignItems: 'flex-start', paddingBottom: 14 },
  // La vía une las dos bolitas; la llena crece de arriba abajo.
  via: { position: 'absolute', left: BOLITA / 2 - 1.5, top: BOLITA - 2, bottom: -2, width: 3, backgroundColor: c.surface2 },
  viaLlena: { flex: 1, backgroundColor: c.accent, transformOrigin: 'top' },
  bolita: {
    width: BOLITA, height: BOLITA, borderRadius: BOLITA / 2, alignItems: 'center', justifyContent: 'center',
    marginRight: 12, backgroundColor: c.surface2,
  },
  punto: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: c.mutedSoft },
  luz: {
    position: 'absolute', top: 0, left: 0, width: BOLITA, height: BOLITA, borderRadius: BOLITA / 2,
    alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent, borderWidth: 3, borderColor: c.accent,
  },
  luzActual: { borderColor: c.accentSoft },
  puntoActual: { position: 'absolute', width: 6, height: 6, borderRadius: 3, backgroundColor: c.onAccent },
  texto: { flex: 1, paddingTop: 4, fontSize: 15, lineHeight: 20, fontFamily: font.medium },
  textoOn: { color: c.textStrong, fontFamily: font.semibold },
  textoOff: { color: c.mutedSoft },
}));
