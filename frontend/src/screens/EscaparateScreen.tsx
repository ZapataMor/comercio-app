/**
 * Vitrina pública: lo primero que ve quien abre la app sin cuenta. No es el
 * catálogo, son anuncios: un carrusel grande que avanza solo y, debajo,
 * secciones con frases de propaganda (lo más vendido, comidas, tiendas,
 * propiedades, empleos, planes y servicios) que aparecen al ir bajando.
 *
 * Solo se mira: tocar algo abre su detalle (que también se ve sin cuenta) y
 * para pedir, agendar o publicar está el botón «Iniciar sesión o registrarse».
 */
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ActividadResumen,
  EmpleoResumen,
  Escaparate,
  getEscaparate,
  imagenUrl,
  NegocioEscaparate,
  ProductoConNegocio,
  PropiedadResumen,
  ServicioEscaparate,
} from '../api';
import { precioTexto, proximaTexto, tipoActividad } from '../actividades';
import { PressableScale, Skeleton } from '../components/anim';
import CarruselAnuncios from '../components/escaparate/CarruselAnuncios';
import { Degradado, Desfile, Flotar, Revelar, useReducirMovimiento } from '../components/escaparate/movimiento';
import ErrorCarga from '../components/ErrorCarga';
import Icon, { IconName } from '../components/Icon';
import { marca } from '../components/Logo';
import { areaEmpleo, jornadaTexto, salarioTexto } from '../empleos';
import { ANUNCIO_BIENVENIDA, Anuncio, armarAnuncios, DestinoAnuncio, escaparateVacio } from '../escaparate';
import { messageFromError } from '../formErrors';
import { RootStackParamList, SeccionCatalogo } from '../navTypes';
import { datosClave, periodoPrecio, precioCorto, tipoPropiedad } from '../propiedades';
import { font, makeStyles, radius, useTheme } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Escaparate'>;

/** Alto del botón flotante de abajo (y el espacio que deja al final). */
const ALTO_BOTON = 54;

export default function EscaparateScreen({ navigation }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [datos, setDatos] = useState<Escaparate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recargando, setRecargando] = useState(false);
  // Secciones que ya llegaron a la pantalla (se animan una sola vez).
  const [vistas, setVistas] = useState<Set<string>>(() => new Set());
  const posiciones = useRef<Record<string, number>>({});
  const desplazado = useRef(0);

  const cargar = useCallback(async () => {
    try {
      const d = await getEscaparate();
      setDatos(d);
      setError(null);
    } catch (e) {
      setError(messageFromError(e, 'Revisa tu conexión e inténtalo otra vez.'));
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Bajar para recargar trae otros anuncios (el orden es al azar).
  const recargar = useCallback(async () => {
    setRecargando(true);
    await cargar();
    setRecargando(false);
  }, [cargar]);

  const anuncios = useMemo(() => (datos ? armarAnuncios(datos) : [ANUNCIO_BIENVENIDA]), [datos]);

  const abrir = useCallback(
    (destino: DestinoAnuncio) => {
      // Las pantallas de detalle se ven sin cuenta; el resto pide entrar.
      (navigation.navigate as (name: string, params?: object) => void)(destino.name, 'params' in destino ? destino.params : undefined);
    },
    [navigation],
  );
  const abrirAnuncio = useCallback((a: Anuncio) => abrir(a.destino), [abrir]);
  const verTodo = useCallback((seccion: SeccionCatalogo) => navigation.navigate('Explorar', { seccion }), [navigation]);
  const entrar = useCallback(() => navigation.navigate('Login'), [navigation]);
  const registrarse = useCallback(() => navigation.navigate('Register'), [navigation]);

  // ¿Qué secciones ya están a la vista? Se revisa al desplazar y al medirlas.
  const revisarVistas = useCallback(() => {
    const limite = desplazado.current + height * 0.92;
    setVistas(prev => {
      const nuevas = Object.entries(posiciones.current).filter(([clave, y]) => y < limite && !prev.has(clave));
      if (nuevas.length === 0) return prev;
      const s = new Set(prev);
      nuevas.forEach(([clave]) => s.add(clave));
      return s;
    });
  }, [height]);

  const alDesplazar = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      desplazado.current = e.nativeEvent.contentOffset.y;
      revisarVistas();
    },
    [revisarVistas],
  );

  const medir = useCallback(
    (clave: string) => (e: LayoutChangeEvent) => {
      posiciones.current[clave] = e.nativeEvent.layout.y;
      revisarVistas();
    },
    [revisarVistas],
  );

  const altoCarrusel = Math.round(Math.min(width * 1.12, height * 0.62));
  const vacio = datos ? escaparateVacio(datos) : false;

  return (
    <View style={styles.raiz}>
      <ScrollView
        onScroll={alDesplazar}
        scrollEventThrottle={48}
        contentContainerStyle={{ paddingBottom: insets.bottom + ALTO_BOTON + 40 }}
        refreshControl={<RefreshControl refreshing={recargando} onRefresh={recargar} colors={[c.accent]} tintColor={c.accent} />}>
        <CarruselAnuncios anuncios={anuncios} ancho={width} alto={altoCarrusel} onAbrir={abrirAnuncio} />

        {!datos && !error && <Cargando />}
        {!datos && !!error && (
          <View style={styles.bloque}>
            <ErrorCarga titulo="No pudimos cargar la vitrina" mensaje={error} reintentar={cargar} />
          </View>
        )}

        {datos && (
          <>
            {datos.destacados.productos.length > 0 && (
              <Seccion
                clave="destacados"
                visible={vistas.has('destacados')}
                onLayout={medir('destacados')}
                rotulo={datos.destacados.mas_vendidos ? 'Lo más vendido' : 'Para descubrir'}
                frase={datos.destacados.mas_vendidos ? 'Lo que todos están pidiendo' : 'Descubre algo nuevo hoy'}
                texto={datos.destacados.mas_vendidos ? 'Los productos que más se piden en Vitrina y otros para descubrir.' : 'Una selección distinta cada vez que entras.'}
                onVerTodo={() => verTodo('productos')}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fila}>
                  {datos.destacados.productos.map((p, i) => (
                    <Revelar key={p.id} visible={vistas.has('destacados')} delay={i * 90} desde="derecha">
                      <TarjetaProducto producto={p} puesto={i < datos.destacados.vendidos ? i + 1 : null} onPress={() => abrir({ name: 'Negocio', params: { id: p.negocio.id, nombre: p.negocio.nombre, productoId: p.id } })} />
                    </Revelar>
                  ))}
                </ScrollView>
              </Seccion>
            )}

            {datos.comidas.length > 0 && (
              <Seccion
                clave="comidas"
                visible={vistas.has('comidas')}
                onLayout={medir('comidas')}
                rotulo="Para antojarse"
                frase="Encuentra tus comidas favoritas"
                texto="Platos de los restaurantes de tu ciudad, listos para pedir."
                onVerTodo={() => verTodo('productos')}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fila} snapToInterval={232} decelerationRate="fast">
                  {datos.comidas.map((p, i) => (
                    <Revelar key={p.id} visible={vistas.has('comidas')} delay={i * 110} desde="derecha">
                      <TarjetaComida producto={p} onPress={() => abrir({ name: 'Negocio', params: { id: p.negocio.id, nombre: p.negocio.nombre, productoId: p.id } })} />
                    </Revelar>
                  ))}
                </ScrollView>
              </Seccion>
            )}

            {datos.negocios.length > 0 && (
              <Seccion
                clave="negocios"
                visible={vistas.has('negocios')}
                onLayout={medir('negocios')}
                rotulo="Tiendas"
                frase="Conoce las tiendas de tu ciudad"
                texto="Restaurantes, almacenes, droguerías y más, todos en un solo lugar."
                onVerTodo={() => verTodo('productos')}>
                <Revelar visible={vistas.has('negocios')}>
                  <Desfile velocidad={30}>
                    {datos.negocios.map(n => (
                      <TarjetaTienda key={n.id} negocio={n} onPress={() => abrir({ name: 'Negocio', params: { id: n.id, nombre: n.nombre } })} />
                    ))}
                  </Desfile>
                </Revelar>
              </Seccion>
            )}

            {datos.propiedades.length > 0 && (
              <Seccion
                clave="propiedades"
                visible={vistas.has('propiedades')}
                onLayout={medir('propiedades')}
                rotulo="Propiedades"
                frase="Encuentra propiedades en venta o alquiler"
                texto="Casas, apartamentos y patios para eventos cerca de ti."
                onVerTodo={() => verTodo('propiedades')}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fila} snapToInterval={Math.round(width * 0.8) + 14} decelerationRate="fast">
                  {datos.propiedades.map((p, i) => (
                    <Revelar key={p.id} visible={vistas.has('propiedades')} delay={i * 120} desde="derecha">
                      <TarjetaPropiedad propiedad={p} ancho={Math.round(width * 0.8)} onPress={() => abrir({ name: 'Propiedad', params: { id: p.id, titulo: p.titulo } })} />
                    </Revelar>
                  ))}
                </ScrollView>
              </Seccion>
            )}

            {datos.empleos.length > 0 && (
              <Seccion
                clave="empleos"
                visible={vistas.has('empleos')}
                onLayout={medir('empleos')}
                rotulo="Empleos"
                frase="¿Estás buscando empleo?"
                texto="Vacantes que publican los negocios y las personas de tu ciudad."
                onVerTodo={() => verTodo('empleos')}>
                <View style={styles.columna}>
                  {datos.empleos.slice(0, 4).map((v, i) => (
                    <Revelar key={v.id} visible={vistas.has('empleos')} delay={i * 110}>
                      <TarjetaEmpleo empleo={v} onPress={() => abrir({ name: 'Empleo', params: { id: v.id, titulo: v.titulo } })} />
                    </Revelar>
                  ))}
                </View>
              </Seccion>
            )}

            {datos.actividades.length > 0 && (
              <Seccion
                clave="actividades"
                visible={vistas.has('actividades')}
                onLayout={medir('actividades')}
                rotulo="Actividades"
                frase="Planes para compartir"
                texto="Trote, bicicleta, baile y más: únete a la gente de tu ciudad."
                onVerTodo={() => verTodo('actividades')}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fila}>
                  {datos.actividades.map((a, i) => (
                    <Revelar key={a.id} visible={vistas.has('actividades')} delay={i * 100} desde="derecha">
                      <TarjetaActividad actividad={a} onPress={() => abrir({ name: 'Actividad', params: { id: a.id, titulo: a.titulo } })} />
                    </Revelar>
                  ))}
                </ScrollView>
              </Seccion>
            )}

            {datos.servicios.length > 0 && (
              <Seccion
                clave="servicios"
                visible={vistas.has('servicios')}
                onLayout={medir('servicios')}
                rotulo="Servicios"
                frase="Servicios a tu medida"
                texto="Peluquerías, talleres, técnicos y más. Agenda tu cita con tu cuenta."
                onVerTodo={() => verTodo('servicios')}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fila}>
                  {datos.servicios.map((s, i) => (
                    <Revelar key={s.id} visible={vistas.has('servicios')} delay={i * 100} desde="derecha">
                      <TarjetaServicio servicio={s} onPress={() => abrir({ name: 'Negocio', params: { id: s.negocio.id, nombre: s.negocio.nombre, seccion: 'servicios' } })} />
                    </Revelar>
                  ))}
                </ScrollView>
              </Seccion>
            )}

            {/* Lo que no se puede mirar sin cuenta, como anuncio: viajes y vender. */}
            <View onLayout={medir('promos')} style={[styles.bloque, styles.promos]}>
              <Revelar visible={vistas.has('promos')}>
                <PromoViaje onPress={entrar} />
              </Revelar>
              <Revelar visible={vistas.has('promos')} delay={140}>
                <Promo
                  icono="tienda"
                  rotulo={vacio ? 'Sé de los primeros' : '¿Tienes un negocio?'}
                  frase="Vende en Vitrina"
                  texto="Publica tu catálogo, recibe pedidos y cobra en efectivo o por transferencia, sin comisiones."
                  onPress={registrarse}
                />
              </Revelar>
            </View>
          </>
        )}

        {/* Cierre: invitación a crear la cuenta. */}
        <View onLayout={medir('cierre')} style={styles.bloque}>
          <Revelar visible={vistas.has('cierre')}>
            <Cierre onEntrar={entrar} onRegistrarse={registrarse} />
          </Revelar>
        </View>
      </ScrollView>

      <BotonFlotante abajo={insets.bottom + 14} onPress={entrar} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Secciones y tarjetas

type SeccionProps = {
  clave: string;
  visible: boolean;
  onLayout: (e: LayoutChangeEvent) => void;
  rotulo: string;
  frase: string;
  texto: string;
  onVerTodo: () => void;
  children: React.ReactNode;
};

/** Encabezado con frase de propaganda (aparece al llegar) y su contenido. */
function Seccion({ clave, visible, onLayout, rotulo, frase, texto, onVerTodo, children }: SeccionProps) {
  const styles = useStyles();
  const { c } = useTheme();
  return (
    <View onLayout={onLayout} style={styles.seccion} testID={`seccion-${clave}`}>
      <Revelar visible={visible} style={styles.encabezado}>
        <View style={styles.encabezadoTextos}>
          <Text style={styles.rotulo} maxFontSizeMultiplier={1.2}>{rotulo.toUpperCase()}</Text>
          <Text style={styles.frase} accessibilityRole="header" maxFontSizeMultiplier={1.3}>{frase}</Text>
          <Text style={styles.textoSeccion} maxFontSizeMultiplier={1.3}>{texto}</Text>
        </View>
        <PressableScale onPress={onVerTodo} hitSlop={8} style={styles.verTodo} accessibilityRole="button" accessibilityLabel={`Ver todo: ${frase}`}>
          <Text style={styles.verTodoTexto} maxFontSizeMultiplier={1.2}>Ver todo</Text>
          <Icon name="chevron" size={14} color={c.goldText} strokeWidth={2.2} />
        </PressableScale>
      </Revelar>
      {children}
    </View>
  );
}

/** Foto (o, sin foto, un ícono sobre fondo suave). */
function Foto({ ruta, icono, style }: { ruta: string | null | undefined; icono: IconName; style: object }) {
  const { c } = useTheme();
  const styles = useStyles();
  const [fallo, setFallo] = useState(false);
  const uri = fallo ? undefined : imagenUrl(ruta);
  if (uri) return <Image source={{ uri }} style={style} resizeMode="cover" onError={() => setFallo(true)} />;
  return (
    <View style={[style, styles.sinFoto]}>
      <Icon name={icono} size={34} color={c.chevron} />
    </View>
  );
}

function TarjetaProducto({ producto: p, puesto, onPress }: { producto: ProductoConNegocio; puesto: number | null; onPress: () => void }) {
  const styles = useStyles();
  const { c } = useTheme();
  return (
    <PressableScale onPress={onPress} style={styles.producto} accessibilityRole="button" accessibilityLabel={`${puesto ? `Número ${puesto} en ventas. ` : ''}${p.nombre}, ${p.precio_formateado ?? ''}, en ${p.negocio.nombre}`}>
      <View>
        <Foto ruta={p.imagen} icono="bolsa" style={styles.productoFoto} />
        {puesto != null && (
          // Los tres primeros, con el acento; los demás, oscuros.
          <View style={[styles.puesto, { backgroundColor: puesto <= 3 ? c.accent : c.header }]}>
            <Text style={[styles.puestoTexto, { color: puesto <= 3 ? c.onAccent : c.onHeader }]}>{`#${puesto}`}</Text>
          </View>
        )}
      </View>
      <Text style={styles.productoNombre} numberOfLines={2}>{p.nombre}</Text>
      <Text style={styles.productoTienda} numberOfLines={1}>{p.negocio.nombre}</Text>
      {!!p.precio_formateado && <Text style={styles.productoPrecio} numberOfLines={1}>{p.precio_formateado}</Text>}
    </PressableScale>
  );
}

function TarjetaComida({ producto: p, onPress }: { producto: ProductoConNegocio; onPress: () => void }) {
  const styles = useStyles();
  return (
    <PressableScale onPress={onPress} style={styles.comida} accessibilityRole="button" accessibilityLabel={`${p.nombre}, ${p.precio_formateado ?? ''}, en ${p.negocio.nombre}`}>
      <Foto ruta={p.imagen} icono="bolsa" style={StyleSheet.absoluteFill} />
      <Degradado arriba="rgba(12,10,8,0)" abajo="rgba(12,10,8,0.88)" medio={0.4} />
      {!!p.precio_formateado && (
        <Flotar style={styles.comidaPrecio} altura={4}>
          <Text style={styles.comidaPrecioTexto} numberOfLines={1}>{p.precio_formateado}</Text>
        </Flotar>
      )}
      <View style={styles.comidaTextos}>
        <Text style={styles.comidaNombre} numberOfLines={2}>{p.nombre}</Text>
        <Text style={styles.comidaTienda} numberOfLines={1}>{p.negocio.nombre}</Text>
      </View>
    </PressableScale>
  );
}

function TarjetaTienda({ negocio: n, onPress }: { negocio: NegocioEscaparate; onPress: () => void }) {
  const styles = useStyles();
  const { c } = useTheme();
  const calificacion = n.resenas && n.resenas.total > 0 ? n.resenas.promedio : null;
  return (
    <PressableScale onPress={onPress} style={styles.tienda} accessibilityRole="button" accessibilityLabel={`${n.nombre}${n.categoria ? `, ${n.categoria}` : ''}${n.abierto ? ', abierto ahora' : ''}`}>
      <Foto ruta={n.imagen} icono="tienda" style={styles.tiendaFoto} />
      <View style={styles.tiendaTextos}>
        <Text style={styles.tiendaNombre} numberOfLines={1}>{n.nombre}</Text>
        {!!n.categoria && <Text style={styles.tiendaCategoria} numberOfLines={1}>{n.categoria}</Text>}
        <View style={styles.tiendaPie}>
          <View style={[styles.punto, { backgroundColor: n.abierto ? c.success : c.mutedSoft }]} />
          <Text style={styles.tiendaEstado} numberOfLines={1}>{n.abierto ? 'Abierto' : n.estado_texto ?? 'Cerrado'}</Text>
          {calificacion != null && (
            <>
              <Icon name="estrella" size={12} color={c.accent} strokeWidth={2.2} />
              <Text style={styles.tiendaEstado}>{calificacion.toFixed(1)}</Text>
            </>
          )}
        </View>
      </View>
    </PressableScale>
  );
}

function TarjetaPropiedad({ propiedad: p, ancho, onPress }: { propiedad: PropiedadResumen; ancho: number; onPress: () => void }) {
  const styles = useStyles();
  const tipo = tipoPropiedad(p.tipo);
  const datos = datosClave(p);
  return (
    <PressableScale onPress={onPress} style={[styles.propiedad, { width: ancho }]} accessibilityRole="button" accessibilityLabel={`${tipo.texto}: ${p.titulo}, ${precioCorto(p.precio)}${periodoPrecio(p.tipo)}, ${p.barrio}`}>
      <View>
        <Foto ruta={p.foto} icono={tipo.icono} style={styles.propiedadFoto} />
        <Degradado arriba="rgba(12,10,8,0)" abajo="rgba(12,10,8,0.7)" medio={0.5} />
        <View style={styles.propiedadTipo}>
          <Icon name={tipo.icono} size={14} color={marca.indigo} strokeWidth={2} />
          <Text style={styles.propiedadTipoTexto}>{tipo.corto}</Text>
        </View>
        <Text style={styles.propiedadPrecio} numberOfLines={1}>
          {precioCorto(p.precio)}
          <Text style={styles.propiedadPeriodo}>{periodoPrecio(p.tipo)}</Text>
        </Text>
      </View>
      <View style={styles.propiedadTextos}>
        <Text style={styles.propiedadTitulo} numberOfLines={1}>{p.titulo}</Text>
        <Text style={styles.propiedadDatos} numberOfLines={1}>{[datos, p.barrio].filter(Boolean).join(' · ')}</Text>
      </View>
    </PressableScale>
  );
}

function TarjetaEmpleo({ empleo: v, onPress }: { empleo: EmpleoResumen; onPress: () => void }) {
  const styles = useStyles();
  const { c } = useTheme();
  const area = areaEmpleo(v.area);
  return (
    <PressableScale onPress={onPress} style={styles.empleo} accessibilityRole="button" accessibilityLabel={`${v.titulo} en ${v.empresa}, ${salarioTexto(v)}, ${jornadaTexto(v.jornada)}`}>
      {v.logo ? (
        <Foto ruta={v.logo} icono={area.icono} style={styles.empleoIcono} />
      ) : (
        <View style={[styles.empleoIcono, { backgroundColor: c.accentSoft }]}>
          <Icon name={area.icono} size={24} color={c.goldText} />
        </View>
      )}
      <View style={styles.empleoTextos}>
        <Text style={styles.empleoTitulo} numberOfLines={1}>{v.titulo}</Text>
        <Text style={styles.empleoEmpresa} numberOfLines={1}>{[v.empresa, v.barrio].filter(Boolean).join(' · ')}</Text>
        <View style={styles.empleoChips}>
          <Text style={styles.empleoSalario} numberOfLines={1}>{salarioTexto(v)}</Text>
          <Text style={styles.empleoJornada} numberOfLines={1}>{jornadaTexto(v.jornada)}</Text>
        </View>
      </View>
      <Icon name="chevron" size={18} color={c.chevron} />
    </PressableScale>
  );
}

function TarjetaActividad({ actividad: a, onPress }: { actividad: ActividadResumen; onPress: () => void }) {
  const styles = useStyles();
  const tipo = tipoActividad(a.tipo);
  const cuando = proximaTexto(a.proxima);
  return (
    <PressableScale onPress={onPress} style={styles.actividad} accessibilityRole="button" accessibilityLabel={`${tipo.texto}: ${a.titulo}${cuando ? `, ${cuando}` : ''}, ${precioTexto(a.precio)}`}>
      <View>
        <Foto ruta={a.foto} icono={tipo.icono} style={styles.actividadFoto} />
        {!!cuando && (
          <View style={styles.actividadCuando}>
            <Text style={styles.actividadCuandoTexto} numberOfLines={1}>{cuando}</Text>
          </View>
        )}
      </View>
      <Text style={styles.actividadTipo} numberOfLines={1}>{tipo.texto.toUpperCase()}</Text>
      <Text style={styles.actividadTitulo} numberOfLines={2}>{a.titulo}</Text>
      <Text style={styles.actividadLugar} numberOfLines={1}>{[a.lugar, precioTexto(a.precio)].filter(Boolean).join(' · ')}</Text>
    </PressableScale>
  );
}

function TarjetaServicio({ servicio: s, onPress }: { servicio: ServicioEscaparate; onPress: () => void }) {
  const styles = useStyles();
  return (
    <PressableScale onPress={onPress} style={styles.servicio} accessibilityRole="button" accessibilityLabel={`${s.nombre}, en ${s.negocio.nombre}`}>
      <Foto ruta={s.imagen} icono="herramientas" style={styles.servicioFoto} />
      <View style={styles.servicioTextos}>
        <Text style={styles.servicioNombre} numberOfLines={2}>{s.nombre}</Text>
        <Text style={styles.servicioTienda} numberOfLines={1}>{s.negocio.nombre}</Text>
        {!!s.precio && <Text style={styles.servicioPrecio} numberOfLines={1}>{`Desde ${precioTexto(s.precio)}`}</Text>}
      </View>
    </PressableScale>
  );
}

/** Anuncio de Transporte: un carrito que recorre la calle sin parar. */
function PromoViaje({ onPress }: { onPress: () => void }) {
  const styles = useStyles();
  const { c } = useTheme();
  const reducido = useReducirMovimiento();
  const v = useRef(new Animated.Value(0)).current;
  const [ancho, setAncho] = useState(0);
  useEffect(() => {
    if (reducido || ancho <= 0) return;
    v.setValue(0);
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 4200, easing: Easing.inOut(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reducido, ancho, v]);
  const x = v.interpolate({ inputRange: [0, 1], outputRange: [-40, ancho] });
  return (
    <PressableScale onPress={onPress} style={[styles.promo, { backgroundColor: c.header }]} accessibilityRole="button" accessibilityLabel="¿Para dónde vas? Pide un viaje y elige tu conductor. Entra para pedirlo.">
      <Text style={[styles.promoRotulo, { color: c.accent }]}>TRANSPORTE</Text>
      <Text style={[styles.promoFrase, { color: c.onHeader }]}>¿Para dónde vas?</Text>
      <Text style={[styles.promoTexto, { color: c.onHeader }]}>Pide un viaje, recibe ofertas de los conductores y elige la que más te sirva.</Text>
      <View style={styles.calle} onLayout={e => setAncho(e.nativeEvent.layout.width)}>
        <View style={[styles.lineaCalle, { borderColor: c.headerTrack }]} />
        {/* La key cambia con «reducir movimiento»: el transform animado no se quita de una vista viva. */}
        <Animated.View key={String(reducido)} style={[styles.carro, { transform: [{ translateX: reducido ? ancho / 2 - 20 : x }] }]}>
          <Icon name="carro" size={30} color={c.accent} strokeWidth={1.8} />
        </Animated.View>
      </View>
    </PressableScale>
  );
}

function Promo({ icono, rotulo, frase, texto, onPress }: { icono: IconName; rotulo: string; frase: string; texto: string; onPress: () => void }) {
  const styles = useStyles();
  const { c } = useTheme();
  return (
    <PressableScale onPress={onPress} style={[styles.promo, styles.promoClara]} accessibilityRole="button" accessibilityLabel={`${frase}. ${texto}`}>
      <View style={styles.promoFila}>
        <View style={styles.promoTextos}>
          <Text style={[styles.promoRotulo, { color: c.goldText }]}>{rotulo.toUpperCase()}</Text>
          <Text style={[styles.promoFrase, { color: c.textStrong }]}>{frase}</Text>
          <Text style={[styles.promoTexto, { color: c.text }]}>{texto}</Text>
        </View>
        <Flotar>
          <View style={[styles.promoIcono, { backgroundColor: c.accentSoft }]}>
            <Icon name={icono} size={30} color={c.goldText} />
          </View>
        </Flotar>
      </View>
    </PressableScale>
  );
}

function Cierre({ onEntrar, onRegistrarse }: { onEntrar: () => void; onRegistrarse: () => void }) {
  const styles = useStyles();
  const { c } = useTheme();
  return (
    <View style={[styles.cierre, { backgroundColor: c.header }]}>
      <Text style={[styles.cierreFrase, { color: c.onHeader }]}>Pide, agenda y publica con tu cuenta</Text>
      <Text style={[styles.cierreTexto, { color: c.onHeader }]}>Crea tu cuenta gratis con tu celular o con Google y empieza en un minuto.</Text>
      <PressableScale onPress={onRegistrarse} style={[styles.cierreBoton, { backgroundColor: c.accent }]} accessibilityRole="button">
        <Text style={[styles.cierreBotonTexto, { color: c.onAccent }]}>Crear cuenta</Text>
      </PressableScale>
      <PressableScale onPress={onEntrar} style={[styles.cierreBoton, styles.cierreBotonBorde]} accessibilityRole="button">
        <Text style={[styles.cierreBotonTexto, { color: c.onHeader }]}>Ya tengo cuenta: iniciar sesión</Text>
      </PressableScale>
    </View>
  );
}

/** «Iniciar sesión o registrarse», siempre a mano abajo; entra subiendo. */
function BotonFlotante({ abajo, onPress }: { abajo: number; onPress: () => void }) {
  const styles = useStyles();
  const { c, shadow } = useTheme();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.spring(v, { toValue: 1, delay: 500, speed: 10, bounciness: 8, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [v]);
  const y = v.interpolate({ inputRange: [0, 1], outputRange: [ALTO_BOTON + abajo + 20, 0] });
  return (
    <Animated.View pointerEvents="box-none" style={[styles.flotante, { bottom: abajo, transform: [{ translateY: y }] }]}>
      <PressableScale onPress={onPress} style={[styles.flotanteBoton, { backgroundColor: c.brand }, shadow.card]} accessibilityRole="button" accessibilityLabel="Iniciar sesión o registrarse">
        <Icon name="usuario" size={20} color={c.onBrand} strokeWidth={2} />
        <Text style={[styles.flotanteTexto, { color: c.onBrand }]} maxFontSizeMultiplier={1.2}>Iniciar sesión o registrarse</Text>
      </PressableScale>
    </Animated.View>
  );
}

function Cargando() {
  const styles = useStyles();
  return (
    <View style={styles.seccion} accessibilityLabel="Cargando la vitrina">
      <View style={styles.encabezado}>
        <View style={styles.encabezadoTextos}>
          <Skeleton width={90} height={10} />
          <Skeleton width="80%" height={22} style={styles.esqueletoFrase} />
        </View>
      </View>
      <View style={styles.fila}>
        {[0, 1, 2].map(i => (
          <Skeleton key={i} width={150} height={190} r={radius.lg} />
        ))}
      </View>
    </View>
  );
}

const ALTO_CHIP = 26;

const useStyles = makeStyles((c, shadow) => ({
  raiz: { flex: 1, backgroundColor: c.bg },
  bloque: { paddingHorizontal: 16, marginTop: 28 },
  seccion: { marginTop: 30 },
  encabezado: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 16, marginBottom: 14, gap: 12 },
  encabezadoTextos: { flex: 1 },
  rotulo: { fontFamily: font.bold, fontSize: 11, letterSpacing: 1.2, color: c.goldText, marginBottom: 4 },
  frase: { fontFamily: font.display, fontSize: 22, lineHeight: 28, color: c.textStrong },
  textoSeccion: { fontFamily: font.regular, fontSize: 13.5, lineHeight: 19, color: c.muted, marginTop: 4 },
  verTodo: { flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 4 },
  verTodoTexto: { fontFamily: font.semibold, fontSize: 13, color: c.goldText },
  fila: { flexDirection: 'row', gap: 14, paddingHorizontal: 16, paddingBottom: 6 },
  columna: { paddingHorizontal: 16, gap: 10 },
  sinFoto: { backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' },
  esqueletoFrase: { marginTop: 10 },

  producto: { width: 152 },
  productoFoto: { width: 152, height: 152, borderRadius: radius.lg },
  puesto: { position: 'absolute', top: 8, left: 8, height: ALTO_CHIP, minWidth: ALTO_CHIP, paddingHorizontal: 8, borderRadius: ALTO_CHIP / 2, alignItems: 'center', justifyContent: 'center' },
  puestoTexto: { fontFamily: font.extra, fontSize: 12 },
  productoNombre: { fontFamily: font.semibold, fontSize: 14, lineHeight: 18, color: c.textStrong, marginTop: 8 },
  productoTienda: { fontFamily: font.regular, fontSize: 12.5, color: c.muted, marginTop: 2 },
  productoPrecio: { fontFamily: font.bold, fontSize: 14, color: c.goldText, marginTop: 4 },

  comida: { width: 218, height: 268, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: c.surface2 },
  comidaPrecio: { position: 'absolute', top: 12, right: 12, height: 32, borderRadius: 16, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: marca.arena },
  comidaPrecioTexto: { fontFamily: font.extra, fontSize: 13, color: marca.indigo },
  comidaTextos: { position: 'absolute', left: 14, right: 14, bottom: 14 },
  comidaNombre: { fontFamily: font.display, fontSize: 18, lineHeight: 23, color: '#FFFFFF' },
  comidaTienda: { fontFamily: font.medium, fontSize: 13, color: 'rgba(255,255,255,0.8)', marginTop: 3 },

  tienda: { width: 236, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, ...shadow.low },
  tiendaFoto: { width: 58, height: 58, borderRadius: radius.md },
  tiendaTextos: { flex: 1 },
  tiendaNombre: { fontFamily: font.semibold, fontSize: 14.5, color: c.textStrong },
  tiendaCategoria: { fontFamily: font.regular, fontSize: 12.5, color: c.muted, marginTop: 1 },
  tiendaPie: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 5 },
  punto: { width: 8, height: 8, borderRadius: 4 },
  tiendaEstado: { fontFamily: font.medium, fontSize: 12, color: c.text, marginRight: 4 },

  propiedad: { borderRadius: radius.xl, overflow: 'hidden', backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
  propiedadFoto: { width: '100%', height: 190 },
  propiedadTipo: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 5, height: ALTO_CHIP, paddingHorizontal: 10, borderRadius: ALTO_CHIP / 2, backgroundColor: marca.arena },
  propiedadTipoTexto: { fontFamily: font.bold, fontSize: 12, color: marca.indigo },
  propiedadPrecio: { position: 'absolute', left: 14, bottom: 10, fontFamily: font.display, fontSize: 24, color: '#FFFFFF' },
  propiedadPeriodo: { fontFamily: font.medium, fontSize: 14 },
  propiedadTextos: { padding: 14 },
  propiedadTitulo: { fontFamily: font.semibold, fontSize: 15.5, color: c.textStrong },
  propiedadDatos: { fontFamily: font.regular, fontSize: 13, color: c.muted, marginTop: 3 },

  empleo: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
  empleoIcono: { width: 52, height: 52, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  empleoTextos: { flex: 1 },
  empleoTitulo: { fontFamily: font.semibold, fontSize: 15, color: c.textStrong },
  empleoEmpresa: { fontFamily: font.regular, fontSize: 13, color: c.muted, marginTop: 2 },
  empleoChips: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  empleoSalario: { fontFamily: font.bold, fontSize: 13, color: c.success, flexShrink: 1 },
  empleoJornada: { fontFamily: font.medium, fontSize: 12, color: c.muted },

  actividad: { width: 196 },
  actividadFoto: { width: 196, height: 130, borderRadius: radius.lg },
  actividadCuando: { position: 'absolute', left: 10, bottom: 10, height: ALTO_CHIP, borderRadius: ALTO_CHIP / 2, paddingHorizontal: 10, justifyContent: 'center', backgroundColor: c.accent },
  actividadCuandoTexto: { fontFamily: font.bold, fontSize: 12, color: c.onAccent },
  actividadTipo: { fontFamily: font.bold, fontSize: 10.5, letterSpacing: 1, color: c.goldText, marginTop: 9 },
  actividadTitulo: { fontFamily: font.semibold, fontSize: 14.5, lineHeight: 19, color: c.textStrong, marginTop: 2 },
  actividadLugar: { fontFamily: font.regular, fontSize: 12.5, color: c.muted, marginTop: 2 },

  servicio: { width: 176, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
  servicioFoto: { width: '100%', height: 116 },
  servicioTextos: { padding: 11 },
  servicioNombre: { fontFamily: font.semibold, fontSize: 14, lineHeight: 18, color: c.textStrong },
  servicioTienda: { fontFamily: font.regular, fontSize: 12.5, color: c.muted, marginTop: 2 },
  servicioPrecio: { fontFamily: font.bold, fontSize: 13, color: c.goldText, marginTop: 5 },

  promos: { gap: 14, marginTop: 34 },
  promo: { borderRadius: radius.xl, padding: 20, overflow: 'hidden' },
  promoClara: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
  promoFila: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  promoTextos: { flex: 1 },
  promoRotulo: { fontFamily: font.bold, fontSize: 11, letterSpacing: 1.2, marginBottom: 4 },
  promoFrase: { fontFamily: font.display, fontSize: 22, lineHeight: 28 },
  promoTexto: { fontFamily: font.regular, fontSize: 13.5, lineHeight: 19, marginTop: 6, opacity: 0.85 },
  promoIcono: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  calle: { height: 44, marginTop: 14, justifyContent: 'center', overflow: 'hidden' },
  lineaCalle: { position: 'absolute', left: 0, right: 0, bottom: 6, borderTopWidth: 2, borderStyle: 'dashed' },
  carro: { position: 'absolute', left: 0, bottom: 8 },

  cierre: { borderRadius: radius.xl, padding: 22 },
  cierreFrase: { fontFamily: font.display, fontSize: 24, lineHeight: 30 },
  cierreTexto: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, marginTop: 8, marginBottom: 18, opacity: 0.85 },
  cierreBoton: { height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', marginTop: 10, borderWidth: 1, borderColor: 'transparent' },
  cierreBotonBorde: { borderColor: c.headerTrack },
  cierreBotonTexto: { fontFamily: font.bold, fontSize: 15 },

  flotante: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  flotanteBoton: { flexDirection: 'row', alignItems: 'center', gap: 10, height: ALTO_BOTON, borderRadius: ALTO_BOTON / 2, paddingHorizontal: 24 },
  flotanteTexto: { fontFamily: font.bold, fontSize: 15.5 },
}));
