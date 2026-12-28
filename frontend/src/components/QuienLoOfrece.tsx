/**
 * La tienda detrás de un producto o servicio que se mira desde una lista de
 * toda la ciudad: su foto, dónde queda y si está abierta. Tocarla abre la tienda.
 * La usan las vistas previas de la búsqueda y de las secciones de servicios.
 */
import React from 'react';
import { Text, View } from 'react-native';
import { imagenUrl } from '../api';
import { font, makeStyles, radius, useTheme } from '../theme';
import { PressableScale } from './anim';
import Icon from './Icon';
import ImagenConCarga from './ImagenConCarga';

export type TiendaQueOfrece = {
  nombre: string;
  imagen?: string | null;
  /** Tipo de negocio y barrio; sin ellos (aún cargan) no se muestra la línea. */
  meta?: string;
  /** Sin sesión (`limitado`) no se dice si está abierto. */
  limitado?: boolean;
  abierto: boolean;
  estado_texto?: string | null;
  abre_texto?: string | null;
};

export default function QuienLoOfrece({ tienda, onPress }: { tienda: TiendaQueOfrece; onPress: () => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <PressableScale
      style={styles.tienda}
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`Ver la tienda ${tienda.nombre}`}
      onPress={onPress}>
      <View style={styles.foto}>
        {tienda.imagen ? (
          <ImagenConCarga source={{ uri: imagenUrl(tienda.imagen) }} resizeMethod="resize" resizeMode="cover" style={styles.imagen} />
        ) : (
          <Icon name="tienda" size={22} color={c.mutedSoft} />
        )}
      </View>
      <View style={styles.texto}>
        <Text style={styles.nombre} numberOfLines={1}>
          {tienda.nombre}
        </Text>
        {!!tienda.meta && (
          <Text style={styles.meta} numberOfLines={1}>
            {tienda.meta}
          </Text>
        )}
        {!tienda.limitado && (
          <Text style={tienda.abierto ? styles.abierto : styles.cerrado} numberOfLines={1}>
            {tienda.abierto ? 'Abierto ahora' : [tienda.estado_texto ?? 'Cerrado', tienda.abre_texto].filter(Boolean).join(' · ')}
          </Text>
        )}
      </View>
      <Icon name="chevron" size={16} color={c.chevron} strokeWidth={2.2} />
    </PressableScale>
  );
}

const useStyles = makeStyles(c => ({
  tienda: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radius.lg,
    backgroundColor: c.bg,
    borderWidth: 1,
    borderColor: c.border,
  },
  foto: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface2,
  },
  imagen: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, width: '100%', height: '100%' },
  texto: { flex: 1 },
  nombre: { color: c.textStrong, fontFamily: font.semibold, fontSize: 15 },
  meta: { color: c.muted, fontFamily: font.regular, fontSize: 12.5, marginTop: 1 },
  abierto: { color: c.success, fontFamily: font.semibold, fontSize: 12.5, marginTop: 2 },
  cerrado: { color: c.goldText, fontFamily: font.semibold, fontSize: 12.5, marginTop: 2 },
}));
