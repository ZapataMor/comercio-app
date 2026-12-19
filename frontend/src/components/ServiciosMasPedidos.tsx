import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { getServiciosGenerales, ServicioGeneral } from '../api';
import { useAuth } from '../AuthContext';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useLectura } from '../useLectura';
import { useEnVivo } from '../usePolling';
import { PressableScale, Skeleton } from './anim';
import LucesVidrio, { Luz } from './LucesVidrio';
import SuperficieVidrio from './SuperficieVidrio';
import Icon, { IconName, iconoSeguro } from './Icon';

/** Casillas por fila: siete servicios y, de octava, «Más servicios». */
const POR_FILA = 4;

/** nativeID de las luces de atrás: lo que se ve a través de las casillas de vidrio. */
const FONDO_VIDRIO_SERVICIOS = 'fondo-vidrio-servicios';
const LUCES: Luz[] = [
  { x: 0.2, y: 0.42, rx: 0.3, ry: 0.34, tono: 'acento' },
  { x: 0.62, y: 0.42, rx: 0.34, ry: 0.34, tono: 'frio' },
  { x: 0.82, y: 0.7, rx: 0.28, ry: 0.3, tono: 'acento' },
  { x: 0.28, y: 0.72, rx: 0.32, ry: 0.28, tono: 'frio' },
];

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
      <LucesVidrio id={FONDO_VIDRIO_SERVICIOS} luces={LUCES} style={styles.luces} />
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
      <SuperficieVidrio fuente={FONDO_VIDRIO_SERVICIOS} radio={radius.lg} />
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
  // Hasta los bordes de la pantalla, para que las luces se apaguen sin cortarse.
  luces: { left: -20, right: -20, bottom: -24 },
  // Sin fondo, borde ni sombra propios: los pone SuperficieVidrio.
  casilla: {
    flex: 1,
    minHeight: 92,
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
    paddingTop: 14,
    paddingBottom: 10,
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
  nombre: { color: c.textStrong, fontFamily: font.medium, fontSize: 12, lineHeight: 15, textAlign: 'center' },
}));
