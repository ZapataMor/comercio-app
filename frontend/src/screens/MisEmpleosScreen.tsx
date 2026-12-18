/**
 * «Mis vacantes» (menú del perfil y Explorar → Empleos → «¿Buscas
 * personal?»): las vacantes que la persona publicó. Desde aquí publica otra,
 * la edita, la pausa (y la vuelve a publicar), la renueva cuando se vence o la
 * elimina, y ve cuántos se han postulado.
 */
import ImagenConCarga from '../components/ImagenConCarga';
import CargaMascota from '../components/mascota/CargaMascota';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { cambiarEstadoEmpleo, eliminarEmpleo, Empleo, getMisEmpleos, imagenUrl } from '../api';
import { useAuth } from '../AuthContext';
import { PressableScale } from '../components/anim';
import { useConfirmar } from '../components/Confirmacion';
import Icon from '../components/Icon';
import { areaEmpleo, jornadaTexto, salarioTexto, venceTexto } from '../empleos';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { useLecturaEnFoco } from '../useLectura';
import { useEnVivo } from '../usePolling';

type Props = NativeStackScreenProps<RootStackParamList, 'MisEmpleos'>;

/** '3 postulados', '1 postulado', 'Sin postulados aún'. */
function postuladosTexto(n: number | null): string {
  if (!n) return 'Sin postulados aún';
  return n === 1 ? '1 postulado' : `${n} postulados`;
}

export default function MisEmpleosScreen({ navigation }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const confirmar = useConfirmar();
  const { auth } = useAuth();
  const token = auth!.token;
  const [empleos, setEmpleos] = useState<Empleo[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocupada, setOcupada] = useState<number | null>(null);

  const cargar = useCallback(
    (refresco = false) => {
      if (refresco) setRefrescando(true);
      getMisEmpleos(token)
        .then(lista => {
          setEmpleos(lista);
          setError(null);
        })
        .catch(e => setError(messageFromError(e, 'No se pudieron cargar tus vacantes.')))
        .finally(() => {
          setCargando(false);
          setRefrescando(false);
        });
    },
    [token],
  );

  // Al volver de publicar o editar, la lista ya trae el cambio.
  useLecturaEnFoco(useCallback(() => cargar(), [cargar]));
  // Quien se postula, y lo cambiado desde otro teléfono.
  useEnVivo(['empleos'], () => cargar());

  async function cambiarActiva(e: Empleo, activa: boolean) {
    setOcupada(e.id);
    try {
      const nueva = await cambiarEstadoEmpleo(token, e.id, activa);
      setEmpleos(lista => lista.map(x => (x.id === nueva.id ? nueva : x)));
      toast.exito(
        !activa ? 'Vacante pausada' : e.vencida ? 'Vacante renovada' : 'Publicada de nuevo',
        !activa ? 'Nadie la ve hasta que la vuelvas a publicar.' : 'Ya la ven quienes buscan trabajo.',
      );
    } catch (err) {
      toast.error('No se pudo cambiar', messageFromError(err, 'Intenta de nuevo.'));
    } finally {
      setOcupada(null);
    }
  }

  function eliminar(e: Empleo) {
    confirmar({
      icono: 'basura',
      titulo: '¿Eliminar esta vacante?',
      texto: `«${e.titulo}» se borra para siempre${e.postulaciones ? ` con sus ${e.postulaciones} postulados` : ''}. Si solo es por un tiempo, mejor páusala.`,
      textoBoton: 'Eliminar vacante',
      peligro: true,
      accion: async () => {
        try {
          await eliminarEmpleo(token, e.id);
          setEmpleos(lista => lista.filter(x => x.id !== e.id));
          toast.exito('Vacante eliminada');
        } catch (err) {
          toast.error('No se pudo eliminar', messageFromError(err, 'Intenta de nuevo.'));
        }
      },
    });
  }

  if (cargando) {
    return <CargaMascota accion="leer" texto="Cargando tus vacantes" icono="maletin" />;
  }

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={styles.contenido}
      data={empleos}
      keyExtractor={e => String(e.id)}
      refreshControl={<RefreshControl refreshing={refrescando} onRefresh={() => cargar(true)} colors={[c.accent]} tintColor={c.accent} />}
      ListHeaderComponent={
        <View>
          <PressableScale style={styles.publicar} onPress={() => navigation.navigate('EditarEmpleo')}>
            <Icon name="mas" size={18} color={c.onBrand} strokeWidth={2.4} />
            <Text style={styles.publicarTxt}>Publicar una vacante</Text>
          </PressableScale>
          <Text style={styles.ayuda}>
            Quien busca trabajo la ve en Empleos y se postula con su celular. Cada vacante se ve 30 días; después la renuevas con un toque.
          </Text>
          {!!error && <Text style={styles.error}>{error}</Text>}
        </View>
      }
      ListEmptyComponent={
        !error ? (
          <View style={styles.vacio}>
            <Icon name="maletin" size={34} color={c.chevron} />
            <Text style={styles.vacioTitulo}>Aún no has publicado vacantes</Text>
            <Text style={styles.vacioTxt}>Cuenta qué cargo buscas, cuánto pagas y la jornada, y aparecerá en «Empleos».</Text>
          </View>
        ) : null
      }
      renderItem={({ item: e }) => {
        const area = areaEmpleo(e.area);
        const uri = imagenUrl(e.logo);
        const visible = e.activa && !e.vencida;
        const estado = e.vencida ? 'Vencida' : e.activa ? 'Publicada' : 'Pausada';
        return (
          <View style={styles.tarjeta}>
            <PressableScale style={styles.fila} scaleTo={0.98} onPress={() => navigation.navigate('Empleo', { id: e.id, titulo: e.titulo })}>
              {uri ? (
                <ImagenConCarga source={{ uri }} resizeMethod="resize" style={styles.foto} />
              ) : (
                <View style={[styles.foto, styles.fotoVacia]}>
                  <Icon name={area.icono} size={24} color={c.muted} />
                </View>
              )}
              <View style={styles.lleno}>
                <View style={styles.filaEstado}>
                  <Text style={styles.area}>{area.texto}</Text>
                  <Text style={[styles.estado, visible ? styles.publicada : styles.oculta]}>{estado}</Text>
                </View>
                <Text style={styles.titulo} numberOfLines={1}>{e.titulo}</Text>
                <Text style={styles.meta} numberOfLines={1}>{[salarioTexto(e), jornadaTexto(e.jornada)].join(' · ')}</Text>
                <Text style={[styles.meta, !!e.postulaciones && styles.conPostulados]} numberOfLines={1}>
                  {[postuladosTexto(e.postulaciones), visible ? venceTexto(e.vence_el) : ''].filter(Boolean).join(' · ')}
                </Text>
              </View>
            </PressableScale>
            <View style={styles.acciones}>
              <PressableScale style={styles.accion} onPress={() => navigation.navigate('EditarEmpleo', { id: e.id })}>
                <Icon name="editar" size={15} color={c.text} />
                <Text style={styles.accionTxt}>Editar</Text>
              </PressableScale>
              <PressableScale style={styles.accion} disabled={ocupada === e.id} onPress={() => cambiarActiva(e, !visible)}>
                {ocupada === e.id ? (
                  <ActivityIndicator size="small" color={c.text} />
                ) : (
                  <>
                    <Icon name={visible ? 'reloj' : e.vencida ? 'refrescar' : 'check'} size={15} color={c.text} />
                    <Text style={styles.accionTxt}>{visible ? 'Pausar' : e.vencida ? 'Renovar' : 'Publicar de nuevo'}</Text>
                  </>
                )}
              </PressableScale>
              <PressableScale style={styles.borrar} onPress={() => eliminar(e)} accessibilityLabel={`Eliminar ${e.titulo}`}>
                <Icon name="basura" size={16} color={c.danger} />
              </PressableScale>
            </View>
          </View>
        );
      }}
    />
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  contenido: { padding: 16, paddingBottom: 40 },
  lleno: { flex: 1 },
  publicar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: c.brand, borderRadius: radius.md, paddingVertical: 15, ...shadow.soft,
  },
  publicarTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 19, marginTop: 10, marginBottom: 6 },
  error: { color: c.danger, backgroundColor: c.dangerSoft, padding: 12, borderRadius: radius.sm, marginTop: 10, fontFamily: font.medium },
  vacio: { alignItems: 'center', paddingHorizontal: 24, paddingTop: 48, gap: 6 },
  vacioTitulo: { color: c.textStrong, fontFamily: font.semibold, fontSize: 16, marginTop: 6 },
  vacioTxt: { color: c.muted, fontFamily: font.regular, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  tarjeta: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 12, marginTop: 14, ...shadow.soft },
  fila: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  foto: { width: 72, height: 72, borderRadius: radius.md, backgroundColor: c.surface2 },
  fotoVacia: { alignItems: 'center', justifyContent: 'center' },
  filaEstado: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  area: { flex: 1, color: c.muted, fontFamily: font.semibold, fontSize: 11.5, textTransform: 'uppercase', letterSpacing: 0.5 },
  estado: { fontFamily: font.bold, fontSize: 11, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, overflow: 'hidden' },
  publicada: { backgroundColor: c.successSoft, color: c.success },
  oculta: { backgroundColor: c.surface2, color: c.muted },
  titulo: { color: c.textStrong, fontFamily: font.semibold, fontSize: 15, marginTop: 3 },
  meta: { color: c.muted, fontFamily: font.regular, fontSize: 12.5, marginTop: 2 },
  conPostulados: { color: c.goldText, fontFamily: font.semibold },
  acciones: { flexDirection: 'row', gap: 8, marginTop: 12 },
  accion: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md, paddingVertical: 10,
  },
  accionTxt: { color: c.text, fontFamily: font.semibold, fontSize: 13 },
  borrar: {
    width: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: c.dangerSoft,
  },
}));
