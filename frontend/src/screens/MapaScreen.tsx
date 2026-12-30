import ImagenConCarga from '../components/ImagenConCarga';
import { useLectura } from '../useLectura';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ClienteDireccion,
  Coordenadas,
  DomiciliarioMapa,
  getClienteDirecciones,
  getDomiciliariosMapa,
  getNegociosMapa,
  imagenUrl,
  LugarMapa,
  NegocioMapa,
} from '../api';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import BuscadorMapa from '../components/BuscadorMapa';
import PinesBuscados from '../components/PinesBuscados';
import Icon, { iconoSeguro } from '../components/Icon';
import { comoLlegar } from '../comoLlegar';
import {
  haceCuanto,
  MapaRef,
  MapaVitrina,
  PinDomiciliario,
  PinEntrega,
  PinNegocio,
  ZOOM,
} from '../components/Mapa';
import MenuDesplegable, {
  Almacen,
  crearAlmacen,
  OpcionCheck,
  OpcionMenu,
  useAlmacen,
} from '../components/MenuDesplegable';
import { RootStackParamList } from '../navTypes';
import SuperficieVidrio, { useTintaVidrio } from '../components/SuperficieVidrio';
import { useEstadoPantalla } from '../recordarPantallas';
import { nombreElegido } from '../sucursales';
import { font, makeStyles, radius, useTheme } from '../theme';
import { Objetivo, useObjetivo } from '../tutorial/Objetivo';
import { conservarIguales, Estado, ESTADOS, filtrarNegocios, mismoNegocio, tiposDe } from '../filtrosMapa';
import { useUbicacionApagada } from '../components/UbicacionApagada';
import { useToast } from '../Toast';
import { miUbicacion, pedirPermisoUbicacion } from '../ubicacion';
import { REFRESCO_NEGOCIOS, usePolling } from '../usePolling';

type Props = NativeStackScreenProps<RootStackParamList, 'Mapa'>;

/** nativeID del mapa: lo que se ve a través de los botones de vidrio. */
const FONDO_VIDRIO_MAPA = 'fondo-vidrio-mapa';
/** Botones redondos (mi casa, mi ubicación). */
const TAMANO_BOTON = 48;
/** Lo que ocupa la tarjeta de abajo: los botones flotantes suben por encima. */
const ALTO_TARJETA = 170;

type Seleccion =
  | { tipo: 'negocio'; item: NegocioMapa }
  | { tipo: 'domiciliario'; item: DomiciliarioMapa }
  | { tipo: 'casa'; item: ClienteDireccion }
  | null;

/**
 * Mapa de Vitrina. El cliente ve los negocios que fijaron su pin (toca uno
 * para ver la tienda o cómo llegar), filtrados por tipo y por abiertos o
 * cerrados, más su casa y dónde está ahora. El administrador además ve a los
 * domiciliarios que reportaron su posición hace poco, en vivo.
 */
export default function MapaScreen({ navigation, route }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const apagada = useUbicacionApagada();
  const { revisarAlAbrir } = apagada;
  const insets = useSafeAreaInsets();
  const { auth } = useAuth();
  // Sin cuenta también se ve el mapa de negocios (vacío = petición sin sesión).
  const token = auth?.token ?? '';
  const admin = !!route.params?.admin;
  // Solo el cliente tiene la pantalla de la tienda (catálogo y carrito); quien
  // explora sin cuenta también la abre.
  const puedeVerTienda = !auth || auth.user.roles.includes('usuario');

  const mapa = useRef<MapaRef>(null);
  const [negocios, setNegocios] = useState<NegocioMapa[]>([]);
  const [domiciliarios, setDomiciliarios] = useState<DomiciliarioMapa[]>([]);
  const [cargando, setCargando] = useState(true);
  // Tipos marcados (ninguno = todos). En un almacén: el menú abierto los lee en vivo.
  const [almacenTipos] = useState(() => crearAlmacen<string[]>([]));
  const tiposElegidos = useAlmacen(almacenTipos);
  // El filtro sobrevive a una recarga de la app de desarrollo.
  const [estado, setEstado] = useEstadoPantalla<Estado>('estado', 'todos');
  const [casa, setCasa] = useState<ClienteDireccion | null>(null);
  const [seleccion, setSeleccion] = useState<Seleccion>(null);
  const [buscado, setBuscado] = useState<LugarMapa | null>(null);
  const [sucursales, setSucursales] = useState<LugarMapa[]>([]);
  const [conPermiso, setConPermiso] = useState(false);
  const [ubicando, setUbicando] = useState(false);
  const centrar = useRef<() => void>(() => {});
  const esCliente = puedeVerTienda && !admin;

  // El cliente ve su casa (la dirección principal con punto)...
  useLectura(() => {
    if (!esCliente || !token) return;
    getClienteDirecciones(token)
      .then(lista => {
        const conPunto = lista.filter(d => d.lat != null && d.lng != null);
        setCasa(conPunto.find(d => d.es_principal) ?? conPunto[0] ?? null);
      })
      .catch(() => {});
  }, [esCliente, token]);

  // ...y dónde está ahora: el punto azul en vivo, si da el permiso.
  useEffect(() => {
    if (!esCliente) return;
    pedirPermisoUbicacion()
      .then(si => {
        if (!si) return;
        setConPermiso(true);
        // Apagada, el punto azul no sale: se dice y se ofrece encenderla.
        return revisarAlAbrir(() => centrar.current());
      })
      .catch(() => {});
  }, [esCliente, revisarAlAbrir]);

  // La lista se conserva donde nada cambió: un refresco igual no redibuja los pines.
  useLectura(() => {
    getNegociosMapa(token)
      .then(lista => setNegocios(antes => conservarIguales(antes, lista)))
      .catch(e => toast.error('No se pudo cargar el mapa', e instanceof Error ? e.message : 'Error'))
      .finally(() => setCargando(false));
  }, [token, toast]);

  // Si un negocio abre o cierra cambian su pin y su tarjeta, si está abierta.
  usePolling(() => {
    getNegociosMapa(token)
      .then(lista => {
        setNegocios(antes => conservarIguales(antes, lista));
        setSeleccion(s => {
          if (s?.tipo !== 'negocio') return s;
          const nuevo = lista.find(n => n.id === s.item.id);
          return nuevo && !mismoNegocio(nuevo, s.item) ? { tipo: 'negocio', item: nuevo } : s;
        });
      })
      .catch(() => {});
  }, REFRESCO_NEGOCIOS, ['negocio']);

  // Estable: así cada pin solo se redibuja si cambia su negocio o su selección.
  // Al tocar un pin el mapa se acerca a él y sale su tarjeta (que tapa la parte de abajo).
  const elegirPin = useCallback(
    (s: NonNullable<Seleccion>, punto: Coordenadas) => {
      setSeleccion(s);
      mapa.current?.acercarA(punto, insets.bottom + 20 + ALTO_TARJETA);
    },
    [insets.bottom],
  );
  const elegirNegocio = useCallback((n: NegocioMapa) => elegirPin({ tipo: 'negocio', item: n }, n), [elegirPin]);
  const creditos = useMemo(() => ({ bottom: insets.bottom + 20 + (seleccion ? ALTO_TARJETA : 0), left: 12 }), [insets.bottom, seleccion]);

  // Admin: los domiciliarios se mueven; se refrescan con cada posición que mandan.
  const cargarDomiciliarios = useCallback(() => {
    if (!admin) return;
    getDomiciliariosMapa(token)
      .then(setDomiciliarios)
      .catch(() => {});
  }, [admin, token]);
  useLectura(() => {
    cargarDomiciliarios();
  }, [cargarDomiciliarios]);
  usePolling(cargarDomiciliarios, 15000, admin ? ['mapa', 'pedidos', 'perfil'] : undefined);

  // Los tipos salen de los negocios que hay en el mapa: nunca una opción vacía.
  const tipos = useMemo(
    () => [...new Set(negocios.flatMap(tiposDe))].sort((a, b) => a.localeCompare(b, 'es')),
    [negocios],
  );
  const visibles = useMemo(
    () => filtrarNegocios(negocios, tiposElegidos, estado),
    [negocios, tiposElegidos, estado],
  );

  // Si el negocio de la tarjeta queda fuera del filtro, se cierra la tarjeta.
  useEffect(() => {
    setSeleccion(s => (s?.tipo === 'negocio' && !visibles.some(n => n.id === s.item.id) ? null : s));
  }, [visibles]);

  /** Lo buscado: si es un negocio del mapa se abre su tarjeta; si no, queda su pin. */
  function irABuscado(lugar: LugarMapa, varias: LugarMapa[], todas: boolean) {
    setSucursales(varias);
    if (todas) {
      setBuscado(lugar);
      setSeleccion(null);
      mapa.current?.encuadrar(varias, { top: 210, right: 50, bottom: 110, left: 50 });
      return;
    }
    const negocio = visibles.find(n => n.nombre === lugar.nombre && n.lat === lugar.lat && n.lng === lugar.lng);
    setBuscado(negocio ? null : lugar);
    if (negocio) return elegirNegocio(negocio);
    setSeleccion(null);
    mapa.current?.irA(lugar, ZOOM.cuadra);
  }

  async function centrarEnMi() {
    setUbicando(true);
    try {
      if (!(await pedirPermisoUbicacion())) {
        toast.error('Sin permiso', 'Activa la ubicación de Vitrina en los ajustes del celular.');
        return;
      }
      setConPermiso(true);
      const punto = await miUbicacion();
      mapa.current?.irA(punto, ZOOM.zona);
    } catch (e) {
      if (!apagada.avisarSi(e, centrarEnMi)) toast.error('No se pudo ubicar', e instanceof Error ? e.message : 'Error');
    } finally {
      setUbicando(false);
    }
  }
  centrar.current = centrarEnMi;

  // En el mapa no va la barra del cliente (Carrito / Mis pedidos): solo el borde.
  const abajo = insets.bottom + 20;
  const refMiUbicacion = useObjetivo<View>('mapa.miUbicacion');
  const tinta = useTintaVidrio();

  return (
    <View style={styles.container}>
      <MapaVitrina
        ref={mapa}
        style={styles.lleno}
        fondoVidrio={FONDO_VIDRIO_MAPA}
        miUbicacion={conPermiso}
        creditos={creditos}
        onPress={() => setSeleccion(null)}>
        {visibles.map(n => (
          <PinDeNegocio
            key={`n-${n.id}`}
            negocio={n}
            seleccionado={seleccion?.tipo === 'negocio' && seleccion.item.id === n.id}
            onElegir={elegirNegocio}
          />
        ))}
        {!!casa && (
          <PinEntrega
            punto={{ lat: casa.lat!, lng: casa.lng! }}
            nombre="Mi casa"
            onPress={() => elegirPin({ tipo: 'casa', item: casa }, { lat: casa.lat!, lng: casa.lng! })}
          />
        )}
        {domiciliarios.map(d => (
          <PinDomiciliario
            key={`d-${d.id}`}
            punto={d.ubicacion}
            nombre={d.nombre}
            apagado={!d.en_entrega}
            onPress={() => elegirPin({ tipo: 'domiciliario', item: d }, d.ubicacion)}
          />
        ))}
        {/* Lo buscado va de último: así no recoloca los demás pines. */}
        {!!buscado && <PinesBuscados elegido={buscado} sucursales={sucursales} onElegir={setBuscado} icono={buscado.icono === 'ubicacion' ? 'bandera' : iconoSeguro(buscado.icono)} color={c.brand} />}
      </MapaVitrina>

      {/* Arriba: dos botones que despliegan los filtros (como el menú del perfil). */}
      <View style={styles.arriba} pointerEvents="box-none">
        <BuscadorMapa style={styles.buscador} onElegir={irABuscado} textoElegido={buscado ? nombreElegido(buscado, sucursales) : undefined} onLimpiar={() => setBuscado(null)} />
        <View style={styles.filaArriba} pointerEvents="box-none">
          <Objetivo id="mapa.tipos">
          <MenuDesplegable
            vidrio
            fuenteVidrio={FONDO_VIDRIO_MAPA}
            icono="lista"
            texto={tiposElegidos.length ? `Tipos (${tiposElegidos.length})` : 'Tipos'}
            etiqueta="Filtrar por tipo de negocio"
            alinear="izquierda"
            renglones={() => [
              <FilaTodosLosTipos key="*" almacen={almacenTipos} />,
              ...tipos.map(t => <FilaTipo key={t} tipo={t} almacen={almacenTipos} />),
            ]}
          />
          </Objetivo>
          <Objetivo id="mapa.estado">
          <MenuDesplegable
            vidrio
            fuenteVidrio={FONDO_VIDRIO_MAPA}
            icono="reloj"
            texto={ESTADOS.find(e => e.valor === estado)!.texto}
            etiqueta="Filtrar por abiertos o cerrados"
            alinear="izquierda"
            ancho={200}
            renglones={elegir =>
              ESTADOS.map(e => (
                <OpcionMenu
                  key={e.valor}
                  icono={e.icono}
                  titulo={e.texto}
                  activa={estado === e.valor}
                  onPress={() => elegir(() => setEstado(e.valor))}
                />
              ))
            }
          />
          </Objetivo>
          {cargando && <ActivityIndicator size="small" color={c.accent} />}
        </View>
        {!cargando && negocios.length === 0 && (
          <View style={styles.vacio}>
            <Icon name="ubicacion" size={20} color={c.muted} />
            <Text style={styles.vacioTxt}>Aún no hay negocios en el mapa. Cada negocio fija su ubicación en Mi Tienda.</Text>
          </View>
        )}
        {!cargando && negocios.length > 0 && visibles.length === 0 && (
          <View style={styles.vacio}>
            <Icon name="tienda" size={20} color={c.muted} />
            <Text style={styles.vacioTxt}>
              No hay negocios
              {tiposElegidos.length ? ` de ${tiposElegidos.length === 1 ? 'tipo' : 'los tipos'} ${tiposElegidos.map(t => `«${t}»`).join(', ')}` : ''}
              {estado === 'abiertos' ? ' abiertos' : estado === 'cerrados' ? ' cerrados' : ''} en este momento.
            </Text>
          </View>
        )}
      </View>

      {!!casa && (
        <TouchableOpacity
          style={[styles.miUbicacion, { bottom: abajo + (seleccion ? ALTO_TARJETA : 0) + 58 }]}
          onPress={() => {
            mapa.current?.irA({ lat: casa.lat!, lng: casa.lng! }, ZOOM.barrio);
            setSeleccion({ tipo: 'casa', item: casa });
          }}
          accessibilityLabel="Ir a mi casa">
          <SuperficieVidrio fuente={FONDO_VIDRIO_MAPA} radio={TAMANO_BOTON / 2} />
          <Icon name="casa" size={20} color={tinta} strokeWidth={2} />
        </TouchableOpacity>
      )}
      <TouchableOpacity
        ref={refMiUbicacion}
        style={[styles.miUbicacion, { bottom: abajo + (seleccion ? ALTO_TARJETA : 0) }]}
        onPress={centrarEnMi}
        disabled={ubicando}
        accessibilityLabel="Ir a mi ubicación">
        <SuperficieVidrio fuente={FONDO_VIDRIO_MAPA} radio={TAMANO_BOTON / 2} />
        {ubicando ? <ActivityIndicator color={tinta} /> : <Icon name="ubicacion" size={20} color={tinta} strokeWidth={2} />}
      </TouchableOpacity>

      {seleccion?.tipo === 'negocio' && (
        <FadeInView key={`n-${seleccion.item.id}`} style={[styles.tarjeta, { bottom: abajo }]}>
          <SuperficieVidrio fuente={FONDO_VIDRIO_MAPA} radio={radius.lg} />
          <TarjetaNegocio
            negocio={seleccion.item}
            onVerTienda={
              puedeVerTienda
                ? () => navigation.navigate('Negocio', { id: seleccion.item.id, nombre: seleccion.item.nombre })
                : undefined
            }
          />
        </FadeInView>
      )}
      {seleccion?.tipo === 'casa' && (
        <FadeInView key="casa" style={[styles.tarjeta, { bottom: abajo }]}>
          <SuperficieVidrio fuente={FONDO_VIDRIO_MAPA} radio={radius.lg} />
          <View style={styles.fila}>
            <Icon name="casa" size={22} color={c.accent} />
            <View style={styles.lleno}>
              <Text style={styles.nombre}>{seleccion.item.nombre || 'Mi casa'}</Text>
              <Text style={styles.sub} numberOfLines={2}>
                {[seleccion.item.direccion, seleccion.item.barrio].filter(Boolean).join(' · ')}
              </Text>
            </View>
          </View>
        </FadeInView>
      )}
      {seleccion?.tipo === 'domiciliario' && (
        <FadeInView key={`d-${seleccion.item.id}`} style={[styles.tarjeta, { bottom: abajo }]}>
          <SuperficieVidrio fuente={FONDO_VIDRIO_MAPA} radio={radius.lg} />
          <View style={styles.fila}>
            <Icon name="moto" size={22} color={c.accent} />
            <View style={styles.lleno}>
              <Text style={styles.nombre}>{seleccion.item.nombre}</Text>
              <Text style={styles.sub}>
                {seleccion.item.en_entrega ? 'Llevando un pedido' : 'En turno, libre'} · posición{' '}
                {haceCuanto(seleccion.item.ubicacion.hace_segundos)}
              </Text>
            </View>
          </View>
        </FadeInView>
      )}
      {apagada.dialogo}
    </View>
  );
}

/**
 * Pin de un negocio que solo se redibuja si cambia su negocio o si se elige o
 * se suelta: al tocar uno, o con cada refresco del mapa, los demás quedan quietos.
 */
const PinDeNegocio = memo(function PinMemorizado({
  negocio,
  seleccionado,
  onElegir,
}: {
  negocio: NegocioMapa;
  seleccionado: boolean;
  onElegir: (n: NegocioMapa) => void;
}) {
  return (
    <PinNegocio
      punto={negocio}
      nombre={negocio.nombre}
      imagen={negocio.imagen}
      abierto={negocio.abierto}
      seleccionado={seleccionado}
      onPress={() => onElegir(negocio)}
    />
  );
});

/** «Todos los tipos»: marcada si no hay ninguno elegido; al tocarla los desmarca. */
function FilaTodosLosTipos({ almacen }: { almacen: Almacen<string[]> }) {
  const elegidos = useAlmacen(almacen);
  return <OpcionCheck titulo="Todos los tipos" marcada={elegidos.length === 0} onPress={() => almacen.set([])} />;
}

/** Un tipo de negocio: se marca o desmarca sin cerrar el menú. */
function FilaTipo({ tipo, almacen }: { tipo: string; almacen: Almacen<string[]> }) {
  const elegidos = useAlmacen(almacen);
  const marcada = elegidos.includes(tipo);
  return (
    <OpcionCheck
      titulo={tipo}
      marcada={marcada}
      onPress={() => almacen.set(marcada ? elegidos.filter(t => t !== tipo) : [...elegidos, tipo])}
    />
  );
}

function TarjetaNegocio({ negocio, onVerTienda }: { negocio: NegocioMapa; onVerTienda?: () => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  const tinta = useTintaVidrio();
  const uri = imagenUrl(negocio.imagen);

  return (
    <>
      <View style={styles.fila}>
        {uri ? (
          <ImagenConCarga source={{ uri }} resizeMethod="resize" style={styles.foto} />
        ) : (
          <View style={[styles.foto, styles.fotoVacia]}>
            <Icon name="tienda" size={22} color={c.muted} />
          </View>
        )}
        <View style={styles.lleno}>
          <Text style={styles.nombre} numberOfLines={1}>
            {negocio.nombre}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {[negocio.categoria, negocio.horario_hoy].filter(Boolean).join(' · ') || 'Negocio en Vitrina'}
          </Text>
          {!!negocio.direccion && (
            <Text style={styles.sub} numberOfLines={1}>
              {negocio.direccion}
            </Text>
          )}
        </View>
        <Text style={[styles.estado, negocio.abierto ? styles.abierto : styles.cerrado]}>
          {negocio.estado_texto ?? (negocio.abierto ? 'Abierto' : 'Cerrado')}
        </Text>
      </View>
      <View style={styles.botones}>
        <PressableScale
          style={styles.secundario}
          onPress={() =>
            comoLlegar(
              {
                punto: { lat: negocio.lat, lng: negocio.lng },
                nombre: negocio.nombre,
                tipo: 'negocio',
                detalle: negocio.direccion,
                imagen: negocio.imagen,
              },
              { elegirModo: true },
            )
          }>
          <SuperficieVidrio fuente={FONDO_VIDRIO_MAPA} radio={radius.md} />
          <Icon name="ubicacion" size={15} color={tinta} />
          <Text style={styles.secundarioTxt}>Cómo llegar</Text>
        </PressableScale>
        {!!onVerTienda && (
          <PressableScale style={styles.primario} onPress={onVerTienda}>
            <SuperficieVidrio fuente={FONDO_VIDRIO_MAPA} radio={radius.md} color={c.brand} />
            <Icon name="tienda" size={15} color={c.onBrand} />
            <Text style={styles.primarioTxt}>Ver tienda</Text>
          </PressableScale>
        )}
      </View>
    </>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  lleno: { flex: 1 },
  buscador: { marginHorizontal: 12 },
  arriba: { position: 'absolute', top: 12, left: 0, right: 0, gap: 8 },
  filaArriba: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  vacio: {
    marginHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: c.surface,
    borderRadius: radius.md,
    padding: 14,
    ...shadow.card,
  },
  vacioTxt: { flex: 1, color: c.text, fontFamily: font.regular, fontSize: 13 },
  // Botón redondo de vidrio: sin fondo ni sombra propios (los pone SuperficieVidrio).
  miUbicacion: {
    position: 'absolute',
    right: 16,
    width: TAMANO_BOTON,
    height: TAMANO_BOTON,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Tarjeta y botones de vidrio: sin fondo, borde ni sombra propios (los pone SuperficieVidrio).
  tarjeta: { position: 'absolute', left: 12, right: 12, padding: 14 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  foto: { width: 52, height: 52, borderRadius: radius.sm, backgroundColor: c.surface2 },
  fotoVacia: { alignItems: 'center', justifyContent: 'center' },
  nombre: { color: c.textStrong, fontFamily: font.bold, fontSize: 16 },
  sub: { color: c.text, fontFamily: font.regular, fontSize: 12, marginTop: 2 },
  estado: {
    fontSize: 11,
    fontFamily: font.bold,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radius.pill,
    overflow: 'hidden',
    alignSelf: 'flex-start',
  },
  abierto: { backgroundColor: c.successSoft, color: c.success },
  cerrado: { backgroundColor: c.dangerSoft, color: c.danger },
  botones: { flexDirection: 'row', gap: 10, marginTop: 12 },
  secundario: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
  },
  secundarioTxt: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14 },
  primario: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
  },
  primarioTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 14 },
}));
