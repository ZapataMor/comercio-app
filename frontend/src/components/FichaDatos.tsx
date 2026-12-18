/**
 * Piezas comunes de la vista previa de un producto y de la tienda: la ficha de
 * datos (cuánto tarda, cómo llega, qué tal está), la descripción que se recoge
 * si es larga, las etiquetas de arriba y el título de cada sección con su
 * cantidad.
 */
import React, { useState } from 'react';
import { StyleProp, Text, View, ViewStyle } from 'react-native';
import { Objetivo } from '../tutorial/Objetivo';
import { font, makeStyles, radius, useTheme } from '../theme';
import { PressableScale } from './anim';
import Icon from './Icon';

export type DatoFicha = {
  icono: 'reloj' | 'tienda' | 'moto' | 'estrella';
  valor: string;
  rotulo: string;
  onPress?: () => void;
  /** Objetivo del tutorial que señala esta casilla. */
  objetivo?: string;
};

/** Tarjeta con hasta tres datos uno al lado del otro, separados por una línea. */
export function FichaDatos({ datos, style }: { datos: DatoFicha[]; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  if (datos.length === 0) return null;
  return (
    <View style={[styles.ficha, style]}>
      {datos.map((d, i) => (
        <React.Fragment key={d.rotulo}>
          {i > 0 && <View style={styles.linea} />}
          {d.objetivo ? (
            <Objetivo id={d.objetivo} style={styles.celdaObjetivo}>
              <CeldaFicha dato={d} />
            </Objetivo>
          ) : (
            <CeldaFicha dato={d} />
          )}
        </React.Fragment>
      ))}
    </View>
  );
}

/** Una casilla: ícono en círculo, el dato y qué es. Si se toca, el rótulo va en dorado con su flecha. */
function CeldaFicha({ dato }: { dato: DatoFicha }) {
  const { c } = useTheme();
  const styles = useStyles();
  const contenido = (
    <>
      <View style={styles.celdaIcono}>
        <Icon name={dato.icono} size={16} color={c.goldText} strokeWidth={2} />
      </View>
      <Text style={styles.celdaValor} numberOfLines={1}>
        {dato.valor}
      </Text>
      <View style={styles.celdaRotuloFila}>
        <Text style={[styles.celdaRotulo, !!dato.onPress && styles.celdaEnlace]} numberOfLines={1}>
          {dato.rotulo}
        </Text>
        {!!dato.onPress && <Icon name="chevron" size={11} color={c.goldText} strokeWidth={2.4} />}
      </View>
    </>
  );
  if (!dato.onPress) return <View style={styles.celda}>{contenido}</View>;
  return (
    <PressableScale
      style={styles.celda}
      accessibilityRole="button"
      accessibilityLabel={`${dato.valor}, ${dato.rotulo}`}
      onPress={dato.onPress}>
      {contenido}
    </PressableScale>
  );
}

/** Los datos de las reseñas para la ficha: «4,3 · 12 reseñas», o que aún no tiene. */
export function datoResenas(
  resenas: { promedio: number | null; total: number } | null | undefined,
  onPress?: () => void,
  objetivo?: string,
): DatoFicha | null {
  const con = !!resenas && resenas.promedio !== null && resenas.total > 0;
  if (!con && !onPress) return null;
  return {
    icono: 'estrella',
    valor: con ? resenas!.promedio!.toFixed(1).replace('.', ',') : 'Nueva',
    rotulo: !con ? 'Sin reseñas' : resenas!.total === 1 ? '1 reseña' : `${resenas!.total} reseñas`,
    onPress,
    objetivo,
  };
}

/** La descripción; si es larga, se recoge en `lineas` renglones con «Leer más». */
export function Descripcion({ texto, lineas = 5 }: { texto: string; lineas?: number }) {
  const styles = useStyles();
  const [abierta, setAbierta] = useState(false);
  const larga = texto.length > lineas * 44;
  return (
    <>
      <Text style={styles.descripcion} numberOfLines={larga && !abierta ? lineas : undefined}>
        {texto}
      </Text>
      {larga && (
        <Text style={styles.leerMas} onPress={() => setAbierta(a => !a)} accessibilityRole="button">
          {abierta ? 'Leer menos' : 'Leer más'}
        </Text>
      )}
    </>
  );
}

/** Etiquetas de arriba: la primera en dorado, las demás en gris. */
export function Etiquetas({ textos }: { textos: string[] }) {
  const styles = useStyles();
  if (textos.length === 0) return null;
  return (
    <View style={styles.etiquetas}>
      {textos.map((t, i) => (
        <View key={t} style={[styles.etiqueta, i === 0 ? styles.etiquetaPrincipal : styles.etiquetaOtra]}>
          <Text style={[styles.etiquetaTxt, i === 0 ? styles.etiquetaPrincipalTxt : styles.etiquetaOtraTxt]} numberOfLines={1}>
            {t}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Título de una sección con su cantidad en una pastilla («Platos  4»). */
export function TituloSeccion({ texto, cantidad, style }: { texto: string; cantidad?: number; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return (
    <View style={[styles.tituloFila, style]}>
      <Text style={styles.titulo} numberOfLines={1}>
        {texto}
      </Text>
      {cantidad != null && (
        <View style={styles.cuenta}>
          <Text style={styles.cuentaTxt}>{cantidad}</Text>
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  ficha: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingVertical: 14,
    borderRadius: radius.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
    ...shadow.low,
  },
  linea: { width: 1, marginVertical: 6, backgroundColor: c.border },
  celdaObjetivo: { flex: 1 },
  celda: { flex: 1, alignItems: 'center', paddingHorizontal: 6 },
  celdaIcono: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.accentSoft,
    marginBottom: 8,
  },
  celdaValor: { color: c.textStrong, fontFamily: font.bold, fontSize: 15.5 },
  celdaRotuloFila: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 2 },
  celdaRotulo: { color: c.muted, fontFamily: font.regular, fontSize: 12.5 },
  celdaEnlace: { color: c.goldText, fontFamily: font.semibold },
  descripcion: { color: c.text, fontFamily: font.regular, fontSize: 15.5, lineHeight: 25 },
  leerMas: { alignSelf: 'flex-start', color: c.goldText, fontFamily: font.semibold, fontSize: 14, marginTop: 6 },
  etiquetas: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  etiqueta: { height: 26, borderRadius: 13, paddingHorizontal: 11, justifyContent: 'center', maxWidth: '100%' },
  etiquetaPrincipal: { backgroundColor: c.accentSoft },
  etiquetaOtra: { backgroundColor: c.surface2 },
  etiquetaTxt: { fontFamily: font.semibold, fontSize: 12 },
  etiquetaPrincipalTxt: { color: c.goldText },
  etiquetaOtraTxt: { color: c.muted },
  tituloFila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  titulo: { flexShrink: 1, color: c.textStrong, fontFamily: font.displaySemi, fontSize: 18 },
  cuenta: {
    minWidth: 24,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 7,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface2,
  },
  cuentaTxt: { color: c.muted, fontFamily: font.semibold, fontSize: 12 },
}));
