/**
 * Modal para tomar un pedido: el domiciliario elige en una rueda en cuántos
 * minutos (1 a 15) lo recoge y confirma. La rueda está en
 * RuedaMinutos.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Text, TouchableOpacity, View } from 'react-native';
import { Pedido } from '../api';
import { font, makeStyles, radius, useTheme } from '../theme';
import Icon from './Icon';
import FondoModalPedido from './FondoModalPedido';
import RuedaMinutos, { rango } from './RuedaMinutos';

/** Rango permitido (coincide con la validación del backend). */
export const MIN_MINUTOS = 1;
export const MAX_MINUTOS = 15;
const MINUTOS = rango(MIN_MINUTOS, MAX_MINUTOS);
/** Con cuántos minutos abre la rueda. */
const POR_DEFECTO = 10;

type Props = {
  /** Pedido que se va a tomar; null = modal cerrado. */
  pedido: Pedido | null;
  enviando: boolean;
  onCerrar: () => void;
  onAceptar: (minutos: number) => void;
};

export default function MinutosRecogida({ pedido, enviando, onCerrar, onAceptar }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const [minutos, setMinutos] = useState(POR_DEFECTO);
  // Mientras el modal se desvanece al cerrar, sigue mostrando el último pedido.
  const ultimo = useRef(pedido);
  if (pedido) ultimo.current = pedido;
  const p = ultimo.current;

  useEffect(() => {
    if (pedido?.id) setMinutos(POR_DEFECTO);
  }, [pedido?.id]);

  const cerrar = () => {
    if (!enviando) onCerrar();
  };

  return (
    <Modal visible={!!pedido} transparent animationType="fade" onRequestClose={cerrar}>
      <View style={styles.fondo}>
        <View style={styles.caja} accessibilityViewIsModal>
          <FondoModalPedido />
          <View style={styles.cabecera}>
            <Icon name="reloj" size={20} color={c.accent} />
            <Text style={styles.titulo}>¿En cuántos minutos lo recoges?</Text>
          </View>
          {!!p && (
            <Text style={styles.sub}>
              Pedido #{p.codigo} · {p.negocio?.nombre ?? 'Negocio'}
              {p.negocio?.direccion ? `\n${p.negocio.direccion}` : ''}
            </Text>
          )}

          <RuedaMinutos
            key={pedido?.id ?? 0}
            valores={MINUTOS}
            inicial={POR_DEFECTO}
            onCambio={setMinutos}
            deshabilitada={enviando}
            etiqueta="Minutos para recoger el pedido"
          />

          <Text style={styles.nota}>
            Máximo {MAX_MINUTOS} min. Si tardas más de lo prometido, puede bajar tu confiabilidad.
          </Text>

          <TouchableOpacity
            style={[styles.boton, enviando && styles.botonDeshabilitado]}
            onPress={() => onAceptar(minutos)}
            disabled={enviando}
            accessibilityRole="button"
            accessibilityLabel={`Confirmar: recoger en ${minutos} minutos`}>
            {enviando ? <ActivityIndicator color={c.onAccent} /> : <Text style={styles.botonTxt}>Confirmar</Text>}
          </TouchableOpacity>
          <TouchableOpacity onPress={cerrar} disabled={enviando}>
            <Text style={styles.cancelar}>Cancelar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  fondo: { flex: 1, backgroundColor: c.scrim, justifyContent: 'center', padding: 24 },
  caja: { borderRadius: radius.xl, padding: 22 },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titulo: { flex: 1, fontSize: 18, fontFamily: font.display, color: c.textStrong },
  sub: { fontSize: 13, fontFamily: font.regular, color: c.muted, lineHeight: 19, marginTop: 6 },
  nota: { fontSize: 12, fontFamily: font.regular, color: c.muted, lineHeight: 17, textAlign: 'center' },
  boton: {
    backgroundColor: c.accent, borderRadius: 28, paddingVertical: 14, alignItems: 'center', marginTop: 16,
    ...shadow.gold,
  },
  botonDeshabilitado: { opacity: 0.7 },
  botonTxt: { color: c.onAccent, fontFamily: font.bold, fontSize: 15 },
  cancelar: { textAlign: 'center', color: c.muted, fontFamily: font.semibold, marginTop: 14 },
}));
