/**
 * Vista previa de un catálogo que aún no funciona (Explorar → Más →
 * «Empleos», «Transporte» y «Actividades»): cabecera, pestañas para filtrar, un aviso de «Muy pronto» y
 * tarjetas de ejemplo. No consulta la API ni abre nada: las tarjetas solo se
 * ven. Flota bajo la barra de catálogos como los demás (useDesplazarCatalogo).
 */
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { font, makeStyles, radius, useTheme } from '../theme';
import { FadeInView } from './anim';
import { useDesplazarCatalogo } from './BarraCatalogo';
import Icon, { IconName } from './Icon';

export type ElementoVistaPrevia = {
  id: string;
  /** Valor de la pestaña a la que pertenece. */
  filtro: string;
  icono: IconName;
  titulo: string;
  subtitulo: string;
  /** Chip pequeño (jornada, tipo de transporte…). */
  etiqueta: string;
  /** Lo que más importa a la vista: el pago o la tarifa. */
  destacado: string;
  pie: string;
};

type Props = {
  saludo: string;
  titular: string;
  aviso: { icono: IconName; titulo: string; texto: string };
  /** Pestañas además de «Todas». */
  filtros: { valor: string; texto: string }[];
  elementos: ElementoVistaPrevia[];
};

export default function VistaPreviaCatalogo({
  saludo,
  titular,
  aviso,
  filtros,
  elementos,
}: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { alDesplazar, espacioAbajo } = useDesplazarCatalogo();
  const [filtro, setFiltro] = useState<string | null>(null);
  const visibles = useMemo(
    () => (filtro ? elementos.filter(e => e.filtro === filtro) : elementos),
    [elementos, filtro],
  );

  return (
    <FlatList
      style={styles.container}
      data={visibles}
      keyExtractor={e => e.id}
      // Aire abajo para la barra de catálogos, que flota encima.
      contentContainerStyle={{ paddingBottom: espacioAbajo + 24 }}
      onScroll={alDesplazar}
      scrollEventThrottle={16}
      ListHeaderComponent={
        <View>
          <View style={styles.cabecera}>
            <Text style={styles.saludo}>{saludo}</Text>
            <Text style={styles.titular}>{titular}</Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.pestanas}
          >
            <Pestana
              texto="Todas"
              activa={filtro == null}
              onPress={() => setFiltro(null)}
            />
            {filtros.map(f => (
              <Pestana
                key={f.valor}
                texto={f.texto}
                activa={filtro === f.valor}
                onPress={() => setFiltro(filtro === f.valor ? null : f.valor)}
              />
            ))}
          </ScrollView>

          <View style={styles.aviso}>
            <View style={styles.avisoIcono}>
              <Icon
                name={aviso.icono}
                size={20}
                color={c.accent}
                strokeWidth={2}
              />
            </View>
            <View style={styles.lleno}>
              <View style={styles.avisoFila}>
                <Text style={styles.avisoTitulo}>{aviso.titulo}</Text>
                <View style={styles.pronto}>
                  <Text style={styles.prontoTxt}>Muy pronto</Text>
                </View>
              </View>
              <Text style={styles.avisoTexto}>{aviso.texto}</Text>
            </View>
          </View>
          <Text style={styles.ejemplos}>Así se verán (ejemplos)</Text>
        </View>
      }
      ListEmptyComponent={
        <View style={styles.vacio}>
          <Icon name={aviso.icono} size={30} color={c.chevron} />
          <Text style={styles.vacioTitulo}>
            Aún no hay nada en esta pestaña
          </Text>
        </View>
      }
      renderItem={({ item, index }) => (
        <Tarjeta elemento={item} index={index} />
      )}
    />
  );
}

function Pestana({
  texto,
  activa,
  onPress,
}: {
  texto: string;
  activa: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  return (
    <Pressable
      style={styles.pestana}
      hitSlop={{ top: 6, bottom: 6 }}
      accessibilityRole="tab"
      accessibilityState={{ selected: activa }}
      onPress={onPress}
    >
      <Text style={[styles.pestanaTxt, activa && styles.pestanaTxtActiva]}>
        {texto}
      </Text>
      <View
        style={[styles.pestanaMarca, activa && styles.pestanaMarcaActiva]}
      />
    </Pressable>
  );
}

const Tarjeta = React.memo(function Tarjeta({
  elemento: e,
  index,
}: {
  elemento: ElementoVistaPrevia;
  index: number;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <FadeInView delay={Math.min(index, 6) * 45}>
      <View
        style={styles.tarjeta}
        accessible
        accessibilityLabel={`${e.titulo}. ${e.subtitulo}. ${e.etiqueta}, ${e.destacado}. ${e.pie}`}
      >
        <View style={styles.tarjetaIcono}>
          <Icon
            name={e.icono}
            size={22}
            color={c.textStrong}
            strokeWidth={1.9}
          />
        </View>
        <View style={styles.lleno}>
          <Text style={styles.titulo} numberOfLines={2}>
            {e.titulo}
          </Text>
          <Text style={styles.subtitulo} numberOfLines={1}>
            {e.subtitulo}
          </Text>
          <View style={styles.fila}>
            <View style={styles.etiqueta}>
              <Text style={styles.etiquetaTxt}>{e.etiqueta}</Text>
            </View>
            <Text style={styles.destacado} numberOfLines={1}>
              {e.destacado}
            </Text>
          </View>
          <Text style={styles.pie} numberOfLines={1}>
            {e.pie}
          </Text>
        </View>
      </View>
    </FadeInView>
  );
});

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  lleno: { flex: 1 },
  cabecera: { paddingHorizontal: 20, paddingTop: 22 },
  saludo: {
    color: c.muted,
    fontFamily: font.medium,
    fontSize: 14,
    marginBottom: 2,
  },
  titular: {
    color: c.textStrong,
    fontFamily: font.display,
    fontSize: 26,
    lineHeight: 33,
  },
  pestanas: { gap: 22, paddingHorizontal: 20, marginTop: 14 },
  pestana: { paddingTop: 8 },
  pestanaTxt: { color: c.muted, fontFamily: font.medium, fontSize: 14 },
  pestanaTxtActiva: { color: c.textStrong, fontFamily: font.semibold },
  pestanaMarca: { height: 2, marginTop: 7, borderRadius: radius.pill },
  pestanaMarcaActiva: { backgroundColor: c.accent },
  aviso: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 20,
    marginTop: 18,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: c.surface,
    ...shadow.soft,
  },
  avisoIcono: {
    width: 38,
    height: 38,
    borderRadius: radius.sm,
    backgroundColor: c.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avisoFila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  avisoTitulo: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14 },
  avisoTexto: {
    color: c.muted,
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 2,
  },
  // Radio = mitad del alto: con radius.pill algunos teléfonos dibujan esquinas rectas.
  pronto: {
    height: 20,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: c.accentSoft,
    justifyContent: 'center',
  },
  prontoTxt: { color: c.goldText, fontFamily: font.bold, fontSize: 11 },
  ejemplos: {
    color: c.muted,
    fontFamily: font.semibold,
    fontSize: 13,
    marginHorizontal: 20,
    marginTop: 22,
  },
  tarjeta: {
    flexDirection: 'row',
    gap: 12,
    marginHorizontal: 20,
    marginTop: 12,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  tarjetaIcono: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: c.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titulo: {
    color: c.textStrong,
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 20,
  },
  subtitulo: {
    color: c.text,
    fontFamily: font.regular,
    fontSize: 13,
    marginTop: 2,
  },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  etiqueta: {
    height: 24,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: c.surface2,
    justifyContent: 'center',
  },
  etiquetaTxt: { color: c.text, fontFamily: font.medium, fontSize: 12 },
  destacado: {
    flexShrink: 1,
    color: c.goldText,
    fontFamily: font.bold,
    fontSize: 14,
  },
  pie: { color: c.muted, fontFamily: font.regular, fontSize: 12, marginTop: 8 },
  vacio: { alignItems: 'center', paddingHorizontal: 32, paddingTop: 48 },
  vacioTitulo: {
    color: c.textStrong,
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 12,
  },
}));
