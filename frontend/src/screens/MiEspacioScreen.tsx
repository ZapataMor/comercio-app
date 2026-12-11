/**
 * "Mi espacio" (desde el menú de Mi perfil): reúne en una sola lista lo que
 * la persona publica, organiza o tiene pendiente fuera de sus negocios
 * (propiedades, actividades, vacantes, postulaciones, citas y cotizaciones). Cada renglón
 * lleva a su pantalla de siempre.
 */
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import Icon, { IconName } from '../components/Icon';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'MiEspacio'>;

type Entrada = {
  icono: IconName;
  titulo: string;
  detalle: string;
  ruta: 'MisPropiedades' | 'MisActividades' | 'MisEmpleos' | 'MisPostulaciones' | 'MisCitas' | 'MisCotizaciones';
  /** Solo para quien tiene el rol de cliente ('usuario'). */
  soloCliente?: boolean;
};

const ENTRADAS: Entrada[] = [
  { icono: 'casa', titulo: 'Mis propiedades', detalle: 'Casas y patios que publicas', ruta: 'MisPropiedades', soloCliente: true },
  { icono: 'correr', titulo: 'Mis actividades', detalle: 'Las que organizas', ruta: 'MisActividades', soloCliente: true },
  { icono: 'maletin', titulo: 'Mis vacantes', detalle: 'Empleos que publicas', ruta: 'MisEmpleos', soloCliente: true },
  { icono: 'sobre', titulo: 'Mis postulaciones', detalle: 'Empleos a los que te postulaste', ruta: 'MisPostulaciones', soloCliente: true },
  { icono: 'calendario', titulo: 'Mis citas', detalle: 'Las que pediste en los negocios', ruta: 'MisCitas' },
  { icono: 'lista', titulo: 'Mis cotizaciones', detalle: 'Trabajos a la medida que te cotizaron', ruta: 'MisCotizaciones' },
];

/** Las entradas que le tocan a una cuenta según sus roles. */
export function entradasMiEspacio(roles: string[]): Entrada[] {
  return ENTRADAS.filter(e => !e.soloCliente || roles.includes('usuario'));
}

export default function MiEspacioScreen({ navigation }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const entradas = entradasMiEspacio(auth?.user.roles ?? []);

  return (
    <ScrollView style={styles.fondo} contentContainerStyle={styles.contenido}>
      {entradas.map((e, i) => (
        <FadeInView key={e.ruta} delay={i * 40}>
          <PressableScale
            style={styles.item}
            accessibilityRole="button"
            accessibilityLabel={e.titulo}
            onPress={() => navigation.navigate(e.ruta)}>
            <View style={styles.icono}>
              <Icon name={e.icono} size={22} color={c.accent} />
            </View>
            <View style={styles.texto}>
              <Text style={styles.titulo}>{e.titulo}</Text>
              <Text style={styles.detalle}>{e.detalle}</Text>
            </View>
            <Icon name="chevron" size={20} color={c.chevron} />
          </PressableScale>
        </FadeInView>
      ))}
    </ScrollView>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  fondo: { flex: 1, backgroundColor: c.bg },
  contenido: { padding: 20 },
  item: {
    flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: c.surface,
    borderRadius: radius.lg, padding: 16, marginBottom: 12, ...shadow.soft,
  },
  icono: {
    width: 40, height: 40, borderRadius: radius.pill, backgroundColor: c.accentSoft,
    alignItems: 'center', justifyContent: 'center',
  },
  texto: { flex: 1 },
  titulo: { fontSize: 16, fontFamily: font.bold, color: c.textStrong },
  detalle: { color: c.muted, fontSize: 13, marginTop: 2, fontFamily: font.regular },
}));
