import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { getServiciosGenerales, ServicioGeneral } from '../api';
import { useAuth } from '../AuthContext';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useLectura } from '../useLectura';
import { useEnVivo } from '../usePolling';
import { PressableScale, Skeleton } from './anim';
import Icon, { IconName, iconoSeguro } from './Icon';

/** Casillas por fila: siete servicios y, de octava, «Más servicios». */
const POR_FILA = 4;

/** El ícono que manda el servidor; si esta versión de la app no lo tiene, herramientas. */
export function iconoServicio(nombre: string): IconName {
  const icono = iconoSeguro(nombre);
  return icono === 'ubicacion' && nombre !== 'ubicacion' ? 'herramientas' : icono;
}

/**
 * «Servicios más pedidos» de la sección Servicios, debajo del buscador: los
 * servicios generales de Maicao (aires, plomería, motos…) que elige el
 * administrador en la web. Tocar uno abre la lista de los que ofrecen los
 * negocios en esa sección; la última casilla abre «Más servicios».
 */
export default function ServiciosMasPedidos({
  onElegir,
  onMas,
  recarga = 0,
}: {
  onElegir: (servicio: ServicioGeneral) => void;
  onMas: () => void;
  /** Cambia al deslizar para refrescar Explorar: se vuelve a pedir la lista. */
  recarga?: number;
}) {
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth?.token ?? '';
  const [destacados, setDestacados] = useState<ServicioGeneral[] | null>(null);
  // Si el administrador los cambia en la web, la cuadrícula se pone al día sola.
  const [cambios, setCambios] = useState(0);
  useEnVivo(['ajustes'], () => setCambios(v => v + 1));

  useLectura(() => {
    let vigente = true;
    getServiciosGenerales(token)
      .then(r => { if (vigente) setDestacados(r.destacados); })
      // Sin la lista la sección no estorba: se ven los negocios de siempre.
      .catch(() => { if (vigente) setDestacados(d => d ?? []); });
    return () => { vigente = false; };
  }, [token, recarga, cambios]);

  if (destacados && destacados.length === 0) return null;

  const casillas: React.ReactNode[] = destacados
    ? [
        ...destacados.map(s => (
          <Casilla key={s.id} nombre={s.nombre} icono={iconoServicio(s.icono)} onPress={() => onElegir(s)} />
        )),
        <Casilla key="mas" nombre="Más servicios" icono="cuadricula" onPress={onMas} />,
      ]
    : Array.from({ length: POR_FILA * 2 }, (_, i) => (
        <View key={i} style={styles.casillaHueco}>
          <Skeleton height={92} r={radius.lg} />
        </View>
      ));

  const filas: React.ReactNode[][] = [];
  for (let i = 0; i < casillas.length; i += POR_FILA) filas.push(casillas.slice(i, i + POR_FILA));

  return (
    <View style={styles.contenedor}>
      <Text style={styles.titulo} accessibilityRole="header">Servicios más pedidos</Text>
      {filas.map((fila, i) => (
        <View key={i} style={styles.fila}>
          {fila}
          {/* La última fila incompleta no estira sus casillas. */}
          {Array.from({ length: POR_FILA - fila.length }, (_, j) => <View key={`h${j}`} style={styles.casillaHueco} />)}
        </View>
      ))}
    </View>
  );
}

function Casilla({ nombre, icono, onPress }: { nombre: string; icono: IconName; onPress: () => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <PressableScale style={styles.casilla} scaleTo={0.94} accessibilityRole="button" accessibilityLabel={nombre} onPress={onPress}>
      <View style={styles.icono}>
        <Icon name={icono} size={22} color={c.goldText} />
      </View>
      {/* Siempre el alto de dos líneas: así los íconos quedan parejos. */}
      <View style={styles.nombreCaja}>
        <Text style={styles.nombre} numberOfLines={2} android_hyphenationFrequency="normal">
          {nombre}
        </Text>
      </View>
    </PressableScale>
  );
}

const useStyles = makeStyles(c => ({
  contenedor: { marginTop: 22 },
  titulo: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 17, marginBottom: 12 },
  fila: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  casillaHueco: { flex: 1 },
  // Tarjeta sólida: el vidrio queda para la barra de Explorar, donde sí suma.
  casilla: {
    flex: 1,
    minHeight: 92,
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
    paddingTop: 14,
    paddingBottom: 10,
    borderRadius: radius.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  icono: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.accentSoft,
  },
  nombreCaja: { height: 30, justifyContent: 'center', alignSelf: 'stretch' },
  nombre: { color: c.text, fontFamily: font.medium, fontSize: 12, lineHeight: 15, textAlign: 'center' },
}));
