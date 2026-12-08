/**
 * «¿No sabes cómo hacer algo? Pulsa aquí»: cuando la persona parece trabada
 * (ver tropiezos.ts) sale como una notificación más, arriba a la derecha bajo
 * la barra (ver Toast): se lee completo, no tapa los botones de abajo y no
 * choca con el aviso de error que suele salir a la vez. Se cierra sola, o al
 * deslizarla a la derecha.
 *
 * Al pulsarlo, o desde «¿Cómo se usa?» en el menú del perfil, se abre la lista
 * de acciones; al elegir una, la app lleva a su pantalla y muestra el tutorial
 * de cada paso (ver TutorialContext.iniciarGuia).
 */
import React, { useEffect } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressableScale } from '../components/anim';
import Icon from '../components/Icon';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { useTutorial } from './contexto';

/** Cuánto se queda el aviso si nadie lo toca. */
const DURACION_AVISO = 12000;

export default function BotonAyuda() {
  const { botonAyuda } = useTutorial();
  return (
    <>
      {botonAyuda && <AvisoAyuda />}
      <ListaAyuda />
    </>
  );
}

function AvisoAyuda() {
  const toast = useToast();
  const { abrirAyuda, cerrarBotonAyuda } = useTutorial();

  useEffect(() => {
    const id = toast.ayuda('¿No sabes cómo hacer algo?', 'Pulsa aquí y te guiamos paso a paso.', {
      alTocar: abrirAyuda,
      alCerrar: cerrarBotonAyuda,
      duracion: DURACION_AVISO,
    });
    return () => toast.quitar(id);
    // Una sola vez por aparición: el aviso vive en la pila de avisos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}

function ListaAyuda() {
  const { c } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { ayudaAbierta, cerrarAyuda, guias, iniciarGuia } = useTutorial();

  return (
    <Modal
      visible={ayudaAbierta}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={cerrarAyuda}>
      <View style={styles.fondo}>
        <Pressable style={styles.cerrarFuera} onPress={cerrarAyuda} accessibilityLabel="Cerrar la ayuda" />
        <View style={[styles.hoja, { paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.agarre} />
          <Text style={styles.titulo}>¿Qué quieres hacer?</Text>
          <Text style={styles.subtitulo}>Elige una acción y te guiamos paso a paso, en cada pantalla.</Text>
          <ScrollView style={styles.lista} contentContainerStyle={styles.listaContenido}>
            {guias.map(g => (
              <PressableScale
                key={g.id}
                style={styles.opcion}
                scaleTo={0.98}
                accessibilityRole="button"
                accessibilityLabel={`${g.titulo}. ${g.detalle}`}
                onPress={() => iniciarGuia(g.id)}>
                <View style={styles.opcionIcono}>
                  <Icon name={g.icono} size={22} color={c.goldText} />
                </View>
                <View style={styles.textos}>
                  <Text style={styles.opcionTitulo}>{g.titulo}</Text>
                  <Text style={styles.opcionDetalle}>{g.detalle}</Text>
                </View>
                <Icon name="chevron" size={18} color={c.chevron} strokeWidth={2} />
              </PressableScale>
            ))}
          </ScrollView>
          <Pressable onPress={cerrarAyuda} accessibilityRole="button" hitSlop={8}>
            <Text style={styles.cerrar}>Cerrar</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles(c => ({
  textos: { flex: 1 },
  fondo: { flex: 1, justifyContent: 'flex-end', backgroundColor: c.scrim },
  cerrarFuera: { flex: 1 },
  hoja: {
    backgroundColor: c.bg,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: 20,
    paddingTop: 10,
    maxHeight: '86%',
  },
  agarre: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.borderStrong, marginBottom: 14 },
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 22 },
  subtitulo: { color: c.muted, fontFamily: font.regular, fontSize: 14, lineHeight: 20, marginTop: 4, marginBottom: 12 },
  lista: { flexGrow: 0 },
  listaContenido: { gap: 10, paddingBottom: 6 },
  opcion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.md,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  opcionIcono: {
    width: 42,
    height: 42,
    borderRadius: radius.sm,
    backgroundColor: c.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  opcionTitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  opcionDetalle: { color: c.muted, fontFamily: font.regular, fontSize: 13, marginTop: 2 },
  cerrar: { color: c.muted, fontFamily: font.semibold, textAlign: 'center', paddingVertical: 14 },
}));
