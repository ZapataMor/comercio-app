/**
 * «Mis actividades» (menú del perfil y Explorar → Actividades → «¿Organizas
 * una actividad?»): las que la persona organiza. Desde aquí publica otra, la
 * edita, la pausa (y la vuelve a publicar) o la elimina, y ve cuántos van.
 */
import ImagenConCarga from '../components/ImagenConCarga';
import CargaMascota from '../components/mascota/CargaMascota';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';
import { cuandoTexto, cuposTexto, precioTexto, tipoActividad } from '../actividades';
import { Actividad, cambiarEstadoActividad, eliminarActividad, getMisActividades, imagenUrl } from '../api';
import { useAuth } from '../AuthContext';
import { PressableScale } from '../components/anim';
import { useConfirmar } from '../components/Confirmacion';
import Icon from '../components/Icon';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { useLecturaEnFoco } from '../useLectura';
import { useEnVivo } from '../usePolling';

type Props = NativeStackScreenProps<RootStackParamList, 'MisActividades'>;

export default function MisActividadesScreen({ navigation }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const confirmar = useConfirmar();
  const { auth } = useAuth();
  const token = auth!.token;
  const [actividades, setActividades] = useState<Actividad[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocupada, setOcupada] = useState<number | null>(null);

  const cargar = useCallback(
    (refresco = false) => {
      if (refresco) setRefrescando(true);
      getMisActividades(token)
        .then(lista => {
          setActividades(lista);
          setError(null);
        })
        .catch(e => setError(messageFromError(e, 'No se pudieron cargar tus actividades.')))
        .finally(() => {
          setCargando(false);
          setRefrescando(false);
        });
    },
    [token],
  );

  // Al volver de publicar o editar, la lista ya trae el cambio.
  useLecturaEnFoco(useCallback(() => cargar(), [cargar]));
  // Quien se une o se baja, y lo cambiado desde otro teléfono.
  useEnVivo(['actividades'], () => cargar());

  async function cambiarActiva(a: Actividad) {
    setOcupada(a.id);
    try {
      const nueva = await cambiarEstadoActividad(token, a.id, !a.activa);
      setActividades(lista => lista.map(x => (x.id === nueva.id ? nueva : x)));
      toast.exito(
        nueva.activa ? 'Publicada de nuevo' : 'Actividad pausada',
        nueva.activa ? 'La gente ya la ve y puede unirse.' : 'Nadie la ve hasta que la vuelvas a publicar.',
      );
    } catch (e) {
      toast.error('No se pudo cambiar', messageFromError(e, 'Intenta de nuevo.'));
    } finally {
      setOcupada(null);
    }
  }

  function eliminar(a: Actividad) {
    confirmar({
      icono: 'basura',
      titulo: '¿Eliminar esta actividad?',
      texto: `«${a.titulo}» se borra para siempre${a.participantes ? ` y las ${a.participantes} personas que iban ya no la verán` : ''}. Si solo es por un tiempo, mejor páusala.`,
      textoBoton: 'Eliminar actividad',
      peligro: true,
      accion: async () => {
        try {
          await eliminarActividad(token, a.id);
          setActividades(lista => lista.filter(x => x.id !== a.id));
          toast.exito('Actividad eliminada');
        } catch (e) {
          toast.error('No se pudo eliminar', messageFromError(e, 'Intenta de nuevo.'));
        }
      },
    });
  }

  if (cargando) {
    return <CargaMascota accion="agenda" texto="Organizando tus actividades" />;
  }

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={styles.contenido}
      data={actividades}
      keyExtractor={a => String(a.id)}
      refreshControl={<RefreshControl refreshing={refrescando} onRefresh={() => cargar(true)} colors={[c.accent]} tintColor={c.accent} />}
      ListHeaderComponent={
        <View>
          <PressableScale style={styles.publicar} onPress={() => navigation.navigate('EditarActividad')}>
            <Icon name="mas" size={18} color={c.onBrand} strokeWidth={2.4} />
            <Text style={styles.publicarTxt}>Publicar una actividad</Text>
          </PressableScale>
          <Text style={styles.ayuda}>
            Salir a trotar, rodar en bicicleta, bailoterapia, una carrera… La gente se une desde Vitrina y te escribe por WhatsApp.
          </Text>
          {!!error && <Text style={styles.error}>{error}</Text>}
        </View>
      }
      ListEmptyComponent={
        !error ? (
          <View style={styles.vacio}>
            <Icon name="correr" size={34} color={c.chevron} />
            <Text style={styles.vacioTitulo}>Aún no organizas ninguna</Text>
            <Text style={styles.vacioTxt}>Cuenta qué van a hacer, cuándo y dónde se encuentran, y aparecerá en «Actividades».</Text>
          </View>
        ) : null
      }
      renderItem={({ item: a }) => {
        const tipo = tipoActividad(a.tipo);
        const uri = imagenUrl(a.foto);
        const estado = a.ya_paso ? 'Ya pasó' : a.activa ? 'Publicada' : 'Pausada';
        return (
          <View style={styles.tarjeta}>
            <PressableScale style={styles.fila} scaleTo={0.98} onPress={() => navigation.navigate('Actividad', { id: a.id, titulo: a.titulo })}>
              {uri ? (
                <ImagenConCarga source={{ uri }} resizeMethod="resize" style={styles.foto} />
              ) : (
                <View style={[styles.foto, styles.fotoVacia]}>
                  <Icon name={tipo.icono} size={24} color={c.muted} />
                </View>
              )}
              <View style={styles.lleno}>
                <View style={styles.filaEstado}>
                  <Text style={styles.tipo}>{tipo.texto}</Text>
                  <Text style={[styles.estado, a.activa && !a.ya_paso ? styles.publicada : styles.oculta]}>{estado}</Text>
                </View>
                <Text style={styles.titulo} numberOfLines={1}>{a.titulo}</Text>
                <Text style={styles.meta} numberOfLines={1}>{cuandoTexto(a)}</Text>
                <Text style={styles.meta} numberOfLines={1}>{[precioTexto(a.precio), cuposTexto(a)].join(' · ')}</Text>
              </View>
            </PressableScale>
            <View style={styles.acciones}>
              <PressableScale style={styles.accion} onPress={() => navigation.navigate('EditarActividad', { id: a.id })}>
                <Icon name="editar" size={15} color={c.text} />
                <Text style={styles.accionTxt}>Editar</Text>
              </PressableScale>
              {!a.ya_paso && (
                <PressableScale style={styles.accion} disabled={ocupada === a.id} onPress={() => cambiarActiva(a)}>
                  {ocupada === a.id ? (
                    <ActivityIndicator size="small" color={c.text} />
                  ) : (
                    <>
                      <Icon name={a.activa ? 'reloj' : 'check'} size={15} color={c.text} />
                      <Text style={styles.accionTxt}>{a.activa ? 'Pausar' : 'Publicar de nuevo'}</Text>
                    </>
                  )}
                </PressableScale>
              )}
              <PressableScale style={styles.borrar} onPress={() => eliminar(a)} accessibilityLabel={`Eliminar ${a.titulo}`}>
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
  tipo: { flex: 1, color: c.muted, fontFamily: font.semibold, fontSize: 11.5, textTransform: 'uppercase', letterSpacing: 0.5 },
  estado: { fontFamily: font.bold, fontSize: 11, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, overflow: 'hidden' },
  publicada: { backgroundColor: c.successSoft, color: c.success },
  oculta: { backgroundColor: c.surface2, color: c.muted },
  titulo: { color: c.textStrong, fontFamily: font.semibold, fontSize: 15, marginTop: 3 },
  meta: { color: c.muted, fontFamily: font.regular, fontSize: 12.5, marginTop: 2 },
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
