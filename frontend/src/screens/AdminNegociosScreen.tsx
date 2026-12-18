import CargaMascota from '../components/mascota/CargaMascota';
import { useLectura } from '../useLectura';
import React, { useCallback, useRef, useState } from 'react';
import { useEnVivo } from '../usePolling';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AdminNegocio, aprobarNegocio, getAdminNegocios, rechazarNegocio } from '../api';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import Icon from '../components/Icon';
import { BordeDestello } from '../components/BordeDestello';
import MotivoCancelacion from '../components/MotivoCancelacion';
import { useConfirmar } from '../components/Confirmacion';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';

type Props = NativeStackScreenProps<RootStackParamList, 'AdminNegocios'>;

/**
 * Negocios del administrador. «Por revisar»: los nuevos que el público aún no
 * ve; se publican o se le pide al dueño que corrija (ver AprobacionNegocios).
 */
export default function AdminNegociosScreen({ route }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const toast = useToast();
  const confirmar = useConfirmar();
  const [porRevisar, setPorRevisar] = useState(route.params?.porRevisar ?? false);
  const [negocios, setNegocios] = useState<AdminNegocio[]>([]);
  const [totalPorRevisar, setTotalPorRevisar] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Búsqueda por nombre y paginación (30 por página).
  const [buscar, setBuscar] = useState('');
  const [pagina, setPagina] = useState(1);
  const [hayMas, setHayMas] = useState(false);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [enviando, setEnviando] = useState<number | null>(null);
  const [aCorregir, setACorregir] = useState<AdminNegocio | null>(null);
  const consulta = useRef(0);
  const filtro = porRevisar ? ('pendiente' as const) : undefined;

  const cargar = useCallback(
    (texto: string, refresco = false) => {
      const id = ++consulta.current;
      refresco ? setRefrescando(true) : setCargando(true);
      getAdminNegocios(auth!.token, texto, 1, filtro)
        .then(p => {
          if (id !== consulta.current) return;
          setNegocios(p.items);
          setTotalPorRevisar(p.por_aprobar);
          setPagina(1);
          setHayMas(p.pagina < p.ultima_pagina);
          setError(null);
        })
        .catch(e => setError(e.message))
        .finally(() => {
          if (id !== consulta.current) return;
          setCargando(false);
          setRefrescando(false);
        });
    },
    [auth, filtro],
  );

  // Busca 350 ms después de dejar de escribir.
  useLectura(() => {
    const t = setTimeout(() => cargar(buscar), buscar ? 350 : 0);
    return () => clearTimeout(t);
  }, [buscar, cargar]);

  // En vivo, sin ruedita: negocios que abren, cierran, se crean o se desactivan.
  useEnVivo(['negocio', 'reputacion'], () => {
    if (pagina !== 1) return;
    const id = ++consulta.current;
    getAdminNegocios(auth!.token, buscar, 1, filtro)
      .then(p => {
        if (id !== consulta.current) return;
        setNegocios(p.items);
        setTotalPorRevisar(p.por_aprobar);
        setHayMas(p.pagina < p.ultima_pagina);
      })
      .catch(() => {});
  });

  async function cargarMas() {
    if (!hayMas || cargandoMas || cargando) return;
    setCargandoMas(true);
    try {
      const p = await getAdminNegocios(auth!.token, buscar, pagina + 1, filtro);
      setNegocios(prev => [...prev, ...p.items.filter(n => !prev.some(m => m.id === n.id))]);
      setPagina(p.pagina);
      setHayMas(p.pagina < p.ultima_pagina);
    } catch {
      // Se reintenta al volver a llegar al final.
    } finally {
      setCargandoMas(false);
    }
  }

  function aprobar(n: AdminNegocio) {
    confirmar({
      icono: 'tienda',
      titulo: `¿Publicar «${n.nombre}»?`,
      texto: 'Lo verán todos los clientes y podrá recibir pedidos. Le avisamos al dueño.',
      textoBoton: 'Publicar',
      accion: async () => {
        setEnviando(n.id);
        try {
          toast.exito('Negocio publicado', await aprobarNegocio(auth!.token, n.id));
          cargar(buscar);
        } catch (e) {
          toast.error('No se pudo publicar', messageFromError(e));
        } finally {
          setEnviando(null);
        }
      },
    });
  }

  async function pedirCorreccion(motivo: string) {
    if (!aCorregir) return;
    setEnviando(aCorregir.id);
    try {
      toast.exito('Le avisamos al dueño', await rechazarNegocio(auth!.token, aCorregir.id, motivo));
      setACorregir(null);
      cargar(buscar);
    } catch (e) {
      toast.error('No se pudo enviar', messageFromError(e));
    } finally {
      setEnviando(null);
    }
  }

  if (error) {
    return <Text style={styles.error}>{error}</Text>;
  }

  return (
    <View style={styles.container}>
      <FlatList
        style={styles.container}
        data={cargando ? [] : negocios}
        refreshControl={
          <RefreshControl refreshing={refrescando} onRefresh={() => cargar(buscar, true)} colors={[c.accent]} tintColor={c.accent} />
        }
        keyExtractor={n => String(n.id)}
        contentContainerStyle={{ padding: 16 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <>
            <Text style={styles.titulo}>Negocios</Text>
            <View style={styles.filtros}>
              <Pressable
                style={[styles.filtro, !porRevisar && styles.filtroActivo]}
                onPress={() => setPorRevisar(false)}
                accessibilityRole="button"
                accessibilityState={{ selected: !porRevisar }}
              >
                <Text style={[styles.filtroTxt, !porRevisar && styles.filtroTxtActivo]}>Todos</Text>
              </Pressable>
              <Pressable
                style={[styles.filtro, porRevisar && styles.filtroActivo]}
                onPress={() => setPorRevisar(true)}
                accessibilityRole="button"
                accessibilityState={{ selected: porRevisar }}
              >
                <Text style={[styles.filtroTxt, porRevisar && styles.filtroTxtActivo]}>
                  Por revisar{totalPorRevisar ? ` (${totalPorRevisar})` : ''}
                </Text>
              </Pressable>
            </View>
            {porRevisar ? (
              <Text style={styles.ayuda}>
                Negocios nuevos que el público todavía no ve. Revisa sus datos y su catálogo antes de publicarlos.
              </Text>
            ) : null}
            <BordeDestello radio={radius.md} style={styles.buscador} contenidoStyle={styles.buscadorContenido}>
              <Icon name="lupa" size={18} color={c.muted} />
              <TextInput
                style={styles.buscadorInput}
                value={buscar}
                onChangeText={setBuscar}
                placeholder="Buscar por nombre"
                placeholderTextColor={c.mutedSoft}
              />
            </BordeDestello>
          </>
        }
        ListEmptyComponent={
          cargando ? (
            <CargaMascota accion="buscar" texto="Buscando negocios" />
          ) : (
            <Text style={styles.vacio}>
              {porRevisar && !buscar ? 'No hay negocios esperando revisión.' : 'No hay negocios con ese nombre.'}
            </Text>
          )
        }
        onEndReached={cargarMas}
        onEndReachedThreshold={0.4}
        ListFooterComponent={cargandoMas ? <ActivityIndicator color={c.accent} style={{ marginVertical: 16 }} /> : null}
        renderItem={({ item, index }) => (
          <FadeInView delay={Math.min(index, 8) * 40}>
            <View style={styles.card}>
              <View style={styles.fila}>
                <View style={styles.texto}>
                  <Text style={styles.nombre}>{item.nombre}</Text>
                  <Text style={styles.sub}>
                    Dueño: {item.dueno ?? '—'} · {item.productos} producto(s)
                  </Text>
                </View>
                {item.archivado ? (
                  <Text style={[styles.badge, styles.cerrado]}>Archivado</Text>
                ) : item.aprobacion === 'pendiente' ? (
                  <Text style={[styles.badge, styles.revision]}>En revisión</Text>
                ) : item.aprobacion === 'rechazado' ? (
                  <Text style={[styles.badge, styles.revision]}>Esperando corrección</Text>
                ) : item.vetado ? (
                  <Text style={[styles.badge, styles.vetado]}>Vetado</Text>
                ) : (
                  <Text style={[styles.badge, item.activo ? styles.abierto : styles.cerrado]}>
                    {item.estado_texto ?? (item.activo ? 'Abierto' : 'Cerrado')}
                  </Text>
                )}
              </View>
              {item.aprobacion && item.aprobacion !== 'aprobado' ? (
                <View style={styles.revisionCaja}>
                  {item.categoria ? <Text style={styles.dato}>{item.categoria}</Text> : null}
                  <Text style={styles.dato}>
                    {item.direccion || 'Sin dirección'}
                    {item.barrio ? ` · ${item.barrio}` : ''}
                  </Text>
                  {item.telefono ? <Text style={styles.dato}>Teléfono: {item.telefono}</Text> : null}
                  {item.creado ? <Text style={styles.dato}>Creado: {item.creado}</Text> : null}
                  {item.aprobacion === 'rechazado' && item.rechazo_motivo ? (
                    <Text style={styles.motivo}>Le pediste: {item.rechazo_motivo}</Text>
                  ) : null}
                  <View style={styles.acciones}>
                    <PressableScale
                      style={styles.btnAprobar}
                      onPress={() => aprobar(item)}
                      disabled={enviando !== null}
                      accessibilityLabel={`Publicar ${item.nombre}`}
                    >
                      {enviando === item.id ? (
                        <ActivityIndicator color={c.onBrand} />
                      ) : (
                        <Text style={styles.btnAprobarTxt}>Publicar</Text>
                      )}
                    </PressableScale>
                    {item.aprobacion === 'pendiente' ? (
                      <PressableScale
                        style={styles.btnCorregir}
                        onPress={() => setACorregir(item)}
                        disabled={enviando !== null}
                      >
                        <Text style={styles.btnCorregirTxt}>Pedir corrección</Text>
                      </PressableScale>
                    ) : null}
                  </View>
                </View>
              ) : null}
            </View>
          </FadeInView>
        )}
      />

      <MotivoCancelacion
        visible={aCorregir !== null}
        titulo="Pedir corrección"
        explicacion={`El dueño de «${aCorregir?.nombre ?? ''}» recibirá este mensaje. Cuando lo corrija, volverá a esta lista.`}
        motivos={['Faltan fotos reales', 'Datos incompletos', 'Productos sin precio', 'Dirección no válida']}
        textoBoton="Enviar al dueño"
        enviando={enviando !== null}
        onCerrar={() => setACorregir(null)}
        onConfirmar={pedirCorreccion}
        obligatorio
      />
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  titulo: { fontSize: 22, fontFamily: font.display, color: c.textStrong, marginBottom: 12 },
  filtros: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  filtro: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: c.surface, ...shadow.low },
  filtroActivo: { backgroundColor: c.brand },
  filtroTxt: { fontFamily: font.semibold, color: c.text, fontSize: 13 },
  filtroTxtActivo: { color: c.onBrand },
  ayuda: { color: c.muted, fontSize: 13, fontFamily: font.regular, marginBottom: 10 },
  // El borde y el fondo los pone BordeDestello.
  buscador: { marginBottom: 12 },
  buscadorContenido: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 11 },
  buscadorInput: { flex: 1, paddingVertical: 10, fontSize: 15, color: c.textStrong, fontFamily: font.regular },
  card: { backgroundColor: c.surface, borderRadius: radius.md, padding: 14, marginBottom: 10, ...shadow.low },
  fila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  texto: { flex: 1, marginRight: 10 },
  nombre: { fontSize: 15, fontFamily: font.semibold, color: c.textStrong },
  sub: { color: c.muted, fontSize: 13, marginTop: 2, fontFamily: font.regular },
  badge: { fontSize: 11, fontFamily: font.bold, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, overflow: 'hidden' },
  abierto: { backgroundColor: c.successSoft, color: c.success },
  cerrado: { backgroundColor: c.surface2, color: c.muted },
  vetado: { backgroundColor: c.dangerSoft, color: c.danger },
  revision: { backgroundColor: c.warningSoft, color: c.goldText },
  revisionCaja: { borderTopWidth: 1, borderTopColor: c.border, marginTop: 12, paddingTop: 10, gap: 3 },
  dato: { color: c.text, fontSize: 13, fontFamily: font.regular },
  motivo: { color: c.goldText, fontSize: 13, fontFamily: font.medium, marginTop: 4 },
  acciones: { flexDirection: 'row', gap: 10, marginTop: 10 },
  btnAprobar: { flex: 1, backgroundColor: c.brand, borderRadius: radius.sm, paddingVertical: 11, alignItems: 'center' },
  btnAprobarTxt: { color: c.onBrand, fontFamily: font.bold },
  btnCorregir: { flex: 1, borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.sm, paddingVertical: 11, alignItems: 'center' },
  btnCorregirTxt: { color: c.text, fontFamily: font.semibold },
  vacio: { textAlign: 'center', color: c.muted, marginTop: 30, fontFamily: font.regular },
  error: { color: c.danger, backgroundColor: c.dangerSoft, padding: 12, borderRadius: radius.sm, margin: 16, fontFamily: font.medium },
}));
