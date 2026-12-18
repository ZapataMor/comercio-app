/**
 * Personalización de un plato, en dos partes:
 *  - Ingredientes: los que trae, en pastillas como las de la vista previa de la
 *    búsqueda. Tocar una lo quita (queda tachada, con una X roja) y tocarla de
 *    nuevo lo vuelve a poner. Los obligatorios (la carne de la hamburguesa)
 *    llevan un candado y no se tocan.
 *  - Extras: lo que se pide aparte, en una tarjeta con − cantidad + y lo que
 *    suma cada porción.
 * Se usa en la ficha del producto (antes de agregarlo al carrito) y en la hoja
 * para ajustar una línea que ya está en el carrito.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { ExtraProducto } from '../api';
import { ExtraElegido, MAX_PORCIONES_EXTRA, precioExtra } from '../opcionesProducto';
import { font, makeStyles, radius, useTheme } from '../theme';
import { PressableScale } from './anim';
import { TituloSeccion } from './FichaDatos';
import Icon from './Icon';

type Props = {
  ingredientes: string[];
  fijos?: string[];
  extrasDisponibles?: ExtraProducto[];
  sin: string[];
  extras: ExtraElegido[];
  onChange: (sin: string[], extras: ExtraElegido[]) => void;
};

export default function PersonalizarComida({ ingredientes, fijos = [], extrasDisponibles = [], sin, extras, onChange }: Props) {
  const { c } = useTheme();
  const styles = useStyles();

  const porciones = (nombre: string) => extras.find(e => e.nombre === nombre)?.cantidad ?? 0;

  function quitar(ingrediente: string, quitado: boolean) {
    const resto = sin.filter(i => i !== ingrediente);
    onChange(quitado ? [...resto, ingrediente] : resto, extras);
  }

  function cambiarExtra(nombre: string, delta: number) {
    // En el orden del negocio, y solo los que llevan al menos una porción.
    const nuevos = extrasDisponibles
      .map(e => ({
        nombre: e.nombre,
        precio: e.precio,
        cantidad: e.nombre === nombre
          ? Math.max(0, Math.min(MAX_PORCIONES_EXTRA, porciones(nombre) + delta))
          : porciones(e.nombre),
      }))
      .filter(e => e.cantidad > 0);
    onChange(sin, nuevos);
  }

  return (
    <>
      {ingredientes.length > 0 && (
        <View style={styles.grupo}>
          <TituloSeccion texto="Ingredientes" />
          <Text style={styles.ayuda}>
            {fijos.length > 0
              ? 'Toca uno para pedirlo sin él. Los del candado siempre van.'
              : 'Toca uno para pedirlo sin él.'}
          </Text>
          <View style={styles.chips}>
            {ingredientes.map(ingrediente => {
              const fijo = fijos.includes(ingrediente);
              const quitado = !fijo && sin.includes(ingrediente);
              if (fijo) {
                return (
                  <View key={ingrediente} style={styles.chip} accessibilityLabel={`${ingrediente}: siempre va, no se puede quitar`}>
                    <View style={[styles.marca, styles.marcaFija]}>
                      <Icon name="candado" size={10} color={c.muted} strokeWidth={2.4} />
                    </View>
                    <Text style={styles.chipTxt}>{ingrediente}</Text>
                  </View>
                );
              }
              // El borde y los fondos siempre están puestos: solo cambian su color
              // u opacidad (Android deja sin esquinas un fondo que se agrega después).
              return (
                <Pressable
                  key={ingrediente}
                  style={[styles.chip, { borderColor: quitado ? c.danger : c.border }]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: !quitado }}
                  accessibilityLabel={ingrediente}
                  accessibilityHint={quitado ? 'Lo vuelve a poner' : 'Lo quita del pedido'}
                  onPress={() => quitar(ingrediente, !quitado)}>
                  <View pointerEvents="none" style={[styles.chipFondo, { opacity: quitado ? 1 : 0 }]} />
                  <View style={[styles.marca, { backgroundColor: quitado ? c.danger : c.success }]}>
                    <Icon name={quitado ? 'cerrar' : 'check'} size={10} color={c.onBrand} strokeWidth={3} />
                  </View>
                  <Text style={[styles.chipTxt, quitado && styles.chipTxtQuitado]}>{ingrediente}</Text>
                </Pressable>
              );
            })}
          </View>
          {sin.length > 0 && (
            <Text style={styles.resumen}>
              Sin {sin.filter(i => ingredientes.includes(i)).join(', ').toLowerCase()}
            </Text>
          )}
        </View>
      )}

      {extrasDisponibles.length > 0 && (
        <View style={styles.grupo}>
          <TituloSeccion texto="Puedes agregarle" style={styles.tituloExtras} />
          <View style={styles.tarjeta}>
            {extrasDisponibles.map((extra, i) => {
              const n = porciones(extra.nombre);
              return (
                <View key={extra.nombre} style={[styles.fila, i > 0 && styles.filaSeparada]}>
                  <View style={styles.extraTexto}>
                    <Text style={[styles.nombre, n > 0 && styles.nombreElegido]} numberOfLines={2}>{extra.nombre}</Text>
                    <Text style={styles.extraPrecio}>{precioExtra(extra.precio)}</Text>
                  </View>
                  <View style={styles.contador}>
                    <PressableScale
                      style={[styles.contadorBtn, n === 0 && styles.contadorBtnOff]}
                      disabled={n === 0}
                      hitSlop={6}
                      accessibilityLabel={`Quitar una porción de ${extra.nombre}`}
                      onPress={() => cambiarExtra(extra.nombre, -1)}>
                      <Icon name="menos" size={14} color={c.textStrong} strokeWidth={2.2} />
                    </PressableScale>
                    <Text style={[styles.contadorTxt, n > 0 && styles.contadorTxtOn]} accessibilityLabel={`${n} de ${extra.nombre}`}>
                      {n}
                    </Text>
                    <PressableScale
                      style={[styles.contadorBtn, styles.contadorMas, n >= MAX_PORCIONES_EXTRA && styles.contadorBtnOff]}
                      disabled={n >= MAX_PORCIONES_EXTRA}
                      hitSlop={6}
                      accessibilityLabel={`Agregar una porción de ${extra.nombre}`}
                      onPress={() => cambiarExtra(extra.nombre, 1)}>
                      <Icon name="mas" size={14} color={c.onAccent} strokeWidth={2.4} />
                    </PressableScale>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      )}
    </>
  );
}

const useStyles = makeStyles(c => ({
  grupo: { marginTop: 22 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 18, marginTop: 4, marginBottom: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 12,
    overflow: 'hidden',
    backgroundColor: c.bg,
    borderWidth: 1,
    borderColor: c.border,
  },
  chipFondo: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: c.dangerSoft },
  marca: { width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  marcaFija: { backgroundColor: c.surface2 },
  chipTxt: { color: c.text, fontFamily: font.medium, fontSize: 13.5 },
  chipTxtQuitado: { color: c.muted, textDecorationLine: 'line-through' },
  resumen: { color: c.danger, fontFamily: font.semibold, fontSize: 12.5, marginTop: 10 },
  tituloExtras: { marginBottom: 10 },
  tarjeta: {
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    backgroundColor: c.bg,
    borderWidth: 1,
    borderColor: c.border,
  },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8 },
  filaSeparada: { borderTopWidth: 1, borderTopColor: c.border },
  nombre: { color: c.text, fontFamily: font.medium, fontSize: 15 },
  nombreElegido: { color: c.textStrong, fontFamily: font.semibold },
  extraTexto: { flex: 1, gap: 1 },
  extraPrecio: { color: c.goldText, fontFamily: font.semibold, fontSize: 12.5 },
  contador: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  contadorBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.surface2,
  },
  contadorMas: { backgroundColor: c.accent },
  contadorBtnOff: { opacity: 0.4 },
  contadorTxt: { minWidth: 22, textAlign: 'center', color: c.muted, fontFamily: font.bold, fontSize: 15 },
  contadorTxtOn: { color: c.textStrong },
}));
