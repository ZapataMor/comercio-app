/**
 * Hoja «Sabores» de Mis productos: marcar de un toque el que se acabó, sin
 * abrir los productos. Cada cambio se guarda enseguida y se ve en todos los
 * productos que usan la lista. Los errores salen aquí mismo: un aviso de la
 * app quedaría detrás de la hoja.
 */
import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cambiarDisponibleSabor, eliminarListaSabores, guardarListaSabores, ListaSabores } from '../api';
import { messageFromError } from '../formErrors';
import { font, makeStyles, radius, useTheme } from '../theme';
import { PressableScale } from './anim';
import { useConfirmar } from './Confirmacion';
import { EspacioTecladoModal } from './EspacioTeclado';
import Icon from './Icon';
import ListaDeSabores from './ListaDeSabores';

type Props = {
  visible: boolean;
  onCerrar: () => void;
  token: string;
  negocioId: number;
  listas: ListaSabores[];
  onCambio: (listas: ListaSabores[]) => void;
};

export default function HojaSabores({ visible, onCerrar, token, negocioId, listas, onCambio }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const confirmar = useConfirmar();
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [escrito, setEscrito] = useState<Record<number, string>>({});

  /** Se ve al instante; si el servidor no lo guarda, vuelve como estaba. */
  async function guardar(nueva: ListaSabores, enviar: () => Promise<ListaSabores>) {
    if (guardando) return;
    const antes = listas;
    const con = (l: ListaSabores) => antes.map(x => (x.id === l.id ? l : x));
    setError(null);
    setGuardando(true);
    onCambio(con(nueva));
    try {
      onCambio(con(await enviar()));
    } catch (e) {
      onCambio(antes);
      setError(messageFromError(e, 'No se pudo guardar.'));
    } finally {
      setGuardando(false);
    }
  }

  const conSabores = (l: ListaSabores, sabores: ListaSabores['sabores']) =>
    guardar({ ...l, sabores }, () => guardarListaSabores(token, negocioId, { sabores }, l.id));

  function eliminar(l: ListaSabores) {
    confirmar({
      icono: 'basura',
      titulo: `¿Eliminar «${l.nombre}»?`,
      texto: l.productos > 0
        ? `${l.productos === 1 ? 'El producto que la usa se sigue' : `Los ${l.productos} productos que la usan se siguen`} vendiendo, pero el cliente ya no elige sabor.`
        : 'Ningún producto la usa.',
      textoBoton: 'Eliminar lista',
      textoCancelar: 'Cancelar',
      peligro: true,
      accion: async () => {
        try {
          await eliminarListaSabores(token, negocioId, l.id);
          const quedan = listas.filter(x => x.id !== l.id);
          onCambio(quedan);
          if (!quedan.length) onCerrar();
        } catch (e) {
          setError(messageFromError(e, 'No se pudo eliminar.'));
        }
      },
    });
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCerrar}>
      <EspacioTecladoModal style={styles.fondo}>
        <Pressable style={styles.afuera} accessibilityLabel="Cerrar" onPress={onCerrar} />
        <View style={[styles.hoja, { paddingBottom: insets.bottom + 16 }]}>
          <View style={styles.cabeza}>
            <Text style={styles.titulo}>Sabores</Text>
            <TouchableOpacity hitSlop={10} accessibilityRole="button" accessibilityLabel="Cerrar los sabores" onPress={onCerrar}>
              <Icon name="cerrar" size={20} color={c.muted} />
            </TouchableOpacity>
          </View>
          <Text style={styles.ayuda}>Toca «Hay» cuando se acabe un sabor: los clientes dejan de poder pedirlo en todos tus productos.</Text>
          {!!error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
          <ScrollView style={styles.lista} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {listas.map(l => (
              <View key={l.id} style={styles.bloque}>
                <Text style={styles.nombre}>{l.nombre}</Text>
                <Text style={styles.usos}>{l.productos === 1 ? 'La usa 1 producto' : `La usan ${l.productos} productos`}</Text>
                <ListaDeSabores
                  sabores={l.sabores}
                  escrito={escrito[l.id] ?? ''}
                  onEscribir={t => setEscrito(prev => ({ ...prev, [l.id]: t }))}
                  onAgregar={sabores => {
                    setEscrito(prev => ({ ...prev, [l.id]: '' }));
                    conSabores(l, sabores);
                  }}
                  onAlternar={s => guardar(
                    { ...l, sabores: l.sabores.map(x => (x.nombre === s.nombre ? { ...x, disponible: !s.disponible } : x)) },
                    () => cambiarDisponibleSabor(token, negocioId, l.id, s.nombre, !s.disponible),
                  )}
                  onQuitar={s => (l.sabores.length > 1
                    ? conSabores(l, l.sabores.filter(x => x.nombre !== s.nombre))
                    : setError('La lista necesita al menos un sabor. Si ya no la usas, elimínala.'))}
                />
                <TouchableOpacity style={styles.eliminar} hitSlop={6} onPress={() => eliminar(l)}>
                  <Text style={styles.eliminarTxt}>Eliminar esta lista</Text>
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
          <PressableScale style={styles.boton} onPress={onCerrar}>
            <Text style={styles.botonTxt}>Listo</Text>
          </PressableScale>
        </View>
      </EspacioTecladoModal>
    </Modal>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  fondo: { flex: 1, justifyContent: 'flex-end' },
  afuera: { flex: 1, minHeight: 60 },
  hoja: {
    backgroundColor: c.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl,
    paddingHorizontal: 20, paddingTop: 20, maxHeight: '88%', ...shadow.card,
  },
  cabeza: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 19, lineHeight: 25 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 18, marginTop: 4 },
  error: { color: c.danger, backgroundColor: c.dangerSoft, fontFamily: font.medium, padding: 10, borderRadius: radius.sm, marginTop: 10 },
  lista: { flexGrow: 0, marginTop: 6, marginBottom: 14 },
  bloque: { paddingTop: 14, paddingBottom: 8 },
  nombre: { color: c.textStrong, fontFamily: font.bold, fontSize: 16 },
  usos: { color: c.muted, fontFamily: font.regular, fontSize: 12.5, marginTop: 1, marginBottom: 4 },
  eliminar: { alignSelf: 'flex-start', paddingVertical: 12 },
  eliminarTxt: { color: c.danger, fontFamily: font.semibold, fontSize: 13 },
  boton: { backgroundColor: c.brand, borderRadius: radius.md, paddingVertical: 14, alignItems: 'center' },
  botonTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 15 },
}));
