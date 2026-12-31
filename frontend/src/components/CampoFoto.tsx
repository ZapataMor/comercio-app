/**
 * Un recuadro grande para poner una foto en un formulario: se toma con la
 * cámara (CamaraFoto) o se elige del celular. Lo usan el registro de conductor y el de domiciliario.
 */
import { errorCodes, isErrorWithCode, pick, types } from '@react-native-documents/picker';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { pedirCamara, PermisoCamara } from '../permisoCamara';
import { font, makeStyles, radius, useTheme } from '../theme';
import { PressableScale } from './anim';
import CamaraFoto from './CamaraFoto';
import Icon, { IconName } from './Icon';
import ImagenConCarga from './ImagenConCarga';

type Props = {
  titulo: string;
  ayuda: string;
  uri?: string;
  icono: IconName;
  /** La cámara abre por delante: la foto de la cara. */
  frontal?: boolean;
  onElegir: (uri: string) => void;
};

export default function CampoFoto({ titulo, ayuda, uri, icono, frontal, onElegir }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  /** Con qué permiso se abrió la cámara; null: cerrada. */
  const [camara, setCamara] = useState<PermisoCamara | null>(null);

  async function elegir() {
    try {
      const [archivo] = await pick({ type: [types.images] });
      if (archivo?.uri) onElegir(archivo.uri);
    } catch (e) {
      if (isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED) return;
    }
  }

  return (
    <View style={styles.foto}>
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
        <View style={styles.botones}>
          <PressableScale style={styles.boton} onPress={() => pedirCamara().catch(() => 'no' as const).then(setCamara)} accessibilityRole="button" accessibilityLabel={`${titulo}: tomar foto`}>
            <Icon name="camara" size={16} color={c.goldText} />
            <Text style={styles.enlace}>{uri ? 'Tomar otra' : 'Tomar foto'}</Text>
          </PressableScale>
          <PressableScale style={styles.boton} onPress={elegir} accessibilityRole="button" accessibilityLabel={`${titulo}: elegir del celular`}>
            <Icon name="imagen" size={16} color={c.goldText} />
            <Text style={styles.enlace}>Elegir</Text>
          </PressableScale>
        </View>
      </View>
      {!!camara && (
        <CamaraFoto
          titulo={titulo}
          ayuda={ayuda}
          frontal={frontal}
          permisoInicial={camara}
          onCerrar={() => setCamara(null)}
          onFoto={nueva => {
            setCamara(null);
            onElegir(nueva);
          }}
        />
      )}
    </View>
  );
}

const useStyles = makeStyles(c => ({
  foto: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 12, padding: 12, borderRadius: radius.md, borderWidth: 1, borderColor: c.borderStrong, backgroundColor: c.surface },
  imagen: { width: 104, height: 104, borderRadius: radius.md, backgroundColor: c.surface2 },
  vacia: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.accentSoft },
  lleno: { flex: 1 },
  titulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 16 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 14, lineHeight: 19, marginTop: 2 },
  botones: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  boton: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 11, borderRadius: 12, backgroundColor: c.accentSoft },
  enlace: { color: c.goldText, fontFamily: font.semibold, fontSize: 14 },
}));
