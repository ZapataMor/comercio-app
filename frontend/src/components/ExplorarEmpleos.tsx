/**
 * Empleos del cliente (Explorar → «Empleos»): vacantes de trabajo en la
 * ciudad, primero las más recientes. Búsqueda, pestañas por área y un toque
 * abre el detalle, donde se toca «Me postulo». Arriba, quien contrata publica
 * su vacante y quien ya se postuló ve sus postulaciones.
 */
import ImagenConCarga from './ImagenConCarga';
import CargaMascota from './mascota/CargaMascota';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { AREAS_EMPLEO, areaEmpleo, jornadaTexto, publicadaTexto, salarioTexto } from '../empleos';
import { AreaEmpleo, EmpleoResumen, getEmpleos, imagenUrl } from '../api';
import { useAuth } from '../AuthContext';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { Objetivo } from '../tutorial/Objetivo';
import { useExigirCuenta } from '../useExigirCuenta';
import { useLectura } from '../useLectura';
import { useRefrescarPaginas } from '../refrescarPaginas';
import { usePolling } from '../usePolling';
import { FadeInView, PressableScale } from './anim';
import { useDesplazarCatalogo } from './BarraCatalogo';
import { FilaCruce, useCruceLista } from './CruceLista';
import Icon from './Icon';
import { BordeDestello } from './BordeDestello';

/** Espera tras dejar de teclear antes de buscar (ms). */
const ESPERA_BUSQUEDA = 350;

type Props = { navigation: NativeStackNavigationProp<RootStackParamList> };

export default function ExplorarEmpleos({ navigation }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { alDesplazar, espacioAbajo } = useDesplazarCatalogo();
  const { auth } = useAuth();
  // Sin cuenta también se ve (vacío = petición sin sesión).
  const token = auth?.token ?? '';
  const exigirCuenta = useExigirCuenta();
  const [empleos, setEmpleos] = useState<EmpleoResumen[]>([]);
  const [area, setArea] = useState<AreaEmpleo | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pagina, setPagina] = useState(1);
  const [ultimaPagina, setUltimaPagina] = useState(1);
  // Solo vale la respuesta de la última petición (una búsqueda vieja no pisa la nueva).
  const turnoRef = useRef(0);
  const refrescarPaginas = useRefrescarPaginas();
  const ultimaBusqueda = useRef('');

  const pintarFila = (item: EmpleoResumen, index: number) => (
    <TarjetaEmpleo
      empleo={item}
      index={index}
      onPress={() => navigation.navigate('Empleo', { id: item.id, titulo: item.titulo })}
    />
  );
  // Entre categorías las listas se cruzan (crossfade).
  const { salir, entrar, ...cruce } = useCruceLista<EmpleoResumen>({ pintar: pintarFila, alDesplazar, maximo: 8 });

  const cargar = useCallback(
    (refresco = false) => {
      refresco ? setRefrescando(true) : setCargando(true);
      setError(null);
      const turno = ++turnoRef.current;
      getEmpleos(token, { area, buscar: busqueda })
        .then(p => {
          if (turno !== turnoRef.current) return;
          entrar();
          setEmpleos(p.empleos);
          setPagina(p.pagina);
          setUltimaPagina(p.ultimaPagina);
        })
        .catch(e => {
          if (turno !== turnoRef.current) return;
          // Lo que quedaba a la vista es de la otra categoría.
          if (entrar()) setEmpleos([]);
          setError(e.message);
        })
        .finally(() => {
          if (turno !== turnoRef.current) return;
          setCargando(false);
          setRefrescando(false);
        });
    },
    [token, area, busqueda, entrar],
  );

  // El teclado espera a que dejen de escribir; cambiar de pestaña es inmediato.
  useLectura(() => {
    const espera = busqueda === ultimaBusqueda.current ? 0 : ESPERA_BUSQUEDA;
    ultimaBusqueda.current = busqueda;
    const t = setTimeout(() => cargar(), espera);
    return () => clearTimeout(t);
  }, [busqueda, cargar]);

  // Alguien publicó una vacante: aparece sin tocar nada.
  usePolling(() => {
    if (cargando || refrescando || cargandoMas) return;
    const turno = turnoRef.current;
    refrescarPaginas(pagina,
      n => getEmpleos(token, { area, buscar: busqueda }, n),
      () => turno === turnoRef.current,
      respuestas => {
        const porId = new Map(respuestas.flatMap(r => r.empleos).map(e => [e.id, e]));
        setEmpleos(Array.from(porId.values()));
        setUltimaPagina(respuestas[0].ultimaPagina);
      });
  }, 60000, ['empleos']);

  function cargarMas() {
    if (cargando || refrescando || cargandoMas || pagina >= ultimaPagina) return;
    setCargandoMas(true);
    const turno = ++turnoRef.current;
    getEmpleos(token, { area, buscar: busqueda }, pagina + 1)
      .then(p => {
        if (turno !== turnoRef.current) return;
        setEmpleos(prev => {
          const vistos = new Set(prev.map(x => x.id));
          return [...prev, ...p.empleos.filter(x => !vistos.has(x.id))];
        });
        setPagina(p.pagina);
        setUltimaPagina(p.ultimaPagina);
      })
      .catch(e => setError(e.message))
      .finally(() => setCargandoMas(false));
  }

  function elegirArea(nueva: AreaEmpleo | null) {
    if (nueva === area) return;
    salir(empleos, () => setEmpleos([]));
    setCargando(true);
    setArea(nueva);
  }

  const texto = busqueda.trim();

  return (
    <FlatList
      style={styles.container}
      showsVerticalScrollIndicator={false}
      data={empleos}
      initialNumToRender={5}
      maxToRenderPerBatch={4}
      windowSize={5}
      keyExtractor={e => String(e.id)}
      // Aire abajo para la barra de catálogos, que flota encima.
      contentContainerStyle={[{ paddingBottom: espacioAbajo + 24 }, cruce.piso]}
      onLayout={cruce.alMedir}
      onScroll={cruce.alDesplazar}
      scrollEventThrottle={16}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={refrescando} onRefresh={() => cargar(true)} colors={[c.accent]} tintColor={c.accent} />
      }
      onEndReached={cargarMas}
      onEndReachedThreshold={0.4}
      ListHeaderComponent={
        <View>
          <View style={styles.cabecera}>
            <View style={styles.filaSaludo}>
              <Text style={styles.saludo}>Empleos en Maicao</Text>
              {!!auth && (
                <TouchableOpacity hitSlop={8} onPress={() => navigation.navigate('MisPostulaciones')}>
                  <Text style={styles.enlace}>Mis postulaciones</Text>
                </TouchableOpacity>
              )}
            </View>
            <Text style={styles.titular}>Encuentra trabajo cerca</Text>
            <BordeDestello radio={24} style={styles.buscador} contenidoStyle={styles.buscadorContenido}>
              <Icon name="lupa" size={18} color={c.muted} />
              <TextInput
                style={styles.buscadorTexto}
                value={busqueda}
                onChangeText={setBusqueda}
                placeholder="Busca cajero, cocina, moto…"
                placeholderTextColor={c.mutedSoft}
                autoCapitalize="none"
                returnKeyType="search"
              />
              {busqueda.length > 0 && (
                <TouchableOpacity onPress={() => setBusqueda('')} hitSlop={10} accessibilityLabel="Borrar búsqueda">
                  <Icon name="cerrar" size={16} color={c.muted} />
                </TouchableOpacity>
              )}
            </BordeDestello>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pestanas}>
            <Pestana texto="Todas" activa={area == null} onPress={() => elegirArea(null)} />
            {AREAS_EMPLEO.map(a => (
              <Pestana key={a.valor} texto={a.texto} activa={area === a.valor} onPress={() => elegirArea(area === a.valor ? null : a.valor)} />
            ))}
          </ScrollView>

          <Objetivo id="empleos.publicar">
            <PressableScale
              style={styles.publicar}
              scaleTo={0.98}
              onPress={() => exigirCuenta('Para publicar una vacante entra con tu celular o crea tu cuenta.') && navigation.navigate('MisEmpleos')}>
              <View style={styles.publicarIcono}>
                <Icon name="maletin" size={20} color={c.accent} strokeWidth={2} />
              </View>
              <View style={styles.lleno}>
                <Text style={styles.publicarTitulo}>¿Buscas personal?</Text>
                <Text style={styles.publicarSub}>Publica tu vacante gratis y recibe postulados.</Text>
              </View>
              <Icon name="chevron" size={18} color={c.chevron} />
            </PressableScale>
          </Objetivo>

          {cruce.capa}
          {cargando && empleos.length === 0 && <CargaMascota accion="buscar" texto="Buscando empleos" />}
          {!!error && <Text style={styles.error}>{error}</Text>}
        </View>
      }
      ListEmptyComponent={
        !cargando && !error ? (
          <FilaCruce cruce={cruce}>
            <View style={styles.vacio}>
              <Icon name="maletin" size={30} color={c.chevron} />
              <Text style={styles.vacioTitulo}>
                {texto ? `No encontramos "${texto}"` : area ? 'Aún no hay vacantes en esta área' : 'Aún no hay vacantes publicadas'}
              </Text>
              {(!!texto || !!area) && (
                <TouchableOpacity hitSlop={8} onPress={() => { setBusqueda(''); elegirArea(null); }}>
                  <Text style={styles.vacioAccion}>Ver todas</Text>
                </TouchableOpacity>
              )}
            </View>
          </FilaCruce>
        ) : null
      }
      ListFooterComponent={cargandoMas ? <ActivityIndicator color={c.accent} style={styles.pieCarga} /> : null}
      renderItem={({ item, index }) => (
        <FilaCruce cruce={cruce}>
          <Objetivo id="empleos.primera" activo={index === 0}>{pintarFila(item, index)}</Objetivo>
        </FilaCruce>
      )}
    />
  );
}

function Pestana({ texto, activa, onPress }: { texto: string; activa: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable style={styles.pestana} hitSlop={{ top: 6, bottom: 6 }} accessibilityRole="tab" accessibilityState={{ selected: activa }} onPress={onPress}>
      <Text style={[styles.pestanaTxt, activa && styles.pestanaTxtActiva]}>{texto}</Text>
      <View style={[styles.pestanaMarca, activa && styles.pestanaMarcaActiva]} />
    </Pressable>
  );
}

/** Tarjeta del listado: el cargo, quién contrata y dónde, cuánto paga y la jornada. */
export const TarjetaEmpleo = React.memo(function Tarjeta({
  empleo: e,
  index,
  onPress,
}: {
  empleo: EmpleoResumen;
  index: number;
  onPress: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const area = areaEmpleo(e.area);
  const uri = imagenUrl(e.logo);
  const quien = [e.empresa, e.barrio].filter(Boolean).join(' · ');
  const pago = salarioTexto(e);
  const jornada = jornadaTexto(e.jornada);
  const publicada = publicadaTexto(e.publicada_at);

  return (
    <FadeInView delay={index < 4 ? index * 20 : 0} duration={180}>
      <PressableScale
        style={styles.tarjeta}
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityLabel={`${[e.titulo, quien, pago, jornada].filter(Boolean).join('. ')}${e.me_postule ? '. Ya te postulaste' : ''}`}
        onPress={onPress}>
        <View style={styles.tarjetaIcono}>
          {uri ? <ImagenConCarga source={{ uri }} resizeMethod="resize" style={styles.tarjetaFoto} /> : <Icon name={area.icono} size={24} color={c.textStrong} strokeWidth={1.9} />}
        </View>
        <View style={styles.lleno}>
          <View style={styles.filaTitulo}>
            <Text style={styles.titulo} numberOfLines={2}>{e.titulo}</Text>
            {e.me_postule && (
              <View style={styles.postulado}>
                <Icon name="check" size={11} color={c.success} strokeWidth={3} />
                <Text style={styles.postuladoTxt}>Postulado</Text>
              </View>
            )}
          </View>
          <Text style={styles.quien} numberOfLines={1}>{quien}</Text>
          {!!pago && <Text style={styles.pago} numberOfLines={1}>{pago}</Text>}
          <View style={styles.fila}>
            <View style={styles.etiqueta}>
              <Text style={styles.etiquetaTxt}>{jornada}</Text>
            </View>
            {!!publicada && <Text style={styles.publicada} numberOfLines={1}>{publicada}</Text>}
          </View>
        </View>
      </PressableScale>
    </FadeInView>
  );
});

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  lleno: { flex: 1 },
  cabecera: { paddingHorizontal: 20, paddingTop: 22 },
  filaSaludo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 2 },
  saludo: { color: c.muted, fontFamily: font.medium, fontSize: 14 },
  enlace: { color: c.goldText, fontFamily: font.semibold, fontSize: 13.5 },
  titular: { color: c.textStrong, fontFamily: font.display, fontSize: 26, lineHeight: 33 },
  // El borde y el fondo los pone BordeDestello.
  buscador: { height: 48, marginTop: 16 },
  buscadorContenido: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 15 },
  buscadorTexto: { flex: 1, height: '100%', paddingVertical: 0, fontSize: 15, color: c.textStrong, fontFamily: font.regular },
  pestanas: { gap: 22, paddingHorizontal: 20, marginTop: 14 },
  pestana: { paddingTop: 8 },
  pestanaTxt: { color: c.muted, fontFamily: font.medium, fontSize: 14 },
  pestanaTxtActiva: { color: c.textStrong, fontFamily: font.semibold },
  pestanaMarca: { height: 2, marginTop: 7, borderRadius: radius.pill },
  pestanaMarcaActiva: { backgroundColor: c.accent },
  publicar: {
    flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, marginTop: 18, marginBottom: 4,
    padding: 14, borderRadius: radius.lg, backgroundColor: c.surface, ...shadow.soft,
  },
  publicarIcono: { width: 38, height: 38, borderRadius: radius.sm, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  publicarTitulo: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14 },
  publicarSub: { color: c.muted, fontFamily: font.regular, fontSize: 12.5, marginTop: 1 },
  tarjeta: {
    flexDirection: 'row', gap: 12, marginHorizontal: 20, marginTop: 12, padding: 14,
    borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border,
  },
  tarjetaIcono: {
    width: 48, height: 48, borderRadius: radius.md, backgroundColor: c.surface2, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
  },
  tarjetaFoto: { width: '100%', height: '100%' },
  filaTitulo: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  titulo: { flex: 1, color: c.textStrong, fontFamily: font.semibold, fontSize: 15, lineHeight: 20 },
  // Radio = mitad del alto: con radius.pill algunos teléfonos dibujan esquinas rectas.
  postulado: {
    flexDirection: 'row', alignItems: 'center', gap: 3, height: 20, paddingHorizontal: 7, borderRadius: 10,
    backgroundColor: c.successSoft,
  },
  postuladoTxt: { color: c.success, fontFamily: font.bold, fontSize: 11 },
  quien: { color: c.text, fontFamily: font.regular, fontSize: 13, marginTop: 2 },
  pago: { color: c.goldText, fontFamily: font.bold, fontSize: 14, marginTop: 6 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  etiqueta: { height: 24, paddingHorizontal: 10, borderRadius: 12, backgroundColor: c.surface2, justifyContent: 'center' },
  etiquetaTxt: { color: c.text, fontFamily: font.medium, fontSize: 12 },
  publicada: { flexShrink: 1, color: c.muted, fontFamily: font.regular, fontSize: 12 },
  pieCarga: { marginVertical: 16 },
  vacio: { alignItems: 'center', paddingHorizontal: 32, paddingTop: 48 },
  vacioTitulo: { color: c.textStrong, fontFamily: font.semibold, fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 12 },
  vacioAccion: { color: c.goldText, fontFamily: font.semibold, fontSize: 14, marginTop: 14 },
  error: {
    color: c.danger, backgroundColor: c.dangerSoft, padding: 12, borderRadius: radius.sm,
    marginHorizontal: 20, marginTop: 16, fontFamily: font.medium,
  },
}));
