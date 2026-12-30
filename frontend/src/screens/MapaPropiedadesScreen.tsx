import ImagenConCarga from '../components/ImagenConCarga';
import { useLectura } from '../useLectura';
/**
 * Mapa de Propiedades: solo casas en venta, casas en alquiler y patios para
 * eventos (nada de negocios), cada una con su precio en el pin. Arriba, sus
 * propios filtros: tipo, precio (los topes cambian con el tipo) y
 * habitaciones (solo para casas). Tocar un pin muestra su tarjeta.
 *
 * Con una propiedad elegida, «¿Qué hay cerca?» resalta lo que tiene a menos
 * de 1 a 5 cuadras: supermercados, gasolineras, bancos… que pone el
 * administrador, y los negocios de Vitrina (se pueden ocultar). Mientras se
 * mira, las demás propiedades se esconden; tocar el mapa vacío lo cierra.
 */
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CategoriaCercano,
  CercanosPropiedad,
  getCercanosPropiedad,
  getPropiedadesMapa,
  LugarCercano,
  LugarMapa,
  imagenUrl,
  PropiedadResumen,
  TipoPropiedad,
} from '../api';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import BuscadorMapa from '../components/BuscadorMapa';
import PinesBuscados from '../components/PinesBuscados';
import Icon, { iconoSeguro } from '../components/Icon';
import { CirculoCercania, MapaRef, MapaVitrina, NubeCercano, PinCercano, PinPropiedad, ZOOM } from '../components/Mapa';
import { comoLlegar } from '../comoLlegar';
import MenuDesplegable, { OpcionMenu } from '../components/MenuDesplegable';
import {
  categoriasCercanas,
  CUADRAS,
  cuantosLugares,
  extremosCirculo,
  filtrarCercanos,
  iconoCercano,
  textoCuadras,
} from '../lugaresCercanos';
import SuperficieVidrio, { useTintaVidrio } from '../components/SuperficieVidrio';
import { RootStackParamList } from '../navTypes';
import {
  datosClave,
  FILTRO_TIPOS,
  filtrarPropiedades,
  HABITACIONES,
  periodoPrecio,
  pesos,
  precioCorto,
  rangosPrecio,
  tipoPropiedad,
} from '../propiedades';
import { nombreElegido } from '../sucursales';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useUbicacionApagada } from '../components/UbicacionApagada';
import { useToast } from '../Toast';
import { miUbicacion, pedirPermisoUbicacion } from '../ubicacion';
import { usePolling } from '../usePolling';

type Props = NativeStackScreenProps<RootStackParamList, 'MapaPropiedades'>;

/** nativeID del mapa: lo que se ve a través de los botones y la tarjeta de vidrio. */
const FONDO_VIDRIO_PROPIEDADES = 'fondo-vidrio-propiedades';
/** Botón redondo «Ir a mi ubicación». */
const TAMANO_BOTON = 48;
/** Alto del aviso «Nada registrado…» (su radio es la mitad). */
const ALTO_AVISO = 36;
/** Alto de la tarjeta de abajo: los botones flotantes suben por encima. */
const ALTO_TARJETA = 190;
/** La fila de «¿Qué hay cerca?», encima de la tarjeta. */
const ALTO_CERCA = 50;

export default function MapaPropiedadesScreen({ navigation }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const tinta = useTintaVidrio();
  const toast = useToast();
  const apagada = useUbicacionApagada();
  const { revisarAlAbrir } = apagada;
  const centrar = useRef<() => void>(() => {});
  const insets = useSafeAreaInsets();
  const { auth } = useAuth();
  // Sin cuenta también se ve (vacío = petición sin sesión).
  const token = auth?.token ?? '';
  const mapa = useRef<MapaRef>(null);
  const [propiedades, setPropiedades] = useState<PropiedadResumen[]>([]);
  const [cargando, setCargando] = useState(true);
  const [tipo, setTipo] = useState<TipoPropiedad | null>(null);
  const [precioMax, setPrecioMax] = useState<number | null>(null);
  const [habitaciones, setHabitaciones] = useState(0);
  const [seleccion, setSeleccion] = useState<PropiedadResumen | null>(null);
  const [buscado, setBuscado] = useState<LugarMapa | null>(null);
  const [sucursales, setSucursales] = useState<LugarMapa[]>([]);
  const [conPermiso, setConPermiso] = useState(false);
  const [ubicando, setUbicando] = useState(false);
  // «¿Qué hay cerca?»: 0 = apagado; de 1 a 5 cuadras alrededor de la elegida.
  const [cuadras, setCuadras] = useState(0);
  const [categoria, setCategoria] = useState<CategoriaCercano | null>(null);
  const [conNegocios, setConNegocios] = useState(true);
  const [lugarSel, setLugarSel] = useState<string | null>(null);
  const [cercanos, setCercanos] = useState<{ id: number; datos: CercanosPropiedad } | null>(null);
  const [buscandoCerca, setBuscandoCerca] = useState(false);
  // Lo ya traído de cada propiedad: volver a mirarla no pregunta otra vez.
  const cache = useRef(new Map<number, CercanosPropiedad>());

  // Al llegar, encuadra todas: a la distancia de la ciudad los pines de precio se tapan.
  const encuadrado = useRef(false);
  useLectura(() => {
    getPropiedadesMapa(token)
      .then(lista => {
        setPropiedades(lista);
        if (!encuadrado.current && lista.length > 1) {
          encuadrado.current = true;
          mapa.current?.encuadrar(lista, { top: 150, right: 70, bottom: 90, left: 70 });
        }
      })
      .catch(e => toast.error('No se pudo cargar el mapa', e instanceof Error ? e.message : 'Error'))
      .finally(() => setCargando(false));
  }, [token, toast]);

  // Alguien publicó o vendió una: el pin aparece o se va.
  usePolling(() => {
    getPropiedadesMapa(token)
      .then(lista => {
        setPropiedades(lista);
        setSeleccion(s => (s ? lista.find(p => p.id === s.id) ?? null : s));
      })
      .catch(() => {});
  }, 30000, ['propiedades']);

  // El punto azul de la persona, si ya dio el permiso.
  useEffect(() => {
    pedirPermisoUbicacion()
      .then(si => {
        if (!si) return;
        setConPermiso(true);
        // Apagada, el punto azul no sale: se dice y se ofrece encenderla.
        return revisarAlAbrir(() => centrar.current());
      })
      .catch(() => {});
  }, [revisarAlAbrir]);

  const visibles = useMemo(
    () => filtrarPropiedades(propiedades, { tipo, precioMax, habitaciones }),
    [propiedades, tipo, precioMax, habitaciones],
  );

  const mirandoCerca = !!seleccion && cuadras > 0;
  const datosCerca = mirandoCerca && cercanos?.id === seleccion.id ? cercanos.datos : null;
  const metrosCuadra = datosCerca?.metrosCuadra ?? 100;
  const lugares = useMemo(
    () => (datosCerca ? filtrarCercanos(datosCerca.lugares, { cuadras, categoria, conNegocios }, metrosCuadra) : []),
    [datosCerca, cuadras, categoria, conNegocios, metrosCuadra],
  );
  const categorias = useMemo(
    () => (datosCerca ? categoriasCercanas(datosCerca.lugares, { cuadras, conNegocios }, metrosCuadra) : []),
    [datosCerca, cuadras, conNegocios, metrosCuadra],
  );

  // Trae lo que hay cerca de la elegida (una vez por propiedad) y encuadra el círculo.
  const idSel = seleccion?.id;
  useEffect(() => {
    if (!idSel || cuadras === 0) return;
    const guardado = cache.current.get(idSel);
    if (guardado) {
      setCercanos({ id: idSel, datos: guardado });
      return;
    }
    let vigente = true;
    setBuscandoCerca(true);
    getCercanosPropiedad(token, idSel)
      .then(datos => {
        cache.current.set(idSel, datos);
        if (vigente) setCercanos({ id: idSel, datos });
      })
      .catch(e => {
        if (!vigente) return;
        toast.error('No se pudo ver qué hay cerca', e instanceof Error ? e.message : 'Error');
        setCuadras(0);
      })
      .finally(() => vigente && setBuscandoCerca(false));
    return () => {
      vigente = false;
    };
  }, [idSel, cuadras, token, toast]);

  const abajoBase = insets.bottom + 20;
  const encuadrarCerca = useCallback(
    (p: PropiedadResumen, n: number) => {
      const radio = n * metrosCuadra;
      mapa.current?.encuadrar(extremosCirculo(p, radio), {
        top: 90,
        right: 40,
        bottom: ALTO_TARJETA + ALTO_CERCA + abajoBase + 10,
        left: 40,
      });
    },
    [metrosCuadra, abajoBase],
  );

  function elegirCuadras(n: number) {
    setCuadras(n);
    setLugarSel(null);
    if (n === 0) setCategoria(null);
    else if (seleccion) encuadrarCerca(seleccion, n);
  }

  const nube = lugarSel ? lugares.find(l => l.clave === lugarSel) ?? null : null;

  function abrirNegocio(l: LugarCercano) {
    navigation.navigate('Negocio', { id: l.id, nombre: l.nombre });
  }

  function elegirPropiedad(p: PropiedadResumen) {
    setSeleccion(p);
    setLugarSel(null);
    // Mirando lo de cerca manda el encuadre del círculo: no se acerca.
    if (!mirandoCerca) mapa.current?.acercarA(p, ALTO_TARJETA + ALTO_CERCA + abajoBase);
  }

  /** Lo buscado queda con su pin, para ver qué propiedades hay alrededor. */
  function irABuscado(lugar: LugarMapa, varias: LugarMapa[], todas: boolean) {
    setBuscado(lugar);
    setSucursales(varias);
    setLugarSel(null);
    setSeleccion(null);
    setCuadras(0);
    setCategoria(null);
    if (todas) mapa.current?.encuadrar(varias, { top: 210, right: 50, bottom: 110, left: 50 });
    else mapa.current?.irA(lugar, ZOOM.barrio);
  }

  function tocarMapa() {
    // Primero se cierra la nube del lugar; luego la propiedad (y lo de cerca).
    if (lugarSel) {
      setLugarSel(null);
      return;
    }
    setSeleccion(null);
    setCuadras(0);
    setCategoria(null);
  }

  // Si la categoría elegida ya no tiene nada en el radio, se vuelve a «Todo».
  useEffect(() => {
    if (categoria && datosCerca && !categorias.some(c2 => c2.categoria === categoria)) setCategoria(null);
  }, [categoria, categorias, datosCerca]);

  // Si la de la tarjeta queda fuera del filtro, se cierra la tarjeta.
  useEffect(() => {
    setSeleccion(s => (s && !visibles.some(p => p.id === s.id) ? null : s));
  }, [visibles]);

  function elegirTipo(nuevo: TipoPropiedad | null) {
    setTipo(nuevo);
    // Los topes de precio son de cada tipo, y a un patio no se le piden habitaciones.
    setPrecioMax(null);
    if (nuevo === 'eventos') setHabitaciones(0);
  }

  async function centrarEnMi() {
    setUbicando(true);
    try {
      if (!(await pedirPermisoUbicacion())) {
        toast.error('Sin permiso', 'Activa la ubicación de Vitrina en los ajustes del celular.');
        return;
      }
      setConPermiso(true);
      mapa.current?.irA(await miUbicacion(), ZOOM.zona);
    } catch (e) {
      if (!apagada.avisarSi(e, centrarEnMi)) toast.error('No se pudo ubicar', e instanceof Error ? e.message : 'Error');
    } finally {
      setUbicando(false);
    }
  }
  centrar.current = centrarEnMi;

  const abajo = abajoBase;
  const sobreTarjeta = seleccion ? ALTO_TARJETA + ALTO_CERCA : 0;
  const tipoActual = FILTRO_TIPOS.find(t => t.valor === tipo)!;
  const rangos = tipo ? rangosPrecio(tipo) : [];
  const filtrando = tipo != null || precioMax != null || habitaciones > 0;

  return (
    <View style={styles.container}>
      <MapaVitrina
        ref={mapa}
        style={styles.lleno}
        fondoVidrio={FONDO_VIDRIO_PROPIEDADES}
        miUbicacion={conPermiso}
        creditos={{ bottom: abajo + sobreTarjeta, left: 12 }}
        onPress={tocarMapa}>
        {mirandoCerca && <CirculoCercania centro={seleccion} radioM={cuadras * metrosCuadra} />}
        {lugares.map(l => (
          <PinCercano
            key={l.clave}
            lugar={l}
            metrosCuadra={metrosCuadra}
            seleccionado={lugarSel === l.clave}
            onPress={() => {
              if (lugarSel === l.clave && l.origen === 'negocio') abrirNegocio(l);
              else setLugarSel(l.clave);
            }}
          />
        ))}
        {/* Mirando lo de cerca, solo queda la elegida: las demás taparían los lugares. */}
        {(mirandoCerca ? visibles.filter(p => p.id === seleccion.id) : visibles).map(p => (
          <PinPropiedad
            key={p.id}
            punto={p}
            tipo={p.tipo}
            precio={p.precio}
            nombre={p.titulo}
            seleccionado={seleccion?.id === p.id}
            onPress={() => elegirPropiedad(p)}
          />
        ))}
        {/* La nube va de último: agregarla al final no recoloca los demás pines. */}
        {!!nube && (
          <NubeCercano
            key={`nube-${nube.clave}`}
            lugar={nube}
            metrosCuadra={metrosCuadra}
            onPress={() => (nube.origen === 'negocio' ? abrirNegocio(nube) : setLugarSel(null))}
          />
        )}
        {/* Lo buscado va de último: así no recoloca los demás pines. */}
        {!!buscado && <PinesBuscados elegido={buscado} sucursales={sucursales} onElegir={setBuscado} icono={buscado.icono === 'ubicacion' ? 'bandera' : iconoSeguro(buscado.icono)} color={c.brand} />}
      </MapaVitrina>

      <View style={styles.arriba} pointerEvents="box-none">
        <BuscadorMapa style={styles.buscador} onElegir={irABuscado} textoElegido={buscado ? nombreElegido(buscado, sucursales) : undefined} onLimpiar={() => setBuscado(null)} />
        <View style={styles.filaArriba} pointerEvents="box-none">
          <MenuDesplegable
            vidrio
            fuenteVidrio={FONDO_VIDRIO_PROPIEDADES}
            icono={tipoActual.icono}
            texto={tipo ? tipoActual.texto : 'Tipo'}
            etiqueta="Filtrar por tipo de propiedad"
            alinear="izquierda"
            ancho={210}
            renglones={elegir =>
              FILTRO_TIPOS.map(t => (
                <OpcionMenu
                  key={t.texto}
                  icono={t.icono}
                  titulo={t.valor ? tipoPropiedad(t.valor).texto : 'Todas'}
                  activa={tipo === t.valor}
                  onPress={() => elegir(() => elegirTipo(t.valor))}
                />
              ))
            }
          />
          {!!tipo && (
            <MenuDesplegable
              vidrio
              fuenteVidrio={FONDO_VIDRIO_PROPIEDADES}
              key={`precio-${tipo}`}
              icono="efectivo"
              texto={precioMax ? `Hasta ${precioCorto(precioMax)}` : 'Precio'}
              etiqueta="Filtrar por precio"
              alinear="izquierda"
              ancho={210}
              renglones={elegir =>
                rangos.map(r => (
                  <OpcionMenu
                    key={r.texto}
                    icono="efectivo"
                    titulo={r.texto}
                    activa={precioMax === r.max}
                    onPress={() => elegir(() => setPrecioMax(r.max))}
                  />
                ))
              }
            />
          )}
          {tipo !== 'eventos' && (
            <MenuDesplegable
              vidrio
              fuenteVidrio={FONDO_VIDRIO_PROPIEDADES}
              icono="cama"
              texto={habitaciones ? `${habitaciones}+ hab` : 'Habitaciones'}
              etiqueta="Filtrar por habitaciones"
              alinear="izquierda"
              ancho={190}
              renglones={elegir =>
                HABITACIONES.map(h => (
                  <OpcionMenu
                    key={h.valor}
                    icono="cama"
                    titulo={h.texto}
                    activa={habitaciones === h.valor}
                    onPress={() => elegir(() => setHabitaciones(h.valor))}
                  />
                ))
              }
            />
          )}
          {cargando && <ActivityIndicator size="small" color={c.accent} />}
        </View>
        {!cargando && propiedades.length === 0 && (
          <View style={styles.vacio}>
            <SuperficieVidrio fuente={FONDO_VIDRIO_PROPIEDADES} radio={radius.md} />
            <Icon name="casa" size={20} color={tinta} />
            <Text style={styles.vacioTxt}>Aún no hay propiedades publicadas. Publica la tuya desde «Mis propiedades».</Text>
          </View>
        )}
        {!cargando && propiedades.length > 0 && visibles.length === 0 && (
          <View style={styles.vacio}>
            <SuperficieVidrio fuente={FONDO_VIDRIO_PROPIEDADES} radio={radius.md} />
            <Icon name="casa" size={20} color={tinta} />
            <Text style={styles.vacioTxt}>Ninguna propiedad cumple esos filtros.</Text>
            {filtrando && (
              <TouchableOpacity hitSlop={8} onPress={() => { elegirTipo(null); setHabitaciones(0); }}>
                <Text style={styles.vacioAccion}>Quitar filtros</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>

      <TouchableOpacity
        style={[styles.miUbicacion, { bottom: abajo + sobreTarjeta }]}
        onPress={centrarEnMi}
        disabled={ubicando}
        accessibilityLabel="Ir a mi ubicación">
        <SuperficieVidrio fuente={FONDO_VIDRIO_PROPIEDADES} radio={TAMANO_BOTON / 2} />
        {ubicando ? <ActivityIndicator color={tinta} /> : <Icon name="ubicacion" size={20} color={tinta} strokeWidth={2} />}
      </TouchableOpacity>

      {!!seleccion && (
        <View style={[styles.filaCerca, { bottom: abajo + ALTO_TARJETA + 8 }]} pointerEvents="box-none">
          <MenuDesplegable
            vidrio
            fuenteVidrio={FONDO_VIDRIO_PROPIEDADES}
            key={`cuadras-${cuadras}`}
            icono="ubicacion"
            texto={cuadras ? textoCuadras(cuadras) : '¿Qué hay cerca?'}
            etiqueta="Ver los lugares cerca de esta propiedad"
            alinear="izquierda"
            haciaArriba
            ancho={230}
            renglones={elegir => [
              ...CUADRAS.map(n => (
                <OpcionMenu
                  key={n}
                  icono="ubicacion"
                  titulo={textoCuadras(n)}
                  detalle={`Unos ${n * metrosCuadra} m a la redonda`}
                  activa={cuadras === n}
                  onPress={() => elegir(() => elegirCuadras(n))}
                />
              )),
              ...(cuadras
                ? [<OpcionMenu key="quitar" icono="cerrar" titulo="Quitar lugares" onPress={() => elegir(() => elegirCuadras(0))} />]
                : []),
            ]}
          />
          {mirandoCerca && !!datosCerca && (
            <MenuDesplegable
              vidrio
              fuenteVidrio={FONDO_VIDRIO_PROPIEDADES}
              key={`categoria-${categoria}-${conNegocios}-${cuadras}`}
              icono={categoria ? iconoCercano(categoria) : 'lista'}
              texto={categoria ? categorias.find(c2 => c2.categoria === categoria)?.texto ?? 'Todo' : cuantosLugares(lugares.length)}
              etiqueta="Filtrar los lugares cercanos por tipo"
              alinear="izquierda"
              haciaArriba
              ancho={240}
              renglones={elegir => [
                <OpcionMenu
                  key="todo"
                  icono="lista"
                  titulo="Todo"
                  detalle={cuantosLugares(categorias.reduce((n, c2) => n + c2.cuantos, 0))}
                  activa={categoria == null}
                  onPress={() => elegir(() => setCategoria(null))}
                />,
                ...categorias.map(c2 => (
                  <OpcionMenu
                    key={c2.categoria}
                    icono={iconoCercano(c2.categoria)}
                    titulo={c2.texto}
                    detalle={cuantosLugares(c2.cuantos)}
                    activa={categoria === c2.categoria}
                    onPress={() => elegir(() => setCategoria(c2.categoria))}
                  />
                )),
                <OpcionMenu
                  key="negocios"
                  icono="tienda"
                  titulo={conNegocios ? 'Ocultar negocios de Vitrina' : 'Mostrar negocios de Vitrina'}
                  detalle={conNegocios ? 'Deja solo supermercados, bancos y demás sitios' : undefined}
                  onPress={() => elegir(() => setConNegocios(v => !v))}
                />,
              ]}
            />
          )}
          {buscandoCerca && <ActivityIndicator size="small" color={c.accent} />}
          {mirandoCerca && !!datosCerca && lugares.length === 0 && (
            <View style={styles.nadaCerca}>
              <SuperficieVidrio fuente={FONDO_VIDRIO_PROPIEDADES} radio={ALTO_AVISO / 2} />
              <Text style={styles.nadaCercaTxt}>Nada registrado a {cuadras === 1 ? '1 cuadra' : `${cuadras} cuadras`}</Text>
            </View>
          )}
        </View>
      )}

      {!!seleccion && (
        <FadeInView key={seleccion.id} style={[styles.tarjeta, { bottom: abajo }]}>
          <SuperficieVidrio fuente={FONDO_VIDRIO_PROPIEDADES} radio={radius.lg} />
          <TarjetaMapa
            propiedad={seleccion}
            onVer={() => navigation.navigate('Propiedad', { id: seleccion.id, titulo: seleccion.titulo })}
          />
        </FadeInView>
      )}
      {apagada.dialogo}
    </View>
  );
}

function TarjetaMapa({ propiedad: p, onVer }: { propiedad: PropiedadResumen; onVer: () => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  const tinta = useTintaVidrio();
  const uri = imagenUrl(p.foto);
  const tipo = tipoPropiedad(p.tipo);
  return (
    <>
      <PressableScale style={styles.fila} scaleTo={0.98} onPress={onVer}>
        {uri ? (
          <ImagenConCarga source={{ uri }} resizeMethod="resize" style={styles.foto} />
        ) : (
          <View style={[styles.foto, styles.fotoVacia]}>
            <Icon name={tipo.icono} size={24} color={c.muted} />
          </View>
        )}
        <View style={styles.lleno}>
          <Text style={styles.tipoTxt}>{tipo.texto}</Text>
          <Text style={styles.precio}>
            {pesos(p.precio)}
            <Text style={styles.periodo}>{periodoPrecio(p.tipo)}</Text>
          </Text>
          <Text style={styles.nombre} numberOfLines={1}>{p.titulo}</Text>
          <Text style={styles.sub} numberOfLines={1}>{[datosClave(p), p.barrio].filter(Boolean).join(' · ')}</Text>
        </View>
      </PressableScale>
      <View style={styles.botones}>
        <PressableScale
          style={styles.secundario}
          onPress={() =>
            comoLlegar(
              { punto: { lat: p.lat, lng: p.lng }, nombre: p.titulo, tipo: 'propiedad', detalle: [p.direccion, p.barrio].filter(Boolean).join(' · ') },
              { elegirModo: true },
            )
          }>
          <SuperficieVidrio fuente={FONDO_VIDRIO_PROPIEDADES} radio={radius.md} />
          <Icon name="ubicacion" size={15} color={tinta} />
          <Text style={styles.secundarioTxt}>Cómo llegar</Text>
        </PressableScale>
        <PressableScale style={styles.primario} onPress={onVer}>
          <SuperficieVidrio fuente={FONDO_VIDRIO_PROPIEDADES} radio={radius.md} color={c.brand} />
          <Icon name={tipo.icono} size={15} color={c.onBrand} />
          <Text style={styles.primarioTxt}>Ver detalles</Text>
        </PressableScale>
      </View>
    </>
  );
}

const useStyles = makeStyles(c => ({
  container: { flex: 1, backgroundColor: c.bg },
  lleno: { flex: 1 },
  buscador: { marginHorizontal: 12 },
  arriba: { position: 'absolute', top: 12, left: 0, right: 0, gap: 8 },
  filaArriba: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  vacio: {
    marginHorizontal: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10,
    padding: 14,
  },
  vacioTxt: { flex: 1, color: c.text, fontFamily: font.regular, fontSize: 13 },
  vacioAccion: { color: c.goldText, fontFamily: font.semibold, fontSize: 13 },
  // Tarjeta, avisos y botones de vidrio: sin fondo, borde ni sombra propios (los pone SuperficieVidrio).
  miUbicacion: {
    position: 'absolute', right: 16, width: TAMANO_BOTON, height: TAMANO_BOTON,
    alignItems: 'center', justifyContent: 'center',
  },
  filaCerca: {
    position: 'absolute', left: 12, right: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8,
  },
  nadaCerca: { height: ALTO_AVISO, justifyContent: 'center', paddingHorizontal: 14 },
  nadaCercaTxt: { color: c.text, fontFamily: font.medium, fontSize: 12.5 },
  tarjeta: { position: 'absolute', left: 12, right: 12, padding: 14 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  foto: { width: 84, height: 84, borderRadius: radius.md, backgroundColor: c.surface2 },
  fotoVacia: { alignItems: 'center', justifyContent: 'center' },
  tipoTxt: { color: c.text, fontFamily: font.semibold, fontSize: 11.5, textTransform: 'uppercase', letterSpacing: 0.5 },
  precio: { color: c.textStrong, fontFamily: font.display, fontSize: 18, marginTop: 1 },
  periodo: { color: c.text, fontFamily: font.medium, fontSize: 12.5 },
  nombre: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14, marginTop: 1 },
  sub: { color: c.text, fontFamily: font.regular, fontSize: 12, marginTop: 2 },
  botones: { flexDirection: 'row', gap: 10, marginTop: 12 },
  secundario: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 12,
  },
  secundarioTxt: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14 },
  primario: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 12,
  },
  primarioTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 14 },
}));
