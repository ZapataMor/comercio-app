/**
 * Viajes programados: quién sale, qué día y cuántos cupos le quedan. Arriba se
 * elige carros a otra ciudad o camiones, la ruta y el día (cada día dice
 * cuántos viajes tiene). Primero van los que ya aparté. Se ve sin cuenta; para
 * apartar hay que entrar. El conductor publica los suyos desde aquí.
 */
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useRef, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { getMisSalidas, getSalidas, Salida } from '../api';
import { useAuth } from '../AuthContext';
import { PressableScale } from '../components/anim';
import { Dropdown } from '../components/Dropdown';
import ErrorCarga from '../components/ErrorCarga';
import Icon from '../components/Icon';
import CargaMascota from '../components/mascota/CargaMascota';
import MascotaVacia from '../components/mascota/MascotaVacia';
import SelectorSegmentos from '../components/SelectorSegmentos';
import TarjetaSalida from '../components/TarjetaSalida';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { diasParaElegir, diaTexto } from '../salidas';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useLecturaEnFoco } from '../useLectura';
import { usePolling } from '../usePolling';

type Props = NativeStackScreenProps<RootStackParamList, 'Salidas'>;

const CUALQUIERA = '';

export default function SalidasScreen({ navigation, route }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth?.token ?? '';
  const [tipo, setTipo] = useState<'personas' | 'carga'>(route.params?.tipo ?? 'personas');
  const [origen, setOrigen] = useState(CUALQUIERA);
  const [destino, setDestino] = useState(CUALQUIERA);
  const [fecha, setFecha] = useState<string | null>(null);
  const [salidas, setSalidas] = useState<Salida[] | null>(null);
  const [dias, setDias] = useState<Record<string, number>>({});
  const [municipios, setMunicipios] = useState<string[]>([]);
  const [mias, setMias] = useState<Salida[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refrescando, setRefrescando] = useState(false);
  const pedido = useRef(0);

  const cargar = useCallback(() => {
    // Si cambia el filtro mientras carga, la respuesta vieja no pisa la nueva.
    const este = ++pedido.current;
    if (token) {
      getMisSalidas(token)
        .then(r => setMias(r.apartadas.filter(s => s.estado !== 'terminada')))
        .catch(() => {});
    }
    return getSalidas(token, { tipo, origen, destino, fecha })
      .then(r => {
        if (este !== pedido.current) return;
        setSalidas(r.salidas);
        setDias(r.dias);
        setMunicipios(r.municipios);
        setError(null);
      })
      .catch(e => este === pedido.current && setError(messageFromError(e)));
  }, [token, tipo, origen, destino, fecha]);

  // Sin devolver la promesa: React la tomaría por la función de limpieza.
  useLecturaEnFoco(useCallback(() => void cargar(), [cargar]));
  usePolling(cargar, 30000, ['salidas']);

  const opciones = [{ value: CUALQUIERA, label: 'Cualquiera' }, ...municipios.map(m => ({ value: m, label: m }))];
  const abrir = (s: Salida) => navigation.navigate('Salida', { id: s.id });
  const filtrado = !!(fecha || origen || destino);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contenido}
      refreshControl={
        <RefreshControl
          refreshing={refrescando}
          onRefresh={() => {
            setRefrescando(true);
            cargar().finally(() => setRefrescando(false));
          }}
          colors={[c.accent]}
          tintColor={c.accent}
        />
      }>
      <SelectorSegmentos
        valor={tipo}
        opciones={[
          { valor: 'personas', texto: 'A otra ciudad', icono: 'carro' },
          { valor: 'carga', texto: 'Camiones', icono: 'camion' },
        ]}
        onCambiar={t => {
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
          <Dropdown valor={origen} opciones={opciones} onChange={setOrigen} />
        </View>
        <View style={styles.lleno}>
          <Text style={styles.etiqueta}>Va para</Text>
          <Dropdown valor={destino} opciones={opciones} onChange={setDestino} />
        </View>
      </View>

      <Text style={styles.etiqueta}>¿Qué día?</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.dias} contentContainerStyle={styles.diasContenido}>
        <Dia texto="Todos" activo={fecha === null} onPress={() => setFecha(null)} />
        {diasParaElegir(dias).map(d => (
          <Dia key={d} texto={diaTexto(d)} viajes={dias[d] ?? 0} activo={fecha === d} onPress={() => setFecha(d)} />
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
      {error && !salidas ? (
        <ErrorCarga mensaje={error} reintentar={cargar} />
      ) : !salidas ? (
        <CargaMascota accion="ruta" texto="Buscando viajes" compacto />
      ) : salidas.length === 0 ? (
        <View style={styles.vacio}>
          <MascotaVacia objeto={tipo === 'personas' ? 'carro' : 'camion'} />
          <Text style={styles.vacioTitulo}>{filtrado ? 'No hay viajes con esos datos' : 'Todavía no hay viajes programados'}</Text>
          <Text style={styles.vacioTexto}>{filtrado ? 'Prueba con otro día u otra ruta.' : 'Cuando un conductor publique uno, aparece aquí.'}</Text>
        </View>
      ) : (
        salidas.map(s => <TarjetaSalida key={s.id} salida={s} onPress={() => abrir(s)} />)
      )}

      {!!auth?.user.conductor && (
        <PressableScale style={styles.publicar} onPress={() => navigation.navigate('PublicarSalida')} accessibilityRole="button">
          <Icon name="mas" size={20} color={c.onBrand} strokeWidth={2.4} />
          <Text style={styles.publicarTxt}>Publicar un viaje</Text>
        </PressableScale>
      )}
    </ScrollView>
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
  container: { flex: 1, backgroundColor: c.bg },
  contenido: { padding: 16, paddingBottom: 40 },
  lleno: { flex: 1 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 14, marginTop: 10 },
  ruta: { flexDirection: 'row', gap: 12 },
  etiqueta: { color: c.text, fontFamily: font.semibold, fontSize: 14, marginTop: 16, marginBottom: 6 },
  dias: { marginHorizontal: -16 },
  diasContenido: { gap: 8, paddingHorizontal: 16 },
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
