/**
 * La pestaña «Programados» de Transporte: quién sale, qué día y cuántos cupos
 * le quedan. Se elige carros a otra ciudad o camiones, la ruta y el día (cada
 * día dice cuántos viajes tiene). Los que ya aparté salen arriba y no se
 * repiten abajo. Si nadie sale en esa ruta, «Avísame si sale uno». Se ve sin
 * cuenta; para apartar hay que entrar.
 *
 * Al tocar otro día, los viajes de antes y los nuevos se cruzan (crossfade).
 */
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { AvisoSalida, getSalidas, Salida } from '../api';
import { useAuth } from '../AuthContext';
import { PressableScale } from './anim';
import AvisosSalida from './AvisosSalida';
import { FilaCruce, useCruceLista } from './CruceLista';
import CampoQueCrece from './CampoQueCrece';
import ErrorCarga from './ErrorCarga';
import Icon from './Icon';
import CargaMascota from './mascota/CargaMascota';
import MascotaVacia from './mascota/MascotaVacia';
import SelectorSegmentos from './SelectorSegmentos';
import TarjetaSalida from './TarjetaSalida';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { diasParaElegir, diaTexto } from '../salidas';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useLecturaEnFoco } from '../useLectura';
import { usePolling } from '../usePolling';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList>;
  /** Los que aparté (los lee Transporte, que también los anuncia arriba). */
  mias: Salida[];
};

const CUALQUIERA = '';

/** Lo que va bajo el título: los viajes, o el aviso de que no hay. */
type Fila = Salida | { aviso: string; texto: string };

export default function SalidasProgramadas({ navigation, mias }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth?.token ?? '';
  const [tipo, setTipo] = useState<'personas' | 'carga'>('personas');
  const [origen, setOrigen] = useState(CUALQUIERA);
  const [destino, setDestino] = useState(CUALQUIERA);
  const [fecha, setFecha] = useState<string | null>(null);
  const [salidas, setSalidas] = useState<Salida[] | null>(null);
  const [dias, setDias] = useState<Record<string, number>>({});
  const [municipios, setMunicipios] = useState<string[]>([]);
  const [avisos, setAvisos] = useState<AvisoSalida[]>([]);
  const [error, setError] = useState<string | null>(null);
  /** Si lo que se ve salió con filtros: cambia con la lista, no al tocar. */
  const [filtrado, setFiltrado] = useState(false);
  const pedido = useRef(0);
  const abrir = (s: Salida) => navigation.navigate('Salida', { id: s.id });

  const pintar = (f: Fila) =>
    'aviso' in f ? (
      <View key="aviso" style={styles.vacio}>
        <MascotaVacia objeto={tipo === 'personas' ? 'carro' : 'camion'} />
        <Text style={styles.vacioTitulo}>{f.aviso}</Text>
        <Text style={styles.vacioTexto}>{f.texto}</Text>
      </View>
    ) : (
      <TarjetaSalida key={f.id} salida={f} onPress={() => abrir(f)} />
    );
  const { salir, entrar, ...cruce } = useCruceLista<Fila>({ pintar, maximo: 6, aire: 20 });
  // De un día con muchos viajes a uno con pocos, lo de abajo sube con el cruce y no de golpe.
  const { entra } = cruce;
  const altoAntes = useSharedValue(0);
  const altoLista = useRef(0);
  const estiloLista = useAnimatedStyle(() => ({ minHeight: altoAntes.value * (1 - entra.value) }));

  const cargar = useCallback(() => {
    // Si cambia el filtro mientras carga, la respuesta vieja no pisa la nueva.
    const este = ++pedido.current;
    getSalidas(token, { tipo, origen, destino, fecha })
      .then(r => {
        if (este !== pedido.current) return;
        entrar();
        setSalidas(r.salidas);
        setFiltrado(!!(fecha || origen || destino));
        setDias(r.dias);
        setMunicipios(r.municipios);
        setAvisos(r.avisos ?? []);
        setError(null);
      })
      .catch(e => {
        if (este !== pedido.current) return;
        // Los del día anterior no se quedan como si fueran del que se tocó.
        if (entrar()) setSalidas(null);
        setError(messageFromError(e));
      });
  }, [token, tipo, origen, destino, fecha, entrar]);

  useLecturaEnFoco(cargar);
  usePolling(cargar, 30000, ['salidas']);

  const opciones = [{ value: CUALQUIERA, label: 'Cualquiera' }, ...municipios.map(m => ({ value: m, label: m }))];
  const otras = salidas?.filter(s => !mias.some(m => m.id === s.id));
  const filas: Fila[] | undefined = otras?.length
    ? otras
    : otras && [
        {
          aviso: salidas?.length ? 'No hay más viajes' : filtrado ? 'No hay viajes con esos datos' : 'Todavía no hay viajes programados',
          texto: origen || destino ? 'Deja el aviso y te escribimos apenas salga uno.' : filtrado ? 'Prueba con otro día, o elige la ruta y te avisamos.' : 'Cuando un conductor publique otro, aparece aquí.',
        },
      ];

  // Sin cupos en la ruta que busca: que le avisen.
  const sinCupos = !!salidas && !salidas.some(s => s.restantes > 0);

  function elegirDia(d: string | null) {
    if (d === fecha) return;
    altoAntes.value = altoLista.current;
    salir(filas ?? [], () => setSalidas(null));
    setFecha(d);
  }

  return (
    <View style={styles.contenido}>
      <SelectorSegmentos
        valor={tipo}
        opciones={[
          { valor: 'personas', texto: 'A otra ciudad', icono: 'carro' },
          { valor: 'carga', texto: 'Camiones', icono: 'camion' },
        ]}
        onCambiar={t => {
          if (t === tipo) return;
          entrar();
          setTipo(t);
          setSalidas(null);
        }}
      />
      <Text style={styles.ayuda}>
        {tipo === 'personas' ? 'Aparta tus cupos en un carro que ya va para allá.' : 'Aparta espacio en un camión para tu carga o trasteo.'}
      </Text>

      <View style={styles.ruta}>
        <View style={styles.lleno}>
          <Text style={styles.etiqueta}>Sale de</Text>
          <CampoQueCrece titulo="Sale de" pregunta="¿De dónde sale?" valor={origen} opciones={opciones} onChange={setOrigen} />
        </View>
        <View style={styles.lleno}>
          <Text style={styles.etiqueta}>Va para</Text>
          <CampoQueCrece titulo="Va para" pregunta="¿Para dónde va?" valor={destino} opciones={opciones} onChange={setDestino} />
        </View>
      </View>

      <Text style={styles.etiqueta}>¿Qué día?</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.dias} contentContainerStyle={styles.diasContenido}>
        <Dia texto="Todos" activo={fecha === null} onPress={() => elegirDia(null)} />
        {diasParaElegir(dias).map(d => (
          <Dia key={d} texto={diaTexto(d)} viajes={dias[d] ?? 0} activo={fecha === d} onPress={() => elegirDia(d)} />
        ))}
      </ScrollView>

      {mias.length > 0 && (
        <>
          <Text style={styles.seccion}>Tus viajes apartados</Text>
          {mias.map(s => (
            <TarjetaSalida key={s.id} salida={s} onPress={() => abrir(s)} />
          ))}
        </>
      )}

      <Text style={styles.seccion}>{tipo === 'personas' ? 'Carros disponibles' : 'Camiones disponibles'}</Text>
      {cruce.capa}
      <Animated.View style={estiloLista}>
        <View
          onLayout={e => {
            altoLista.current = e.nativeEvent.layout.height;
          }}>
          <FilaCruce cruce={cruce}>
            {error && !salidas ? (
              <ErrorCarga mensaje={error} reintentar={cargar} />
            ) : !filas ? (
              <CargaMascota accion="ruta" texto="Buscando viajes" compacto />
            ) : (
              filas.map(pintar)
            )}
          </FilaCruce>
        </View>
      </Animated.View>

      <AvisosSalida avisos={avisos} onCambio={setAvisos} buscado={sinCupos && (origen || destino) ? { tipo, origen, destino, fecha } : null} />

      {!!auth?.user.conductor && (
        <PressableScale style={styles.publicar} onPress={() => navigation.navigate('PublicarSalida')} accessibilityRole="button">
          <Icon name="mas" size={20} color={c.onBrand} strokeWidth={2.4} />
          <Text style={styles.publicarTxt}>Publicar un viaje</Text>
        </PressableScale>
      )}
    </View>
  );
}

function Dia({ texto, viajes, activo, onPress }: { texto: string; viajes?: number; activo: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <PressableScale
      style={[styles.dia, { backgroundColor: activo ? c.brand : c.surface, borderColor: activo ? c.brand : c.borderStrong }]}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: activo }}
      accessibilityLabel={viajes == null ? 'Todos los días' : `${texto}, ${viajes === 1 ? '1 viaje' : `${viajes} viajes`}`}>
      <Text style={[styles.diaTxt, { color: activo ? c.onBrand : c.textStrong }]}>{texto}</Text>
      {viajes != null && (
        <Text style={[styles.diaViajes, { color: activo ? c.onBrand : viajes ? c.success : c.muted }]}>{viajes === 0 ? 'sin viajes' : viajes === 1 ? '1 viaje' : `${viajes} viajes`}</Text>
      )}
    </PressableScale>
  );
}

const useStyles = makeStyles(c => ({
  contenido: { paddingHorizontal: 20, marginTop: 14 },
  lleno: { flex: 1 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 14, marginTop: 10 },
  ruta: { flexDirection: 'row', gap: 12 },
  etiqueta: { color: c.text, fontFamily: font.semibold, fontSize: 14, marginTop: 16, marginBottom: 6 },
  dias: { marginHorizontal: -20 },
  diasContenido: { gap: 8, paddingHorizontal: 20 },
  dia: { minWidth: 78, minHeight: 54, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1 },
  diaTxt: { fontFamily: font.bold, fontSize: 14 },
  diaViajes: { fontFamily: font.medium, fontSize: 12, marginTop: 1 },
  seccion: { color: c.textStrong, fontFamily: font.display, fontSize: 18, marginTop: 24 },
  vacio: { alignItems: 'center', padding: 20, gap: 6 },
  vacioTitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 16, textAlign: 'center', marginTop: 6 },
  vacioTexto: { color: c.muted, fontFamily: font.regular, fontSize: 14, textAlign: 'center' },
  publicar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 24, paddingVertical: 15, borderRadius: radius.md, backgroundColor: c.brand },
  publicarTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
}));
