/**
 * «Lo que el cliente elige», en el formulario de un producto o un servicio: el
 * comerciante pone las características que cambian de un pedido a otro (relleno,
 * color, tamaño, un mensaje…) con sus opciones y lo que suma cada una. Así el
 * cliente lo pide como lo quiere y no hay que preguntárselo después.
 *
 * Se arranca con un toque: una sugerencia o lo mismo de otro producto.
 */
import React, { useRef, useState } from 'react';
import { Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Caracteristica, OpcionCaracteristica } from '../api';
import { font, makeStyles, radius, useTheme } from '../theme';
import { FadeInView, PressableScale } from './anim';
import Icon from './Icon';

/** Topes del servidor (App\Support\Personalizacion). */
const MAX_CARACTERISTICAS = 10;
const MAX_OPCIONES = 30;
const PRECIO_MAX = 5000000;

const TIPOS: { value: Caracteristica['tipo']; label: string; ayuda: string }[] = [
  { value: 'una', label: 'Elige una', ayuda: 'El cliente escoge una sola opción.' },
  { value: 'varias', label: 'Elige varias', ayuda: 'El cliente puede escoger más de una.' },
  { value: 'texto', label: 'Escribe', ayuda: 'El cliente lo escribe con sus palabras.' },
];

/** Una opción mientras se edita: el precio va como se escribe. */
type OpcionEditada = { id: number; nombre: string; precio: string; disponible: boolean };
/** Una característica mientras se edita. */
export type CaracteristicaEditada = {
  id: number; nombre: string; tipo: Caracteristica['tipo']; obligatoria: boolean; maximo: number | null; opciones: OpcionEditada[];
};

type Sugerencia = Pick<Caracteristica, 'nombre' | 'tipo'> & { obligatoria?: boolean; opciones?: string[] };

const SUGERENCIAS: Record<'producto' | 'servicio', Sugerencia[]> = {
  producto: [
    { nombre: 'Sabor', tipo: 'una', obligatoria: true, opciones: ['Vainilla', 'Chocolate'] },
    { nombre: 'Relleno', tipo: 'una', obligatoria: true, opciones: ['Arequipe', 'Mora'] },
    { nombre: 'Color', tipo: 'una', obligatoria: true, opciones: ['Blanco', 'Rosado', 'Azul'] },
    { nombre: 'Tamaño', tipo: 'una', obligatoria: true, opciones: ['Pequeño', 'Mediano', 'Grande'] },
    { nombre: 'Decoración', tipo: 'varias', opciones: [] },
    { nombre: 'Mensaje', tipo: 'texto' },
  ],
  servicio: [
    { nombre: 'Tamaño', tipo: 'una', obligatoria: true, opciones: ['Pequeño', 'Mediano', 'Grande'] },
    { nombre: 'Estilo', tipo: 'una', obligatoria: true, opciones: [] },
    { nombre: 'Color', tipo: 'una', obligatoria: true, opciones: [] },
    { nombre: 'Material', tipo: 'una', obligatoria: true, opciones: [] },
    { nombre: 'Aparte', tipo: 'varias', opciones: [] },
    { nombre: 'Cuéntanos qué necesitas', tipo: 'texto' },
  ],
};

// Las filas necesitan una clave que no cambie al escribir su nombre.
let siguienteId = 1;
const opcionNueva = (nombre = ''): OpcionEditada => ({ id: siguienteId++, nombre, precio: '', disponible: true });

/** Cómo empieza el formulario: lo que ya tiene el producto o servicio. */
export const editarCaracteristicas = (lista?: Caracteristica[] | null): CaracteristicaEditada[] =>
  (lista ?? []).map(c => ({
    ...c, id: siguienteId++, maximo: c.maximo ?? null,
    opciones: c.opciones.map(o => ({ id: siguienteId++, nombre: o.nombre, precio: o.precio ? String(o.precio) : '', disponible: o.disponible })),
  }));

/**
 * Lo que se va a guardar, sin filas vacías. `error` si algo quedó a medias (el
 * servidor revisa lo mismo, pero aquí se dice antes de subir la foto).
 */
export function caracteristicasFinales(lista: CaracteristicaEditada[]): { lista: Caracteristica[]; error: string | null } {
  const finales: Caracteristica[] = [];
  const error = (texto: string) => ({ lista: finales, error: texto });
  for (const c of lista) {
    const nombre = c.nombre.trim();
    const opciones = c.tipo === 'texto' ? [] : c.opciones.filter(o => o.nombre.trim());
    if (!nombre && !opciones.length) continue;
    if (!nombre) return error('Ponle nombre a cada característica, por ejemplo «Color» o «Relleno».');
    if (finales.some(f => f.nombre.toLowerCase() === nombre.toLowerCase())) return error(`La característica «${nombre}» está repetida.`);
    if (c.tipo !== 'texto' && !opciones.length) return error(`Agrega las opciones de «${nombre}» para que el cliente pueda elegir.`);
    const listas: OpcionCaracteristica[] = [];
    for (const o of opciones) {
      if (o.precio && (!/^\d+$/.test(o.precio) || Number(o.precio) > PRECIO_MAX)) {
        return error(`Revisa lo que suma «${o.nombre.trim()}»: en pesos, sin puntos ni comas.`);
      }
      const limpio = o.nombre.trim();
      if (!listas.some(l => l.nombre.toLowerCase() === limpio.toLowerCase())) {
        listas.push({ nombre: limpio, precio: Number(o.precio || 0), disponible: o.disponible });
      }
    }
    finales.push({
      nombre, tipo: c.tipo, obligatoria: c.obligatoria,
      maximo: c.tipo === 'varias' && c.maximo ? Math.min(c.maximo, listas.length) : null,
      opciones: listas,
    });
  }
  return { lista: finales, error: null };
}

type Props = {
  valor: CaracteristicaEditada[];
  onChange: (valor: CaracteristicaEditada[]) => void;
  /** Cambia las sugerencias y cómo se nombra. */
  para: 'producto' | 'servicio';
  /** Otros que ya tienen características, para copiarlas de un toque. */
  otros?: { id: number; nombre: string; personalizacion?: Caracteristica[] | null }[];
  /** Sugerencias que sobran: la ropa ya trae su talla y su color. */
  omitir?: string[];
  disabled?: boolean;
};

export default function EditorCaracteristicas({ valor, onChange, para, otros = [], omitir = [], disabled }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const [copiando, setCopiando] = useState(false);
  // El campo que se acaba de crear, para escribir de una vez.
  const enfocar = useRef<number | null>(null);
  const lleno = valor.length >= MAX_CARACTERISTICAS;
  const copiables = otros.filter(o => o.personalizacion?.length);
  const sugerencias = SUGERENCIAS[para].filter(s => !omitir.includes(s.nombre) && !valor.some(v => v.nombre.trim().toLowerCase() === s.nombre.toLowerCase()));

  const cambiar = (id: number, parte: Partial<CaracteristicaEditada>) => onChange(valor.map(v => (v.id === id ? { ...v, ...parte } : v)));
  const cambiarOpcion = (g: CaracteristicaEditada, id: number, parte: Partial<OpcionEditada>) =>
    cambiar(g.id, { opciones: g.opciones.map(o => (o.id === id ? { ...o, ...parte } : o)) });

  function agregar(s?: Sugerencia) {
    if (lleno) return;
    const nueva: CaracteristicaEditada = {
      id: siguienteId++, nombre: s?.nombre ?? '', tipo: s?.tipo ?? 'una', obligatoria: s?.obligatoria ?? !s, maximo: null,
      opciones: s?.opciones?.length ? s.opciones.map(opcionNueva) : [opcionNueva(), opcionNueva()],
    };
    enfocar.current = s ? null : nueva.id;
    onChange([...valor, nueva]);
  }

  function agregarOpcion(g: CaracteristicaEditada) {
    if (g.opciones.length >= MAX_OPCIONES) return;
    const nueva = opcionNueva();
    enfocar.current = nueva.id;
    cambiar(g.id, { opciones: [...g.opciones, nueva] });
  }

  const alMontar = (id: number) => enfocar.current === id;

  return (
    <View style={styles.caja}>
      <Text style={styles.label}>Lo que el cliente elige</Text>
      <Text style={styles.ayuda}>
        {para === 'producto'
          ? 'Pon lo que cambia de un pedido a otro (relleno, color, tamaño, un mensaje…) y el cliente lo escoge al pedir.'
          : 'Pon lo que cambia de un cliente a otro (tamaño, estilo, color…) y él lo escoge al solicitar la cita.'}
      </Text>

      {valor.map(g => (
        <FadeInView key={g.id} style={styles.tarjeta}>
          <View style={styles.fila}>
            <TextInput
              style={[styles.input, styles.flex1, styles.nombre]}
              value={g.nombre}
              onChangeText={nombre => cambiar(g.id, { nombre })}
              autoFocus={alMontar(g.id)}
              placeholder="Ej: Relleno"
              placeholderTextColor={c.mutedSoft}
              maxLength={60}
              editable={!disabled}
              accessibilityLabel="Nombre de la característica"
            />
            <PressableScale
              style={styles.quitar}
              disabled={disabled}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={`Quitar la característica ${g.nombre}`}
              onPress={() => onChange(valor.filter(v => v.id !== g.id))}>
              <Icon name="basura" size={17} color={c.danger} />
            </PressableScale>
          </View>

          <View style={styles.tipos}>
            {TIPOS.map(t => {
              const elegido = g.tipo === t.value;
              return (
                <TouchableOpacity
                  key={t.value}
                  style={[styles.tipo, { borderColor: elegido ? c.accent : c.borderStrong }]}
                  disabled={disabled}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: elegido }}
                  onPress={() => cambiar(g.id, { tipo: t.value, ...(t.value !== 'texto' && !g.opciones.length ? { opciones: [opcionNueva(), opcionNueva()] } : {}) })}>
                  <View style={[styles.tipoFondo, { opacity: elegido ? 1 : 0 }]} />
                  <Text style={[styles.tipoTxt, elegido && styles.tipoTxtOn]} numberOfLines={1}>{t.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={styles.ayuda}>{TIPOS.find(t => t.value === g.tipo)!.ayuda}</Text>

          {g.tipo !== 'texto' && (
            <View style={styles.opciones}>
              {g.opciones.map((o, i) => (
                <View key={o.id} style={styles.fila}>
                  <TextInput
                    style={[styles.input, styles.flex1, !o.disponible && styles.agotada]}
                    value={o.nombre}
                    onChangeText={nombre => cambiarOpcion(g, o.id, { nombre })}
                    autoFocus={alMontar(o.id)}
                    onSubmitEditing={() => i === g.opciones.length - 1 && o.nombre.trim() && agregarOpcion(g)}
                    submitBehavior="submit"
                    returnKeyType="next"
                    placeholder={`Opción ${i + 1}`}
                    placeholderTextColor={c.mutedSoft}
                    maxLength={80}
                    editable={!disabled}
                    accessibilityLabel={`Opción ${i + 1} de ${g.nombre}`}
                  />
                  <TextInput
                    style={[styles.input, styles.precio]}
                    value={o.precio}
                    onChangeText={precio => cambiarOpcion(g, o.id, { precio: precio.replace(/\D/g, '') })}
                    placeholder="+ $0"
                    placeholderTextColor={c.mutedSoft}
                    keyboardType="number-pad"
                    maxLength={7}
                    editable={!disabled}
                    accessibilityLabel={`Lo que suma ${o.nombre || `la opción ${i + 1}`}`}
                  />
                  <TouchableOpacity
                    style={styles.hay}
                    disabled={disabled}
                    hitSlop={{ top: 8, bottom: 8 }}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: o.disponible }}
                    accessibilityLabel={`${o.nombre || `Opción ${i + 1}`}: ${o.disponible ? 'hay' : 'se acabó'}`}
                    onPress={() => cambiarOpcion(g, o.id, { disponible: !o.disponible })}>
                    <Text style={[styles.hayTxt, { color: o.disponible ? c.success : c.danger }]}>{o.disponible ? 'Hay' : 'Se acabó'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={disabled}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`Quitar ${o.nombre || `la opción ${i + 1}`}`}
                    onPress={() => cambiar(g.id, { opciones: g.opciones.filter(x => x.id !== o.id) })}>
                    <Icon name="cerrar" size={15} color={c.muted} strokeWidth={2.2} />
                  </TouchableOpacity>
                </View>
              ))}
              {g.opciones.length < MAX_OPCIONES && (
                <TouchableOpacity style={styles.enlace} disabled={disabled} accessibilityRole="button" onPress={() => agregarOpcion(g)}>
                  <Text style={styles.enlaceTxt}>+ Otra opción</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          <View style={styles.regla}>
            <Text style={[styles.reglaTxt, styles.flex1]}>{g.tipo === 'texto' ? 'Es obligatorio escribirlo' : 'Es obligatorio elegir'}</Text>
            <Switch
              accessibilityLabel={`${g.nombre || 'Característica'} obligatoria`}
              value={g.obligatoria}
              onValueChange={obligatoria => cambiar(g.id, { obligatoria })}
              disabled={disabled}
              trackColor={{ true: c.accent, false: c.switchOff }}
              thumbColor={c.switchThumb}
            />
          </View>
          {g.tipo === 'varias' && (
            <View style={styles.regla}>
              <Text style={[styles.reglaTxt, styles.flex1]}>¿Cuántas puede elegir?</Text>
              <PressableScale
                style={[styles.btn, { opacity: g.maximo === null ? 0.4 : 1 }]}
                disabled={disabled || g.maximo === null}
                hitSlop={6}
                accessibilityLabel="Una opción menos"
                onPress={() => cambiar(g.id, { maximo: g.maximo! > 1 ? g.maximo! - 1 : null })}>
                <Icon name="menos" size={14} color={c.textStrong} strokeWidth={2.2} />
              </PressableScale>
              <Text style={styles.numero}>{g.maximo === null ? 'Las que quiera' : `Hasta ${g.maximo}`}</Text>
              <PressableScale
                style={[styles.btn, { opacity: (g.maximo ?? 0) >= MAX_OPCIONES ? 0.4 : 1 }]}
                disabled={disabled || (g.maximo ?? 0) >= MAX_OPCIONES}
                hitSlop={6}
                accessibilityLabel="Una opción más"
                onPress={() => cambiar(g.id, { maximo: (g.maximo ?? 0) + 1 })}>
                <Icon name="mas" size={14} color={c.textStrong} strokeWidth={2.2} />
              </PressableScale>
            </View>
          )}
        </FadeInView>
      ))}

      {!lleno && (
        <>
          <View style={styles.chips}>
            {sugerencias.map(s => (
              <TouchableOpacity key={s.nombre} style={styles.chip} disabled={disabled} accessibilityRole="button" onPress={() => agregar(s)}>
                <Text style={styles.chipTxt}>+ {s.nombre}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={[styles.chip, styles.chipOtra]} disabled={disabled} accessibilityRole="button" onPress={() => agregar()}>
              <Text style={[styles.chipTxt, styles.enlaceTxt]}>+ Otra característica</Text>
            </TouchableOpacity>
          </View>
          {valor.length === 0 && copiables.length > 0 && (
            <>
              <TouchableOpacity
                style={styles.enlace}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityState={{ expanded: copiando }}
                onPress={() => setCopiando(v => !v)}>
                <Text style={styles.enlaceTxt}>Copiar de otro {para}</Text>
              </TouchableOpacity>
              {copiando && copiables.map(o => (
                <TouchableOpacity
                  key={o.id}
                  style={styles.copia}
                  disabled={disabled}
                  accessibilityRole="button"
                  onPress={() => {
                    setCopiando(false);
                    onChange(editarCaracteristicas(o.personalizacion));
                  }}>
                  <Text style={styles.copiaNombre} numberOfLines={1}>{o.nombre}</Text>
                  <Text style={styles.ayuda} numberOfLines={1}>{o.personalizacion!.map(x => x.nombre).join(', ')}</Text>
                </TouchableOpacity>
              ))}
            </>
          )}
        </>
      )}
    </View>
  );
}

const useStyles = makeStyles(c => ({
  caja: { borderWidth: 1, borderColor: c.border, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 14 },
  flex1: { flex: 1 },
  label: { fontSize: 14, fontFamily: font.semibold, color: c.text },
  ayuda: { fontSize: 12, lineHeight: 17, color: c.muted, fontFamily: font.regular, marginTop: 2 },
  tarjeta: { borderWidth: 1, borderColor: c.border, borderRadius: radius.md, backgroundColor: c.bg, padding: 12, marginTop: 12 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.sm, minHeight: 42, paddingHorizontal: 10, paddingVertical: 8,
    fontSize: 14.5, color: c.textStrong, backgroundColor: c.surface, fontFamily: font.regular,
  },
  nombre: { fontFamily: font.semibold, fontSize: 15 },
  precio: { width: 78, textAlign: 'right' },
  agotada: { color: c.mutedSoft },
  quitar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface2 },
  tipos: { flexDirection: 'row', gap: 6, marginTop: 10 },
  tipo: { flex: 1, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: c.surface },
  tipoFondo: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: c.accentSoft },
  tipoTxt: { fontSize: 13, color: c.text, fontFamily: font.medium },
  tipoTxtOn: { color: c.goldText, fontFamily: font.semibold },
  opciones: { gap: 8, marginTop: 10 },
  hay: { width: 58, alignItems: 'center' },
  hayTxt: { fontSize: 12.5, fontFamily: font.semibold },
  regla: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 42, marginTop: 6 },
  reglaTxt: { fontSize: 13.5, color: c.text, fontFamily: font.medium },
  btn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface2 },
  numero: { minWidth: 92, textAlign: 'center', color: c.textStrong, fontFamily: font.semibold, fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  chip: { borderWidth: 1, borderColor: c.borderStrong, borderRadius: 18, paddingHorizontal: 13, paddingVertical: 8, backgroundColor: c.surface },
  chipOtra: { borderColor: c.accent },
  chipTxt: { fontSize: 13, color: c.text, fontFamily: font.medium },
  enlace: { alignSelf: 'flex-start', paddingVertical: 8 },
  enlaceTxt: { fontSize: 13.5, color: c.goldText, fontFamily: font.semibold },
  copia: { borderTopWidth: 1, borderTopColor: c.border, paddingVertical: 10 },
  copiaNombre: { fontSize: 14, color: c.textStrong, fontFamily: font.semibold },
}));
