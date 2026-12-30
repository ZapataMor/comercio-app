/**
 * Lo que aparece cuando la onda de agua (OndaAgua) termina de cruzar la
 * pantalla tras confirmar un pedido: el check que salta, «¡Pedido enviado!» y
 * un resumen corto. Detrás ya está abierto el detalle del pedido; «Ver mi
 * pedido» quita esta capa y lo deja a la vista.
 */
import React, { useEffect, useRef } from 'react';
import { StatusBar, Animated, Easing, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressableScale } from './anim';
import Icon from './Icon';
import { useCerrarOnda } from './OndaAgua';
import { font, makeStyles, radius, useTheme } from '../theme';

type Props = {
  negocio: string;
  total?: number | null;
  entrega?: 'domicilio' | 'recoger' | null;
  pago?: string | null;
};

function cop(n: number) {
  return '$' + Math.round(n).toLocaleString('es-CO');
}

export default function PedidoEnviado({ negocio, total, entrega, pago }: Props) {
  const onVer = useCerrarOnda();
  const { c, modo } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const check = useRef(new Animated.Value(0)).current;
  const halo = useRef(new Animated.Value(0)).current;
  const textos = useRef(new Animated.Value(0)).current;
  const resumen = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Entra cuando la onda ya pasó por el centro de la pantalla.
    const entrada = Animated.sequence([
      Animated.delay(520),
      Animated.parallel([
        Animated.spring(check, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }),
        Animated.timing(halo, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.stagger(110, [
          Animated.timing(textos, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
          Animated.timing(resumen, { toValue: 1, duration: 460, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        ]),
      ]),
    ]);
    entrada.start();
    return () => entrada.stop();
  }, [check, halo, textos, resumen]);

  const entrar = (v: Animated.Value) => ({
    opacity: v,
    transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
  });

  const filas = [
    total != null && { etiqueta: 'Total', valor: cop(total) },
    entrega && { etiqueta: 'Entrega', valor: entrega === 'domicilio' ? 'A domicilio' : 'Recoges en la tienda' },
    pago && { etiqueta: 'Pago', valor: pago === 'transferencia' ? 'Transferencia' : 'Efectivo' },
  ].filter(Boolean) as { etiqueta: string; valor: string }[];

  return (
    <View style={[styles.pantalla, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>
      {/* Fondo claro de día: la hora y la batería, en oscuro para que se lean. */}
      {modo === 'dia' && <StatusBar barStyle="dark-content" />}
      <View style={styles.centro}>
        <View style={styles.checkCaja}>
          <Animated.View
            style={[styles.halo, {
              opacity: halo.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.55, 0] }),
              transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [0.6, 2.1] }) }],
            }]}
          />
          <Animated.View style={[styles.check, { opacity: check.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ scale: check }] }]}>
            <Icon name="check" size={38} color={c.onAccent} />
          </Animated.View>
        </View>

        <Animated.View style={[styles.textos, entrar(textos)]}>
          <Text style={styles.titulo}>¡Pedido enviado!</Text>
          <Text style={styles.sub}>
            <Text style={styles.negocio}>{negocio || 'La tienda'}</Text> ya lo recibió. Te avisamos cuando lo acepte.
          </Text>
        </Animated.View>

        {filas.length > 0 && (
          <Animated.View style={[styles.resumen, entrar(resumen)]}>
            {filas.map((f, i) => (
              <View key={f.etiqueta} style={[styles.fila, i > 0 && styles.filaLinea]}>
                <Text style={styles.etiqueta}>{f.etiqueta}</Text>
                <Text style={styles.valor}>{f.valor}</Text>
              </View>
            ))}
          </Animated.View>
        )}
      </View>

      <Animated.View style={entrar(resumen)}>
        <PressableScale style={styles.boton} onPress={onVer} accessibilityRole="button">
          <Text style={styles.botonTxt}>Ver mi pedido</Text>
        </PressableScale>
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  pantalla: { flex: 1, paddingHorizontal: 24, backgroundColor: c.bg },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  checkCaja: { width: 120, height: 120, alignItems: 'center', justifyContent: 'center', marginBottom: 22 },
  halo: { position: 'absolute', width: 84, height: 84, borderRadius: 42, borderWidth: 2, borderColor: c.accent },
  check: {
    width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.accent, ...shadow.gold,
  },
  textos: { alignItems: 'center', marginBottom: 26 },
  titulo: { fontFamily: font.display, fontSize: 28, color: c.textStrong, textAlign: 'center' },
  sub: { marginTop: 8, fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: c.muted, textAlign: 'center', maxWidth: 300 },
  negocio: { fontFamily: font.semibold, color: c.text },
  resumen: {
    alignSelf: 'stretch', backgroundColor: c.surface, borderRadius: radius.lg, paddingHorizontal: 16,
    borderWidth: 1, borderColor: c.border, ...shadow.soft,
  },
  fila: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 13, gap: 12 },
  filaLinea: { borderTopWidth: 1, borderTopColor: c.border },
  etiqueta: { fontFamily: font.regular, fontSize: 14, color: c.muted },
  valor: { fontFamily: font.semibold, fontSize: 14, color: c.textStrong, flexShrink: 1, textAlign: 'right' },
  boton: { backgroundColor: c.accent, borderRadius: radius.md, paddingVertical: 16, alignItems: 'center', ...shadow.gold },
  botonTxt: { color: c.onAccent, fontFamily: font.bold, fontSize: 16 },
}));
