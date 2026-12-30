/**
 * Sabores de un producto: el cliente reparte las porciones que trae (las 3
 * bolas de una banana split) entre los sabores que hay, repitiendo los que
 * quiera. Arriba se ve cuántas lleva; cada toque en un sabor suma una y el −
 * la devuelve. Si trae una sola, tocar otro sabor cambia el elegido.
 * Se usa en la ficha del producto y en la hoja para ajustar una línea del carrito.
 */
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { SaboresProducto } from '../api';
import { cuantosSabores, porcionesTexto, SaborElegido, saboresQueHay } from '../opcionesProducto';
import { font, makeStyles, radius, useTheme } from '../theme';
import { PressableScale } from './anim';
import { TituloSeccion } from './FichaDatos';
import Icon from './Icon';

/** Con más porciones que estas, las casillas ocupan mucho y basta el contador. */
const MAX_CASILLAS = 6;

type Props = {
  sabores: SaboresProducto;
  /** Porciones por elegir, contando las de los extras con sabor. */
  total: number;
  elegidos: SaborElegido[];
  onChange: (elegidos: SaborElegido[]) => void;
  /** Quiso agregarlo sin terminar: lo que falta se ve en rojo. */
  avisar?: boolean;
};

export default function PersonalizarSabores({ sabores, total, elegidos, onChange, avisar = false }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const faltan = total - cuantosSabores(elegidos);
  const lleno = faltan <= 0;
  const cuantos = (nombre: string) => elegidos.find(e => e.nombre === nombre)?.cantidad ?? 0;
  const una = porcionesTexto(1, sabores.unidad).slice(2);

  function sumar(nombre: string) {
    if (total === 1) {
      onChange([{ nombre, cantidad: 1 }]);
      return;
    }
    if (lleno) return;
    onChange(cuantos(nombre) > 0
      ? elegidos.map(e => (e.nombre === nombre ? { ...e, cantidad: e.cantidad + 1 } : e))
      : [...elegidos, { nombre, cantidad: 1 }]);
  }

  function restar(nombre: string) {
    onChange(elegidos.map(e => (e.nombre === nombre ? { ...e, cantidad: e.cantidad - 1 } : e)).filter(e => e.cantidad > 0));
  }

  if (saboresQueHay(sabores).length === 0) {
    return (
      <View style={styles.grupo}>
        <TituloSeccion texto="Sabores" />
        <Text style={styles.ayuda}>Se acabaron los sabores por ahora.</Text>
      </View>
    );
  }

  // Una casilla por porción, en el orden en que las fue eligiendo.
  const casillas = elegidos.flatMap(e => Array<string>(e.cantidad).fill(e.nombre));

  return (
    <View style={styles.grupo}>
      <TituloSeccion texto={`Elige ${porcionesTexto(total, sabores.unidad)}`} />
      <Text style={[styles.ayuda, avisar && styles.ayudaFalta]} accessibilityLiveRegion="polite">
        {lleno
          ? total === 1 ? 'Listo. Toca otro si quieres cambiarlo.' : 'Listo, ya elegiste todo.'
          : `${faltan === 1 ? 'Te falta 1' : `Te faltan ${faltan}`}.${total > 1 ? ' Puedes repetir sabor.' : ''}`}
      </Text>

      {total > 1 && total <= MAX_CASILLAS && (
        <View style={styles.casillas} accessible={false} importantForAccessibility="no-hide-descendants">
          {Array.from({ length: total }, (_, i) => (
            // El borde y el fondo siempre están puestos: solo cambian de color u opacidad.
            <View key={i} style={[styles.casilla, { borderColor: casillas[i] ? c.accent : avisar ? c.danger : c.borderStrong }]}>
              <View style={[styles.casillaFondo, { opacity: casillas[i] ? 1 : 0 }]} />
              <Text style={[styles.casillaTxt, !!casillas[i] && styles.casillaTxtOn]} numberOfLines={1}>{casillas[i] ?? i + 1}</Text>
            </View>
          ))}
        </View>
      )}

      <View style={styles.tarjeta}>
        {sabores.opciones.map(({ nombre, disponible }, i) => {
          const n = cuantos(nombre);
          if (!disponible) {
            return (
              <View key={nombre} style={[styles.fila, i > 0 && styles.filaSeparada]}>
                <Text style={[styles.nombre, styles.nombreAgotado]} numberOfLines={2}>{nombre}</Text>
                <Text style={styles.agotado}>Se acabó</Text>
              </View>
            );
          }
          const noSuma = lleno && total > 1;
          return (
            <Pressable
              key={nombre}
              style={[styles.fila, i > 0 && styles.filaSeparada]}
              accessibilityLabel={`${nombre}: ${n} de ${total}`}
              onPress={() => sumar(nombre)}>
              <Text style={[styles.nombre, n > 0 && styles.nombreElegido]} numberOfLines={2}>{nombre}</Text>
              <View style={styles.contador}>
                <PressableScale
                  style={[styles.contadorBtn, { opacity: n === 0 ? 0 : 1 }]}
                  disabled={n === 0}
                  hitSlop={6}
                  accessibilityLabel={`Quitar una ${una} de ${nombre}`}
                  onPress={() => restar(nombre)}>
                  <Icon name="menos" size={14} color={c.textStrong} strokeWidth={2.2} />
                </PressableScale>
                <Text style={[styles.contadorTxt, { opacity: n === 0 ? 0 : 1 }]}>{n}</Text>
                <PressableScale
                  style={[styles.contadorBtn, styles.contadorMas, { opacity: noSuma ? 0.3 : 1 }]}
                  disabled={noSuma}
                  hitSlop={6}
                  accessibilityLabel={`Agregar una ${una} de ${nombre}`}
                  onPress={() => sumar(nombre)}>
                  <Icon name={total === 1 && n === 1 ? 'check' : 'mas'} size={14} color={c.onAccent} strokeWidth={2.4} />
                </PressableScale>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  grupo: { marginTop: 22 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 18, marginTop: 4, marginBottom: 10 },
  ayudaFalta: { color: c.danger, fontFamily: font.semibold },
  casillas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  casilla: {
    height: 34, minWidth: 44, maxWidth: 140, borderRadius: 17, paddingHorizontal: 12, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: c.bg,
  },
  casillaFondo: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: c.accentSoft },
  casillaTxt: { color: c.mutedSoft, fontFamily: font.medium, fontSize: 13 },
  casillaTxtOn: { color: c.goldText, fontFamily: font.semibold },
  tarjeta: { borderRadius: radius.lg, paddingHorizontal: 14, backgroundColor: c.bg, borderWidth: 1, borderColor: c.border },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingVertical: 8 },
  filaSeparada: { borderTopWidth: 1, borderTopColor: c.border },
  nombre: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 15 },
  nombreElegido: { color: c.textStrong, fontFamily: font.semibold },
  nombreAgotado: { color: c.mutedSoft },
  agotado: { color: c.mutedSoft, fontFamily: font.medium, fontSize: 12.5 },
  contador: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  contadorBtn: {
    width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface2,
  },
  contadorMas: { backgroundColor: c.accent },
  contadorTxt: { minWidth: 22, textAlign: 'center', color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
}));
