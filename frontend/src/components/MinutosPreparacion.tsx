/**
 * El comerciante dice en cuántos minutos tendrá listo un pedido:
 * - 'aceptar': al aceptarlo. Abre en lo que suelen tardar sus productos.
 * - 'mas': se pasó del tiempo que dijo. Confirma que lo sigue preparando y
 *   cuántos minutos más necesita; se le cuenta al cliente.
 *
 * Los rangos coinciden con la validación del backend (1 a 240 al aceptar,
 * 1 a 60 de más).
 */
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Text, TouchableOpacity, View } from 'react-native';
import { horaTexto } from '../actividades';
import { font, makeStyles, radius, useTheme } from '../theme';
import Icon from './Icon';
import RuedaMinutos, { masCercano, rango } from './RuedaMinutos';

/** De 1 en 1 hasta 30; luego de 5 en 5 hasta 90 y saltos más largos hasta 4 horas. */
export const MINUTOS_ACEPTAR = [...rango(1, 30), ...rango(35, 90, 5), 100, 110, 120, 150, 180, 210, 240];
/** Lo que puede pedir de más cada vez. */
export const MINUTOS_MAS = [...rango(1, 30), ...rango(35, 60, 5)];
/** Sin sugerencia (productos sin tiempo): con cuánto abre. */
const POR_DEFECTO_ACEPTAR = 20;
const POR_DEFECTO_MAS = 10;

export type PedidoPorPreparar = {
  id: number;
  codigo: string;
  /** Al aceptar: lo que suelen tardar sus productos. Al pedir más: lo que ya había dicho. */
  minutos?: number | null;
  /** Al pedir más: ¿ya se pasó del tiempo? Si no, lo pide antes de que se cumpla. */
  atrasado?: boolean;
  /**
   * Al pedir más: la hora a la que dijo que estaría listo. Se muestra la hora y no
   * los minutos porque, si pidió más tiempo tarde, la suma ya no es lo que dijo.
   */
  listoA?: string | null;
};

type Props = {
  /** null = cerrado. */
  pedido: PedidoPorPreparar | null;
  modo: 'aceptar' | 'mas';
  enviando: boolean;
  /** Si falla, se muestra aquí (los Toast quedan detrás del Modal). */
  error?: string | null;
  onCerrar: () => void;
  onConfirmar: (minutos: number) => void;
};

export default function MinutosPreparacion({ pedido, modo, enviando, error, onCerrar, onConfirmar }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  // Mientras el modal se desvanece al cerrar, sigue mostrando el último pedido.
  const ultimo = useRef(pedido);
  if (pedido) ultimo.current = pedido;
  const p = ultimo.current;

  const valores = modo === 'aceptar' ? MINUTOS_ACEPTAR : MINUTOS_MAS;
  const inicial =
    modo === 'aceptar' ? masCercano(valores, pedido?.minutos || POR_DEFECTO_ACEPTAR) : POR_DEFECTO_MAS;
  const [minutos, setMinutos] = useState(inicial);
  useEffect(() => {
    if (pedido?.id) setMinutos(inicial);
    // Solo al abrir con otro pedido: después manda la rueda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido?.id, modo]);

  const cerrar = () => {
    if (!enviando) onCerrar();
  };

  const aceptar = modo === 'aceptar';

  return (
    <Modal visible={!!pedido} transparent animationType="fade" statusBarTranslucent onRequestClose={cerrar}>
      <View style={styles.fondo}>
        <View style={styles.caja} accessibilityViewIsModal>
          <View style={styles.cabecera}>
            <Icon name="reloj" size={20} color={c.accent} />
            <Text style={styles.titulo}>
              {aceptar ? '¿En cuántos minutos lo tienes listo?' : '¿Cuánto más vas a tardar?'}
            </Text>
          </View>
          {!!p && (
            <Text style={styles.sub}>
              Pedido #{p.codigo}
              {aceptar
                ? p.minutos
                  ? ` · Tus productos suelen tardar ${p.minutos} min`
                  : ''
                : p.atrasado === false
                  ? // La hora ya termina en «a. m.» o «p. m.»: no lleva otro punto.
                    `\nDijiste que estaría listo ${p.listoA ? `a las ${horaListo(p.listoA)}` : `en ${p.minutos ?? 0} min.`} ¿Cuántos minutos más necesitas?`
                  : `\n${p.listoA ? `Dijiste que estaría listo a las ${horaListo(p.listoA)} y ya pasó la hora` : `Pasaron los ${p.minutos ?? 0} min que dijiste`}. Confirma que lo estás preparando y cuántos minutos más necesitas.`}
            </Text>
          )}

          <RuedaMinutos
            key={`${modo}-${pedido?.id ?? 0}`}
            valores={valores}
            inicial={inicial}
            onCambio={setMinutos}
            etiqueta={aceptar ? 'Minutos para tener listo el pedido' : 'Minutos más que necesitas'}
          />

          <Text style={styles.nota}>
            {aceptar
              ? 'El cliente verá para cuándo estará listo. Si te pasas, te pediremos confirmar cuánto más tardarás.'
              : 'Le contamos al cliente que sigue en preparación y cuánto más tardará.'}
          </Text>

          {!!error && (
            <Text style={styles.error} accessibilityLiveRegion="polite">
              {error}
            </Text>
          )}

          <TouchableOpacity
            style={[styles.boton, enviando && styles.botonDeshabilitado]}
            onPress={() => onConfirmar(minutos)}
            disabled={enviando}
            accessibilityRole="button"
            accessibilityLabel={
              aceptar ? `Aceptar pedido: listo en ${minutos} minutos` : `Lo estoy preparando: ${minutos} minutos más`
            }>
            {enviando ? (
              <ActivityIndicator color={c.onAccent} />
            ) : (
              <Text style={styles.botonTxt}>
                {aceptar ? `Aceptar · listo en ${minutos} min` : `Sí, lo estoy preparando · ${minutos} min más`}
              </Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity onPress={cerrar} disabled={enviando} accessibilityRole="button">
            <Text style={styles.cancelar}>{aceptar ? 'Cancelar' : 'Ahora no'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  fondo: { flex: 1, backgroundColor: c.scrim, justifyContent: 'center', padding: 24 },
  caja: { backgroundColor: c.surface, borderRadius: radius.xl, padding: 22, ...shadow.card },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titulo: { flex: 1, fontSize: 18, fontFamily: font.display, color: c.textStrong },
  sub: { fontSize: 13, fontFamily: font.regular, color: c.muted, lineHeight: 19, marginTop: 6 },
  nota: { fontSize: 12, fontFamily: font.regular, color: c.muted, lineHeight: 17, textAlign: 'center' },
  error: { fontSize: 13, fontFamily: font.semibold, color: c.danger, textAlign: 'center', marginTop: 10 },
  boton: {
    backgroundColor: c.accent, borderRadius: radius.md, paddingVertical: 14, paddingHorizontal: 12,
    alignItems: 'center', marginTop: 16, ...shadow.gold,
  },
  botonDeshabilitado: { opacity: 0.7 },
  botonTxt: { color: c.onAccent, fontFamily: font.bold, fontSize: 15, textAlign: 'center' },
  cancelar: { textAlign: 'center', color: c.muted, fontFamily: font.semibold, marginTop: 14 },
}));

/** '2026-12-16T15:45:00-05:00' → '3:45 p. m.' (hora del teléfono). */
export function horaListo(iso: string): string {
  const d = new Date(iso);
  return horaTexto(`${d.getHours()}:${d.getMinutes()}`);
}

/** Minutos que faltan para `iso` (0 si ya pasó). */
export function minutosHasta(iso: string, ahora = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - ahora) / 60000));
}
