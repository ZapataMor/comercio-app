import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { RefreshControl, SectionList, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getServiciosGenerales, ServicioGeneral, ServiciosGenerales } from '../api';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale, Skeleton } from '../components/anim';
import ErrorCarga from '../components/ErrorCarga';
import Icon from '../components/Icon';
import { iconoServicio } from '../components/ServiciosMasPedidos';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useLectura } from '../useLectura';

type Props = NativeStackScreenProps<RootStackParamList, 'MasServicios'>;

/**
 * «Más servicios»: todos los servicios generales de la ciudad (latonería,
 * electricistas, arreglo de bicicletas…), por grupo, no los de una tienda.
 * Tocar uno busca los negocios que lo hacen. La lista la arma el
 * administrador en la web.
 */
export default function MasServiciosScreen({ navigation }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { auth } = useAuth();
  const token = auth?.token ?? '';
  const [datos, setDatos] = useState<ServiciosGenerales | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refrescando, setRefrescando] = useState(false);
  const [revision, setRevision] = useState(0);

  useLectura(() => {
    let vigente = true;
    setError(null);
    getServiciosGenerales(token)
      .then(d => { if (vigente) setDatos(d); })
      .catch(e => { if (vigente) setError(messageFromError(e)); })
      .finally(() => { if (vigente) setRefrescando(false); });
    return () => { vigente = false; };
  }, [token, revision]);

  const recargar = useCallback(() => {
    setRefrescando(true);
    setRevision(v => v + 1);
  }, []);

  const buscar = useCallback(
    (s: ServicioGeneral) => navigation.navigate('Buscar', { seccion: 'servicios', consulta: s.buscar }),
    [navigation],
  );

  const secciones = (datos?.grupos ?? []).map(g => ({ key: g.clave, titulo: g.nombre, data: g.servicios }));

  return (
    <SectionList
      style={styles.container}
      sections={secciones}
      keyExtractor={s => String(s.id)}
      stickySectionHeadersEnabled={false}
      contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      refreshControl={<RefreshControl refreshing={refrescando} onRefresh={recargar} colors={[c.accent]} tintColor={c.accent} />}
      ListHeaderComponent={
        <View style={styles.cabecera}>
          <Text style={styles.bajada}>Elige lo que necesitas y te mostramos los negocios de Maicao que lo hacen.</Text>
          {!datos && !error && <Fantasmas />}
          {error ? <ErrorCarga titulo="No pudimos cargar los servicios" mensaje={error} reintentar={recargar} /> : null}
        </View>
      }
      renderSectionHeader={({ section }) => <Text style={styles.grupo}>{section.titulo}</Text>}
      renderItem={({ item, index, section }) => (
        <FadeInView delay={Math.min(index, 6) * 30}>
          <PressableScale
            scaleTo={0.98}
            style={[styles.fila, index === section.data.length - 1 && styles.filaUltima]}
            accessibilityRole="button"
            accessibilityLabel={item.nombre}
            onPress={() => buscar(item)}>
            <View style={styles.icono}>
              <Icon name={iconoServicio(item.icono)} size={20} color={c.goldText} />
            </View>
            <Text style={styles.nombre} numberOfLines={2}>{item.nombre}</Text>
            <Icon name="chevron" size={18} color={c.chevron} />
          </PressableScale>
        </FadeInView>
      )}
    />
  );
}

function Fantasmas() {
  const styles = useStyles();
  return (
    <View style={styles.fantasmas}>
      {[0, 1, 2, 3, 4].map(i => (
        <Skeleton key={i} height={56} r={radius.md} style={styles.fantasma} />
      ))}
    </View>
  );
}

const useStyles = makeStyles(c => ({
  container: { flex: 1, backgroundColor: c.bg },
  cabecera: { paddingHorizontal: 20, paddingTop: 18 },
  bajada: { color: c.muted, fontFamily: font.regular, fontSize: 15, lineHeight: 21 },
  grupo: {
    color: c.textStrong,
    fontFamily: font.displaySemi,
    fontSize: 16,
    paddingHorizontal: 20,
    marginTop: 24,
    marginBottom: 10,
  },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: 20,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: radius.md,
    marginBottom: 8,
  },
  filaUltima: { marginBottom: 0 },
  icono: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.accentSoft,
  },
  nombre: { flex: 1, color: c.textStrong, fontFamily: font.medium, fontSize: 15 },
  fantasmas: { marginTop: 24 },
  fantasma: { marginBottom: 8 },
}));
