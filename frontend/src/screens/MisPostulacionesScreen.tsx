/**
 * «Mis postulaciones» (menú del perfil y Explorar → Empleos): las vacantes a
 * las que la persona se postuló, la última primero, con su estado. Un toque
 * abre la vacante, donde puede escribirle a quien publicó o retirarse.
 */
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { Empleo, getMisPostulaciones } from '../api';
import { useAuth } from '../AuthContext';
import { PressableScale } from '../components/anim';
import { TarjetaEmpleo } from '../components/ExplorarEmpleos';
import Icon from '../components/Icon';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { haceCuantoPublicada } from '../propiedades';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useLecturaEnFoco } from '../useLectura';
import { useEnVivo } from '../usePolling';

type Props = NativeStackScreenProps<RootStackParamList, 'MisPostulaciones'>;

export default function MisPostulacionesScreen({ navigation }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth!.token;
  const [empleos, setEmpleos] = useState<Empleo[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(
    (refresco = false) => {
      if (refresco) setRefrescando(true);
      getMisPostulaciones(token)
        .then(lista => {
          setEmpleos(lista);
          setError(null);
        })
        .catch(e => setError(messageFromError(e, 'No se pudieron cargar tus postulaciones.')))
        .finally(() => {
          setCargando(false);
          setRefrescando(false);
        });
    },
    [token],
  );

  // Al volver de una vacante (por si se retiró), la lista ya trae el cambio.
  useLecturaEnFoco(useCallback(() => cargar(), [cargar]));
  useEnVivo(['empleos'], () => cargar());

  if (cargando) {
    return <ActivityIndicator size="large" color={c.accent} style={styles.carga} />;
  }

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={styles.contenido}
      data={empleos}
      keyExtractor={e => String(e.id)}
      refreshControl={<RefreshControl refreshing={refrescando} onRefresh={() => cargar(true)} colors={[c.accent]} tintColor={c.accent} />}
      ListHeaderComponent={
        <View style={styles.cabecera}>
          <Text style={styles.ayuda}>
            Quien publicó cada vacante ve tu nombre, tu celular y tu mensaje. Si le interesa, te escribe por WhatsApp.
          </Text>
          {!!error && <Text style={styles.error}>{error}</Text>}
        </View>
      }
      ListEmptyComponent={
        !error ? (
          <View style={styles.vacio}>
            <Icon name="maletin" size={34} color={c.chevron} />
            <Text style={styles.vacioTitulo}>Aún no te has postulado</Text>
            <Text style={styles.vacioTxt}>Busca una vacante en Empleos y toca «Me postulo».</Text>
            <PressableScale style={styles.boton} onPress={() => navigation.navigate('Explorar', { seccion: 'empleos' })}>
              <Text style={styles.botonTxt}>Ver empleos</Text>
            </PressableScale>
          </View>
        ) : null
      }
      renderItem={({ item: e, index }) => {
        const estado = e.vencida ? 'Ya cerró' : e.activa ? null : 'Pausada';
        return (
          <View>
            <TarjetaEmpleo empleo={e} index={index} onPress={() => navigation.navigate('Empleo', { id: e.id, titulo: e.titulo })} />
            <Text style={styles.cuando}>
              {[`Te postulaste ${haceCuantoPublicada(e.mi_postulacion?.fecha ?? null)}`, estado].filter(Boolean).join(' · ')}
            </Text>
          </View>
        );
      }}
    />
  );
}

const useStyles = makeStyles(c => ({
  container: { flex: 1, backgroundColor: c.bg },
  contenido: { paddingBottom: 40 },
  carga: { flex: 1, backgroundColor: c.bg },
  cabecera: { paddingHorizontal: 20, paddingTop: 16 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 19 },
  error: { color: c.danger, backgroundColor: c.dangerSoft, padding: 12, borderRadius: radius.sm, marginTop: 10, fontFamily: font.medium },
  cuando: { color: c.muted, fontFamily: font.medium, fontSize: 12, marginHorizontal: 24, marginTop: 6 },
  vacio: { alignItems: 'center', paddingHorizontal: 24, paddingTop: 48, gap: 6 },
  vacioTitulo: { color: c.textStrong, fontFamily: font.semibold, fontSize: 16, marginTop: 6 },
  vacioTxt: { color: c.muted, fontFamily: font.regular, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  boton: { marginTop: 14, paddingHorizontal: 20, paddingVertical: 11, borderRadius: radius.pill, backgroundColor: c.brand },
  botonTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 14 },
}));
