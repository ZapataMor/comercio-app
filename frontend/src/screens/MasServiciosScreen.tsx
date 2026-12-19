import CargaMascota from '../components/mascota/CargaMascota';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { RefreshControl, SectionList, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getServiciosGenerales, ServicioGeneral, ServiciosGenerales } from '../api';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import ErrorCarga from '../components/ErrorCarga';
import Icon from '../components/Icon';
import LucesVidrio, { Luz } from '../components/LucesVidrio';
import { iconoServicio } from '../components/ServiciosMasPedidos';
import SuperficieVidrio from '../components/SuperficieVidrio';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useLectura } from '../useLectura';

type Props = NativeStackScreenProps<RootStackParamList, 'MasServicios'>;

/** nativeID de las luces de atrás: quietas, las filas de vidrio pasan por encima. */
const FONDO_VIDRIO_LISTA = 'fondo-vidrio-mas-servicios';
const LUCES: Luz[] = [
  { x: 0.1, y: 0.2, rx: 0.6, ry: 0.22, tono: 'acento' },
  { x: 0.92, y: 0.42, rx: 0.6, ry: 0.22, tono: 'frio' },
  { x: 0.15, y: 0.66, rx: 0.6, ry: 0.2, tono: 'frio' },
  { x: 0.85, y: 0.9, rx: 0.6, ry: 0.22, tono: 'acento' },
];

/**
 * «Más servicios»: todos los servicios generales de la ciudad (latonería,
 * electricistas, arreglo de bicicletas…), por grupo, no los de una tienda.
 * Tocar uno abre los que ofrecen los negocios en esa sección. La lista la arma el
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

  const abrir = useCallback(
    (s: ServicioGeneral) => navigation.navigate('ServiciosSeccion', { id: s.id, nombre: s.nombre, buscar: s.buscar }),
    [navigation],
  );

  const secciones = (datos?.grupos ?? []).map(g => ({ key: g.clave, titulo: g.nombre, data: g.servicios }));

  return (
    <View style={styles.container}>
    <LucesVidrio id={FONDO_VIDRIO_LISTA} luces={LUCES} />
    <SectionList
      style={styles.lista}
      sections={secciones}
      keyExtractor={s => String(s.id)}
      stickySectionHeadersEnabled={false}
      contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      refreshControl={<RefreshControl refreshing={refrescando} onRefresh={recargar} colors={[c.accent]} tintColor={c.accent} />}
      ListHeaderComponent={
        <View style={styles.cabecera}>
          <Text style={styles.bajada}>Elige lo que necesitas y te mostramos quién lo ofrece en Maicao.</Text>
          {!datos && !error && <CargaMascota accion="buscar" texto="Buscando servicios" />}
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
            onPress={() => abrir(item)}>
            <SuperficieVidrio fuente={FONDO_VIDRIO_LISTA} radio={radius.md} />
            <View style={styles.icono}>
              <Icon name={iconoServicio(item.icono)} size={20} color={c.goldText} />
            </View>
            <Text style={styles.nombre} numberOfLines={2}>{item.nombre}</Text>
            <Icon name="chevron" size={18} color={c.chevron} />
          </PressableScale>
        </FadeInView>
      )}
    />
    </View>
  );
}

const useStyles = makeStyles(c => ({
  container: { flex: 1, backgroundColor: c.bg },
  lista: { flex: 1 },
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
  // Sin fondo, borde ni sombra propios: los pone SuperficieVidrio.
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginHorizontal: 20,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 10,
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
}));
