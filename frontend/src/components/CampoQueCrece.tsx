/**
 * Campo para elegir de una lista escribiendo. Al tocarlo no abre otra ventana:
 * el mismo campo sube, se ensancha y se vuelve el buscador (elemento
 * compartido), con las opciones debajo que se van filtrando con lo escrito. Al
 * elegir o cerrar vuelve a su sitio con lo elegido.
 *
 * Con pocas opciones no hay nada que buscar (`sinBuscador`): crece cerca de
 * donde está, sin teclado, y cada fila puede llevar dibujo, detalle y precio.
 *
 * El que crece se dibuja en un <Modal> encima del original, que mientras tanto
 * queda invisible. Un solo valor (0 en su sitio, 1 arriba) lo mueve todo.
 *
 * El ScrollView de la pantalla donde esté necesita keyboardShouldPersistTaps
 * ="handled": aunque el Modal va encima, los toques pasan primero por él.
 */
import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, interpolate, interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { font, makeStyles, radius, useTheme } from '../theme';
import type { OpcionDropdown } from './Dropdown';
import { useReducirMovimiento } from './escaparate/movimiento';
import { tomarTeclado } from './EspacioTeclado';
import Icon, { IconName } from './Icon';
import { normalizar } from './ResultadosBusqueda';

const DURACION = 300;
const ALTO_ARRIBA = 54;
const ALTO_FILA = 50;
const ALTO_FILA_DETALLE = 66;
/** Lo que se corre el texto para darle sitio a la lupa. */
const LUPA = 30;
const MARGEN = 16;

/** `salida`: de dónde salió; al volver, `y` puede ser otra. */
type Caja = { x: number; y: number; ancho: number; alto: number; salida: number };

/** Letras que hay que cambiar para que `a` sea como empieza `b` («rioacha» → «riohacha»: 1). */
function letrasDeDiferencia(a: string, b: string): number {
  let fila = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i];
    for (let j = 1; j <= b.length; j++) {
      nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    fila = nueva;
  }
  return Math.min(...fila);
}

/** Las que se parecen a lo escrito: primero las que empiezan así, luego las que lo traen y al final las mal escritas. */
export function parecidas<T extends string>(opciones: OpcionDropdown<T>[], texto: string): OpcionDropdown<T>[] {
  const t = normalizar(texto).trim();
  if (!t) return opciones;
  const errores = t.length >= 7 ? 2 : t.length >= 4 ? 1 : 0;
  const puesto = (o: OpcionDropdown<T>) => {
    const nombre = normalizar(o.label);
    if (nombre.startsWith(t)) return 0;
    if (nombre.includes(` ${t}`)) return 1;
    if (nombre.includes(t)) return 2;
    return errores && letrasDeDiferencia(t, nombre) <= errores ? 3 : 9;
  };
  return opciones
    .filter(o => o.value !== '')
    .map(o => ({ o, p: puesto(o) }))
    .filter(x => x.p < 9)
    .sort((a, b) => a.p - b.p)
    .map(x => x.o);
}

/** `derecha`: lo que va al final de la fila (un precio); null mientras llega. */
export type OpcionCampo<T extends string> = OpcionDropdown<T> & { icono?: IconName; detalle?: string; derecha?: string | null };

type Props<T extends string> = {
  /** null: todavía no se elige. */
  valor: T | null;
  /** La de valor '' («Cualquiera») solo sale sin escribir nada. */
  opciones: OpcionCampo<T>[];
  onChange: (valor: T) => void;
  /** Qué es, para el lector de pantalla («Sale de»). */
  titulo: string;
  /** Lo que invita a escribir (o a elegir) cuando está arriba. */
  pregunta: string;
  /** Lo que dice el campo mientras no hay nada elegido. */
  placeholder?: string;
  sinBuscador?: boolean;
};

export default function CampoQueCrece<T extends string>({ valor, opciones, onChange, titulo, pregunta, placeholder = 'Elige', sinBuscador = false }: Props<T>) {
  const { c } = useTheme();
  const styles = useStyles();
  const reducido = useReducirMovimiento();
  const { width, height } = useWindowDimensions();
  const insets = useContext(SafeAreaInsetsContext);
  const campo = useRef<View>(null);
  const entrada = useRef<TextInput>(null);
  const [caja, setCaja] = useState<Caja | null>(null);
  const [tapado, setTapado] = useState(false);
  const [texto, setTexto] = useState('');
  const [arribaTeclado, setArribaTeclado] = useState<number | null>(null);
  const cerrando = useRef(false);
  const espera = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const p = useSharedValue(0);
  const altoFinal = useSharedValue(0);

  const elegida = opciones.find(o => o.value === valor);
  const seleccion = elegida?.label ?? placeholder;
  const estiloValor = [styles.valor, !elegida && (sinBuscador ? styles.porElegir : styles.placeholder)];
  const filas: OpcionCampo<T>[] = useMemo(() => parecidas(opciones, texto), [opciones, texto]);
  const altoFila = opciones.some(o => o.detalle) ? ALTO_FILA_DETALLE : ALTO_FILA;

  const arriba = (insets?.top ?? 0) + 12;
  const libre = (arribaTeclado ?? height - (insets?.bottom ?? 0)) - arriba - MARGEN;
  const alto = Math.min(libre, ALTO_ARRIBA + Math.max(filas.length, 1) * altoFila + 10);
  // Sin teclado no hace falta subir hasta el borde: queda lo más cerca que quepa del campo.
  const techo = sinBuscador && caja ? Math.max(arriba, Math.min(caja.salida, arriba + libre - alto)) : arriba;
  const duracion = reducido ? 0 : DURACION;

  useEffect(() => () => clearTimeout(espera.current), []);

  useEffect(() => {
    if (!caja) return;
    // La app de atrás no se encoge con este teclado: al cerrar se veía media pantalla vacía.
    const soltar = tomarTeclado();
    const abre = Keyboard.addListener('keyboardDidShow', e => setArribaTeclado(e.endCoordinates.screenY));
    const cierra = Keyboard.addListener('keyboardDidHide', () => setArribaTeclado(null));
    return () => {
      soltar();
      abre.remove();
      cierra.remove();
    };
  }, [caja]);

  // Con menos resultados la caja se encoge, y con el teclado no pasa de él.
  useEffect(() => {
    if (!caja || cerrando.current) return;
    altoFinal.value = p.value === 0 ? alto : withTiming(alto, { duration: reducido ? 0 : 180, easing: Easing.out(Easing.quad) });
  }, [caja, alto, altoFinal, p, reducido]);

  function abrir() {
    if (!sinBuscador || !Keyboard.isVisible()) {
      crecer();
      return;
    }
    // Venía de escribir una nota: al bajar el teclado este campo se mueve, y hay que salir de donde quede.
    clearTimeout(espera.current);
    const baja = Keyboard.addListener('keyboardDidHide', () => {
      baja.remove();
      clearTimeout(espera.current);
      espera.current = setTimeout(crecer, 60);
    });
    espera.current = setTimeout(() => {
      baja.remove();
      crecer();
    }, 500);
    Keyboard.dismiss();
  }

  function crecer() {
    campo.current?.measureInWindow((x, y, ancho, altoCampo) => {
      cerrando.current = false;
      p.value = 0;
      setTexto('');
      setCaja({ x, y, ancho, alto: altoCampo, salida: y });
    });
  }

  function alMostrarse() {
    setTapado(true);
    p.value = withTiming(1, { duration: duracion, easing: Easing.out(Easing.cubic) });
    if (sinBuscador) return;
    // El teclado, cuando ya va llegando: antes traba el movimiento.
    espera.current = setTimeout(() => entrada.current?.focus(), duracion * 0.7);
  }

  function cerrar() {
    if (cerrando.current) return;
    cerrando.current = true;
    clearTimeout(espera.current);
    Keyboard.dismiss();
    // Lo elegido puede haber corrido el campo (debajo aparece algo): se mide cuando ya está en su nuevo sitio.
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        campo.current?.measureInWindow((x, y, ancho, altoCampo) => {
          setCaja(antes => antes && { ...antes, x, y, ancho, alto: altoCampo });
          volver();
        }),
      ),
    );
  }

  function volver() {
    // Al terminar de verdad y no con un reloj: el teclado al bajar la atrasa y se veían los dos campos.
    p.value = withTiming(0, { duration: duracion * 0.85, easing: Easing.inOut(Easing.cubic) }, termino => {
      if (termino) scheduleOnRN(alVolver);
    });
  }

  /** Ya está en su sitio: primero vuelve el original y luego se quita el de encima, sin parpadeo. */
  function alVolver() {
    setTapado(false);
    espera.current = setTimeout(() => {
      setCaja(null);
      setArribaTeclado(null);
    }, 50);
  }

  function elegir(v: T) {
    if (cerrando.current) return;
    if (v !== valor) onChange(v);
    cerrar();
  }

  const desde = caja ?? { x: 0, y: 0, ancho: 0, alto: 0, salida: 0 };
  const estiloFondo = useAnimatedStyle(() => ({ opacity: p.value }));
  const estiloCaja = useAnimatedStyle(() => ({
    left: interpolate(p.value, [0, 1], [desde.x, MARGEN]),
    top: interpolate(p.value, [0, 1], [desde.y, techo]),
    width: interpolate(p.value, [0, 1], [desde.ancho, width - MARGEN * 2]),
    height: interpolate(p.value, [0, 1], [desde.alto, altoFinal.value]),
    borderColor: interpolateColor(p.value, [0, 1], [c.borderStrong, c.accent]),
  }));
  const estiloArriba = useAnimatedStyle(() => ({ height: interpolate(p.value, [0, 1], [desde.alto - 2, ALTO_ARRIBA]) }));
  const estiloLupa = useAnimatedStyle(() => ({ width: sinBuscador ? 0 : interpolate(p.value, [0, 1], [0, LUPA]), opacity: p.value }));
  const estiloSale = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0, 0.5], [1, 0], 'clamp') }));
  const estiloEntra = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0.4, 1], [0, 1], 'clamp') }));

  /** Lo que se ve en el campo cerrado. */
  const contenido = (
    <>
      {!!elegida?.icono && <Icon name={elegida.icono} size={24} color={c.goldText} strokeWidth={2} />}
      <Text style={[...estiloValor, !!elegida?.icono && styles.conIcono]} numberOfLines={1}>
        {seleccion}
        {!!elegida?.detalle && <Text style={styles.detalle}>{`   ${elegida.detalle}`}</Text>}
      </Text>
    </>
  );

  return (
    <>
      <View ref={campo} collapsable={false} style={[styles.sitio, tapado && styles.tapado]}>
        <TouchableOpacity style={styles.campo} activeOpacity={0.7} onPress={abrir} accessibilityRole="button" accessibilityLabel={`${titulo}: ${seleccion}`}>
          {contenido}
          <Text style={styles.caret}>▾</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={!!caja} transparent statusBarTranslucent navigationBarTranslucent animationType="none" onShow={alMostrarse} onRequestClose={cerrar}>
        <Animated.View style={[styles.fondo, estiloFondo]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={cerrar} accessibilityRole="button" accessibilityLabel="Cerrar" />
        </Animated.View>

        <Animated.View style={[styles.caja, estiloCaja]}>
          <Animated.View style={[styles.arriba, estiloArriba]}>
            <Animated.View style={[styles.lupa, estiloLupa]}>
              <Icon name="lupa" size={20} color={c.goldText} strokeWidth={2.2} />
            </Animated.View>
            <View style={styles.lleno}>
              <Animated.View style={[styles.encima, estiloSale]} pointerEvents="none">
                {contenido}
              </Animated.View>
              <Animated.View style={estiloEntra}>
                {sinBuscador ? (
                  <Text style={styles.pregunta} numberOfLines={1}>{pregunta}</Text>
                ) : <TextInput
                  ref={entrada}
                  style={styles.entrada}
                  value={texto}
                  onChangeText={setTexto}
                  placeholder={pregunta}
                  placeholderTextColor={c.mutedSoft}
                  accessibilityLabel={pregunta}
                  autoCorrect={false}
                  returnKeyType="done"
                  submitBehavior="submit"
                  onSubmitEditing={() => (texto.trim() && filas.length ? elegir(filas[0].value) : cerrar())}
                  maxLength={40}
                />}
              </Animated.View>
            </View>
            <View style={styles.derecha}>
              <Animated.View style={[styles.encimaDerecha, estiloSale]} pointerEvents="none">
                <Text style={styles.caret}>▾</Text>
              </Animated.View>
              <Animated.View style={estiloEntra}>
                <TouchableOpacity style={styles.equis} onPress={() => (texto ? setTexto('') : cerrar())} accessibilityRole="button" accessibilityLabel={texto ? 'Borrar lo escrito' : sinBuscador ? 'Cerrar las opciones' : 'Cerrar el buscador'}>
                  <Icon name="cerrar" size={18} color={c.muted} />
                </TouchableOpacity>
              </Animated.View>
            </View>
          </Animated.View>

          <Animated.View style={[styles.lista, estiloEntra]}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {filas.map(o => {
                const activa = o.value === valor;
                return (
                  <TouchableOpacity key={o.value} style={[styles.fila, { height: altoFila }]} onPress={() => elegir(o.value)} accessibilityRole="radio" accessibilityState={{ selected: activa }} accessibilityLabel={[o.label, o.detalle, o.derecha].filter(Boolean).join('. ')}>
                    {!!o.icono && <Icon name={o.icono} size={28} color={activa ? c.goldText : c.text} strokeWidth={activa ? 2.2 : 1.8} />}
                    <View style={styles.lleno}>
                      <Text style={[styles.filaTxt, activa && styles.filaTxtOn]} numberOfLines={1}>
                        {o.label}
                      </Text>
                      {!!o.detalle && <Text style={styles.detalle} numberOfLines={1}>{o.detalle}</Text>}
                    </View>
                    {o.derecha === null && <ActivityIndicator size="small" color={c.accent} />}
                    {!!o.derecha && <Text style={styles.precio}>{o.derecha}</Text>}
                    {activa && <Icon name="check" size={18} color={c.goldText} strokeWidth={2.6} />}
                  </TouchableOpacity>
                );
              })}
              {!filas.length && (
                <View style={styles.fila}>
                  <Text style={styles.nada}>No encontramos «{texto.trim()}»</Text>
                </View>
              )}
            </ScrollView>
          </Animated.View>
        </Animated.View>
      </Modal>
    </>
  );
}

const useStyles = makeStyles(c => ({
  sitio: { marginBottom: 14 },
  tapado: { opacity: 0 },
  campo: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 52,
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    backgroundColor: c.surface,
  },
  valor: { flex: 1, fontSize: 16, color: c.textStrong, fontFamily: font.regular },
  placeholder: { color: c.mutedSoft },
  porElegir: { fontFamily: font.semibold },
  conIcono: { marginLeft: 10, fontFamily: font.semibold },
  detalle: { fontSize: 14, color: c.muted, fontFamily: font.regular },
  pregunta: { fontSize: 17, color: c.textStrong, fontFamily: font.display },
  precio: { fontSize: 17, color: c.textStrong, fontFamily: font.display },
  caret: { fontSize: 14, color: c.muted, marginLeft: 8 },
  fondo: { ...StyleSheet.absoluteFill, backgroundColor: c.scrim },
  caja: { position: 'absolute', borderWidth: 1, borderRadius: radius.md, backgroundColor: c.surface, overflow: 'hidden' },
  arriba: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 },
  lupa: { overflow: 'hidden' },
  lleno: { flex: 1, justifyContent: 'center' },
  encima: { ...StyleSheet.absoluteFill, flexDirection: 'row', alignItems: 'center' },
  entrada: { height: 48, padding: 0, fontSize: 16, color: c.textStrong, fontFamily: font.regular },
  derecha: { minWidth: 20, alignItems: 'flex-end', justifyContent: 'center' },
  encimaDerecha: { position: 'absolute', right: 0 },
  equis: { width: 44, height: 44, marginRight: -12, alignItems: 'center', justifyContent: 'center' },
  lista: { flex: 1, borderTopWidth: 1, borderTopColor: c.border },
  fila: { height: ALTO_FILA, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
  filaTxt: { fontSize: 16, color: c.text, fontFamily: font.regular },
  filaTxtOn: { color: c.goldText, fontFamily: font.bold },
  nada: { flex: 1, fontSize: 15, color: c.muted, fontFamily: font.regular },
}));
