/**
 * Un recuadro grande para poner una foto en un formulario: se toca y se elige
 * del celular. Lo usan el registro de conductor y el de domiciliario.
 */
import { errorCodes, isErrorWithCode, pick, types } from '@react-native-documents/picker';
import React from 'react';
import { Text, View } from 'react-native';
import { font, makeStyles, radius, useTheme } from '../theme';
import { PressableScale } from './anim';
import Icon, { IconName } from './Icon';
import ImagenConCarga from './ImagenConCarga';

type Props = { titulo: string; ayuda: string; uri?: string; icono: IconName; onElegir: (uri: string) => void };

export default function CampoFoto({ titulo, ayuda, uri, icono, onElegir }: Props) {
  const { c } = useTheme();
  const styles = useStyles();

  async function elegir() {
    try {
      const [archivo] = await pick({ type: [types.images] });
      if (archivo?.uri) onElegir(archivo.uri);
    } catch (e) {
      if (isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED) return;
    }
  }

  return (
    <PressableScale style={styles.foto} scaleTo={0.98} onPress={elegir} accessibilityRole="button" accessibilityLabel={`${titulo}: ${uri ? 'cambiar foto' : 'poner foto'}`}>
      {uri ? (
        <ImagenConCarga source={{ uri }} style={styles.imagen} resizeMethod="resize" />
      ) : (
        <View style={[styles.imagen, styles.vacia]}>
          <Icon name={icono} size={36} color={c.goldText} />
        </View>
      )}
      <View style={styles.lleno}>
        <Text style={styles.titulo}>{titulo}</Text>
        <Text style={styles.ayuda}>{ayuda}</Text>
        <View style={styles.boton}>
          <Icon name="camara" size={16} color={c.goldText} />
          <Text style={styles.enlace}>{uri ? 'Cambiar foto' : 'Poner foto'}</Text>
        </View>
      </View>
    </PressableScale>
  );
}

const useStyles = makeStyles(c => ({
  foto: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 12, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: c.borderStrong, backgroundColor: c.surface },
  imagen: { width: 104, height: 104, borderRadius: radius.md, backgroundColor: c.surface2 },
  vacia: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.accentSoft },
  lleno: { flex: 1 },
  titulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 16 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 14, lineHeight: 19, marginTop: 2 },
  boton: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  enlace: { color: c.goldText, fontFamily: font.semibold, fontSize: 14 },
}));
