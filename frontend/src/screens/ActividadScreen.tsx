/**
 * Detalle de una actividad: foto, qué es, cuándo (y la próxima vez), dónde se
 * encuentran (con el mapa si tiene el punto), precio, cupos, descripción y
 * quién la organiza. Abajo, siempre a la vista, «Me uno» (o «Ya no voy») y
 * escribirle por WhatsApp a quien organiza.
 *
 * Quien la organiza ve además quiénes van (solo los nombres) y «Editar».
 */
import ImagenConCarga from '../components/ImagenConCarga';
import InfoConCuenta from '../components/InfoConCuenta';
import CargaMascota from '../components/mascota/CargaMascota';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cuandoTexto, cuposTexto, hayCupo, horaTexto, precioTexto, proximaTexto, tipoActividad } from '../actividades';
import { Actividad, getActividad, imagenUrl, unirmeActividad } from '../api';
import { useAuth } from '../AuthContext';
import { PressableScale } from '../components/anim';
import { telefonoInternacional } from '../components/BotonesContacto';
import Icon, { IconName } from '../components/Icon';
import { MapaVitrina, PinEntrega, vistaDe, ZOOM } from '../components/Mapa';
import { comoLlegar } from '../comoLlegar';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { haceCuantoPublicada } from '../propiedades';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { Objetivo } from '../tutorial/Objetivo';
import { useExigirCuenta } from '../useExigirCuenta';
import { useLectura } from '../useLectura';
import { usePolling } from '../usePolling';

type Props = NativeStackScreenProps<RootStackParamList, 'Actividad'>;

export default function ActividadScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { auth } = useAuth();
  // Sin cuenta también se ve (vacío = petición sin sesión).
  const token = auth?.token ?? '';
  const exigirCuenta = useExigirCuenta();
  const [actividad, setActividad] = useState<Actividad | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uniendo, setUniendo] = useState(false);

  const cargar = useCallback(() => {
    getActividad(token, id)
      .then(a => {
        setActividad(a);
        setError(null);
        navigation.setOptions({ title: tipoActividad(a.tipo).texto });
      })
      .catch(e => setError(messageFromError(e, 'No se pudo cargar la actividad.')));
  }, [token, id, navigation]);

  useLectura(cargar, [cargar]);
  // Si alguien más se une o el organizador la cambia, se ve aquí.
  usePolling(cargar, 60000, ['actividades']);

  if (!actividad) {
    return (
      <View style={styles.centro}>
        {error ? (
          <>
            <Icon name="correr" size={32} color={c.chevron} />
            <Text style={styles.errorTxt}>{error}</Text>
            <PressableScale style={styles.reintentar} onPress={cargar}>
              <Text style={styles.reintentarTxt}>Reintentar</Text>
            </PressableScale>
          </>
        ) : (
          <CargaMascota accion="agenda" texto="Cargando actividad" />
        )}
      </View>
    );
  }

  const a = actividad;
  const tipo = tipoActividad(a.tipo);
  const uri = imagenUrl(a.foto);
  const punto = a.lat != null && a.lng != null ? { lat: a.lat, lng: a.lng } : null;
  const donde = [a.lugar, a.barrio].filter(Boolean).join(' · ');
  const proxima = !a.ya_paso ? [proximaTexto(a.proxima), horaTexto(a.hora)].filter(Boolean).join(' · ') : '';
  const abierta = a.activa && !a.ya_paso;
  const mensaje = `Hola, vi en Vitrina tu actividad «${a.titulo}» (${cuandoTexto(a)}). Quisiera saber más.`;

  const datos: { icono: IconName; titulo: string; texto: string }[] = [
    { icono: 'calendario', titulo: cuandoTexto(a), texto: a.ya_paso ? 'Ya pasó' : a.dias ? `Próxima vez: ${proxima}` : diaUnico(a.proxima) },
    ...(a.limitado ? [] : [
      { icono: 'ubicacion' as IconName, titulo: a.lugar, texto: a.barrio ?? '' },
      {
        icono: 'efectivo' as IconName,
        titulo: a.precio ? `${precioTexto(a.precio)} por persona` : 'Gratis',
        texto: a.precio ? 'Se paga directo a quien organiza' : 'No tiene costo',
      },
    ]),
    { icono: 'usuarios', titulo: cuposTexto(a), texto: a.cupo ? `Cupo para ${a.cupo} personas` : 'Sin límite de cupos' },
  ];

  async function unirme(si: boolean) {
    if (uniendo) return;
    if (si && !exigirCuenta('Para unirte a una actividad entra con tu celular o crea tu cuenta.')) return;
    setUniendo(true);
    try {
      const nueva = await unirmeActividad(token, a.id, si);
      setActividad(nueva);
      toast.exito(si ? '¡Te uniste!' : 'Listo, ya no vas', si ? `Te esperan ${proxima ? proxima.toLowerCase() : 'allá'}`.replace(/\.?$/, '.') : undefined);
    } catch (e) {
      toast.error(si ? 'No se pudo unir' : 'No se pudo cambiar', messageFromError(e, 'Intenta de nuevo.'));
      cargar();
    } finally {
      setUniendo(false);
    }
  }

  async function escribir() {
    try {
      await Linking.openURL(`https://wa.me/${telefonoInternacional(a.contacto_telefono)}?text=${encodeURIComponent(mensaje)}`);
    } catch {
      toast.error('No se pudo abrir WhatsApp', a.contacto_telefono);
    }
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: 110 + insets.bottom }}>
        {uri ? (
          <ImagenConCarga source={{ uri }} resizeMethod="resize" style={{ width, height: Math.round(width * 0.6), backgroundColor: c.surface2 }} resizeMode="cover" />
        ) : (
          <View style={styles.sinFoto}>
            <Icon name={tipo.icono} size={44} color={c.mutedSoft} />
          </View>
        )}

        <View style={styles.cuerpo}>
          {a.es_mia && (
            <View style={styles.mia}>
              <Icon name="usuario" size={16} color={c.goldText} />
              <Text style={styles.miaTxt}>
                {a.ya_paso
                  ? 'Es tu actividad y ya pasó: los clientes no la ven.'
                  : a.activa
                    ? 'Es tu actividad. Así la ven los clientes.'
                    : 'Es tu actividad y está pausada: los clientes no la ven.'}
              </Text>
              <PressableScale onPress={() => navigation.navigate('EditarActividad', { id: a.id })} hitSlop={8}>
                <Text style={styles.miaAccion}>Editar</Text>
              </PressableScale>
            </View>
          )}

          <View style={styles.filaTipo}>
            <View style={styles.tipo}>
              <Icon name={tipo.icono} size={13} color={c.goldText} strokeWidth={2.4} />
              <Text style={styles.tipoTxt}>{tipo.texto}</Text>
            </View>
            {!!a.publicada_at && <Text style={styles.publicada}>Publicada {haceCuantoPublicada(a.publicada_at)}</Text>}
          </View>
          <Text style={styles.titulo}>{a.titulo}</Text>
          {a.me_uni && (
            <View style={styles.vas}>
              <Icon name="check" size={14} color={c.success} strokeWidth={2.8} />
              <Text style={styles.vasTxt}>Ya te uniste a esta actividad</Text>
            </View>
          )}

          <View style={styles.datos}>
            {datos.map(d => (
              <View key={d.icono} style={styles.dato}>
                <View style={styles.datoIcono}>
                  <Icon name={d.icono} size={18} color={c.accent} strokeWidth={2} />
                </View>
                <View style={styles.lleno}>
                  <Text style={styles.datoTitulo}>{d.titulo}</Text>
                  {!!d.texto && <Text style={styles.datoTexto}>{d.texto}</Text>}
                </View>
              </View>
            ))}
          </View>

          {a.limitado && <InfoConCuenta que="dónde es, cuánto cuesta y quién organiza" style={styles.conCuenta} />}

          <Text style={styles.seccion}>De qué se trata</Text>
          <Text style={styles.texto}>{a.descripcion}</Text>

          {punto && (
            <>
              <Text style={styles.seccion}>Punto de encuentro</Text>
              <View style={styles.mapa} pointerEvents="none">
                <MapaVitrina style={styles.lleno} vistaInicial={vistaDe(punto, ZOOM.barrio)} vista={vistaDe(punto, ZOOM.barrio)} quieto recortado>
                  <PinEntrega punto={punto} nombre={a.lugar} icono="correr" />
                </MapaVitrina>
              </View>
              <PressableScale
                style={styles.secundario}
                onPress={() => comoLlegar({ punto, nombre: a.titulo, tipo: 'actividad', detalle: donde }, { elegirModo: true })}>
                <Icon name="ubicacion" size={15} color={c.text} />
                <Text style={styles.secundarioTxt}>Cómo llegar</Text>
              </PressableScale>
            </>
          )}

          {!a.limitado && <>
          <Text style={styles.seccion}>Organiza</Text>
          <View style={styles.contacto}>
            <View style={styles.avatar}>
              <Text style={styles.avatarTxt}>{a.contacto_nombre.trim().charAt(0).toUpperCase() || '?'}</Text>
            </View>
            <View style={styles.lleno}>
              <Text style={styles.contactoNombre}>{a.contacto_nombre}</Text>
              <Text style={styles.contactoTel}>Escríbele si tienes dudas</Text>
            </View>
          </View>
          </>}

          {a.es_mia && (
            <>
              <Text style={styles.seccion}>
                Quiénes van{a.lista_participantes?.length ? ` (${a.lista_participantes.length})` : ''}
              </Text>
              {a.lista_participantes?.length ? (
                <View style={styles.lista}>
                  {a.lista_participantes.map((p, i) => (
                    <View key={p.id} style={[styles.persona, i > 0 && styles.personaSeparada]}>
                      <View style={styles.avatarChico}>
                        <Text style={styles.avatarChicoTxt}>{p.nombre.trim().charAt(0).toUpperCase() || '?'}</Text>
                      </View>
                      <Text style={styles.personaNombre} numberOfLines={1}>{p.nombre}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.texto}>Todavía nadie se ha unido. Comparte la actividad con tus amigos.</Text>
              )}
            </>
          )}
        </View>
      </ScrollView>

      {/* Unirse y escribir, siempre a la vista. */}
      <View style={[styles.barra, { paddingBottom: insets.bottom + 12 }]}>
        {!a.limitado && <PressableScale style={styles.whatsapp} onPress={escribir} accessibilityLabel={`Escribir por WhatsApp a ${a.contacto_nombre}`}>
          <Icon name="whatsapp" size={20} color={c.textStrong} />
        </PressableScale>}
        {/* Para el tutorial: «Me uno» (no se señala en las propias). */}
        <Objetivo id="actividad.unirme" activo={!a.es_mia && abierta} style={styles.lleno}>
        {a.es_mia ? (
          <PressableScale style={styles.principal} onPress={() => navigation.navigate('EditarActividad', { id: a.id })}>
            <Icon name="editar" size={18} color={c.onBrand} />
            <Text style={styles.principalTxt}>Editar actividad</Text>
          </PressableScale>
        ) : !abierta ? (
          <View style={[styles.principal, styles.apagado]}>
            <Text style={styles.apagadoTxt}>{a.ya_paso ? 'Esta actividad ya pasó' : 'Actividad pausada'}</Text>
          </View>
        ) : a.me_uni ? (
          <PressableScale style={[styles.principal, styles.yaVoy]} disabled={uniendo} onPress={() => unirme(false)}>
            {uniendo ? <ActivityIndicator color={c.textStrong} /> : <Text style={styles.yaVoyTxt}>Ya no voy</Text>}
          </PressableScale>
        ) : hayCupo(a) ? (
          <PressableScale style={styles.principal} disabled={uniendo} onPress={() => unirme(true)}>
            {uniendo ? (
              <ActivityIndicator color={c.onBrand} />
            ) : (
              <>
                <Icon name="mas" size={18} color={c.onBrand} strokeWidth={2.4} />
                <Text style={styles.principalTxt}>Me uno</Text>
              </>
            )}
          </PressableScale>
        ) : (
          <View style={[styles.principal, styles.apagado]}>
            <Text style={styles.apagadoTxt}>Ya no hay cupos</Text>
          </View>
        )}
        </Objetivo>
      </View>
    </View>
  );
}

/** Un solo día: «Es mañana», «Es el sábado»; si falta más, la fecha ya lo dice. */
function diaUnico(proxima: string | null): string {
  const rel = proximaTexto(proxima);
  return rel && !/^\d/.test(rel) ? `Es ${rel.toLowerCase()}` : 'Un solo día';
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12, backgroundColor: c.bg },
  errorTxt: { color: c.text, fontFamily: font.medium, fontSize: 15, textAlign: 'center' },
  reintentar: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: c.brand },
  reintentarTxt: { color: c.onBrand, fontFamily: font.bold },
  lleno: { flex: 1 },
  sinFoto: { height: 150, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface2 },
  cuerpo: { padding: 20 },
  mia: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.accentSoft,
    borderRadius: radius.md, padding: 12, marginBottom: 16,
  },
  miaTxt: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 13 },
  miaAccion: { color: c.goldText, fontFamily: font.bold, fontSize: 14 },
  filaTipo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  tipo: {
    flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1.5, borderColor: c.accent, borderRadius: radius.pill,
    paddingHorizontal: 10, paddingVertical: 4,
  },
  tipoTxt: { color: c.textStrong, fontFamily: font.semibold, fontSize: 12 },
  publicada: { color: c.muted, fontFamily: font.regular, fontSize: 12 },
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 24, lineHeight: 31, marginTop: 12 },
  vas: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', marginTop: 10,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: c.successSoft,
  },
  vasTxt: { color: c.success, fontFamily: font.semibold, fontSize: 13 },
  datos: { marginTop: 18, gap: 10 },
  dato: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg,
    backgroundColor: c.surface, ...shadow.soft,
  },
  datoIcono: { width: 36, height: 36, borderRadius: radius.sm, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  datoTitulo: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14.5 },
  datoTexto: { color: c.muted, fontFamily: font.regular, fontSize: 12.5, marginTop: 1 },
  seccion: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 16, marginTop: 24, marginBottom: 8 },
  texto: { color: c.text, fontFamily: font.regular, fontSize: 15, lineHeight: 22 },
  mapa: { height: 170, borderRadius: radius.md, overflow: 'hidden', backgroundColor: c.surface2 },
  secundario: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 10,
    borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md, paddingVertical: 11,
  },
  secundarioTxt: { color: c.text, fontFamily: font.semibold, fontSize: 14 },
  conCuenta: { marginTop: 14 },
  contacto: {
    flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg,
    backgroundColor: c.surface, ...shadow.soft,
  },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { color: c.onAccent, fontFamily: font.displayExtra, fontSize: 17 },
  contactoNombre: { color: c.textStrong, fontFamily: font.semibold, fontSize: 15 },
  contactoTel: { color: c.muted, fontFamily: font.regular, fontSize: 13, marginTop: 1 },
  lista: { borderRadius: radius.lg, backgroundColor: c.surface, paddingHorizontal: 14, ...shadow.soft },
  persona: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11 },
  personaSeparada: { borderTopWidth: 1, borderTopColor: c.border },
  avatarChico: { width: 30, height: 30, borderRadius: 15, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' },
  avatarChicoTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 13 },
  personaNombre: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 14 },
  barra: {
    position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', gap: 10,
    paddingHorizontal: 16, paddingTop: 12, backgroundColor: c.surface,
    borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, ...shadow.card,
  },
  whatsapp: {
    width: 54, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md,
    borderWidth: 1, borderColor: c.borderStrong,
  },
  principal: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52,
    borderRadius: radius.md, backgroundColor: c.brand, paddingVertical: 14,
  },
  principalTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
  yaVoy: { backgroundColor: c.surface, borderWidth: 1.5, borderColor: c.borderStrong },
  yaVoyTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  apagado: { backgroundColor: c.surface2 },
  apagadoTxt: { color: c.muted, fontFamily: font.semibold, fontSize: 15 },
}));
