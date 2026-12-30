import ImagenConCarga from '../components/ImagenConCarga';
import InfoConCuenta from '../components/InfoConCuenta';
import CargaMascota from '../components/mascota/CargaMascota';
import { useLectura } from '../useLectura';
/**
 * Detalle de una propiedad: fotos, precio, datos clave (habitaciones, baños,
 * área o capacidad), descripción, características, condiciones, dónde queda
 * en el mapa y, abajo y siempre a la vista, llamar o escribir por WhatsApp a
 * quien la publicó. El dueño ve además «Editar». Desde Explorar la foto llega
 * volando de su tarjeta y los datos suben con ella (VueloPortada).
 */
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { HeaderHeightContext } from '@react-navigation/elements';
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  Linking,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getPropiedad, imagenUrl, Propiedad } from '../api';
import { useAuth } from '../AuthContext';
import { PressableScale } from '../components/anim';
import { VeloBarraEstado } from '../components/BarraVidrioNegocio';
import { BordeSuperiorDestello } from '../components/BordeSuperiorDestello';
import { telefonoInternacional } from '../components/BotonesContacto';
import Icon, { IconName } from '../components/Icon';
import { colorPropiedad, MapaVitrina, PinPropiedad, vistaDe, ZOOM } from '../components/Mapa';
import SuperficieVidrio from '../components/SuperficieVidrio';
import { useTituloEnBarra } from '../components/TituloEnBarra';
import { usePortadaViajera } from '../components/usePortadaViajera';
import { aspectoDe, avisarPortada, ClavePortada, EscenaTienda, HOJA_SOBRE_PORTADA, SeVaAlVolver } from '../components/VueloPortada';
import { comoLlegar } from '../comoLlegar';
import { irAEntrar } from '../RootNavigation';
import { FONDO_VIDRIO_PROPIEDAD } from '../fondosVidrio';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { ALTO_FOTO_PROPIEDAD, haceCuantoPublicada, ICONO_SIN_FOTO, periodoPrecio, pesos, tipoPropiedad } from '../propiedades';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { usePolling } from '../usePolling';

type Props = NativeStackScreenProps<RootStackParamList, 'Propiedad'>;

const TITULO_CONDICIONES = {
  venta: 'Condiciones de la venta',
  alquiler: 'Requisitos para arrendar',
  eventos: 'Condiciones del alquiler',
} as const;

export default function PropiedadScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { auth } = useAuth();
  // Sin cuenta también se ve (vacío = petición sin sesión).
  const token = auth?.token ?? '';
  const [propiedad, setPropiedad] = useState<Propiedad | null>(route.params.previa ?? null);
  // Falso mientras solo está lo que traía la tarjeta (sin el contacto).
  const [completa, setCompleta] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(() => {
    getPropiedad(token, id)
      .then(p => {
        setPropiedad(p);
        setCompleta(true);
        setError(null);
      })
      .catch(e => setError(messageFromError(e, 'No se pudo cargar la propiedad.')));
  }, [token, id]);

  useLectura(cargar, [cargar]);
  // Si el dueño cambia el precio o la oculta, se ve aquí.
  usePolling(cargar, 60000, ['propiedades']);

  const clave: ClavePortada = `propiedad-${id}`;
  const desplazado = useRef(0);
  // En otra foto de la galería no se devuelve la primera.
  const enOtraFoto = useRef(false);
  const fallo = !!error && !completa;
  const { enVuelo, enMovimiento, cerrando } = usePortadaViajera(navigation, clave, {
    desplazado,
    sinRegreso: enOtraFoto,
    conCabecera: !!propiedad,
    conPortada: !!propiedad?.galeria.length,
    conError: fallo,
    espacioAbajo: 0,
  });
  // Al bajar, el título sube a la barra en una píldora.
  const altoBarra = useContext(HeaderHeightContext) ?? 0;
  const scroll = useRef<ScrollView>(null);
  const { onScroll, onLayoutTitulo, estiloTitulo } = useTituloEnBarra(navigation, {
    titulo: propiedad?.titulo ?? route.params.titulo,
    fuente: FONDO_VIDRIO_PROPIEDAD,
    altoBarra,
    inicioHoja: ALTO_FOTO_PROPIEDAD + altoBarra - HOJA_SOBRE_PORTADA,
    irArriba: () => scroll.current?.scrollTo({ y: 0, animated: true }),
    alDesplazar: y => { desplazado.current = y; },
  });
  // El mapa es pesado de montar: espera a que la foto y los datos terminen de subir.
  const [conMapa, setConMapa] = useState(false);
  useEffect(() => {
    if (completa && !enMovimiento) setConMapa(true);
  }, [completa, enMovimiento]);

  if (!propiedad || fallo) {
    return (
      <View style={styles.centro}>
        {error ? (
          <>
            <Icon name="casa" size={32} color={c.chevron} />
            <Text style={styles.errorTxt}>{error}</Text>
            <PressableScale style={styles.reintentar} onPress={cargar}>
              <Text style={styles.reintentarTxt}>Reintentar</Text>
            </PressableScale>
          </>
        ) : (
          <CargaMascota accion="buscar" texto="Consultando el inmueble" />
        )}
      </View>
    );
  }

  const p = propiedad;
  const tipo = tipoPropiedad(p.tipo);
  const punto = { lat: p.lat, lng: p.lng };
  const datos: { icono: IconName; valor: string; etiqueta: string }[] =
    p.tipo === 'eventos'
      ? [
          { icono: 'usuarios', valor: p.capacidad ? String(p.capacidad) : '—', etiqueta: 'Personas' },
          ...(p.area_m2 ? [{ icono: 'area' as IconName, valor: `${p.area_m2} m²`, etiqueta: 'Área' }] : []),
        ]
      : [
          { icono: 'cama', valor: String(p.habitaciones ?? '—'), etiqueta: p.habitaciones === 1 ? 'Habitación' : 'Habitaciones' },
          { icono: 'ducha', valor: String(p.banos ?? '—'), etiqueta: p.banos === 1 ? 'Baño' : 'Baños' },
          ...(p.area_m2 ? [{ icono: 'area' as IconName, valor: `${p.area_m2} m²`, etiqueta: 'Área' }] : []),
          ...(p.estrato ? [{ icono: 'escudo' as IconName, valor: String(p.estrato), etiqueta: 'Estrato' }] : []),
        ];
  const mensaje = `Hola, vi en Vitrina tu ${tipo.texto.toLowerCase()} «${p.titulo}» (${pesos(p.precio)}${periodoPrecio(p.tipo)}). ¿Sigue disponible?`;

  async function abrir(url: string, que: string) {
    try {
      await Linking.openURL(url);
    } catch {
      toast.error(`No se pudo abrir ${que}`, p.contacto_telefono);
    }
  }

  return (
    <View style={[styles.container, cerrando && styles.sinFondo]}>
      <View nativeID={FONDO_VIDRIO_PROPIEDAD} collapsable={false} style={styles.lleno}>
      <EscenaTienda id={clave}>
      <Animated.ScrollView
        ref={scroll as any}
        contentContainerStyle={{ paddingBottom: 110 + insets.bottom }}
        onScroll={onScroll}
        scrollEventThrottle={16}>
        <Galeria
          fotos={p.galeria}
          icono={tipo.icono}
          sinFondo={enMovimiento}
          oculta={enVuelo}
          inmediata={!!route.params.vuelo}
          onPrimera={aspecto => avisarPortada(clave, aspecto)}
          onCambiar={i => { enOtraFoto.current = i > 0; }}
        />

        <BordeSuperiorDestello radio={HOJA_SOBRE_PORTADA} style={styles.cuerpo}>
          {p.es_mia && (
            <View style={styles.mia}>
              <Icon name="usuario" size={16} color={c.goldText} />
              <Text style={styles.miaTxt}>
                {p.disponible ? 'Es tu propiedad. Así la ven los clientes.' : 'Es tu propiedad y está oculta: los clientes no la ven.'}
              </Text>
              <PressableScale onPress={() => navigation.navigate('EditarPropiedad', { id: p.id })} hitSlop={8}>
                <Text style={styles.miaAccion}>Editar</Text>
              </PressableScale>
            </View>
          )}

          <View style={styles.filaTipo}>
            <View style={[styles.tipo, { borderColor: colorPropiedad(c, p.tipo) }]}>
              <Icon name={tipo.icono} size={13} color={colorPropiedad(c, p.tipo)} strokeWidth={2.4} />
              <Text style={styles.tipoTxt}>{tipo.texto}</Text>
            </View>
            {!!p.publicada_at && <Text style={styles.publicada}>Publicada {haceCuantoPublicada(p.publicada_at)}</Text>}
          </View>

          {!p.limitado && <Text style={styles.precio}>
            {pesos(p.precio)}
            <Text style={styles.periodo}>{periodoPrecio(p.tipo)}</Text>
          </Text>}
          {p.negociable && <Text style={styles.negociable}>Precio negociable</Text>}
          <Animated.Text style={[styles.titulo, estiloTitulo]} onLayout={onLayoutTitulo}>{p.titulo}</Animated.Text>
          {p.limitado ? (
            <InfoConCuenta que="el precio, la ubicación en el mapa y el contacto" style={styles.conCuenta} />
          ) : <View style={styles.direccion}>
            <Icon name="ubicacion" size={15} color={c.muted} />
            <Text style={styles.direccionTxt}>{[p.direccion, p.barrio].join(' · ')}</Text>
          </View>}

          <View style={styles.datos}>
            {datos.map(d => (
              <View key={d.etiqueta} style={styles.dato}>
                <Icon name={d.icono} size={20} color={c.accent} strokeWidth={1.9} />
                <Text style={styles.datoValor}>{d.valor}</Text>
                <Text style={styles.datoEtiqueta}>{d.etiqueta}</Text>
              </View>
            ))}
          </View>

          <Text style={styles.seccion}>Descripción</Text>
          <Text style={styles.texto}>{p.descripcion || (completa ? '' : 'Cargando la descripción…')}</Text>

          {p.caracteristicas.length > 0 && (
            <>
              <Text style={styles.seccion}>{p.tipo === 'eventos' ? 'Qué incluye' : 'Características'}</Text>
              <View style={styles.chips}>
                {p.caracteristicas.map(car => (
                  <View key={car} style={styles.chip}>
                    <Icon name="check" size={13} color={c.success} strokeWidth={2.6} />
                    <Text style={styles.chipTxt}>{car}</Text>
                  </View>
                ))}
              </View>
            </>
          )}

          {!!p.condiciones && (
            <>
              <Text style={styles.seccion}>{TITULO_CONDICIONES[p.tipo]}</Text>
              <Text style={styles.texto}>{p.condiciones}</Text>
            </>
          )}

          {!p.limitado && <>
          <Text style={styles.seccion}>Ubicación</Text>
          <View style={styles.mapa} pointerEvents="none">
            {conMapa && <MapaVitrina style={styles.lleno} vistaInicial={vistaDe(punto, ZOOM.barrio)} vista={vistaDe(punto, ZOOM.barrio)} quieto recortado>
              <PinPropiedad punto={punto} tipo={p.tipo} precio={p.precio} nombre={p.titulo} seleccionado />
            </MapaVitrina>}
          </View>
          <View style={styles.botonesMapa}>
            <PressableScale
              style={styles.secundario}
              onPress={() =>
                comoLlegar(
                  { punto, nombre: p.titulo, tipo: 'propiedad', detalle: [p.direccion, p.barrio].filter(Boolean).join(' · ') },
                  { elegirModo: true },
                )
              }>
              <Icon name="ubicacion" size={15} color={c.text} />
              <Text style={styles.secundarioTxt}>Cómo llegar</Text>
            </PressableScale>
            <PressableScale style={styles.secundario} onPress={() => navigation.navigate('MapaPropiedades')}>
              <Icon name="mapa" size={15} color={c.text} />
              <Text style={styles.secundarioTxt}>Ver otras cerca</Text>
            </PressableScale>
          </View>
          </>}

          {!!p.contacto_telefono && <>
          <Text style={styles.seccion}>Publicado por</Text>
          <View style={styles.contacto}>
            <View style={styles.avatar}>
              <Text style={styles.avatarTxt}>{p.contacto_nombre.trim().charAt(0).toUpperCase() || '?'}</Text>
            </View>
            <View style={styles.lleno}>
              <Text style={styles.contactoNombre}>{p.contacto_nombre}</Text>
              <Text style={styles.contactoTel}>{p.contacto_telefono}</Text>
            </View>
          </View>
          </>}
        </BordeSuperiorDestello>
      </Animated.ScrollView>
      </EscenaTienda>
      </View>
      <SeVaAlVolver style={styles.velo}><VeloBarraEstado /></SeVaAlVolver>

      {/* Contacto siempre a la vista, en vidrio: el detalle pasa por detrás. */}
      <SeVaAlVolver style={[styles.barra, { bottom: insets.bottom + 12 }]}>
        <SuperficieVidrio fuente={FONDO_VIDRIO_PROPIEDAD} radio={radius.xl} />
        {p.limitado ? (
          <PressableScale style={styles.whatsapp} accessibilityRole="button" onPress={irAEntrar}>
            <Text style={styles.whatsappTxt}>Inicia sesión para contactar</Text>
          </PressableScale>
        ) : <>
        <PressableScale
          style={styles.llamar}
          disabled={!p.contacto_telefono}
          onPress={() => abrir(`tel:${p.contacto_telefono}`, 'el marcador')}
          accessibilityLabel={`Llamar a ${p.contacto_nombre}`}>
          <Icon name="telefono" size={18} color={c.textStrong} />
          <Text style={styles.llamarTxt}>Llamar</Text>
        </PressableScale>
        <PressableScale
          style={styles.whatsapp}
          disabled={!p.contacto_telefono}
          onPress={() => abrir(`https://wa.me/${telefonoInternacional(p.contacto_telefono)}?text=${encodeURIComponent(mensaje)}`, 'WhatsApp')}
          accessibilityLabel={`Escribir por WhatsApp a ${p.contacto_nombre}`}>
          <Icon name="whatsapp" size={18} color={c.onBrand} />
          <Text style={styles.whatsappTxt}>Escribir por WhatsApp</Text>
        </PressableScale>
        </>}
      </SeVaAlVolver>
    </View>
  );
}

type PropsGaleria = {
  fotos: string[];
  icono: IconName;
  /** La foto que voló va por detrás: sin fondo, y la primera escondida mientras se mueve. */
  sinFondo: boolean;
  oculta: boolean;
  /** Sin fundido al cargar: releva a la que voló. */
  inmediata: boolean;
  /** La primera cargó (con su `aspecto`), o no va a cargar. */
  onPrimera: (aspecto?: number) => void;
  onCambiar: (indice: number) => void;
};

/** Fotos de lado a lado, una por pantalla, con el contador. Suben detrás de la barra de arriba. */
function Galeria({ fotos, icono, sinFondo, oculta, inmediata, onPrimera, onCambiar }: PropsGaleria) {
  const { c } = useTheme();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const [actual, setActual] = useState(0);
  const altoBarra = useContext(HeaderHeightContext) ?? 0;
  const alto = ALTO_FOTO_PROPIEDAD + altoBarra;

  if (fotos.length === 0) {
    return (
      <View style={[styles.galeriaVacia, { height: alto }, sinFondo && styles.sinFondo]}>
        <View style={{ opacity: oculta ? 0 : 1 }}>
          <Icon name={icono} size={ICONO_SIN_FOTO.ficha} color={c.mutedSoft} />
        </View>
      </View>
    );
  }

  function alDeslizar(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const indice = Math.round(e.nativeEvent.contentOffset.x / width);
    setActual(indice);
    onCambiar(indice);
  }

  return (
    <View>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={alDeslizar}>
        {fotos.map((f, i) => (
          <ImagenConCarga
            key={`${f}-${i}`}
            source={{ uri: imagenUrl(f) }}
            resizeMethod="resize"
            fadeDuration={i === 0 && inmediata ? 0 : 100}
            style={[
              { width, height: alto, backgroundColor: i === 0 && sinFondo ? 'transparent' : c.surface2 },
              { opacity: i === 0 && oculta ? 0 : 1 },
            ]}
            onLoad={i === 0 ? e => onPrimera(aspectoDe(e)) : undefined}
            onError={i === 0 ? () => onPrimera() : undefined}
            resizeMode="cover"
            accessibilityLabel={`Foto ${i + 1} de ${fotos.length}`}
          />
        ))}
      </ScrollView>
      {fotos.length > 1 && (
        // Al volver se van: si no, bajaban solos por encima de la lista.
        <SeVaAlVolver style={styles.marcas}>
          <View style={styles.contador}>
            <Text style={styles.contadorTxt}>{actual + 1}/{fotos.length}</Text>
          </View>
          <View style={styles.puntos}>
            {fotos.map((f, i) => (
              <View key={`${f}-p${i}`} style={[styles.punto, i === actual && styles.puntoActivo]} />
            ))}
          </View>
        </SeVaAlVolver>
      )}
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12, backgroundColor: c.bg },
  errorTxt: { color: c.text, fontFamily: font.medium, fontSize: 15, textAlign: 'center' },
  reintentar: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: c.brand },
  reintentarTxt: { color: c.onBrand, fontFamily: font.bold },
  lleno: { flex: 1 },
  galeriaVacia: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface2 },
  marcas: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  contador: {
    position: 'absolute', right: 14, bottom: HOJA_SOBRE_PORTADA + 10, backgroundColor: 'rgba(15,13,10,0.62)',
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill,
  },
  contadorTxt: { color: '#FFFFFF', fontFamily: font.semibold, fontSize: 12 },
  puntos: { position: 'absolute', bottom: HOJA_SOBRE_PORTADA + 16, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 6 },
  punto: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.55)' },
  puntoActivo: { backgroundColor: '#FFFFFF', width: 18 },
  sinFondo: { backgroundColor: 'transparent' },
  velo: { position: 'absolute', top: 0, left: 0, right: 0 },
  // La hoja con los datos sube un poco sobre la foto, como en la tienda.
  cuerpo: { marginTop: -HOJA_SOBRE_PORTADA, padding: 20, paddingTop: 22 },
  mia: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.accentSoft,
    borderRadius: radius.md, padding: 12, marginBottom: 16,
  },
  miaTxt: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 13 },
  miaAccion: { color: c.goldText, fontFamily: font.bold, fontSize: 14 },
  filaTipo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  tipo: {
    flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1.5, borderRadius: radius.pill,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  tipoTxt: { color: c.textStrong, fontFamily: font.semibold, fontSize: 12 },
  publicada: { color: c.muted, fontFamily: font.regular, fontSize: 12 },
  precio: { color: c.textStrong, fontFamily: font.displayExtra, fontSize: 28, marginTop: 12 },
  periodo: { color: c.muted, fontFamily: font.medium, fontSize: 15 },
  negociable: { color: c.goldText, fontFamily: font.semibold, fontSize: 13, marginTop: 2 },
  titulo: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 19, lineHeight: 25, marginTop: 8 },
  conCuenta: { marginTop: 16 },
  direccion: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  direccionTxt: { flex: 1, color: c.muted, fontFamily: font.regular, fontSize: 14 },
  datos: { flexDirection: 'row', gap: 10, marginTop: 18 },
  dato: {
    flex: 1, alignItems: 'center', gap: 3, paddingVertical: 12, borderRadius: radius.lg,
    backgroundColor: c.surface, ...shadow.soft,
  },
  datoValor: { color: c.textStrong, fontFamily: font.display, fontSize: 16, marginTop: 2 },
  datoEtiqueta: { color: c.muted, fontFamily: font.regular, fontSize: 11.5 },
  seccion: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 16, marginTop: 24, marginBottom: 8 },
  texto: { color: c.text, fontFamily: font.regular, fontSize: 15, lineHeight: 22 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 11, paddingVertical: 6,
    borderRadius: radius.pill, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border,
  },
  chipTxt: { color: c.text, fontFamily: font.medium, fontSize: 13 },
  mapa: { height: 170, borderRadius: radius.md, overflow: 'hidden', backgroundColor: c.surface2 },
  botonesMapa: { flexDirection: 'row', gap: 10, marginTop: 10 },
  secundario: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md, paddingVertical: 11,
  },
  secundarioTxt: { color: c.text, fontFamily: font.semibold, fontSize: 14 },
  contacto: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg,
    backgroundColor: c.surface, ...shadow.soft,
  },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { color: c.onAccent, fontFamily: font.displayExtra, fontSize: 17 },
  contactoNombre: { color: c.textStrong, fontFamily: font.semibold, fontSize: 15 },
  contactoTel: { color: c.muted, fontFamily: font.regular, fontSize: 13, marginTop: 1 },
  // Flota sobre el detalle; sin fondo ni sombra propios (los pone SuperficieVidrio).
  barra: {
    position: 'absolute', left: 12, right: 12, flexDirection: 'row', gap: 10, padding: 12,
  },
  llamar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 18,
    borderRadius: radius.md, borderWidth: 1, borderColor: c.borderStrong, paddingVertical: 14,
  },
  llamarTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  whatsapp: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    borderRadius: radius.md, backgroundColor: c.brand, paddingVertical: 14,
  },
  whatsappTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 15 },
}));
