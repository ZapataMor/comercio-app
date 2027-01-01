/**
 * Para el conductor: cuánta gente espera un viaje programado que nadie ha
 * publicado («Avísame si sale uno»), por ruta y día. Tocar una abre
 * «Publicar un viaje» con esa ruta ya puesta.
 */
import React from 'react';
import { Text, View } from 'react-native';
import { EsperaSalida } from '../api';
import { navigationRef } from '../RootNavigation';
import { diaTexto, esperaTexto } from '../salidas';
import { font, makeStyles, radius, useTheme } from '../theme';
import { PressableScale } from './anim';
import Icon from './Icon';

export default function EsperanViaje({ esperan }: { esperan: EsperaSalida[] }) {
  const { c } = useTheme();
  const styles = useStyles();
  if (!esperan.length) return null;
  return (
    <>
      <Text style={styles.titulo}>Gente esperando viaje</Text>
      <Text style={styles.ayuda}>Todavía nadie lo publica. Toca uno y les avisamos.</Text>
      {esperan.map(e => {
        const cuantas = e.personas === 1 ? '1 persona' : `${e.personas} personas`;
        const dia = e.fecha ? diaTexto(e.fecha) : 'Cualquier día';
        return (
          <PressableScale
            key={`${e.origen}-${e.destino}-${e.fecha}`}
            style={styles.fila}
            scaleTo={0.98}
            onPress={() => navigationRef.navigate('PublicarSalida', { inicial: { origen: e.origen ?? undefined, destino: e.destino ?? undefined, fecha: e.fecha ?? undefined } })}
            accessibilityRole="button"
            accessibilityLabel={`${esperaTexto(e)}, ${dia}, ${cuantas}. Publicar este viaje`}>
            <View style={styles.lleno}>
              <Text style={styles.ruta}>{esperaTexto(e)}</Text>
              <Text style={styles.dia}>{dia}</Text>
            </View>
            <Icon name="usuarios" size={18} color={c.goldText} />
            <Text style={styles.cuantas}>{cuantas}</Text>
            <Icon name="chevron" size={16} color={c.chevron} />
          </PressableScale>
        );
      })}
    </>
  );
}

const useStyles = makeStyles(c => ({
  lleno: { flex: 1 },
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 18, marginTop: 24 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 14, lineHeight: 20, marginTop: 4 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, padding: 14, borderRadius: radius.md, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
  ruta: { color: c.textStrong, fontFamily: font.semibold, fontSize: 15 },
  dia: { color: c.muted, fontFamily: font.regular, fontSize: 13, marginTop: 1 },
  cuantas: { color: c.goldText, fontFamily: font.bold, fontSize: 14 },
}));
