/**
 * Carrusel grande de la vitrina pública: un anuncio a pantalla ancha tras
 * otro, como propagandas. Cada uno muestra su foto con un acercamiento lento,
 * la frase entra deslizándose y arriba unas barras marcan cuánto falta para el
 * siguiente. Avanza solo; con el dedo se pasa al que sigue o al anterior.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  FlatList,
  ListRenderItemInfo,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { imagenUrl } from '../../api';
import { Anuncio } from '../../escaparate';
import { font, radius, useTheme } from '../../theme';
import Icon from '../Icon';
import { marca, VitrinaMark } from '../Logo';
import { Degradado, Flotar, useReducirMovimiento } from './movimiento';

/** Cuánto dura cada anuncio en pantalla. */
export const DURACION_ANUNCIO = 5200;

// Sobre la foto el texto siempre es claro, de día y de noche.
const TEXTO = '#FFFFFF';
const TEXTO_SUAVE = 'rgba(255,255,255,0.82)';
const SOMBRA = 'rgba(12,10,8,0.92)';

type Props = {
  anuncios: Anuncio[];
  ancho: number;
  alto: number;
  onAbrir: (anuncio: Anuncio) => void;
};

export default function CarruselAnuncios({ anuncios, ancho, alto, onAbrir }: Props) {
  const reducido = useReducirMovimiento();
  const lista = useRef<FlatList<Anuncio>>(null);
  const [actual, setActual] = useState(0);
  const [arrastrando, setArrastrando] = useState(false);
  const progreso = useRef(new Animated.Value(0)).current;

  // Si cambian los anuncios (recargar), vuelve al primero.
  useEffect(() => {
    setActual(0);
    lista.current?.scrollToOffset({ offset: 0, animated: false });
  }, [anuncios]);

  // La barra del anuncio actual se llena y, al llenarse, pasa al siguiente.
  useEffect(() => {
    progreso.setValue(0);
    if (reducido || arrastrando || anuncios.length < 2) return;
    const anim = Animated.timing(progreso, { toValue: 1, duration: DURACION_ANUNCIO, easing: Easing.linear, useNativeDriver: true });
    anim.start(({ finished }) => {
      if (!finished) return;
      const siguiente = (actual + 1) % anuncios.length;
      lista.current?.scrollToOffset({ offset: siguiente * ancho, animated: siguiente !== 0 });
      setActual(siguiente);
    });
    return () => anim.stop();
  }, [actual, arrastrando, reducido, anuncios.length, ancho, progreso]);

  const alSoltar = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const i = Math.round(e.nativeEvent.contentOffset.x / ancho);
      setActual(Math.max(0, Math.min(anuncios.length - 1, i)));
      setArrastrando(false);
    },
    [ancho, anuncios.length],
  );

  const pintar = useCallback(
    ({ item, index }: ListRenderItemInfo<Anuncio>) => (
      <Diapositiva anuncio={item} activo={index === actual} ancho={ancho} alto={alto} onAbrir={onAbrir} />
    ),
    [actual, ancho, alto, onAbrir],
  );

  return (
    <View style={{ width: ancho, height: alto }}>
      <FlatList
        ref={lista}
        data={anuncios}
        keyExtractor={a => a.clave}
        renderItem={pintar}
        extraData={actual}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        getItemLayout={(_, i) => ({ length: ancho, offset: ancho * i, index: i })}
        onScrollBeginDrag={() => setArrastrando(true)}
        onMomentumScrollEnd={alSoltar}
        initialNumToRender={2}
        windowSize={3}
        accessibilityLabel="Anuncios"
      />
      {/* Barras de progreso, como en las historias. */}
      <View pointerEvents="none" style={estilos.barras}>
        {anuncios.map((a, i) => {
          const estado = i < actual ? 'pasada' : i === actual ? 'actual' : 'futura';
          return (
            <View key={a.clave} style={estilos.barra}>
              {/* La key cambia con el estado: así el relleno animado no se
                  quita de una vista viva (eso cierra la app en Android). */}
              <Animated.View
                key={`${a.clave}-${estado}-${reducido}`}
                style={[
                  estilos.relleno,
                  {
                    transform: [
                      { scaleX: estado === 'actual' && !reducido ? progreso : estado === 'futura' ? 0 : 1 },
                    ],
                  },
                ]}
              />
            </View>
          );
        })}
      </View>
    </View>
  );
}

type DiapositivaProps = {
  anuncio: Anuncio;
  activo: boolean;
  ancho: number;
  alto: number;
  onAbrir: (anuncio: Anuncio) => void;
};

function Diapositiva({ anuncio, activo, ancho, alto, onAbrir }: DiapositivaProps) {
  const { c } = useTheme();
  const reducido = useReducirMovimiento();
  // Acercamiento lento de la foto y entrada del texto, cada vez que le toca.
  const acercar = useRef(new Animated.Value(0)).current;
  const entrada = useRef(new Animated.Value(0)).current;
  const [fallo, setFallo] = useState(false);
  const uri = fallo ? undefined : imagenUrl(anuncio.imagen);

  useEffect(() => {
    if (!activo) return;
    if (reducido) {
      acercar.setValue(0);
      entrada.setValue(1);
      return;
    }
    acercar.setValue(0);
    entrada.setValue(0);
    const anim = Animated.parallel([
      Animated.timing(acercar, { toValue: 1, duration: DURACION_ANUNCIO + 800, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(entrada, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [activo, reducido, acercar, entrada]);

  const escala = acercar.interpolate({ inputRange: [0, 1], outputRange: [1.02, 1.16] });
  const corrimiento = acercar.interpolate({ inputRange: [0, 1], outputRange: [0, -ancho * 0.04] });
  const aparecer = (desde: number, hasta: number, distancia = 22) => ({
    opacity: entrada.interpolate({ inputRange: [0, desde, hasta, 1], outputRange: [0, 0, 1, 1] }),
    transform: [{ translateY: entrada.interpolate({ inputRange: [0, desde, hasta, 1], outputRange: [distancia, distancia, 0, 0] }) }],
  });

  const etiqueta = [anuncio.rotulo, anuncio.frase, anuncio.titulo, anuncio.detalle, anuncio.precio].filter(Boolean).join('. ');

  return (
    <Pressable
      style={[estilos.diapositiva, { width: ancho, height: alto }]}
      onPress={() => onAbrir(anuncio)}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityHint={anuncio.destino.name === 'Login' ? 'Abre la pantalla para entrar' : 'Abre el detalle'}>
      {uri ? (
        <Animated.Image
          source={{ uri }}
          onError={() => setFallo(true)}
          resizeMode="cover"
          // Decodificada al tamaño de la diapositiva, no completa (ver Foto en EscaparateScreen).
          resizeMethod="resize"
          style={[StyleSheet.absoluteFill, { transform: [{ scale: escala }, { translateX: corrimiento }] }]}
        />
      ) : (
        // Sin foto: fondo de marca con el ícono grande flotando.
        <View style={[StyleSheet.absoluteFill, estilos.sinFoto, { backgroundColor: c.header }]}>
          <View style={[estilos.halo, { backgroundColor: c.accent }]} />
          <Flotar altura={10} duracion={2200}>
            {anuncio.clave === 'bienvenida' ? (
              <VitrinaMark size={104} />
            ) : (
              <View style={[estilos.iconoGrande, { borderColor: c.accent }]}>
                <Icon name={anuncio.icono} size={54} color={c.accent} strokeWidth={1.4} />
              </View>
            )}
          </Flotar>
        </View>
      )}
      <Degradado arriba="rgba(12,10,8,0.55)" abajo={SOMBRA} medio={0.32} />

      <View style={estilos.texto}>
        <Animated.View style={[estilos.rotulo, { backgroundColor: c.accent }, aparecer(0, 0.4, 12)]}>
          <Text style={[estilos.rotuloTexto, { color: c.onAccent }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {anuncio.rotulo.toUpperCase()}
          </Text>
        </Animated.View>
        <Animated.Text style={[estilos.frase, aparecer(0.08, 0.55)]} numberOfLines={3} maxFontSizeMultiplier={1.25}>
          {anuncio.frase}
        </Animated.Text>
        <Animated.View style={aparecer(0.25, 0.75)}>
          <Text style={estilos.titulo} numberOfLines={2} maxFontSizeMultiplier={1.3}>
            {anuncio.titulo}
          </Text>
          {!!anuncio.detalle && (
            <Text style={estilos.detalle} numberOfLines={1} maxFontSizeMultiplier={1.3}>
              {anuncio.detalle}
            </Text>
          )}
        </Animated.View>
        <Animated.View style={[estilos.pie, aparecer(0.45, 1)]}>
          {!!anuncio.precio && (
            <View style={estilos.precio}>
              <Text style={[estilos.precioTexto, { color: marca.indigo }]} numberOfLines={1} maxFontSizeMultiplier={1.2}>
                {anuncio.precio}
              </Text>
            </View>
          )}
          <View style={estilos.ver}>
            <Text style={estilos.verTexto} maxFontSizeMultiplier={1.2}>
              {anuncio.destino.name === 'Login' ? 'Entrar o crear cuenta' : 'Ver'}
            </Text>
            <Icon name="chevron" size={16} color={TEXTO} strokeWidth={2.2} />
          </View>
        </Animated.View>
      </View>
    </Pressable>
  );
}

// Radios = mitad del alto en las píldoras (con radius.pill algunos teléfonos las dibujan rectas).
const ALTO_ROTULO = 26;
const ALTO_PRECIO = 38;

const estilos = StyleSheet.create({
  diapositiva: { overflow: 'hidden', backgroundColor: marca.indigo },
  barras: { position: 'absolute', top: 12, left: 16, right: 16, flexDirection: 'row', gap: 5 },
  barra: { flex: 1, height: 3, borderRadius: 1.5, backgroundColor: 'rgba(255,255,255,0.32)', overflow: 'hidden' },
  relleno: { flex: 1, backgroundColor: '#FFFFFF', transformOrigin: 'left' },
  // El ícono va arriba: abajo queda el texto del anuncio.
  sinFoto: { alignItems: 'center', justifyContent: 'flex-start', paddingTop: 44 },
  halo: { position: 'absolute', width: 220, height: 220, borderRadius: 110, opacity: 0.14, top: 14 },
  iconoGrande: { width: 112, height: 112, borderRadius: 56, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  texto: { position: 'absolute', left: 20, right: 20, bottom: 26 },
  rotulo: { alignSelf: 'flex-start', height: ALTO_ROTULO, borderRadius: ALTO_ROTULO / 2, paddingHorizontal: 12, justifyContent: 'center', marginBottom: 12 },
  rotuloTexto: { fontFamily: font.bold, fontSize: 11, letterSpacing: 1.1 },
  frase: { color: TEXTO, fontFamily: font.display, fontSize: 30, lineHeight: 36, marginBottom: 10 },
  titulo: { color: TEXTO, fontFamily: font.semibold, fontSize: 17, lineHeight: 22 },
  detalle: { color: TEXTO_SUAVE, fontFamily: font.regular, fontSize: 14, marginTop: 3 },
  pie: { flexDirection: 'row', alignItems: 'center', marginTop: 16, gap: 12 },
  precio: { height: ALTO_PRECIO, borderRadius: ALTO_PRECIO / 2, paddingHorizontal: 16, backgroundColor: marca.arena, justifyContent: 'center', maxWidth: '62%' },
  precioTexto: { fontFamily: font.extra, fontSize: 15 },
  ver: { flexDirection: 'row', alignItems: 'center', gap: 2, height: ALTO_PRECIO, paddingHorizontal: 14, borderRadius: radius.lg, borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)' },
  verTexto: { color: TEXTO, fontFamily: font.semibold, fontSize: 14 },
});
