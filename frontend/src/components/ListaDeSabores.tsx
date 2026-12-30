/**
 * Los sabores de una lista, uno por fila: su nombre, si hay o se acabó (un
 * toque lo cambia) y la basura. Abajo se escribe uno nuevo; con comas entran
 * varios de una vez. La usan el formulario del producto y la hoja «Sabores».
 */
import React from 'react';
import { Pressable, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Sabor } from '../api';
import { font, makeStyles, radius, useTheme } from '../theme';
import { PressableScale } from './anim';
import Icon from './Icon';

/** Máximo de sabores por lista (igual que el servidor). */
export const MAX_SABORES = 60;

/** Suma los sabores escritos, separados por comas, sin repetir los que ya están. */
export function conSaboresNuevos(sabores: Sabor[], texto: string): Sabor[] {
  const vistos = new Set(sabores.map(s => s.nombre.toLowerCase()));
  const nuevos: Sabor[] = [];
  for (const parte of texto.split(/[,\n]/)) {
    const nombre = parte.trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!nombre || vistos.has(nombre.toLowerCase())) continue;
    vistos.add(nombre.toLowerCase());
    nuevos.push({ nombre, disponible: true });
  }
  return [...sabores, ...nuevos].slice(0, MAX_SABORES);
}

type Props = {
  sabores: Sabor[];
  /** Lo escrito que todavía no se agrega: quien guarda también lo cuenta. */
  escrito: string;
  onEscribir: (texto: string) => void;
  /** La lista con lo escrito ya sumado; quien la recibe también vacía `escrito`. */
  onAgregar: (sabores: Sabor[]) => void;
  onAlternar: (sabor: Sabor) => void;
  onQuitar: (sabor: Sabor) => void;
  disabled?: boolean;
};

export default function ListaDeSabores({ sabores, escrito, onEscribir, onAgregar, onAlternar, onQuitar, disabled }: Props) {
  const { c } = useTheme();
  const styles = useStyles();

  function agregar() {
    if (!escrito.trim()) return;
    onAgregar(conSaboresNuevos(sabores, escrito));
  }

  return (
    <View>
      {sabores.map(s => (
        <View key={s.nombre} style={styles.fila}>
          <Text style={[styles.nombre, !s.disponible && styles.nombreAgotado]} numberOfLines={2}>{s.nombre}</Text>
          <Pressable
            style={[styles.estado, s.disponible ? styles.hay : styles.agotado]}
            disabled={disabled}
            hitSlop={6}
            accessibilityRole="switch"
            accessibilityState={{ checked: s.disponible }}
            accessibilityLabel={`${s.nombre}: ${s.disponible ? 'hay' : 'se acabó'}`}
            onPress={() => onAlternar(s)}>
            <Text style={[styles.estadoTxt, { color: s.disponible ? c.success : c.danger }]}>{s.disponible ? 'Hay' : 'Se acabó'}</Text>
          </Pressable>
          <TouchableOpacity
            style={styles.quitar}
            disabled={disabled}
            hitSlop={8}
            accessibilityLabel={`Quitar ${s.nombre}`}
            onPress={() => onQuitar(s)}>
            <Icon name="basura" size={16} color={c.danger} />
          </TouchableOpacity>
        </View>
      ))}
      <View style={styles.nuevo}>
        <TextInput
          style={styles.input}
          value={escrito}
          onChangeText={onEscribir}
          onSubmitEditing={agregar}
          submitBehavior="submit"
          returnKeyType="done"
          placeholder="Escribe un sabor"
          placeholderTextColor={c.mutedSoft}
          editable={!disabled}
          maxLength={400}
          accessibilityLabel="Escribe un sabor"
        />
        <PressableScale style={styles.agregar} disabled={disabled} accessibilityLabel="Agregar el sabor" onPress={agregar}>
          <Text style={styles.agregarTxt}>Agregar</Text>
        </PressableScale>
      </View>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 46, borderBottomWidth: 1, borderBottomColor: c.border },
  nombre: { flex: 1, color: c.textStrong, fontFamily: font.medium, fontSize: 15 },
  nombreAgotado: { color: c.muted },
  // Mismo ancho en los dos estados: no salta al tocarlo.
  estado: { minWidth: 84, alignItems: 'center', borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 6 },
  hay: { backgroundColor: c.successSoft },
  agotado: { backgroundColor: c.dangerSoft },
  estadoTxt: { fontFamily: font.bold, fontSize: 12.5 },
  quitar: { padding: 4 },
  nuevo: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  input: {
    flex: 1, borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md,
    paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: c.textStrong, fontFamily: font.regular,
  },
  agregar: { borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: c.accentSoft },
  agregarTxt: { color: c.goldText, fontFamily: font.bold, fontSize: 14 },
}));
