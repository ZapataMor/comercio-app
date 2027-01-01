/**
 * Un tiempo que se escribe como número y unidad: «3» «días». El menú de
 * unidades se abre bajo el campo.
 */
import React, { useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { nombreUnidad, UNIDADES_TIEMPO, UnidadTiempo } from '../duracion';
import { font, makeStyles, radius, useTheme } from '../theme';
import Icon from './Icon';

type Props = {
  /** Lo que dice el lector de pantalla. */
  etiqueta: string;
  cantidad: string;
  unidad: UnidadTiempo;
  /** Las unidades que se pueden elegir. */
  unidades: UnidadTiempo[];
  onCantidad: (texto: string) => void;
  onUnidad: (unidad: UnidadTiempo) => void;
  placeholder?: string;
  disabled?: boolean;
};

export default function CampoTiempo({ etiqueta, cantidad, unidad, unidades, onCantidad, onUnidad, placeholder, disabled }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const [menu, setMenu] = useState(false);

  return (
    <>
      <View style={styles.caja}>
        <TextInput
          accessibilityLabel={etiqueta}
          style={styles.input}
          value={cantidad}
          onChangeText={onCantidad}
          keyboardType="number-pad"
          maxLength={4}
          editable={!disabled}
          placeholder={placeholder}
          placeholderTextColor={c.muted}
        />
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`Unidad de ${etiqueta.toLowerCase()}: ${nombreUnidad(unidad, 2)}`}
          accessibilityState={{ expanded: menu }}
          style={styles.boton}
          disabled={disabled}
          onPress={() => setMenu(v => !v)}>
          <Text style={styles.botonTexto}>{nombreUnidad(unidad, Number(cantidad) || 2)}</Text>
          <View style={menu ? styles.flechaArriba : styles.flechaAbajo}>
            <Icon name="chevron" size={14} color={c.textStrong} strokeWidth={2.4} />
          </View>
        </TouchableOpacity>
      </View>
      {menu && (
        <View style={styles.menu} accessibilityRole="menu">
          {UNIDADES_TIEMPO.filter(u => unidades.includes(u.valor)).map(u => (
            <TouchableOpacity
              key={u.valor}
              accessibilityRole="menuitem"
              accessibilityState={{ selected: u.valor === unidad }}
              style={[styles.opcion, u.valor === unidad && styles.opcionActiva]}
              onPress={() => {
                onUnidad(u.valor);
                setMenu(false);
              }}>
              <Text style={[styles.opcionTexto, u.valor === unidad && styles.opcionTextoActiva]}>
                {u.plural.charAt(0).toUpperCase() + u.plural.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
    </>
  );
}

const useStyles = makeStyles(c => ({
  caja: {
    flexDirection: 'row',
    alignItems: 'center',
    borderColor: c.borderStrong,
    borderWidth: 1,
    borderRadius: radius.md,
    marginTop: 6,
    marginBottom: 14,
    overflow: 'hidden',
  },
  input: { flex: 1, color: c.textStrong, fontFamily: font.regular, fontSize: 16, paddingHorizontal: 14, paddingVertical: 11 },
  boton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'stretch',
    paddingHorizontal: 14,
    borderLeftWidth: 1,
    borderLeftColor: c.borderStrong,
    backgroundColor: c.surface,
  },
  botonTexto: { color: c.textStrong, fontFamily: font.semibold },
  flechaAbajo: { transform: [{ rotate: '90deg' }] },
  flechaArriba: { transform: [{ rotate: '-90deg' }] },
  menu: {
    alignSelf: 'flex-end',
    minWidth: 150,
    marginTop: -4,
    marginBottom: 10,
    paddingVertical: 4,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: c.borderStrong,
    backgroundColor: c.surface,
  },
  opcion: { paddingVertical: 10, paddingHorizontal: 16 },
  opcionActiva: { backgroundColor: c.accentSoft },
  opcionTexto: { color: c.text, fontFamily: font.regular },
  opcionTextoActiva: { color: c.textStrong, fontFamily: font.semibold },
}));
