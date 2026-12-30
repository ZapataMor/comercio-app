/**
 * El buscador que flota sobre los mapas: se escribe una dirección («Calle 15 #
 * 10-20»), un sitio, un barrio o un negocio, y el mapa va hasta allá sin
 * arrastrarlo. Lo entiende el servidor (App\Support\Direcciones). También va
 * dentro de una tarjeta (`enTarjeta`), que maneja el texto y si está abierta la lista.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, ScrollView, StyleProp, Text, TextInput, TouchableOpacity, useWindowDimensions, View, ViewStyle } from 'react-native';
import { buscarEnMapa, Coordenadas, LugarMapa } from '../api';
import { tituloFuera } from '../otraCiudad';
import { cuantasDesde, nombreElegido, sucursalesDe } from '../sucursales';
import { font, makeStyles, radius, useTheme } from '../theme';
import Icon, { iconoSeguro } from './Icon';

type Props = {
  /** `sucursales`: todas las de esa tienda en la ciudad (vacía si es una); `todas`: pidió verlas juntas. */
  onElegir: (lugar: LugarMapa, sucursales: LugarMapa[], todas: boolean) => void;
  /** Se borró lo escrito: quitar el pin que se había puesto. */
  onLimpiar?: () => void;
  /** Dónde está la persona, o lo que está mirando: en Riohacha, «Calle 15» es la de allá. */
  cerca?: Coordenadas;
  placeholder?: string;
  /** Un campo más de la tarjeta, sin fondo flotante ni sombra. */
  enTarjeta?: boolean;
  texto?: string;
  /** Se eligió otra sucursal tocando su pin: lo que queda escrito. */
  textoElegido?: string;
  onTexto?: (texto: string) => void;
  abierto?: boolean;
  onAbierto?: (abierto: boolean) => void;
  /** El sitio no está en la búsqueda: dejar lo escrito como su nombre. */
  onNombre?: () => void;
  style?: StyleProp<ViewStyle>;
};

export default function BuscadorMapa({ onElegir, onLimpiar, cerca, placeholder = 'Dirección, sitio o barrio', style, enTarjeta, onNombre, textoElegido, ...control }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  // En la tarjeta caben la barra de arriba, el teclado y el campo aunque el teléfono sea bajito.
  const altoLista = enTarjeta ? Math.max(96, Math.min(215, height - 645)) : 270;
  const [textoPropio, setTextoPropio] = useState('');
  const texto = control.texto ?? textoPropio;
  function setTexto(v: string) {
    setTextoPropio(v);
    control.onTexto?.(v);
  }
  useEffect(() => {
    if (textoElegido) setTextoPropio(textoElegido);
  }, [textoElegido]);
  // Al elegir, el nombre queda escrito pero la lista se cierra.
  const [abiertoPropio, setAbiertoPropio] = useState(false);
  const abierto = control.abierto ?? abiertoPropio;
  function setAbierto(v: boolean) {
    setAbiertoPropio(v);
    control.onAbierto?.(v);
  }
  const [resultados, setResultados] = useState<LugarMapa[] | null>(null);
  const [fallo, setFallo] = useState(false);
  const centro = useRef(cerca);
  centro.current = cerca;
  const consulta = texto.trim();
  // Con dos letras no se busca, salvo «D1».
  const buscando = abierto && consulta.length >= (/\d/.test(consulta) ? 2 : 3);

  useEffect(() => {
    setResultados(null);
    setFallo(false);
    if (!buscando) return;
    let vigente = true;
    const t = setTimeout(() => {
      buscarEnMapa(consulta, centro.current)
        .then(r => vigente && setResultados(r))
        .catch(() => vigente && setFallo(true));
    }, 350);
    return () => {
      vigente = false;
      clearTimeout(t);
    };
  }, [buscando, consulta]);

  function elegir(lugar: LugarMapa, todas = false) {
    const sucursales = sucursalesDe(lugar, resultados ?? []);
    Keyboard.dismiss();
    setTexto(nombreElegido(lugar, sucursales));
    setAbierto(false);
    onElegir(lugar, sucursales, todas);
  }

  function limpiar() {
    setTexto('');
    setAbierto(false);
    onLimpiar?.();
  }

  return (
    <View style={style}>
      <View style={enTarjeta ? styles.barraTarjeta : styles.barra}>
        <Icon name="lupa" size={18} color={c.muted} />
        <TextInput
          style={styles.campo}
          value={texto}
          onChangeText={v => {
            setTexto(v);
            setAbierto(true);
          }}
          onSubmitEditing={() => buscando && resultados?.[0] && elegir(resultados[0])}
          placeholder={placeholder}
          placeholderTextColor={c.mutedSoft}
          maxLength={100}
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Buscar una dirección o un sitio en el mapa"
        />
        {!!texto && (
          <TouchableOpacity onPress={limpiar} hitSlop={12} accessibilityRole="button" accessibilityLabel="Borrar la búsqueda">
            <Icon name="cerrar" size={18} color={c.muted} />
          </TouchableOpacity>
        )}
      </View>
      {buscando && (
        <View style={enTarjeta ? styles.listaTarjeta : styles.lista}>
          {!resultados && !fallo && <ActivityIndicator style={styles.cargando} color={c.accent} />}
          {fallo && <Text style={styles.nada}>No pudimos buscar. Revisa tu internet o mueve el mapa con el dedo.</Text>}
          {resultados?.length === 0 && (
            <Text style={styles.nada}>No encontramos «{consulta}». Prueba así: Calle 15 # 10-20, o mueve el mapa con el dedo.</Text>
          )}
          {!!resultados?.length && (
            <ScrollView style={{ maxHeight: altoLista }} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
              {resultados.map((r, i) => (
                <React.Fragment key={`${r.nombre}-${r.lat},${r.lng}`}>
                {!!tituloFuera(resultados, i, consulta) && <Text style={[styles.otraCiudad, i > 0 && styles.raya]}>{tituloFuera(resultados, i, consulta)}</Text>}
                {cuantasDesde(resultados, i) > 0 && (
                  <TouchableOpacity style={[styles.fila, i > 0 && styles.raya]} onPress={() => elegir(r, true)} accessibilityRole="button">
                    <Icon name="mapa" size={20} color={c.goldText} />
                    <Text style={[styles.nombre, styles.lleno]}>Ver las {cuantasDesde(resultados, i)} en el mapa</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[styles.fila, (i > 0 || cuantasDesde(resultados, i) > 0) && styles.raya]}
                  onPress={() => elegir(r)}
                  accessibilityRole="button"
                  accessibilityLabel={[r.nombre, r.detalle].filter(Boolean).join(', ')}>
                  <Icon name={iconoSeguro(r.icono)} size={20} color={c.goldText} />
                  <View style={styles.lleno}>
                    <Text style={styles.nombre} numberOfLines={1}>{r.nombre}</Text>
                    {!!r.detalle && <Text style={styles.detalle} numberOfLines={1}>{r.detalle}</Text>}
                  </View>
                </TouchableOpacity>
                </React.Fragment>
              ))}
            </ScrollView>
          )}
          {!!onNombre && (!!resultados || fallo) && (
            <TouchableOpacity
              style={[styles.fila, styles.raya]}
              onPress={() => {
                Keyboard.dismiss();
                setAbierto(false);
                onNombre();
              }}
              accessibilityRole="button">
              <Icon name="mapa" size={20} color={c.goldText} />
              <View style={styles.lleno}>
                <Text style={styles.nombre}>No está: marcarlo en el mapa</Text>
                <Text style={styles.detalle} numberOfLines={1}>Con el nombre «{consulta}»</Text>
              </View>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  lleno: { flex: 1 },
  barra: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingHorizontal: 16,
    borderRadius: 24,
    backgroundColor: c.surface,
    ...shadow.card,
  },
  barraTarjeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 54,
    marginTop: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: radius.md,
    backgroundColor: c.surface,
  },
  listaTarjeta: { marginTop: 8, borderWidth: 1, borderColor: c.border, borderRadius: radius.md, backgroundColor: c.surface },
  campo: { flex: 1, height: 48, paddingVertical: 0, color: c.textStrong, fontFamily: font.medium, fontSize: 16 },
  lista: { marginTop: 8, borderRadius: radius.md, backgroundColor: c.surface, ...shadow.card },
  cargando: { paddingVertical: 18 },
  nada: { padding: 16, color: c.text, fontFamily: font.medium, fontSize: 15, lineHeight: 21 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 16, paddingVertical: 8 },
  otraCiudad: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, color: c.textStrong, fontFamily: font.bold, fontSize: 14 },
  raya: { borderTopWidth: 1, borderTopColor: c.border },
  nombre: { color: c.textStrong, fontFamily: font.semibold, fontSize: 16 },
  detalle: { color: c.muted, fontFamily: font.regular, fontSize: 14, marginTop: 1 },
}));
