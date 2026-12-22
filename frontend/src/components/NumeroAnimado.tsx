/**
 * Números que no cambian de golpe:
 *   <CantidadRodante valor={2} style={styles.qty} />   rueda hacia arriba al subir y hacia abajo al bajar
 *   <MontoAnimado valor={total} formato={cop} />       cuenta hasta el valor nuevo
 * Los lectores de pantalla oyen siempre el valor final.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleProp, StyleSheet, Text, TextStyle, View } from 'react-native';
import { useReducirMovimiento } from './escaparate/movimiento';

const RODAR = 240;
const CONTAR = 420;
/** Cuenta de 100 en 100 pesos: sin cifras raras por el camino. */
const PASO = 100;

/** Alto de la ventanita por la que pasa el número. */
const ALTO = 22;

/**
 * Dos renglones que se turnan: el número nuevo se escribe en el que está
 * escondido y entra empujando al otro. Así nunca se ve un cuadro con el número
 * nuevo antes de moverse.
 */
export function CantidadRodante({ valor, style }: { valor: number; style?: StyleProp<TextStyle> }) {
  const reducido = useReducirMovimiento();
  const [r, setR] = useState({ valor, textos: [String(valor), ''], activo: 0, sentido: 1 });
  if (r.valor !== valor) {
    const activo = 1 - r.activo;
    const textos = [...r.textos];
    textos[activo] = String(valor);
    setR({ valor, textos, activo, sentido: valor > r.valor ? 1 : -1 });
  }
  const turno = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reducido) {
      turno.setValue(r.activo);
      return;
    }
    const rueda = Animated.timing(turno, { toValue: r.activo, duration: RODAR, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    rueda.start();
    return () => rueda.stop();
  }, [r.activo, reducido, turno]);

  return (
    <View style={styles.ventana} accessible accessibilityLabel={String(valor)}>
      {r.textos.map((texto, i) => {
        // Escondido: por donde va a entrar si es el nuevo; por donde salió si es el viejo.
        const fuera = (i === r.activo ? 1 : -1) * r.sentido * ALTO;
        return (
          <Animated.Text
            key={i}
            style={[
              style,
              styles.renglon,
              i !== r.activo && styles.viejo,
              { transform: [{ translateY: turno.interpolate({ inputRange: [0, 1], outputRange: i === 0 ? [0, fuera] : [fuera, 0] }) }] },
            ]}>
            {texto}
          </Animated.Text>
        );
      })}
    </View>
  );
}

/** Un valor en pesos que sube o baja contando. Si cambia a mitad de camino, sigue desde donde iba. */
export function MontoAnimado({ valor, formato, style }: { valor: number; formato: (n: number) => string; style?: StyleProp<TextStyle> }) {
  const reducido = useReducirMovimiento();
  const [visto, setVisto] = useState(valor);
  const actual = useRef(valor);
  useEffect(() => {
    const desde = actual.current;
    if (desde === valor) return;
    const poner = (n: number) => {
      actual.current = n;
      setVisto(n);
    };
    if (reducido) {
      poner(valor);
      return;
    }
    // El reloj arranca en el primer cuadro: lo que tarde en redibujarse el carrito no se come el conteo.
    let inicio = 0;
    let cuadro = requestAnimationFrame(function paso() {
      inicio = inicio || Date.now();
      const t = Math.min(1, (Date.now() - inicio) / CONTAR);
      poner(t === 1 ? valor : Math.round((desde + (valor - desde) * (1 - Math.pow(1 - t, 3))) / PASO) * PASO);
      if (t < 1) cuadro = requestAnimationFrame(paso);
    });
    return () => cancelAnimationFrame(cuadro);
  }, [valor, reducido]);
  return <Text style={[style, styles.cifras]} accessibilityLabel={formato(valor)}>{formato(visto)}</Text>;
}

const styles = StyleSheet.create({
  ventana: { height: ALTO, overflow: 'hidden', justifyContent: 'center' },
  renglon: { lineHeight: ALTO },
  viejo: { position: 'absolute', top: 0, left: 0, right: 0 },
  // Todas las cifras del mismo ancho: al contar, el texto no tiembla.
  cifras: { fontVariant: ['tabular-nums'] },
});
