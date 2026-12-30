/**
 * Lo que ha ganado el conductor, por semana o por mes: el total, si va mejor o
 * peor que el periodo anterior, una barra por día (tocarla dice cuánto y
 * cuántos viajes) y a qué horas piden más viajes en su vehículo.
 */
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GananciasConductor, getGananciasConductor } from '../api';
import { useAuth } from '../AuthContext';
import { PressableScale } from '../components/anim';
import ErrorCarga from '../components/ErrorCarga';
import Icon from '../components/Icon';
import CargaMascota from '../components/mascota/CargaMascota';
import SelectorSegmentos from '../components/SelectorSegmentos';
import { hoyColombia } from '../citas';
import { messageFromError } from '../formErrors';
import { comparacionTexto, horasPicoTexto, periodoTexto } from '../ganancias';
import { RootStackParamList } from '../navTypes';
import { diaTexto, horaTexto } from '../salidas';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useLectura } from '../useLectura';
import { pesos } from '../viajes';

type Props = NativeStackScreenProps<RootStackParamList, 'Ganancias'>;
type Periodo = 'semana' | 'mes';

const SEMANA = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const viajesTexto = (n: number) => (n === 1 ? '1 viaje' : `${n} viajes`);

export default function GananciasScreen(_: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { auth } = useAuth();
  const token = auth!.token;
  const [periodo, setPeriodo] = useState<Periodo>('semana');
  /** Cuántos periodos antes de este. */
  const [atras, setAtras] = useState(0);
  /** Con su periodo: mientras llega el otro se sigue viendo este, bien rotulado. */
  const [datos, setDatos] = useState<(GananciasConductor & { periodo: Periodo; atras: number }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dia, setDia] = useState<number | null>(null);
  const [hora, setHora] = useState<number | null>(null);

  const cargar = useCallback(() => {
    let vigente = true;
    getGananciasConductor(token, periodo, atras)
      .then(d => {
        if (!vigente) return;
        setDatos({ ...d, periodo, atras });
        setError(null);
      })
      .catch(e => vigente && setError(messageFromError(e, 'No se pudieron cargar tus ganancias.')));
    return () => {
      vigente = false;
    };
  }, [token, periodo, atras]);
  useLectura(cargar, [cargar]);

  function cambiar(p: Periodo, n: number) {
    setPeriodo(p);
    setAtras(n);
    setDia(null);
  }

  if (!datos) return error ? <ErrorCarga mensaje={error} reintentar={cargar} /> : <CargaMascota accion="ruta" texto="Sumando tus viajes" />;

  const hoy = hoyColombia();
  const elegido = dia != null ? datos.dias[dia] : null;
  const comparacion = comparacionTexto(datos.ganado, datos.antes, datos.periodo, datos.atras);
  const pico = horasPicoTexto(datos.horas);

  return (
    <ScrollView style={styles.container} contentContainerStyle={[styles.contenido, { paddingBottom: 24 + insets.bottom }]}>
      <SelectorSegmentos
        valor={periodo}
        opciones={[
          { valor: 'semana', texto: 'Semana' },
          { valor: 'mes', texto: 'Mes' },
        ]}
        onCambiar={p => cambiar(p, 0)}
      />

      <View style={styles.cual}>
        <PressableScale style={styles.flecha} onPress={() => cambiar(periodo, atras + 1)} disabled={atras >= 60} accessibilityRole="button" accessibilityLabel={periodo === 'mes' ? 'Mes anterior' : 'Semana anterior'}>
          <View style={styles.alReves}>
            <Icon name="chevron" size={20} color={c.text} />
          </View>
        </PressableScale>
        <Text style={styles.cualTxt}>{periodoTexto(datos.desde, datos.hasta, datos.periodo, datos.atras)}</Text>
        <PressableScale style={[styles.flecha, atras === 0 && styles.apagado]} onPress={() => cambiar(periodo, atras - 1)} disabled={atras === 0} accessibilityRole="button" accessibilityLabel={periodo === 'mes' ? 'Mes siguiente' : 'Semana siguiente'}>
          <Icon name="chevron" size={20} color={c.text} />
        </PressableScale>
      </View>

      {!!error && <Text style={styles.comparacion}>{error}</Text>}
      <Text style={styles.total}>{pesos(datos.ganado)}</Text>
      <Text style={styles.resumen}>{`${viajesTexto(datos.viajes)} · todo es tuyo`}</Text>
      {!!comparacion && <Text style={styles.comparacion}>{comparacion}</Text>}

      <View style={styles.tarjeta}>
        <Text style={styles.detalle}>
          {elegido ? `${diaTexto(elegido.fecha)}: ${pesos(elegido.ganado)} · ${viajesTexto(elegido.viajes)}` : datos.viajes ? 'Toca un día para ver cuánto hiciste.' : 'Aquí vas a ver lo que ganas cada día.'}
        </Text>
        <Barras
          valores={datos.dias.map(d => d.ganado)}
          elegida={dia}
          onElegir={i => setDia(i === dia ? null : i)}
          etiqueta={i => `${diaTexto(datos.dias[i].fecha)}: ${pesos(datos.dias[i].ganado)}, ${viajesTexto(datos.dias[i].viajes)}`}
          eje={i => (datos.periodo === 'semana' ? SEMANA[i] : i % 7 === 0 ? String(i + 1) : '')}
          marcado={datos.dias.findIndex(d => d.fecha === hoy)}
        />
      </View>

      <Text style={styles.seccion}>¿A qué horas piden más?</Text>
      {pico ? (
        <>
          <Text style={styles.ayuda}>{pico}</Text>
          <View style={styles.tarjeta}>
            <Text style={styles.detalle}>{hora != null ? `${horaTexto(`${hora}:00`)}: ${datos.horas[hora] === 1 ? '1 pedido' : `${datos.horas[hora]} pedidos`}` : 'Pedidos en tu tipo de vehículo, últimos 30 días.'}</Text>
            <Barras
              valores={datos.horas}
              elegida={hora}
              onElegir={i => setHora(i === hora ? null : i)}
              etiqueta={i => `${horaTexto(`${i}:00`)}: ${datos.horas[i]} pedidos`}
              eje={i => ({ 0: '12 a. m.', 6: '6 a. m.', 12: '12 m.', 18: '6 p. m.' })[i] ?? ''}
            />
          </View>
        </>
      ) : (
        <Text style={styles.ayuda}>Todavía hay pocos pedidos para saberlo. Apenas haya más, te lo mostramos aquí.</Text>
      )}
    </ScrollView>
  );
}

const ALTO = 150;

/** Una barra por valor, desde la misma base. Se toca toda la columna, no solo la barra. */
function Barras({ valores, elegida, onElegir, etiqueta, eje, marcado }: { valores: number[]; elegida: number | null; onElegir: (i: number) => void; etiqueta: (i: number) => string; eje: (i: number) => string; marcado?: number }) {
  const { c } = useTheme();
  const styles = useStyles();
  const maximo = Math.max(1, ...valores);
  return (
    <>
      <View style={styles.barras}>
        {valores.map((v, i) => (
          <Pressable key={i} style={styles.columna} onPress={() => onElegir(i)} accessibilityRole="button" accessibilityLabel={etiqueta(i)} accessibilityState={{ selected: elegida === i }}>
            <View style={[styles.barra, { height: v ? Math.max(4, (ALTO * v) / maximo) : 0, opacity: elegida == null || elegida === i ? 1 : 0.4 }]} />
          </Pressable>
        ))}
      </View>
      <View style={styles.eje}>
        {valores.map((_, i) => (
          <View key={i} style={styles.marca}>
            <Text style={[styles.ejeTxt, (elegida === i || marcado === i) && { color: c.textStrong, fontFamily: font.bold }]} numberOfLines={1}>{eje(i)}</Text>
          </View>
        ))}
      </View>
    </>
  );
}

const useStyles = makeStyles(c => ({
  container: { flex: 1, backgroundColor: c.bg },
  contenido: { padding: 16 },
  cual: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 },
  cualTxt: { color: c.text, fontFamily: font.semibold, fontSize: 16 },
  flecha: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  alReves: { transform: [{ rotate: '180deg' }] },
  apagado: { opacity: 0.3 },
  total: { color: c.textStrong, fontFamily: font.display, fontSize: 42, lineHeight: 52, textAlign: 'center' },
  resumen: { color: c.text, fontFamily: font.medium, fontSize: 16, textAlign: 'center' },
  comparacion: { color: c.muted, fontFamily: font.medium, fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 4 },
  tarjeta: { marginTop: 14, padding: 14, borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
  detalle: { color: c.text, fontFamily: font.semibold, fontSize: 15, lineHeight: 21, marginBottom: 14 },
  barras: { flexDirection: 'row', height: ALTO, borderBottomWidth: 1, borderBottomColor: c.borderStrong },
  columna: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: 1 },
  barra: { width: '100%', maxWidth: 24, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: c.goldText },
  eje: { flexDirection: 'row', height: 22, marginTop: 6 },
  marca: { flex: 1, alignItems: 'center' },
  // Más ancha que su columna: en el mes y las horas solo se rotula una de cada tantas.
  ejeTxt: { width: 64, textAlign: 'center', color: c.muted, fontFamily: font.medium, fontSize: 12 },
  seccion: { color: c.textStrong, fontFamily: font.display, fontSize: 20, marginTop: 28 },
  ayuda: { color: c.text, fontFamily: font.regular, fontSize: 16, lineHeight: 23, marginTop: 4 },
}));
