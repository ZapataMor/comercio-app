/**
 * «El cliente elige sabores», en el formulario del producto: cuántas porciones
 * trae (las 3 bolas de una banana split), cómo se llaman y de cuál lista se
 * eligen. La lista es del negocio y sirve para varios productos: aquí mismo se
 * crea o se cambia, y se guarda junto con el producto.
 */
import React from 'react';
import { Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { ListaSabores, Sabor, SaboresProducto, UnidadSabor } from '../api';
import { font, makeStyles, radius, useTheme } from '../theme';
import { PressableScale } from './anim';
import Icon from './Icon';
import ListaDeSabores, { conSaboresNuevos } from './ListaDeSabores';

/** Porciones que puede traer un producto (igual que el servidor). */
const MAX_PORCIONES = 24;

const UNIDADES: { value: UnidadSabor; label: string }[] = [
  { value: 'bola', label: 'Bolas' },
  { value: 'porcion', label: 'Porciones' },
  { value: 'sabor', label: 'Sabores' },
];

/** Un toque los agrega a una lista nueva. */
const SUGERENCIAS = ['Vainilla', 'Chocolate', 'Fresa', 'Arequipe', 'Mora', 'Maracuyá', 'Limón', 'Oreo'];

export type DatosSabores = {
  activo: boolean;
  porciones: number;
  unidad: UnidadSabor;
  /** null = lista nueva, que se crea al guardar el producto. */
  listaId: number | null;
  nombreLista: string;
  sabores: Sabor[];
  /** Sabor escrito sin tocar «Agregar»: al guardar también cuenta. */
  escrito: string;
};

const listaNueva = (listas: ListaSabores[]) => ({ listaId: null, nombreLista: listas.length ? '' : 'Sabores', sabores: [], escrito: '' });
const deLista = (l: ListaSabores) => ({ listaId: l.id, nombreLista: l.nombre, sabores: l.sabores, escrito: '' });

/** Cómo empieza el formulario: lo del producto o, si no elige sabores, apagado. */
export function datosSabores(sabores: SaboresProducto | null | undefined, listas: ListaSabores[]): DatosSabores {
  if (sabores) {
    // La del negocio es la más reciente: la del producto puede ser de antes de un «Se acabó».
    const lista = listas.find(l => l.id === sabores.lista_id);
    return {
      activo: true, porciones: sabores.porciones, unidad: sabores.unidad,
      listaId: sabores.lista_id, nombreLista: lista?.nombre ?? sabores.lista, sabores: lista?.sabores ?? sabores.opciones, escrito: '',
    };
  }
  return { activo: false, porciones: 1, unidad: 'porcion', ...(listas[0] ? deLista(listas[0]) : listaNueva(listas)) };
}

/** Los sabores que se van a guardar, con el que quedó escrito. */
export const saboresFinales = (d: DatosSabores) => conSaboresNuevos(d.sabores, d.escrito);

type Props = {
  valor: DatosSabores;
  onChange: (valor: DatosSabores) => void;
  listas: ListaSabores[];
  disabled?: boolean;
};

export default function EditorSabores({ valor, onChange, listas, disabled }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const cambiar = (parte: Partial<DatosSabores>) => onChange({ ...valor, ...parte });
  const usada = listas.find(l => l.id === valor.listaId);
  const sugerencias = SUGERENCIAS.filter(s => !valor.sabores.some(x => x.nombre.toLowerCase() === s.toLowerCase()));

  const chip = (clave: string, texto: string, elegido: boolean, onPress: () => void) => (
    <TouchableOpacity
      key={clave}
      style={[styles.chip, elegido ? styles.chipOn : styles.chipOff]}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected: elegido }}
      onPress={onPress}>
      <Text style={[styles.chipTxt, elegido && styles.chipTxtOn]} numberOfLines={1}>{texto}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.caja}>
      <View style={styles.filaSwitch}>
        <View style={styles.flex1}>
          <Text style={styles.label}>El cliente elige sabores</Text>
          <Text style={styles.ayuda}>Para helados, jugos, pizzas por mitades, alitas…</Text>
        </View>
        <Switch
          accessibilityLabel="El cliente elige sabores"
          value={valor.activo}
          onValueChange={activo => cambiar({ activo })}
          disabled={disabled}
          trackColor={{ true: c.accent, false: c.switchOff }}
          thumbColor={c.switchThumb}
        />
      </View>

      {valor.activo && (
        <View style={styles.datos}>
          <View style={styles.filaSwitch}>
            <Text style={[styles.label, styles.flex1]}>¿Cuántas trae?</Text>
            <PressableScale
              style={[styles.btn, { opacity: valor.porciones <= 1 ? 0.4 : 1 }]}
              disabled={disabled || valor.porciones <= 1}
              hitSlop={6}
              accessibilityLabel="Una porción menos"
              onPress={() => cambiar({ porciones: valor.porciones - 1 })}>
              <Icon name="menos" size={15} color={c.textStrong} strokeWidth={2.2} />
            </PressableScale>
            <Text style={styles.numero}>{valor.porciones}</Text>
            <PressableScale
              style={[styles.btn, { opacity: valor.porciones >= MAX_PORCIONES ? 0.4 : 1 }]}
              disabled={disabled || valor.porciones >= MAX_PORCIONES}
              hitSlop={6}
              accessibilityLabel="Una porción más"
              onPress={() => cambiar({ porciones: valor.porciones + 1 })}>
              <Icon name="mas" size={15} color={c.textStrong} strokeWidth={2.2} />
            </PressableScale>
          </View>
          <Text style={styles.ayuda}>Una banana split de 3 bolas lleva 3. El cliente las reparte y puede repetir sabor.</Text>
          <View style={styles.chips}>
            {UNIDADES.map(u => chip(u.value, u.label, valor.unidad === u.value, () => cambiar({ unidad: u.value })))}
          </View>

          <Text style={[styles.label, styles.separado]}>Lista de sabores</Text>
          <Text style={styles.ayuda}>
            {usada && usada.productos > 0
              ? `La ${usada.productos === 1 ? 'usa 1 producto' : `usan ${usada.productos} productos`}: lo que cambies aquí se ve en todos.`
              : 'La puedes usar en todos los productos que quieras.'}
          </Text>
          {listas.length > 0 && (
            <View style={styles.chips}>
              {listas.map(l => chip(`l${l.id}`, l.nombre, valor.listaId === l.id, () => cambiar(deLista(l))))}
              {chip('nueva', '+ Nueva lista', valor.listaId === null, () => valor.listaId !== null && cambiar(listaNueva(listas)))}
            </View>
          )}
          <TextInput
            style={styles.input}
            value={valor.nombreLista}
            onChangeText={nombreLista => cambiar({ nombreLista })}
            placeholder="Nombre de la lista. Ej: Sabores de helado"
            placeholderTextColor={c.mutedSoft}
            editable={!disabled}
            maxLength={60}
            accessibilityLabel="Nombre de la lista de sabores"
          />
          <ListaDeSabores
            sabores={valor.sabores}
            escrito={valor.escrito}
            onEscribir={escrito => cambiar({ escrito })}
            onAgregar={sabores => cambiar({ sabores, escrito: '' })}
            onAlternar={s => cambiar({ sabores: valor.sabores.map(x => (x.nombre === s.nombre ? { ...x, disponible: !x.disponible } : x)) })}
            onQuitar={s => cambiar({ sabores: valor.sabores.filter(x => x.nombre !== s.nombre) })}
            disabled={disabled}
          />
          {valor.listaId === null && sugerencias.length > 0 && (
            <View style={[styles.chips, styles.sugerencias]}>
              {sugerencias.map(s => (
                <TouchableOpacity
                  key={s}
                  style={[styles.chip, styles.chipOff]}
                  disabled={disabled}
                  onPress={() => cambiar({ sabores: conSaboresNuevos(valor.sabores, s) })}>
                  <Text style={styles.chipTxt}>+ {s}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles(c => ({
  caja: { borderWidth: 1, borderColor: c.border, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 14 },
  filaSwitch: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex1: { flex: 1 },
  datos: { marginTop: 8, paddingTop: 12, paddingBottom: 4, borderTopWidth: 1, borderTopColor: c.border },
  label: { fontSize: 14, fontFamily: font.semibold, color: c.text },
  separado: { marginTop: 18 },
  ayuda: { fontSize: 12, lineHeight: 17, color: c.muted, fontFamily: font.regular, marginTop: 2 },
  btn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface2 },
  numero: { minWidth: 26, textAlign: 'center', color: c.textStrong, fontFamily: font.bold, fontSize: 17 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  sugerencias: { marginBottom: 6 },
  chip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 13, paddingVertical: 8, maxWidth: '100%' },
  chipOn: { borderColor: c.accent, backgroundColor: c.accentSoft },
  chipOff: { borderColor: c.borderStrong, backgroundColor: c.surface },
  chipTxt: { fontSize: 13, color: c.text, fontFamily: font.medium },
  chipTxtOn: { color: c.goldText, fontFamily: font.semibold },
  input: {
    borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md, marginTop: 10, marginBottom: 4,
    paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: c.textStrong, fontFamily: font.regular,
  },
}));
