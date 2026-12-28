/**
 * Actividades del cliente (Explorar → Más → «Actividades»): planes para
 * reunirse con otras personas, como salir a trotar, rodar en bicicleta, correr
 * una carrera o ir a bailoterapia. Primero lo que viene más pronto; búsqueda,
 * pestañas por tipo y un toque abre el detalle, donde se toca «Me uno».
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
import { cuposTexto, horaTexto, precioTexto, proximaTexto, tipoActividad, TIPOS_ACTIVIDAD } from '../actividades';
import { ActividadResumen, getActividades, imagenUrl, TipoActividad } from '../api';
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

export default function ExplorarActividades({ navigation }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { alDesplazar, espacioAbajo } = useDesplazarCatalogo();
  const { auth } = useAuth();
  // Sin cuenta también se ve (vacío = petición sin sesión).
  const token = auth?.token ?? '';
  const exigirCuenta = useExigirCuenta();
  const [actividades, setActividades] = useState<ActividadResumen[]>([]);
  const [tipo, setTipo] = useState<TipoActividad | null>(null);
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

  const pintarFila = (item: ActividadResumen, index: number) => (
    <TarjetaActividad
      actividad={item}
      index={index}
      onPress={() => navigation.navigate('Actividad', { id: item.id, titulo: item.titulo })}
    />
  );
  // Entre categorías las listas se cruzan (crossfade).
  const { salir, entrar, ...cruce } = useCruceLista<ActividadResumen>({ pintar: pintarFila, alDesplazar, maximo: 8 });

  const cargar = useCallback(
    (refresco = false) => {
      refresco ? setRefrescando(true) : setCargando(true);
      setError(null);
      const turno = ++turnoRef.current;
      getActividades(token, { tipo, buscar: busqueda })
        .then(p => {
          if (turno !== turnoRef.current) return;
          entrar();
          setActividades(p.actividades);
          setPagina(p.pagina);
          setUltimaPagina(p.ultimaPagina);
        })
        .catch(e => {
          if (turno !== turnoRef.current) return;
          // Lo que quedaba a la vista es de la otra categoría.
          if (entrar()) setActividades([]);
          setError(e.message);
        })
        .finally(() => {
          if (turno !== turnoRef.current) return;
          setCargando(false);
          setRefrescando(false);
        });
    },
    [token, tipo, busqueda, entrar],
  );

  // El teclado espera a que dejen de escribir; cambiar de pestaña es inmediato.
  useLectura(() => {
    const espera = busqueda === ultimaBusqueda.current ? 0 : ESPERA_BUSQUEDA;
    ultimaBusqueda.current = busqueda;
    const t = setTimeout(() => cargar(), espera);
    return () => clearTimeout(t);
  }, [busqueda, cargar]);

  // Alguien publicó una o se unió: los cupos se ven al día sin tocar nada.
  usePolling(() => {
    if (cargando || refrescando || cargandoMas) return;
    const turno = turnoRef.current;
    refrescarPaginas(pagina,
      n => getActividades(token, { tipo, buscar: busqueda }, n),
      () => turno === turnoRef.current,
      respuestas => {
        const porId = new Map(respuestas.flatMap(r => r.actividades).map(a => [a.id, a]));
        setActividades(Array.from(porId.values()));
        setUltimaPagina(respuestas[0].ultimaPagina);
      });
  }, 30000, ['actividades']);

  function cargarMas() {
    if (cargando || refrescando || cargandoMas || pagina >= ultimaPagina) return;
    setCargandoMas(true);
    const turno = ++turnoRef.current;
    getActividades(token, { tipo, buscar: busqueda }, pagina + 1)
      .then(p => {
        if (turno !== turnoRef.current) return;
        setActividades(prev => {
          const vistas = new Set(prev.map(x => x.id));
          return [...prev, ...p.actividades.filter(x => !vistas.has(x.id))];
        });
        setPagina(p.pagina);
        setUltimaPagina(p.ultimaPagina);
      })
      .catch(e => setError(e.message))
      .finally(() => setCargandoMas(false));
  }

  function elegirTipo(nuevo: TipoActividad | null) {
    if (nuevo === tipo) return;
    salir(actividades, () => setActividades([]));
    setCargando(true);
    setTipo(nuevo);
  }

  const texto = busqueda.trim();

  return (
    <FlatList
      style={styles.container}
      showsVerticalScrollIndicator={false}
      data={actividades}
      initialNumToRender={5}
      maxToRenderPerBatch={4}
      windowSize={5}
      keyExtractor={a => String(a.id)}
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
            <Text style={styles.saludo}>Actividades en Maicao</Text>
            <Text style={styles.titular}>¿Con quién sales hoy?</Text>
            <BordeDestello radio={24} style={styles.buscador} contenidoStyle={styles.buscadorContenido}>
              <Icon name="lupa" size={18} color={c.muted} />
              <TextInput
                style={styles.buscadorTexto}
                value={busqueda}
                onChangeText={setBusqueda}
                placeholder={auth ? 'Busca trote, baile, un parque…' : 'Busca trote, baile, bicicleta…'}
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
            <Pestana texto="Todas" activa={tipo == null} onPress={() => elegirTipo(null)} />
            {TIPOS_ACTIVIDAD.map(t => (
              <Pestana key={t.valor} texto={t.texto} activa={tipo === t.valor} onPress={() => elegirTipo(tipo === t.valor ? null : t.valor)} />
            ))}
          </ScrollView>

          <Objetivo id="actividades.publicar">
            <PressableScale
              style={styles.publicar}
              scaleTo={0.98}
              onPress={() => exigirCuenta('Para publicar una actividad entra con tu celular o crea tu cuenta.') && navigation.navigate('MisActividades')}>
              <View style={styles.publicarIcono}>
                <Icon name="correr" size={20} color={c.accent} strokeWidth={2} />
              </View>
              <View style={styles.lleno}>
                <Text style={styles.publicarTitulo}>¿Organizas una actividad?</Text>
                <Text style={styles.publicarSub}>Publícala gratis y la gente se une desde aquí.</Text>
              </View>
              <Icon name="chevron" size={18} color={c.chevron} />
            </PressableScale>
          </Objetivo>

          {cruce.capa}
          {cargando && actividades.length === 0 && <CargaMascota accion="agenda" texto="Buscando actividades" />}
          {!!error && <Text style={styles.error}>{error}</Text>}
        </View>
      }
      ListEmptyComponent={
        !cargando && !error ? (
          <FilaCruce cruce={cruce}>
            <View style={styles.vacio}>
              <Icon name="correr" size={30} color={c.chevron} />
              <Text style={styles.vacioTitulo}>
                {texto ? `No encontramos "${texto}"` : tipo ? 'Aún no hay actividades de este tipo' : 'Aún no hay actividades publicadas'}
              </Text>
              {(!!texto || !!tipo) && (
                <TouchableOpacity hitSlop={8} onPress={() => { setBusqueda(''); elegirTipo(null); }}>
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
          <Objetivo id="actividades.primera" activo={index === 0}>{pintarFila(item, index)}</Objetivo>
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

/** Tarjeta del listado: cuándo es lo primero que se lee, luego qué y dónde. */
export const TarjetaActividad = React.memo(function Tarjeta({
  actividad: a,
  index,
  onPress,
}: {
  actividad: ActividadResumen;
  index: number;
  onPress: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const tipo = tipoActividad(a.tipo);
  const uri = imagenUrl(a.foto);
  const cuando = [proximaTexto(a.proxima), horaTexto(a.hora)].filter(Boolean).join(' · ');
  const donde = [a.lugar, a.barrio].filter(Boolean).join(' · ');

  return (
    <FadeInView delay={index < 4 ? index * 20 : 0} duration={180}>
      <PressableScale
        style={styles.tarjeta}
        scaleTo={0.98}
        accessibilityRole="button"
        accessibilityLabel={`${[a.titulo, cuando, donde, !a.limitado && precioTexto(a.precio), cuposTexto(a)].filter(Boolean).join('. ')}${a.me_uni ? '. Ya te uniste' : ''}`}
        onPress={onPress}>
        <View style={styles.tarjetaIcono}>
          {uri ? <ImagenConCarga source={{ uri }} resizeMethod="resize" style={styles.tarjetaFoto} /> : <Icon name={tipo.icono} size={24} color={c.textStrong} strokeWidth={1.9} />}
        </View>
        <View style={styles.lleno}>
          <View style={styles.filaCuando}>
            <Text style={styles.cuando} numberOfLines={1}>{cuando}</Text>
            {a.me_uni && (
              <View style={styles.vas}>
                <Icon name="check" size={11} color={c.success} strokeWidth={3} />
                <Text style={styles.vasTxt}>Vas</Text>
              </View>
            )}
          </View>
          <Text style={styles.titulo} numberOfLines={2}>{a.titulo}</Text>
          {!!donde && <Text style={styles.donde} numberOfLines={1}>{donde}</Text>}
          <View style={styles.fila}>
            <View style={styles.etiqueta}>
              <Text style={styles.etiquetaTxt}>{tipo.texto}</Text>
            </View>
            {!a.limitado && <Text style={styles.precio}>{precioTexto(a.precio)}</Text>}
          </View>
          <Text style={styles.cupos} numberOfLines={1}>{cuposTexto(a)}</Text>
        </View>
      </PressableScale>
    </FadeInView>
  );
});

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  lleno: { flex: 1 },
  cabecera: { paddingHorizontal: 20, paddingTop: 22 },
  saludo: { color: c.muted, fontFamily: font.medium, fontSize: 14, marginBottom: 2 },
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
  filaCuando: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cuando: { flexShrink: 1, color: c.goldText, fontFamily: font.bold, fontSize: 13 },
  // Radio = mitad del alto: con radius.pill algunos teléfonos dibujan esquinas rectas.
  vas: {
    flexDirection: 'row', alignItems: 'center', gap: 3, height: 20, paddingHorizontal: 7, borderRadius: 10,
    backgroundColor: c.successSoft,
  },
  vasTxt: { color: c.success, fontFamily: font.bold, fontSize: 11 },
  titulo: { color: c.textStrong, fontFamily: font.semibold, fontSize: 15, lineHeight: 20, marginTop: 3 },
  donde: { color: c.text, fontFamily: font.regular, fontSize: 13, marginTop: 2 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 9 },
  etiqueta: { height: 24, paddingHorizontal: 10, borderRadius: 12, backgroundColor: c.surface2, justifyContent: 'center' },
  etiquetaTxt: { color: c.text, fontFamily: font.medium, fontSize: 12 },
  precio: { flexShrink: 1, color: c.textStrong, fontFamily: font.bold, fontSize: 14 },
  cupos: { color: c.muted, fontFamily: font.regular, fontSize: 12, marginTop: 7 },
  pieCarga: { marginVertical: 16 },
  vacio: { alignItems: 'center', paddingHorizontal: 32, paddingTop: 48 },
  vacioTitulo: { color: c.textStrong, fontFamily: font.semibold, fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 12 },
  vacioAccion: { color: c.goldText, fontFamily: font.semibold, fontSize: 14, marginTop: 14 },
  error: {
    color: c.danger, backgroundColor: c.dangerSoft, padding: 12, borderRadius: radius.sm,
    marginHorizontal: 20, marginTop: 16, fontFamily: font.medium,
  },
}));
