/**
 * «Mis cotizaciones» (Mi espacio): los trabajos a la medida que un negocio le
 * cotizó a la persona (le llegan a su celular verificado). Primero las que
 * esperan respuesta; un toque abre el detalle para aprobarla o rechazarla, y
 * después de aprobada muestra cómo va el trabajo.
 */
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { CotizacionCliente, getMisCotizaciones } from '../api';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import Icon from '../components/Icon';
import { chipCotizacion, siguientePaso } from '../cotizaciones';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { pesos } from '../propiedades';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useLecturaEnFoco } from '../useLectura';
import { useEnVivo } from '../usePolling';

type Props = NativeStackScreenProps<RootStackParamList, 'MisCotizaciones'>;

export default function MisCotizacionesScreen({ navigation }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth!.token;
  const [lista, setLista] = useState<CotizacionCliente[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(
    (refresco = false) => {
      if (refresco) setRefrescando(true);
      getMisCotizaciones(token)
        .then(l => {
          setLista(l);
          setError(null);
        })
        .catch(e => setError(messageFromError(e, 'No se pudieron cargar tus cotizaciones.')))
        .finally(() => {
          setCargando(false);
          setRefrescando(false);
        });
    },
    [token],
  );

  useLecturaEnFoco(useCallback(() => cargar(), [cargar]));
  useEnVivo(['cotizaciones'], () => cargar());

  if (cargando) {
    return <ActivityIndicator size="large" color={c.accent} style={styles.carga} />;
  }

  const porResponder = lista.filter(x => x.puede_responder).length;

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={styles.contenido}
      data={lista}
      keyExtractor={x => String(x.id)}
      refreshControl={<RefreshControl refreshing={refrescando} onRefresh={() => cargar(true)} colors={[c.accent]} tintColor={c.accent} />}
      ListHeaderComponent={
        <View style={styles.cabecera}>
          <Text style={styles.ayuda}>
            {porResponder > 0
              ? `Tienes ${porResponder === 1 ? 'una cotización' : `${porResponder} cotizaciones`} por responder. Ábrela para ver el detalle y aprobarla.`
              : 'Aquí llegan las cotizaciones que te mandan los negocios a tu celular. Al aprobarla, el negocio empieza tu trabajo.'}
          </Text>
          {!!error && <Text style={styles.error}>{error}</Text>}
        </View>
      }
      ListEmptyComponent={
        !error ? (
          <View style={styles.vacio}>
            <Icon name="lista" size={34} color={c.chevron} />
            <Text style={styles.vacioTitulo}>Aún no tienes cotizaciones</Text>
            <Text style={styles.vacioTxt}>
              Cuando un negocio te cotice un trabajo a la medida (una reja, un portón, un mueble…) con este celular, te llega aquí.
            </Text>
          </View>
        ) : null
      }
      renderItem={({ item: x, index }) => {
        const chip = chipCotizacion(x, c);
        return (
          <FadeInView delay={Math.min(index, 8) * 40}>
            <PressableScale
              style={[styles.tarjeta, x.puede_responder && styles.tarjetaPendiente]}
              accessibilityRole="button"
              accessibilityLabel={`${x.titulo}, ${x.negocio.nombre}, ${chip.texto}`}
              onPress={() => navigation.navigate('Cotizacion', { id: x.id, titulo: x.codigo })}>
              <View style={styles.fila}>
                <Text style={styles.negocio} numberOfLines={1}>
                  {x.negocio.nombre}
                </Text>
                <View style={[styles.chip, { backgroundColor: chip.fondo }]}>
                  <Text style={[styles.chipTxt, { color: chip.color }]}>{chip.texto}</Text>
                </View>
              </View>
              <Text style={styles.titulo} numberOfLines={2}>
                {x.titulo}
              </Text>
              <View style={styles.fila}>
                <Text style={styles.paso} numberOfLines={1}>
                  {siguientePaso(x)}
                </Text>
                <Text style={styles.total}>{pesos(x.total)}</Text>
              </View>
            </PressableScale>
          </FadeInView>
        );
      }}
    />
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  contenido: { paddingBottom: 40 },
  carga: { flex: 1, backgroundColor: c.bg },
  cabecera: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 6 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 19 },
  error: { color: c.danger, backgroundColor: c.dangerSoft, padding: 12, borderRadius: radius.sm, marginTop: 10, fontFamily: font.medium },
  tarjeta: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 16, marginHorizontal: 20, marginTop: 12, gap: 8, borderWidth: 1, borderColor: 'transparent', ...shadow.soft },
  tarjetaPendiente: { borderColor: c.warning },
  fila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  negocio: { flex: 1, color: c.muted, fontFamily: font.semibold, fontSize: 13 },
  chip: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 },
  chipTxt: { fontFamily: font.semibold, fontSize: 12 },
  titulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 16, lineHeight: 21 },
  paso: { flex: 1, color: c.muted, fontFamily: font.regular, fontSize: 13 },
  total: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  vacio: { alignItems: 'center', paddingHorizontal: 24, paddingTop: 48, gap: 6 },
  vacioTitulo: { color: c.textStrong, fontFamily: font.semibold, fontSize: 16, marginTop: 6 },
  vacioTxt: { color: c.muted, fontFamily: font.regular, fontSize: 14, textAlign: 'center', lineHeight: 20 },
}));
