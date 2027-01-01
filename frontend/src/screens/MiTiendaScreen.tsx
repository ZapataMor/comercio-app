import ImagenConCarga from '../components/ImagenConCarga';
import CargaMascota from '../components/mascota/CargaMascota';
import CamposDireccion from '../components/CamposDireccion';
import DondeAtiende from '../components/DondeAtiende';
import { normalizarDireccion } from '../direccion';
import { direccionValida, errorDireccion, telefonoValido, errorTelefono } from '../direccion';
/**
 * Mi Tienda — los datos del negocio activo.
 *
 *  - Vista: portada con la foto, el nombre y si está abierto; datos rápidos
 *    (tiempo de preparación y horario de hoy), ubicación y contacto, y el
 *    horario de la semana con el de hoy resaltado.
 *  - Formulario (solo el propietario): crear o editar el negocio, agrupado
 *    en secciones. También crea OTRO negocio (`nuevo`).
 */
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  tienePermiso,
  ClaveHorario,
  ConteoVisitas,
  Coordenadas,
  DiaSemana,
  getVisitasNegocio,
  HorarioSemana,
  imagenUrl,
  Negocio,
  VisitasNegocio,
} from '../api';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import BarrioSelect from '../components/BarrioSelect';
import { DropdownMultiple } from '../components/Dropdown';
import EditorHorario, { DIAS, errorHorario, hora12 } from '../components/EditorHorario';
import FieldError from '../components/FieldError';
import Icon, { IconName } from '../components/Icon';
import CalendariosActividad from '../components/CalendariosActividad';
import { useConfirmar } from '../components/Confirmacion';
import ListaAtributos from '../components/ListaAtributos';
import { PuntajeResenas } from '../components/Resenas';
import SelectorImagen from '../components/SelectorImagen';
import SelectorUbicacion, { ModalMapa } from '../components/SelectorUbicacion';
import { FieldErrors, fieldErrorsFromError, messageFromError } from '../formErrors';
import { useNegocio } from '../NegocioContext';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { DesplazableTutorial, Objetivo, useDesplazableTutorial } from '../tutorial/Objetivo';
import { useToast } from '../Toast';
import { useLecturaEnFoco } from '../useLectura';
import { useHayCambios, useSalirSinGuardar } from '../useSalirSinGuardar';

type Props = NativeStackScreenProps<RootStackParamList, 'MiTienda'>;

/** Tipos de negocio sugeridos. "Otro" habilita un campo de texto libre. */
const CATEGORIAS_NEGOCIO = [
  'Restaurante',
  'Panadería',
  'Ferretería',
  'Taller de carros',
  'Taller de motos',
  'Repuestos',
  'Heladería',
  'Corresponsal',
  'Papelería',
  'Minimercado',
  'Comidas rápidas',
  'Supermercado',
  'Almacén de ropa',
  'Tecnología',
  'Café',
  'Licorería',
  'Frutería',
  'Carnicería',
  'Barbería',
  'Belleza',
  'Mascotas',
  'Otro',
];

const OPCIONES_CATEGORIA = CATEGORIAS_NEGOCIO.map(cat => ({ label: cat, value: cat }));

const ERROR_CASA = 'Marca tu casa en el mapa: solo la verá quien vaya a recoger un pedido o tenga una cita confirmada.';

/** Días de la semana en el orden de `Date.getDay()` (domingo = 0). */
const SEMANA: DiaSemana[] = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'];

/** Qué horario rige hoy: el de festivos si el servidor dice que lo es, o el del día. */
function claveDeHoy(n: Negocio): ClaveHorario {
  return n.festivo_hoy ? 'fes' : SEMANA[new Date().getDay()];
}

function categoriasDe(n: Negocio): string[] {
  return (n.categorias?.length ? n.categorias : [n.categoria]).filter((cat): cat is string => !!cat);
}

export default function MiTiendaScreen({ navigation, route }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { negocio: negocioActivo, cargando, crear, guardar } = useNegocio();
  const toast = useToast();
  // `nuevo`: crear OTRO negocio (no editar el activo). Sin negocios, también se crea.
  const creando = !!route.params?.nuevo || (!cargando && !negocioActivo);
  const negocio = creando ? null : negocioActivo;

  // 'ver' = datos de solo lectura · 'editar' = formulario.
  const [modo, setModo] = useState<'ver' | 'editar'>('ver');
  const [guardando, setGuardando] = useState(false);

  // Campos del formulario.
  const [nombre, setNombre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  // Otros nombres («barbería» para una peluquería). La lista se remonta en
  // cada edición (`edicion`) con los valores guardados.
  const [nombresAlternos, setNombresAlternos] = useState<string[]>([]);
  const [alternosIniciales, setAlternosIniciales] = useState<string[]>([]);
  const [edicion, setEdicion] = useState(0);
  const [categorias, setCategorias] = useState<string[]>([]);
  const [categoriaPersonalizada, setCategoriaPersonalizada] = useState('');
  // true cuando el tipo no está en la lista y se escribe a mano ("Otro").
  const [categoriaOtra, setCategoriaOtra] = useState(false);
  const [direccion, setDireccion] = useState('');
  const [barrio, setBarrio] = useState('');
  // Trabaja bajo pedido desde su casa: la dirección y el punto son privados.
  const [desdeCasa, setDesdeCasa] = useState(false);
  // Pin en el mapa (null = el negocio no sale en el mapa).
  const [ubicacion, setUbicacion] = useState<Coordenadas | null>(null);
  // El mapa que se abre desde la pregunta «Tu negocio no saldrá en el mapa».
  const [fijando, setFijando] = useState(false);
  const confirmar = useConfirmar();
  const [telefono, setTelefono] = useState('');
  const [activo, setActivo] = useState(true);
  const [haceDomicilios, setHaceDomicilios] = useState(true);
  // Tiempo promedio de preparación (minutos) que el negocio promete.
  const [tiempo, setTiempo] = useState('20');
  // Horario semanal automático (null = solo abrir/cerrar a mano).
  const [horario, setHorario] = useState<HorarioSemana | null>(null);
  // URI local de una imagen recién elegida (sin subir aún). null = sin cambios.
  const [imagenUri, setImagenUri] = useState<string | null>(null);
  const [errores, setErrores] = useState<FieldErrors>({});
  const [pasoGuia, setPasoGuia] = useState(0);
  const scrollFormulario = useRef<ScrollView>(null);
  // El tutorial de la guía de creación baja hasta el botón «Siguiente».
  const tutorialScroll = useDesplazableTutorial(scrollFormulario);
  const guia = creando;

  // Atrás o «Cancelar» con el formulario a medias: se pregunta antes de perderlo.
  const hayCambios = useHayCambios(
    JSON.stringify([
      nombre, descripcion, nombresAlternos, categorias, categoriaPersonalizada, categoriaOtra, direccion, barrio,
      desdeCasa, ubicacion, telefono, activo, tiempo, horario, imagenUri,
    ]),
    modo === 'editar',
  );
  const { preguntar, salirSinPreguntar } = useSalirSinGuardar(hayCambios);

  function irAlPaso(paso: number) {
    setPasoGuia(paso);
    scrollFormulario.current?.scrollTo({ y: 0, animated: true });
  }

  function siguientePaso() {
    if (pasoGuia === 0) {
      if (!nombre.trim()) { setErrores({ nombre: 'El campo nombre del negocio es obligatorio.' }); return; }
      if (!categorias.length && !categoriaPersonalizada.trim()) {
        setErrores({ categorias: 'Selecciona al menos una categoría para el negocio.' }); return;
      }
    }
    if (pasoGuia === 1) {
      if (!direccionValida(direccion)) { setErrores({ direccion: errorDireccion }); return; }
      if (!barrio.trim()) { setErrores({ barrio: 'Elige el barrio donde queda el negocio.' }); return; }
      if (desdeCasa && !ubicacion) { setErrores({ lat: ERROR_CASA }); return; }
      if (telefono && !telefonoValido(telefono)) { setErrores({ telefono: errorTelefono }); return; }
      // En un local el punto es opcional, pero que no se quede sin saberlo.
      if (!ubicacion) {
        setErrores({});
        confirmar({
          icono: 'mapa',
          titulo: 'Tu negocio no saldrá en el mapa',
          texto: 'Aún no has fijado el punto donde queda. Sin él, los clientes no lo verán en el mapa de Vitrina.',
          textoBoton: 'Fijar en el mapa',
          textoCancelar: 'Seguir sin el mapa',
          // Un instante: iOS no abre un modal mientras otro se está cerrando.
          accion: () => { setTimeout(() => setFijando(true), 350); },
          alCancelar: () => irAlPaso(2),
        });
        return;
      }
    }
    setErrores({});
    irAlPaso(pasoGuia + 1);
  }

  function limpiarError(campo: string) {
    setErrores(prev => {
      const next = { ...prev };
      delete next[campo];
      return next;
    });
  }

  // Al crear un negocio (el primero u otro más) se entra directo al formulario.
  useEffect(() => {
    if (creando) {
      setModo('editar');
    }
  }, [creando]);

  function empezarEdicion(n: Negocio | null) {
    setNombre(n?.nombre ?? '');
    setDescripcion(n?.descripcion ?? '');
    setNombresAlternos(n?.nombres_alternos ?? []);
    setAlternosIniciales(n?.nombres_alternos ?? []);
    setEdicion(e => e + 1);
    const cats = n ? categoriasDe(n) : [];
    const conocidas = cats.filter(cat => CATEGORIAS_NEGOCIO.includes(cat));
    const personalizada = cats.find(cat => !CATEGORIAS_NEGOCIO.includes(cat) && cat !== 'Otro') ?? '';
    setCategorias(conocidas);
    setCategoriaPersonalizada(personalizada);
    setCategoriaOtra(personalizada !== '');
    setDireccion(n?.direccion ?? '');
    setBarrio(n?.barrio ?? '');
    setDesdeCasa(n?.desde_casa ?? false);
    setUbicacion(n?.lat != null && n?.lng != null ? { lat: n.lat, lng: n.lng } : null);
    setTelefono(n?.telefono ?? '');
    setActivo(n?.activo ?? true);
    setHaceDomicilios(n?.hace_domicilios ?? true);
    setTiempo(String(n?.tiempo_preparacion ?? 20));
    setHorario(n?.horario ?? null);
    setImagenUri(null);
    setErrores({});
    setModo('editar');
  }

  /** Lo marcado en el dropdown: las categorías de la lista y "Otro" (texto libre). */
  function cambiarCategorias(elegidas: string[]) {
    setCategorias(elegidas.filter(cat => cat !== 'Otro'));
    const otra = elegidas.includes('Otro');
    setCategoriaOtra(otra);
    if (!otra) {
      setCategoriaPersonalizada('');
    }
    limpiarError('categorias');
  }

  async function onGuardar() {
    setErrores({});
    if (!nombre.trim()) {
      setErrores({ nombre: 'El campo nombre del negocio es obligatorio.' });
      return;
    }
    const categoriasFinales = [
      ...categorias,
      ...(categoriaPersonalizada.trim() ? [categoriaPersonalizada.trim()] : []),
    ];

    if (categoriasFinales.length === 0) {
      setErrores({ categorias: 'Selecciona al menos una categoría para el negocio.' });
      return;
    }
    if (!barrio.trim()) {
      setErrores({ barrio: 'Elige el barrio donde queda el negocio.' });
      return;
    }
    if (!direccionValida(direccion)) { setErrores({ direccion: errorDireccion }); return; }
    if (desdeCasa && !ubicacion) { setErrores({ lat: ERROR_CASA }); return; }
    if (telefono && !telefonoValido(telefono)) { setErrores({ telefono: errorTelefono }); return; }
    const minutos = parseInt(tiempo, 10);
    if (!(minutos >= 5 && minutos <= 180)) {
      setErrores({ tiempo_preparacion: 'Pon un tiempo entre 5 y 180 minutos.' });
      return;
    }
    const errHorario = errorHorario(horario);
    if (errHorario) {
      setErrores({ horario: errHorario });
      return;
    }
    setGuardando(true);
    const eraNuevo = !negocio;
    try {
      const input = {
        nombre: nombre.trim(),
        descripcion: descripcion.trim() || null,
        nombres_alternos: (() => {
          const limpios = [...new Set(nombresAlternos.map(a => a.trim()).filter(Boolean))];
          return limpios.length ? limpios : null;
        })(),
        categoria: categoriasFinales[0],
        categorias: categoriasFinales,
        direccion: normalizarDireccion(direccion) || null,
        barrio: barrio.trim(),
        desde_casa: desdeCasa,
        lat: ubicacion?.lat ?? null,
        lng: ubicacion?.lng ?? null,
        telefono: telefono.trim() || null,
        activo,
        hace_domicilios: haceDomicilios,
        tiempo_preparacion: minutos,
        horario,
      };
      // Crear deja el negocio nuevo como activo.
      await (eraNuevo ? crear : guardar)(input, imagenUri ?? undefined);
      if (eraNuevo) {
        toast.exito('Negocio creado', 'Quedó en revisión. Sube tus productos: cuando lo aprobemos aparecerá al público.');
        salirSinPreguntar();
        navigation.navigate('Home');
      } else {
        toast.exito('Listo', 'Negocio actualizado.');
        setModo('ver');
      }
    } catch (e) {
      const campos = fieldErrorsFromError(e, { categoria: 'categorias', 'categorias.0': 'categorias' });
      if (Object.keys(campos).length > 0) {
        setErrores(campos);
        if (guia) {
          const keys = Object.keys(campos);
          irAlPaso(keys.some(k => ['nombre', 'descripcion', 'categorias', 'imagen'].includes(k)) ? 0
            : keys.some(k => ['direccion', 'barrio', 'telefono', 'lat', 'lng'].includes(k)) ? 1 : 2);
        }
      } else {
        toast.error('No se pudo guardar', messageFromError(e, 'Error'));
      }
    } finally {
      setGuardando(false);
    }
  }

  if (cargando && !negocioActivo && !route.params?.nuevo) {
    return <CargaMascota accion="pintar" texto="Preparando tu tienda" />;
  }

  // ---------------- Vista de solo lectura ----------------
  if (modo === 'ver' && negocio) {
    const foto = imagenUrl(negocio.imagen);
    const hoy = claveDeHoy(negocio);
    const franjaHoy = negocio.horario?.[hoy] ?? null;
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {/* Portada: foto, tipo de negocio, nombre y si está abierto. */}
        <FadeInView style={styles.portada}>
          {foto ? (
            <ImagenConCarga source={{ uri: foto }} resizeMethod="resize" style={styles.portadaFoto} resizeMode="cover" />
          ) : (
            <View style={[styles.portadaFoto, styles.portadaVacia]}>
              <Icon name="tienda" size={56} color={c.mutedSoft} />
            </View>
          )}
          <View style={[styles.portadaVelo, !foto && styles.portadaVeloSinFoto]} />
          <View style={[styles.estado, negocio.activo ? styles.estadoAbierto : styles.estadoCerrado]}>
            <View style={[styles.estadoPunto, { backgroundColor: negocio.activo ? c.success : c.danger }]} />
            <Text style={[styles.estadoTxt, { color: negocio.activo ? c.success : c.danger }]}>
              {negocio.estado_texto ?? (negocio.activo ? 'Abierto' : 'Cerrado')}
            </Text>
          </View>
          <View style={styles.portadaTexto}>
            {categoriasDe(negocio).length > 0 && (
              <Text style={styles.portadaCategoria} numberOfLines={1}>
                {categoriasDe(negocio).join(' · ')}
              </Text>
            )}
            <Text style={styles.portadaNombre} numberOfLines={2}>
              {negocio.nombre}
            </Text>
          </View>
        </FadeInView>

        {!!negocio.descripcion && (
          <FadeInView delay={40}>
            <Text style={styles.descripcion}>{negocio.descripcion}</Text>
          </FadeInView>
        )}

        {/* Datos rápidos. */}
        <FadeInView delay={80} style={styles.datos}>
          <Dato icono="reloj" valor={`~${negocio.tiempo_preparacion ?? 20} min`} etiqueta="Preparación" />
          <Dato
            icono="calendario"
            valor={
              !negocio.horario
                ? 'A mano'
                : negocio.horario.siempre
                  ? '24/7'
                  : franjaHoy
                    ? `${hora12(franjaHoy.abre)}\n${hora12(franjaHoy.cierra)}`
                    : 'No abre'
            }
            etiqueta={
              !negocio.horario
                ? 'Sin horario automático'
                : negocio.horario.siempre
                  ? 'Abierto siempre'
                  : negocio.festivo_hoy ? 'Hoy (festivo)' : 'Hoy'
            }
          />
          <Dato
            icono={negocio.hace_domicilios === false ? 'tienda' : 'moto'}
            valor={negocio.hace_domicilios === false ? 'Solo recoger' : 'Sí'}
            etiqueta="Domicilios"
          />
        </FadeInView>

        <FadeInView delay={100}>
          <PressableScale
            style={styles.resenas}
            accessibilityRole="button"
            onPress={() => navigation.navigate('Resenas', { negocioId: negocio.id, titulo: negocio.nombre })}>
            <Text style={styles.resenasTxt}>Reseñas de tus clientes</Text>
            <PuntajeResenas resenas={negocio.resenas} conVacio />
            <Icon name="chevron" size={14} color={c.muted} />
          </PressableScale>
        </FadeInView>

        {tienePermiso(negocioActivo, 'administrador') && <VisitasTienda key={negocio.id} negocioId={negocio.id} />}

        <FadeInView delay={120} style={styles.seccion}>
          <Text style={styles.seccionTitulo}>Ubicación y contacto</Text>
          <Fila
            icono={negocio.desde_casa ? 'casa' : 'tienda'}
            etiqueta="Dónde atiendes"
            valor={negocio.desde_casa ? 'Desde tu casa, bajo pedido' : 'En un local'}
          />
          <Fila icono="ubicacion" etiqueta="Dirección" valor={negocio.direccion} />
          <Fila
            icono="casa"
            etiqueta="Barrio"
            valor={negocio.barrio}
            vacio={tienePermiso(negocioActivo, 'administrador') ? 'Falta: agrégalo en "Editar información"' : undefined}
          />
          <Fila
            icono="mapa"
            etiqueta="Ubicación en el mapa"
            valor={negocio.lat == null ? null
              : negocio.desde_casa ? 'Privada: solo la ve quien va a recoger un pedido o tiene una cita confirmada'
                : 'Fijada: los clientes te ven en el mapa'}
            vacio="Sin fijar: no apareces en el mapa"
          />
          <Fila icono="telefono" etiqueta="Teléfono" valor={negocio.telefono} ultima />
        </FadeInView>

        <FadeInView delay={160} style={styles.seccion}>
          <Text style={styles.seccionTitulo}>Horario</Text>
          {negocio.horario?.siempre ? (
            <Text style={styles.sinHorario}>
              Abierto 24/7: las 24 horas, todos los días y festivos. Si lo cierras a mano con la tienda de la barra
              superior, sigue cerrado hasta que lo vuelvas a abrir.
            </Text>
          ) : negocio.horario ? (
            DIAS.map(({ clave, nombre: dia }) => {
              const franja = negocio.horario![clave] ?? null;
              const esHoy = clave === hoy;
              return (
                <View
                  key={clave}
                  style={[styles.dia, clave === 'fes' && styles.diaFestivo, esHoy && styles.diaHoy]}>
                  <Text style={[styles.diaNombre, esHoy && styles.diaNombreHoy]}>{dia}</Text>
                  {esHoy && <Text style={styles.hoy}>Hoy</Text>}
                  <Text style={[styles.diaHoras, !franja && styles.diaCerrado]}>
                    {franja ? `${hora12(franja.abre)} - ${hora12(franja.cierra)}${franja.almuerzo ? `\nAlmuerzo ${hora12(franja.almuerzo.inicio)} - ${hora12(franja.almuerzo.fin)}` : ''}` : 'No abre'}
                  </Text>
                </View>
              );
            })
          ) : (
            <Text style={styles.sinHorario}>
              Sin horario automático: abres y cierras a mano con la tienda de la barra superior.
            </Text>
          )}
        </FadeInView>

        {tienePermiso(negocioActivo, 'administrador') ? (
          <PressableScale style={styles.boton} onPress={() => empezarEdicion(negocio)}>
            <Text style={styles.botonTexto}>Editar información</Text>
          </PressableScale>
        ) : (
          <Text style={styles.notaTrabajador}>
            Eres trabajador de este negocio: necesitas permiso de administrador para editar su información.
          </Text>
        )}

      </ScrollView>
    );
  }

  // ---------------- Formulario (crear / editar) ----------------
  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <DesplazableTutorial value={tutorialScroll.valor}>
      <ScrollView ref={scrollFormulario} onScroll={tutorialScroll.onScroll} scrollEventThrottle={32} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {guia && <Objetivo id="tienda.paso" style={styles.aviso} accessibilityLiveRegion="polite">
          <Text style={styles.seccionTitulo}>{`Paso ${pasoGuia + 1} de 3`}</Text>
          <Text style={styles.avisoTxt}>{[
            'Empieza aquí: escribe el nombre y elige qué vende tu negocio. Una foto y una descripción ayudan a reconocerlo.',
            'Di si atiendes en un local o desde tu casa, dónde queda y cómo contactarte. Fija el punto exacto en el mapa para facilitar la recogida.',
            'Define un tiempo de preparación realista y cómo atiendes: a mano, con horario o abierto 24/7. Después de crear el negocio, añade tus productos desde Mis productos.',
          ][pasoGuia]}</Text>
        </Objetivo>}
        {!negocio && (
          <View style={styles.aviso}>
            <Text style={styles.avisoTxt}>
              {negocioActivo
                ? 'Vas a crear otro negocio. Quedarás como su propietario.'
                : 'Aún no has creado tu negocio. Complétalo para empezar a vender.'}
            </Text>
          </View>
        )}

        {(!guia || pasoGuia === 0) && <Objetivo id="tienda.seccion" style={[styles.seccion, guia && { borderWidth: 2, borderColor: c.accent }]}>
          <Text style={styles.seccionTitulo}>Tu negocio</Text>
          <SelectorImagen
            label="Foto del negocio"
            uri={imagenUri ?? imagenUrl(negocio?.imagen)}
            onSelect={uri => {
              setImagenUri(uri);
              limpiarError('imagen');
            }}
            disabled={guardando}
          />
          <FieldError mensaje={errores.imagen} />

          <Text style={styles.label}>Nombre del negocio *</Text>
          <TextInput
            style={styles.input}
            value={nombre}
            onChangeText={valor => {
              setNombre(valor);
              limpiarError('nombre');
            }}
            placeholder="Ej: Panadería La Espiga"
            placeholderTextColor={c.mutedSoft}
            editable={!guardando}
          />
          <FieldError mensaje={errores.nombre} />

          <Text style={styles.label}>Categorías (tipo de negocio) *</Text>
          <DropdownMultiple
            titulo="Categorías"
            valores={[...categorias, ...(categoriaOtra ? ['Otro'] : [])]}
            opciones={OPCIONES_CATEGORIA}
            onChange={cambiarCategorias}
            placeholder="Elige una o varias"
            disabled={guardando}
          />
          {categoriaOtra && (
            <TextInput
              style={styles.input}
              value={categoriaPersonalizada}
              onChangeText={valor => {
                setCategoriaPersonalizada(valor);
                limpiarError('categorias');
              }}
              placeholder="Escribe el tipo: Licorería, Óptica…"
              placeholderTextColor={c.mutedSoft}
              editable={!guardando}
            />
          )}
          <FieldError mensaje={errores.categorias} />

          <Text style={styles.label}>Descripción</Text>
          <TextInput
            style={[styles.input, styles.area]}
            value={descripcion}
            onChangeText={valor => {
              setDescripcion(valor);
              limpiarError('descripcion');
            }}
            placeholder="¿Qué vendes?"
            placeholderTextColor={c.mutedSoft}
            multiline
            editable={!guardando}
          />
          <FieldError mensaje={errores.descripcion} />

          <ListaAtributos
            key={`alternos-${edicion}`}
            label="Otros nombres (opcional)"
            textoBoton="Añadir otro nombre"
            placeholder="Ej: Barbería"
            maxLength={60}
            iniciales={alternosIniciales}
            onChange={valores => {
              setNombresAlternos(valores);
              limpiarError('nombres_alternos');
            }}
            disabled={guardando}
          />
          <Text style={[styles.ayuda, styles.ayudaAlternos]}>
            Cómo más le dicen los clientes a tu negocio. Ej: a una peluquería también le dicen barbería.
          </Text>
          <FieldError mensaje={errores.nombres_alternos} />
        </Objetivo>}

        {(!guia || pasoGuia === 1) && <View style={[styles.seccion, guia && { borderWidth: 2, borderColor: c.accent }]}>
          <Text style={styles.seccionTitulo}>Ubicación y contacto</Text>
          <Text style={styles.label}>¿Dónde atiendes?</Text>
          <DondeAtiende desdeCasa={desdeCasa} onCambiar={v => { setDesdeCasa(v); limpiarError('lat'); }} disabled={guardando} />

          <Text style={styles.label}>{desdeCasa ? 'Dirección de tu casa' : 'Dirección'}</Text>
          <CamposDireccion value={direccion} onChangeText={valor => { setDireccion(valor); limpiarError('direccion'); }} editable={!guardando} />
          <FieldError mensaje={errores.direccion} />

          <Text style={styles.label}>Barrio *</Text>
          <BarrioSelect
            valor={barrio}
            onSeleccionar={valor => {
              setBarrio(valor);
              limpiarError('barrio');
            }}
            placeholder="Elige el barrio del negocio"
            titulo="Barrio del negocio"
            disabled={guardando}
          />
          {desdeCasa && <Text style={styles.ayuda}>El barrio sí lo ven todos, para saber si les quedas cerca.</Text>}
          <FieldError mensaje={errores.barrio} />

          <SelectorUbicacion
            tipo={desdeCasa ? 'casa' : 'negocio'}
            valor={ubicacion}
            onCambiar={valor => {
              setUbicacion(valor);
              limpiarError('lat');
            }}
            disabled={guardando}
            barrio={barrio}
            direccion={direccion}
          />
          <FieldError mensaje={errores.lat ?? errores.lng} />

          <Text style={styles.label}>Teléfono</Text>
          <TextInput
            style={styles.input}
            value={telefono}
            onChangeText={valor => {
              setTelefono(valor.replace(/[^0-9]/g, '').slice(0, 10));
              limpiarError('telefono');
            }}
            placeholder="3001234567"
            placeholderTextColor={c.mutedSoft}
            keyboardType="number-pad" maxLength={10}
            editable={!guardando}
          />
          <FieldError mensaje={errores.telefono} />
        </View>}

        {(!guia || pasoGuia === 2) && <View style={[styles.seccion, guia && { borderWidth: 2, borderColor: c.accent }]}>
          <Text style={styles.seccionTitulo}>Atención</Text>
          <Text style={styles.label}>Tiempo promedio de preparación (minutos)</Text>
          <TextInput
            style={styles.input}
            value={tiempo}
            onChangeText={valor => {
              setTiempo(valor.replace(/[^0-9]/g, ''));
              limpiarError('tiempo_preparacion');
            }}
            placeholder="20"
            placeholderTextColor={c.mutedSoft}
            keyboardType="number-pad"
            maxLength={3}
            editable={!guardando}
          />
          <FieldError mensaje={errores.tiempo_preparacion} />
          <Text style={styles.ayuda}>
            Lo que tardas en tener listo un pedido. Los clientes lo ven, y si te pasas, baja tu nivel de
            confiabilidad: pon un tiempo realista.
          </Text>

          <EditorHorario
            valor={horario}
            onCambiar={h => {
              // Al pasar a 24/7 queda abierto: no hay hora en que el horario lo abra.
              if (h?.siempre && !horario?.siempre) setActivo(true);
              setHorario(h);
              limpiarError('horario');
            }}
            disabled={guardando}
          />
          <FieldError mensaje={errores.horario} />

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Pedidos a domicilio</Text>
              <Text style={styles.switchSub}>
                {haceDomicilios
                  ? `Sí: un domiciliario lleva los pedidos. También se pueden recoger en ${desdeCasa ? 'tu casa' : 'la tienda'}.`
                  : `No: los clientes solo piden para recoger en ${desdeCasa ? 'tu casa' : 'la tienda'}.`}
              </Text>
            </View>
            <Switch
              accessibilityLabel="Pedidos a domicilio"
              value={haceDomicilios}
              onValueChange={setHaceDomicilios}
              disabled={guardando}
              trackColor={{ true: c.accent, false: c.switchOff }}
              thumbColor={c.switchThumb}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Negocio abierto</Text>
              <Text style={styles.switchSub}>
                {activo ? 'Visible para los clientes' : 'Oculto: no aparece en Explorar'}
              </Text>
            </View>
            <Switch
              value={activo}
              onValueChange={setActivo}
              disabled={guardando}
              trackColor={{ true: c.accent, false: c.switchOff }}
              thumbColor={c.switchThumb}
            />
          </View>
        </View>}

        {guia && pasoGuia < 2 ? <Objetivo id="tienda.siguiente"><PressableScale style={styles.boton} onPress={siguientePaso} accessibilityRole="button">
          <Text style={styles.botonTexto}>Siguiente</Text>
        </PressableScale></Objetivo> :
        <PressableScale
          style={[styles.boton, guardando && styles.botonDisabled]}
          onPress={onGuardar}
          disabled={guardando}>
          {guardando ? (
            <ActivityIndicator color={c.onBrand} />
          ) : (
            <Text style={styles.botonTexto}>{negocio ? 'Guardar cambios' : 'Crear negocio'}</Text>
          )}
        </PressableScale>}

        {guia && pasoGuia > 0 && <TouchableOpacity onPress={() => irAlPaso(pasoGuia - 1)} disabled={guardando} accessibilityRole="button">
          <Text style={styles.cancelar}>Anterior</Text>
        </TouchableOpacity>}

        {negocio && (
          <TouchableOpacity onPress={() => preguntar(() => setModo('ver'))} disabled={guardando}>
            <Text style={styles.cancelar}>Cancelar</Text>
          </TouchableOpacity>
        )}
      </ScrollView>
      </DesplazableTutorial>
      {fijando && (
        <ModalMapa
          tipo="negocio"
          inicial={null}
          barrio={barrio}
          direccion={direccion}
          onCerrar={() => setFijando(false)}
          onGuardar={punto => {
            setUbicacion(punto);
            setFijando(false);
          }}
        />
      )}
    </KeyboardAvoidingView>
  );
}

/** Recuadro de dato rápido: ícono, valor grande y qué es. */
function Dato({ icono, valor, etiqueta }: { icono: IconName; valor: string; etiqueta: string }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.dato}>
      <View style={styles.datoIcono}>
        <Icon name={icono} size={18} color={c.goldText} strokeWidth={2} />
      </View>
      <Text style={styles.datoValor} numberOfLines={valor.includes('\n') ? 2 : 1} adjustsFontSizeToFit>
        {valor}
      </Text>
      <Text style={styles.datoEtiqueta} numberOfLines={1}>
        {etiqueta}
      </Text>
    </View>
  );
}

function cuantas(n: number, singular: string, plural: string) {
  return `${n.toLocaleString('es-CO')} ${n === 1 ? singular : plural}`;
}

/**
 * Cuántas veces han entrado a ver la tienda y cuántas personas distintas
 * (solo el administrador). Se pide de nuevo cada vez que se vuelve a la pantalla.
 */
function VisitasTienda({ negocioId }: { negocioId: number }) {
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth?.token;
  const [visitas, setVisitas] = useState<VisitasNegocio | null>(null);
  const [error, setError] = useState(false);

  useLecturaEnFoco(
    useCallback(() => {
      if (!token) return;
      let vigente = true;
      getVisitasNegocio(token, negocioId)
        .then(v => { if (vigente) { setVisitas(v); setError(false); } })
        .catch(() => { if (vigente) setError(true); });
      return () => { vigente = false; };
    }, [token, negocioId]),
  );

  const periodos: { etiqueta: string; conteo: ConteoVisitas }[] = visitas
    ? [
        { etiqueta: 'Hoy', conteo: visitas.hoy },
        { etiqueta: 'Últimos 7 días', conteo: visitas.semana },
        { etiqueta: 'Últimos 30 días', conteo: visitas.mes },
      ]
    : [];

  return (
    <>
      {visitas?.actividad && <CalendariosActividad actividad={visitas.actividad} />}
      <FadeInView delay={110} style={styles.seccion}>
        <Text style={styles.seccionTitulo}>Visitas a tu tienda</Text>
        {!visitas ? (
          error ? (
            <Text style={styles.sinHorario}>No se pudieron cargar las visitas. Vuelve a abrir esta pantalla.</Text>
          ) : (
            <CargaMascota compacto accion="leer" texto="Consultando visitas" />
          )
        ) : (
          <>
            <View style={styles.visitasTotales}>
              <View style={styles.visitasTotal}>
                <Icon name="ojo" size={18} color={c.goldText} strokeWidth={2} />
                <Text style={styles.visitasNumero} numberOfLines={1} adjustsFontSizeToFit>
                  {visitas.total.visitas.toLocaleString('es-CO')}
                </Text>
                <Text style={styles.datoEtiqueta}>Veces que entraron</Text>
              </View>
              <View style={styles.visitasTotal}>
                <Icon name="usuarios" size={18} color={c.goldText} strokeWidth={2} />
                <Text style={styles.visitasNumero} numberOfLines={1} adjustsFontSizeToFit>
                  {visitas.total.personas.toLocaleString('es-CO')}
                </Text>
                <Text style={styles.datoEtiqueta}>Personas distintas</Text>
              </View>
            </View>
            {periodos.map(({ etiqueta, conteo }, i) => (
              <View key={etiqueta} style={[styles.visitasFila, i < periodos.length - 1 && styles.filaBorde]}>
                <Text style={styles.visitasPeriodo}>{etiqueta}</Text>
                <Text style={styles.visitasValor}>
                  {`${cuantas(conteo.visitas, 'visita', 'visitas')} · ${cuantas(conteo.personas, 'persona', 'personas')}`}
                </Text>
              </View>
            ))}
            <Text style={styles.visitasNota}>
              Las vistas cuentan entradas al catálogo con sesión iniciada. Se excluyen las de tu equipo y las del mismo cliente en los 10 minutos siguientes a su visita.
            </Text>
          </>
        )}
      </FadeInView>
    </>
  );
}

/** Renglón de una sección: ícono, etiqueta y valor (o el texto de vacío). */
function Fila({
  icono,
  etiqueta,
  valor,
  vacio = 'Sin especificar',
  ultima,
}: {
  icono: IconName;
  etiqueta: string;
  valor: string | null | undefined;
  vacio?: string;
  ultima?: boolean;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.fila, !ultima && styles.filaBorde]}>
      <View style={styles.filaIcono}>
        <Icon name={icono} size={17} color={c.goldText} strokeWidth={2} />
      </View>
      <View style={styles.filaTexto}>
        <Text style={styles.filaEtiqueta}>{etiqueta}</Text>
        <Text style={[styles.filaValor, !valor && styles.filaVacia]}>{valor || vacio}</Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  content: { padding: 20, paddingBottom: 40 },
  aviso: { backgroundColor: c.warningSoft, borderRadius: radius.md, padding: 12, marginBottom: 16 },
  avisoTxt: { color: c.warning, fontSize: 13, fontFamily: font.medium },
  // Portada
  portada: { height: 210, borderRadius: radius.xl, overflow: 'hidden', backgroundColor: c.surface2, ...shadow.card },
  portadaFoto: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  portadaVacia: { alignItems: 'center', justifyContent: 'center' },
  portadaVelo: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(31,27,22,0.42)' },
  // Sin foto el fondo es claro de día: más velo para que se lean las letras blancas.
  portadaVeloSinFoto: { backgroundColor: 'rgba(31,27,22,0.68)' },
  portadaTexto: { position: 'absolute', left: 18, right: 18, bottom: 16 },
  portadaCategoria: {
    color: 'rgba(255,255,255,0.86)', fontSize: 12, fontFamily: font.semibold, letterSpacing: 0.6,
    textTransform: 'uppercase', marginBottom: 4,
  },
  portadaNombre: { color: '#FFFFFF', fontSize: 26, lineHeight: 32, fontFamily: font.displayExtra },
  estado: {
    position: 'absolute', top: 14, right: 14, flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill,
  },
  estadoAbierto: { backgroundColor: c.successSoft },
  estadoCerrado: { backgroundColor: c.dangerSoft },
  estadoPunto: { width: 7, height: 7, borderRadius: radius.pill },
  estadoTxt: { fontSize: 12, fontFamily: font.bold },
  descripcion: { color: c.text, fontSize: 15, lineHeight: 22, fontFamily: font.regular, marginTop: 16 },
  // Datos rápidos
  datos: { flexDirection: 'row', gap: 12, marginTop: 16 },
  dato: { flex: 1, backgroundColor: c.surface, borderRadius: radius.lg, padding: 14, ...shadow.soft },
  datoIcono: {
    width: 32, height: 32, borderRadius: radius.sm, backgroundColor: c.accentSoft,
    alignItems: 'center', justifyContent: 'center', marginBottom: 10,
  },
  datoValor: { fontSize: 16, fontFamily: font.display, color: c.textStrong },
  datoEtiqueta: { fontSize: 12, fontFamily: font.regular, color: c.muted, marginTop: 2 },
  // Secciones (vista y formulario)
  seccion: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 18, marginTop: 16, ...shadow.soft },
  seccionTitulo: { fontSize: 16, fontFamily: font.displaySemi, color: c.textStrong, marginBottom: 12 },
  resenas: {
    flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.surface,
    borderRadius: radius.lg, paddingHorizontal: 18, paddingVertical: 15, marginTop: 16, ...shadow.soft,
  },
  resenasTxt: { flex: 1, color: c.textStrong, fontFamily: font.semibold, fontSize: 14 },
  // Visitas a la tienda
  visitasTotales: { flexDirection: 'row', gap: 12, marginBottom: 6 },
  visitasTotal: { flex: 1, backgroundColor: c.accentSoft, borderRadius: radius.md, padding: 14, gap: 4 },
  visitasNumero: { fontSize: 26, lineHeight: 32, fontFamily: font.displayExtra, color: c.textStrong, marginTop: 4 },
  visitasFila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 11 },
  visitasPeriodo: { fontSize: 14, fontFamily: font.medium, color: c.text },
  visitasValor: { flexShrink: 1, textAlign: 'right', fontSize: 14, fontFamily: font.semibold, color: c.textStrong },
  visitasNota: { fontSize: 12, lineHeight: 17, fontFamily: font.regular, color: c.mutedSoft, marginTop: 8 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  filaBorde: { borderBottomWidth: 1, borderBottomColor: c.border },
  filaIcono: {
    width: 34, height: 34, borderRadius: radius.sm, backgroundColor: c.accentSoft,
    alignItems: 'center', justifyContent: 'center',
  },
  filaTexto: { flex: 1 },
  filaEtiqueta: { fontSize: 12, fontFamily: font.semibold, color: c.muted },
  filaValor: { fontSize: 15, fontFamily: font.medium, color: c.textStrong, marginTop: 1 },
  filaVacia: { color: c.mutedSoft, fontFamily: font.regular, fontStyle: 'italic' },
  // Horario de la semana
  dia: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, paddingHorizontal: 10, borderRadius: radius.sm },
  diaFestivo: { marginTop: 6, borderTopWidth: 1, borderTopColor: c.border, borderRadius: 0, paddingTop: 13 },
  diaHoy: { backgroundColor: c.accentSoft, borderRadius: radius.sm, borderTopColor: 'transparent' },
  diaNombre: { fontSize: 14, fontFamily: font.medium, color: c.text },
  diaNombreHoy: { fontFamily: font.bold, color: c.textStrong },
  hoy: {
    fontSize: 10.5, fontFamily: font.bold, color: c.onAccent, backgroundColor: c.accent, overflow: 'hidden',
    paddingHorizontal: 7, paddingVertical: 2, borderRadius: radius.pill,
  },
  diaHoras: { flex: 1, textAlign: 'right', fontSize: 14, fontFamily: font.semibold, color: c.textStrong },
  diaCerrado: { color: c.mutedSoft, fontFamily: font.regular },
  sinHorario: { fontSize: 14, lineHeight: 20, fontFamily: font.regular, color: c.muted },
  // Formulario
  label: { fontSize: 13, fontFamily: font.semibold, color: c.text, marginBottom: 6 },
  input: {
    borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, marginBottom: 16, color: c.textStrong, fontFamily: font.regular,
  },
  area: { minHeight: 80, textAlignVertical: 'top' },
  switchRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  switchSub: { color: c.mutedSoft, fontSize: 12, marginTop: 2, fontFamily: font.regular },
  boton: { backgroundColor: c.brand, borderRadius: radius.md, paddingVertical: 15, alignItems: 'center', marginTop: 24, ...shadow.soft },
  botonDisabled: { opacity: 0.7 },
  botonTexto: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
  cancelar: { textAlign: 'center', color: c.muted, fontFamily: font.semibold, marginTop: 14 },
  notaTrabajador: { textAlign: 'center', color: c.muted, fontFamily: font.regular, fontSize: 13, marginTop: 18 },
  ayuda: { color: c.mutedSoft, fontSize: 12, marginTop: -8, marginBottom: 16, fontFamily: font.regular },
  ayudaAlternos: { marginTop: 6 },
}));
