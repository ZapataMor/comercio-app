/**
 * Destacados de la vitrina pública: tarjetas grandes con foto, una tras otra,
 * con la siguiente asomándose por la derecha para invitar a deslizar. La foto
 * se acerca despacio mientras está al frente y el texto es poco: qué es, quién
 * lo ofrece y cuánto vale. Avanza solo; con el dedo se pasa a la que sigue.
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
import { Degradado, useReducirMovimiento } from './movimiento';

/** Cuánto dura cada tarjeta al frente. */
export const DURACION_ANUNCIO = 5200;

/** Margen a los lados y espacio entre tarjetas. */
const MARGEN = 20;
const ESPACIO = 10;
/** Lo que se asoma la tarjeta siguiente. */
const ASOMA = 26;

// Sobre la foto el texto siempre es claro, de día y de noche.
const TEXTO = '#FFFFFF';
const TEXTO_SUAVE = 'rgba(255,255,255,0.78)';

type Props = {
  anuncios: Anuncio[];
  /** Ancho de la pantalla. */
  ancho: number;
  /** Alto máximo de las tarjetas. */
  altoMax: number;
  onAbrir: (anuncio: Anuncio) => void;
};

export default function CarruselAnuncios({ anuncios, ancho, altoMax, onAbrir }: Props) {
  const { c } = useTheme();
  const reducido = useReducirMovimiento();
  const lista = useRef<FlatList<Anuncio>>(null);
  const [actual, setActual] = useState(0);
  const [arrastrando, setArrastrando] = useState(false);

  const unaSola = anuncios.length < 2;
  const anchoTarjeta = unaSola ? ancho - MARGEN * 2 : ancho - MARGEN - ESPACIO - ASOMA;
  const alto = Math.round(Math.min(anchoTarjeta * 1.12, altoMax));
  const paso = anchoTarjeta + ESPACIO;

  // Si cambian los anuncios (recargar), vuelve al primero.
  useEffect(() => {
    setActual(0);
    lista.current?.scrollToOffset({ offset: 0, animated: false });
  }, [anuncios]);

  // Pasa sola a la siguiente; al llegar al final, vuelve al principio.
  useEffect(() => {
    if (reducido || arrastrando || unaSola) return;
    const t = setTimeout(() => {
      const siguiente = (actual + 1) % anuncios.length;
      lista.current?.scrollToOffset({ offset: siguiente * paso, animated: true });
      setActual(siguiente);
    }, DURACION_ANUNCIO);
    return () => clearTimeout(t);
  }, [actual, arrastrando, reducido, unaSola, anuncios.length, paso]);

  const alSoltar = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const i = Math.round(e.nativeEvent.contentOffset.x / paso);
      setActual(Math.max(0, Math.min(anuncios.length - 1, i)));
      setArrastrando(false);
    },
    [paso, anuncios.length],
  );

  const pintar = useCallback(
    ({ item, index }: ListRenderItemInfo<Anuncio>) => (
      <Tarjeta anuncio={item} activo={index === actual} ancho={anchoTarjeta} alto={alto} onAbrir={onAbrir} />
    ),
    [actual, anchoTarjeta, alto, onAbrir],
  );

  return (
    <View>
      <FlatList
        ref={lista}
        data={anuncios}
        keyExtractor={a => a.clave}
        renderItem={pintar}
        extraData={actual}
        horizontal
        snapToInterval={paso}
        decelerationRate="fast"
        disableIntervalMomentum
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={estilos.contenido}
        ItemSeparatorComponent={Separador}
        getItemLayout={(_, i) => ({ length: paso, offset: paso * i, index: i })}
        onScrollBeginDrag={() => setArrastrando(true)}
        onMomentumScrollEnd={alSoltar}
        initialNumToRender={2}
        windowSize={3}
        accessibilityLabel="Destacados"
      />
      {!unaSola && (
        <View style={estilos.puntos} pointerEvents="none">
          {anuncios.map((a, i) => (
            // La key cambia con el estado: el punto se vuelve a montar en vez
            // de cambiarle el ancho y el color a una vista viva.
            <View
              key={`${a.clave}-${i === actual}`}
              style={[estilos.punto, i === actual ? [estilos.puntoActual, { backgroundColor: c.textStrong }] : { backgroundColor: c.border }]}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const Separador = () => <View style={{ width: ESPACIO }} />;

type TarjetaProps = {
  anuncio: Anuncio;
  activo: boolean;
  ancho: number;
  alto: number;
  onAbrir: (anuncio: Anuncio) => void;
};

function Tarjeta({ anuncio, activo, ancho, alto, onAbrir }: TarjetaProps) {
  const { c } = useTheme();
  const reducido = useReducirMovimiento();
  const acercar = useRef(new Animated.Value(0)).current;
  const presion = useRef(new Animated.Value(1)).current;
  const [fallo, setFallo] = useState(false);
  const uri = fallo ? undefined : imagenUrl(anuncio.imagen);
  const bienvenida = anuncio.clave === 'bienvenida';

  // La foto de la tarjeta del frente se acerca despacio.
  useEffect(() => {
    if (!activo || reducido) {
      acercar.setValue(0);
      return;
    }
    acercar.setValue(0);
    const anim = Animated.timing(acercar, { toValue: 1, duration: DURACION_ANUNCIO + 1200, easing: Easing.out(Easing.quad), useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [activo, reducido, acercar]);

  const escala = acercar.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] });
  const apretar = (a: number) => Animated.spring(presion, { toValue: a, useNativeDriver: true, speed: 40, bounciness: 4 }).start();

  const etiqueta = [anuncio.rotulo, anuncio.titulo, anuncio.detalle, anuncio.precio].filter(Boolean).join('. ');

  return (
    <Pressable
      onPress={() => onAbrir(anuncio)}
      onPressIn={() => apretar(0.97)}
      onPressOut={() => apretar(1)}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityHint={anuncio.destino.name === 'Login' ? 'Abre la pantalla para entrar' : 'Abre el detalle'}>
      <Animated.View style={[estilos.tarjeta, { width: ancho, height: alto, backgroundColor: c.header, transform: [{ scale: presion }] }]}>
        {uri ? (
          <Animated.Image
            source={{ uri }}
            onError={() => setFallo(true)}
            resizeMode="cover"
            // Decodificada al tamaño de la tarjeta, no completa (ver Foto en EscaparateScreen).
            resizeMethod="resize"
            style={[StyleSheet.absoluteFill, { transform: [{ scale: escala }] }]}
          />
        ) : (
          // Sin foto: el ícono grande y tenue, como una marca de agua.
          <View style={[StyleSheet.absoluteFill, estilos.sinFoto]}>
            {bienvenida ? (
              <VitrinaMark size={112} />
            ) : (
              <Icon name={anuncio.icono} size={120} color={c.accent} strokeWidth={0.9} />
            )}
          </View>
        )}
        <Degradado arriba="rgba(10,8,6,0.28)" abajo="rgba(10,8,6,0.9)" medio={0.3} />

        <View style={estilos.rotulo}>
          <Text style={estilos.rotuloTexto} numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {anuncio.rotulo}
          </Text>
        </View>

        <View style={estilos.texto}>
          <Text style={estilos.titulo} numberOfLines={2} maxFontSizeMultiplier={1.25}>
            {bienvenida ? anuncio.frase : anuncio.titulo}
          </Text>
          {!!anuncio.detalle && (
            <Text style={estilos.detalle} numberOfLines={1} maxFontSizeMultiplier={1.3}>
              {anuncio.detalle}
            </Text>
          )}
          <View style={estilos.pie}>
            <Text style={estilos.precio} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              {anuncio.precio ?? (bienvenida ? 'Entrar o crear cuenta' : 'Ver detalle')}
            </Text>
            <View style={estilos.flecha}>
              <Icon name="chevron" size={18} color={marca.indigo} strokeWidth={2.4} />
            </View>
          </View>
        </View>
      </Animated.View>
    </Pressable>
  );
}

const ALTO_ROTULO = 28;
const FLECHA = 40;

const estilos = StyleSheet.create({
  contenido: { paddingHorizontal: MARGEN },
  tarjeta: { borderRadius: radius.xl, overflow: 'hidden' },
  sinFoto: { alignItems: 'center', justifyContent: 'center', paddingBottom: 90, opacity: 0.9 },
  rotulo: {
    position: 'absolute',
    top: 14,
    left: 14,
    height: ALTO_ROTULO,
    borderRadius: ALTO_ROTULO / 2,
    paddingHorizontal: 12,
    justifyContent: 'center',
    backgroundColor: 'rgba(10,8,6,0.42)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.28)',
    maxWidth: '80%',
  },
  rotuloTexto: { color: TEXTO, fontFamily: font.semibold, fontSize: 12, letterSpacing: 0.3 },
  texto: { position: 'absolute', left: 18, right: 18, bottom: 18 },
  titulo: { color: TEXTO, fontFamily: font.display, fontSize: 25, lineHeight: 31, letterSpacing: -0.4 },
  detalle: { color: TEXTO_SUAVE, fontFamily: font.regular, fontSize: 14, marginTop: 4 },
  pie: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, gap: 12 },
  precio: { flex: 1, color: marca.arena, fontFamily: font.bold, fontSize: 17 },
  flecha: { width: FLECHA, height: FLECHA, borderRadius: FLECHA / 2, backgroundColor: marca.arena, alignItems: 'center', justifyContent: 'center' },
  puntos: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 5, marginTop: 14 },
  punto: { width: 6, height: 6, borderRadius: 3 },
  puntoActual: { width: 18 },
});
