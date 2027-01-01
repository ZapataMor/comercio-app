import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getServiciosDeSeccion, ServicioDeSeccion } from '../api';
import { useAuth } from '../AuthContext';
import ErrorCarga from '../components/ErrorCarga';
import CargaMascota from '../components/mascota/CargaMascota';
import { FotoOrigen } from '../components/FotoViajera';
import { SinResultados, TarjetaServicio } from '../components/ResultadosBusqueda';
import VistaPreviaServicio from '../components/VistaPreviaServicio';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, useTheme } from '../theme';
import { useExigirCuenta } from '../useExigirCuenta';
import { useLectura } from '../useLectura';
import { REFRESCO_NEGOCIOS, usePolling } from '../usePolling';

type Props = NativeStackScreenProps<RootStackParamList, 'ServiciosSeccion'>;

/**
 * Los servicios de una sección («Técnico de aires»): los que cada negocio puso
 * en ella, se llame como se llame el negocio. Tocar uno lo abre en un modal sobre
 * la lista (su foto viaja hasta él), y desde ahí se va a su tienda, ya en él.
 */
export default function ServiciosSeccionScreen({ navigation, route }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { auth } = useAuth();
  // Sin cuenta también se ve (vacío = petición sin sesión).
  const token = auth?.token ?? '';
  const { id, nombre, buscar } = route.params;
  const [servicios, setServicios] = useState<ServicioDeSeccion[]>([]);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [ultimaPagina, setUltimaPagina] = useState(1);
  const [cargando, setCargando] = useState(true);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Solo vale la respuesta de la última petición.
  const turno = useRef(0);
  const pidiendoMas = useRef(false);
  const exigirCuenta = useExigirCuenta();
  // El servicio abierto en el modal, con la foto de su tarjeta; `fotoFuera`: ya no está en ella.
  const [previa, setPrevia] = useState<{ servicio: ServicioDeSeccion; foto: FotoOrigen } | null>(null);
  const [fotoFuera, setFotoFuera] = useState(false);
  // Se cierra antes de ir a otra pantalla: si no, su botón atrás seguiría atento.
  const cerrarPrevia = () => {
    setPrevia(null);
    setFotoFuera(false);
  };

  /** Las páginas 1 a `hasta`: la primera vez, al refrescar y en vivo (sin recortar lo que ya se ve). */
  const traer = useCallback(
    async (hasta: number) => {
      const este = ++turno.current;
      const paginas = await Promise.all(Array.from({ length: hasta }, (_, i) => getServiciosDeSeccion(token, id, i + 1)));
      if (este !== turno.current) return;
      // Uno puede salir en dos páginas si cambió de lugar entre peticiones.
      setServicios(Array.from(new Map(paginas.flatMap(p => p.servicios).map(s => [s.id, s])).values()));
      setTotal(paginas[0].total);
      setPagina(hasta);
      setUltimaPagina(paginas[0].ultimaPagina);
      setError(null);
    },
    [token, id],
  );

  const cargar = useCallback(() => {
    setError(null);
    return traer(1).catch(e => setError(messageFromError(e))).finally(() => {
      setCargando(false);
      setRefrescando(false);
    });
  }, [traer]);

  useLectura(() => {
    cargar();
  }, [cargar]);

  usePolling(() => {
    if (cargando || refrescando || pidiendoMas.current) return;
    traer(pagina).catch(() => {});
  }, REFRESCO_NEGOCIOS, ['negocio', 'catalogo', 'resenas']);

  function cargarMas() {
    if (cargando || refrescando || pidiendoMas.current || pagina >= ultimaPagina) return;
    pidiendoMas.current = true;
    setCargandoMas(true);
    const este = ++turno.current;
    getServiciosDeSeccion(token, id, pagina + 1)
      .then(p => {
        if (este !== turno.current) return;
        setServicios(prev => [...prev, ...p.servicios.filter(s => !prev.some(q => q.id === s.id))]);
        setPagina(v => v + 1);
        setUltimaPagina(p.ultimaPagina);
      })
      .catch(() => {})
      .finally(() => {
        pidiendoMas.current = false;
        setCargandoMas(false);
      });
  }

  return (
    <>
      <FlatList
        style={styles.container}
        data={servicios}
        numColumns={2}
        keyExtractor={s => String(s.id)}
        columnWrapperStyle={styles.fila}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        onEndReached={cargarMas}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={() => {
              setRefrescando(true);
              cargar();
            }}
            colors={[c.accent]}
            tintColor={c.accent}
          />
        }
        ListHeaderComponent={
          <View style={styles.cabecera}>
            <Text style={styles.titulo} accessibilityRole="header">{nombre}</Text>
            {servicios.length > 0 && (
              <Text style={styles.bajada}>
                {total === 1 ? '1 servicio' : `${total} servicios`} en Maicao. Toca uno para ver los detalles.
              </Text>
            )}
            {cargando && <CargaMascota accion="buscar" texto="Buscando servicios" />}
            {error && servicios.length === 0 ? (
              <ErrorCarga titulo="No pudimos cargar los servicios" mensaje={error} reintentar={cargar} />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !cargando && !error ? (
            <SinResultados
              titulo="Aún no hay servicios en esta sección"
              detalle="Cuando un negocio ponga aquí los suyos, los verás en esta lista."
              accion="Buscar en los negocios"
              onAccion={() => navigation.navigate('Buscar', { seccion: 'servicios', consulta: buscar ?? nombre })}
            />
          ) : null
        }
        ListFooterComponent={cargandoMas ? <ActivityIndicator color={c.accent} style={styles.pie} /> : null}
        renderItem={({ item, index }) => (
          <>
            <TarjetaServicio
              servicio={item}
              index={index}
              fotoFuera={fotoFuera && previa?.servicio.id === item.id}
              onPress={foto => setPrevia({ servicio: item, foto })}
            />
            {/* Impares: el hueco conserva el ancho de la columna. */}
            {index === servicios.length - 1 && index % 2 === 0 && <View style={styles.hueco} />}
          </>
        )}
      />
      {previa && (
        <VistaPreviaServicio
          key={previa.servicio.id}
          servicio={previa.servicio}
          foto={previa.foto}
          onFotoFuera={setFotoFuera}
          onCerrar={cerrarPrevia}
          onSolicitarCita={(servicio, elecciones) => {
            const { negocio } = previa.servicio;
            cerrarPrevia();
            if (!exigirCuenta('Para solicitar una cita entra con tu celular o crea tu cuenta. Es gratis y tarda un minuto.')) return;
            navigation.navigate('AgendarCita', { negocioId: negocio.id, negocioNombre: negocio.nombre, servicio, elecciones });
          }}
          onVerNegocio={() => {
            const { id: servicioId, negocio } = previa.servicio;
            cerrarPrevia();
            navigation.navigate('Negocio', { id: negocio.id, nombre: negocio.nombre, seccion: 'servicios', servicioId });
          }}
        />
      )}
    </>
  );
}

const useStyles = makeStyles(c => ({
  container: { flex: 1, backgroundColor: c.bg },
  cabecera: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 16 },
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 24, lineHeight: 31 },
  bajada: { color: c.muted, fontFamily: font.regular, fontSize: 14.5, lineHeight: 21, marginTop: 4 },
  fila: { gap: 12, paddingHorizontal: 20, marginBottom: 12 },
  hueco: { flex: 1 },
  pie: { marginVertical: 16 },
}));
