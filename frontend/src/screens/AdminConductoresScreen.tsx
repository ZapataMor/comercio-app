/**
 * El administrador revisa a los conductores de Transporte: compara la cara, el
 * vehículo y la placa con lo que escribieron, y que la fecha de cada
 * documento (licencia, SOAT, técnico-mecánica) sea la de su foto; los aprueba o
 * les dice qué corregir. A uno aprobado también se le puede quitar la
 * aprobación, y los documentos que renueve se miran en «Documentos nuevos».
 */
import ImagenConCarga from '../components/ImagenConCarga';
import CargaMascota from '../components/mascota/CargaMascota';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import {
  AdminConductor,
  aprobarConductor,
  documentosConductorRevisados,
  EstadoAdminConductores,
  getAdminConductores,
  imagenUrl,
  rechazarConductor,
} from '../api';
import { useAuth } from '../AuthContext';
import { PressableScale } from '../components/anim';
import BotonesContacto from '../components/BotonesContacto';
import { useConfirmar } from '../components/Confirmacion';
import { fechaCorta } from '../documentos';
import MotivoCancelacion from '../components/MotivoCancelacion';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { useLectura } from '../useLectura';
import { useEnVivo } from '../usePolling';
import { vehiculo } from '../viajes';

type Props = NativeStackScreenProps<RootStackParamList, 'AdminConductores'>;

const FILTROS: { valor: EstadoAdminConductores; texto: string; vacio: string }[] = [
  { valor: 'pendientes', texto: 'Por revisar', vacio: 'No hay conductores esperando revisión.' },
  { valor: 'documentos', texto: 'Documentos nuevos', vacio: 'Nadie ha renovado documentos.' },
  { valor: 'aprobados', texto: 'Aprobados', vacio: 'Todavía no hay conductores aprobados.' },
  { valor: 'rechazados', texto: 'Deben corregir', vacio: 'Nadie tiene correcciones pendientes.' },
];

export default function AdminConductoresScreen(_props: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth!.token;
  const toast = useToast();
  const confirmar = useConfirmar();
  const [filtro, setFiltro] = useState<EstadoAdminConductores>('pendientes');
  const [conductores, setConductores] = useState<AdminConductor[] | null>(null);
  const [porAprobar, setPorAprobar] = useState(0);
  const [docsPorRevisar, setDocsPorRevisar] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [hayMas, setHayMas] = useState(false);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState<number | null>(null);
  const [aCorregir, setACorregir] = useState<AdminConductor | null>(null);
  // Si cambia de pestaña, la respuesta de la anterior ya no cuenta.
  const consulta = useRef(0);

  const cargar = useCallback(
    (n = 1) => {
      const id = ++consulta.current;
      return getAdminConductores(token, filtro, n)
        .then(p => {
          if (id !== consulta.current) return;
          setConductores(prev => (n === 1 ? p.items : [...(prev ?? []), ...p.items.filter(x => !prev?.some(y => y.id === x.id))]));
          setPorAprobar(p.por_aprobar);
          setDocsPorRevisar(p.documentos_por_revisar);
          setPagina(p.pagina);
          setHayMas(p.pagina < p.ultima_pagina);
          setError(null);
        })
        .catch(e => {
          if (id === consulta.current) setError(messageFromError(e, 'No se pudieron cargar los conductores.'));
        });
    },
    [token, filtro],
  );

  useLectura(() => {
    cargar();
  }, [cargar]);
  useEnVivo(['perfil'], () => {
    if (pagina === 1) cargar();
  });

  function elegirFiltro(valor: EstadoAdminConductores) {
    if (valor === filtro) return;
    setConductores(null);
    setFiltro(valor);
  }

  function aprobar(x: AdminConductor) {
    confirmar({
      icono: 'escudo',
      titulo: `¿Aprobar a ${x.nombre}?`,
      texto: `Podrá llevar pasajeros. Revisa que la placa de la foto sea ${x.placa} y que la fecha de cada documento sea la de su foto.`,
      textoBoton: 'Aprobar',
      accion: async () => {
        setEnviando(x.id);
        try {
          toast.exito('Conductor aprobado', await aprobarConductor(token, x.id));
        } catch (e) {
          toast.error('No se pudo aprobar', messageFromError(e));
        } finally {
          setEnviando(null);
          cargar();
        }
      },
    });
  }

  function documentosRevisados(x: AdminConductor) {
    confirmar({
      icono: 'check',
      titulo: '¿Los documentos están bien?',
      texto: `Que la foto de cada documento de ${x.nombre} se lea bien y su fecha sea la que escribió.`,
      textoBoton: 'Están bien',
      accion: async () => {
        setEnviando(x.id);
        try {
          toast.exito('Documentos revisados', await documentosConductorRevisados(token, x.id));
        } catch (e) {
          toast.error('No se pudo', messageFromError(e));
        } finally {
          setEnviando(null);
          cargar();
        }
      },
    });
  }

  async function pedirCorreccion(motivo: string) {
    if (!aCorregir) return;
    setEnviando(aCorregir.id);
    try {
      toast.exito('Le avisamos al conductor', await rechazarConductor(token, aCorregir.id, motivo));
      setACorregir(null);
      cargar();
    } catch (e) {
      toast.error('No se pudo enviar', messageFromError(e));
    } finally {
      setEnviando(null);
    }
  }

  const aprobado = aCorregir?.revision === 'aprobado';

  return (
    <View style={styles.container}>
      <FlatList
        data={conductores ?? []}
        keyExtractor={x => String(x.id)}
        contentContainerStyle={styles.contenido}
        refreshControl={
          <RefreshControl
            refreshing={refrescando}
            onRefresh={() => {
              setRefrescando(true);
              cargar().finally(() => setRefrescando(false));
            }}
            colors={[c.accent]}
            tintColor={c.accent}
          />
        }
        onEndReached={() => hayMas && cargar(pagina + 1)}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <>
            <View style={styles.filtros}>
              {FILTROS.map(f => {
                const activo = f.valor === filtro;
                return (
                  <Pressable
                    key={f.valor}
                    style={[styles.filtro, activo && styles.filtroActivo]}
                    onPress={() => elegirFiltro(f.valor)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: activo }}>
                    <Text style={[styles.filtroTxt, activo && styles.filtroTxtActivo]}>
                      {f.texto}
                      {f.valor === 'pendientes' && porAprobar ? ` (${porAprobar})` : ''}
                      {f.valor === 'documentos' && docsPorRevisar ? ` (${docsPorRevisar})` : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {!!error && <Text style={styles.error}>{error}</Text>}
          </>
        }
        ListEmptyComponent={
          conductores === null ? (
            error ? null : <CargaMascota accion="leer" texto="Revisando conductores" icono="usuarios" />
          ) : (
            <Text style={styles.vacio}>{FILTROS.find(f => f.valor === filtro)!.vacio}</Text>
          )
        }
        renderItem={({ item: x }) => (
          <View style={styles.card}>
            <View style={styles.fotos}>
              <ImagenConCarga source={{ uri: imagenUrl(x.foto_persona) }} style={styles.fotoPersona} resizeMethod="resize" accessibilityLabel={`Cara de ${x.nombre}`} />
              <ImagenConCarga source={{ uri: imagenUrl(x.foto_vehiculo) }} style={styles.fotoVehiculo} resizeMethod="resize" accessibilityLabel={`Vehículo de ${x.nombre}`} />
            </View>
            <View style={styles.fila}>
              <View style={styles.lleno}>
                <Text style={styles.nombre}>{x.nombre}</Text>
                <Text style={styles.dato}>
                  {vehiculo(x.vehiculo).texto} · {x.marca} · {x.color}
                </Text>
                {x.revision === 'aprobado' && <Text style={styles.dato}>{x.en_linea ? 'En línea' : 'Fuera de línea'}</Text>}
              </View>
              <View style={styles.placa}>
                <Text style={styles.placaTxt}>{x.placa}</Text>
              </View>
            </View>
            <View style={styles.docs}>
              {(x.documentos ?? []).map(d => (
                <View key={d.clave} style={styles.doc}>
                  {d.foto ? (
                    <ImagenConCarga source={{ uri: imagenUrl(d.foto) }} style={styles.docFoto} resizeMethod="resize" accessibilityLabel={`${d.nombre} de ${x.nombre}`} />
                  ) : (
                    <View style={[styles.docFoto, styles.docVacio]}>
                      <Text style={styles.docVacioTxt}>{d.estado === 'no_aplica' ? 'Vehículo nuevo' : 'Sin foto'}</Text>
                    </View>
                  )}
                  <Text style={styles.docNombre} numberOfLines={1}>
                    {d.clave === 'tecnomecanica' ? 'Técnico-mecánica' : d.clave === 'licencia' ? 'Licencia' : d.nombre}
                  </Text>
                  <Text style={[styles.docFecha, (d.estado === 'vencido' || d.estado === 'falta') && styles.docMal, d.estado === 'por_vencer' && styles.docPronto]}>
                    {d.estado === 'no_aplica' ? 'No le toca aún' : d.estado === 'falta' ? 'Falta' : `${d.estado === 'vencido' ? 'Venció' : 'Vence'} ${fechaCorta(d.vence)}`}
                  </Text>
                </View>
              ))}
            </View>
            {!!x.documentos_por_revisar && <Text style={styles.motivo}>Renovó documentos: revisa que la fecha sea la de la foto.</Text>}
            {!!x.motivo && <Text style={styles.motivo}>Le pediste: {x.motivo}</Text>}
            <BotonesContacto telefono={x.telefono} mensaje={`Hola ${x.nombre}, te escribo de Vitrina por tu registro de conductor.`} />
            <View style={styles.acciones}>
              {!!x.documentos_por_revisar && x.revision === 'aprobado' && (
                <PressableScale style={styles.btnAprobar} onPress={() => documentosRevisados(x)} disabled={enviando !== null}>
                  {enviando === x.id ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.btnAprobarTxt}>Documentos bien</Text>}
                </PressableScale>
              )}
              {x.revision !== 'aprobado' && (
                <PressableScale style={styles.btnAprobar} onPress={() => aprobar(x)} disabled={enviando !== null}>
                  {enviando === x.id ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.btnAprobarTxt}>Aprobar</Text>}
                </PressableScale>
              )}
              {x.revision !== 'rechazado' && (
                <PressableScale style={styles.btnCorregir} onPress={() => setACorregir(x)} disabled={enviando !== null}>
                  <Text style={styles.btnCorregirTxt}>{x.revision === 'aprobado' ? 'Quitar aprobación' : 'Pedir corrección'}</Text>
                </PressableScale>
              )}
            </View>
          </View>
        )}
      />

      <MotivoCancelacion
        visible={aCorregir !== null}
        titulo={aprobado ? 'Quitar aprobación' : 'Pedir corrección'}
        explicacion={
          aprobado
            ? `${aCorregir?.nombre ?? ''} deja de recibir viajes y recibe este mensaje.`
            : `${aCorregir?.nombre ?? ''} recibe este mensaje. Cuando corrija, vuelve a esta lista.`
        }
        motivos={
          aprobado
            ? ['Quejas de pasajeros', 'Cancela muchos viajes', 'El vehículo no es el de la foto']
            : ['No se ve bien tu cara', 'No se ve la placa', 'La placa no es la misma de la foto', 'No se lee un documento', 'La fecha no es la del documento']
        }
        textoBoton="Enviar al conductor"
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
  contenido: { padding: 16, paddingBottom: 40 },
  lleno: { flex: 1 },
  filtros: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  filtro: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.pill, backgroundColor: c.surface, ...shadow.low },
  filtroActivo: { backgroundColor: c.brand },
  filtroTxt: { fontFamily: font.semibold, color: c.text, fontSize: 13 },
  filtroTxtActivo: { color: c.onBrand },
  vacio: { textAlign: 'center', color: c.muted, marginTop: 30, fontFamily: font.regular },
  error: { color: c.danger, backgroundColor: c.dangerSoft, padding: 12, borderRadius: radius.sm, marginBottom: 12, fontFamily: font.medium },
  card: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 14, marginBottom: 14, ...shadow.low },
  fotos: { flexDirection: 'row', gap: 8 },
  fotoPersona: { flex: 1, height: 170, borderRadius: radius.md, backgroundColor: c.surface2 },
  fotoVehiculo: { flex: 1.5, height: 170, borderRadius: radius.md, backgroundColor: c.surface2 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  nombre: { fontSize: 17, fontFamily: font.bold, color: c.textStrong },
  dato: { color: c.text, fontSize: 14, fontFamily: font.regular, marginTop: 2 },
  placa: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, borderWidth: 2, borderColor: c.textStrong, backgroundColor: c.warningSoft },
  placaTxt: { color: c.textStrong, fontFamily: font.extra, fontSize: 18, letterSpacing: 1 },
  docs: { flexDirection: 'row', gap: 8, marginTop: 10 },
  doc: { flex: 1, minWidth: 0 },
  docFoto: { width: '100%', height: 74, borderRadius: radius.sm, backgroundColor: c.surface2 },
  docVacio: { alignItems: 'center', justifyContent: 'center', padding: 4 },
  docVacioTxt: { color: c.muted, fontFamily: font.medium, fontSize: 11, textAlign: 'center' },
  docNombre: { color: c.textStrong, fontFamily: font.semibold, fontSize: 12, marginTop: 4 },
  docFecha: { color: c.muted, fontFamily: font.regular, fontSize: 12 },
  docMal: { color: c.danger, fontFamily: font.bold },
  docPronto: { color: c.warning, fontFamily: font.semibold },
  motivo: { color: c.goldText, fontSize: 14, fontFamily: font.medium, marginTop: 8 },
  acciones: { flexDirection: 'row', gap: 10, marginTop: 12 },
  btnAprobar: { flex: 1, backgroundColor: c.brand, borderRadius: radius.sm, paddingVertical: 13, alignItems: 'center' },
  btnAprobarTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 15 },
  btnCorregir: { flex: 1, borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.sm, paddingVertical: 13, alignItems: 'center' },
  btnCorregirTxt: { color: c.text, fontFamily: font.semibold, fontSize: 15 },
}));
