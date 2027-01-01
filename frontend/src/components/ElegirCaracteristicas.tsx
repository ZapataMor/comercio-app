/**
 * Lo que el negocio deja elegir en un producto o servicio: el relleno, el color,
 * el tamaño, el mensaje de la torta… Cada característica es una pregunta: se
 * elige una opción, varias, o se escribe. Lo que suma cada opción va en su chip.
 *
 * Se usa en la ficha del producto y del servicio, al agendar la cita y en la
 * hoja para ajustar una línea del carrito.
 */
import React, { useRef } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Caracteristica, EleccionCaracteristica } from '../api';
import { ajustarElecciones, MAX_TEXTO_ELECCION, maximoDe, muestraColor, precioExtra } from '../opcionesProducto';
import { font, makeStyles, radius, useTheme } from '../theme';
import { TituloSeccion } from './FichaDatos';

type Props = {
  caracteristicas: Caracteristica[];
  elecciones: EleccionCaracteristica[];
  onChange: (elecciones: EleccionCaracteristica[]) => void;
  /** Quiso seguir sin terminar: lo obligatorio que falta se ve en rojo. */
  avisar?: boolean;
  /** En la cita presencial nada es obligatorio. */
  todoOpcional?: boolean;
  disabled?: boolean;
  /** Dónde quedó cada característica dentro de este bloque, para llevar hasta la que falta. */
  posiciones?: React.MutableRefObject<Record<string, number>>;
};

/** «Color», «Color de la cobertura», «Tono»: las opciones llevan una muestra. */
const esColor = (nombre: string) => /\b(color|tono)/i.test(nombre);

/** Qué hay que hacer en la característica, según lo que lleve. */
function ayudaDe(c: Caracteristica, llevas: number, obligatoria: boolean): string {
  const opcional = obligatoria ? '' : ' (opcional)';
  if (c.tipo === 'texto') return `Escríbelo como lo quieres${opcional}`;
  if (c.tipo === 'una') return `Elige una${opcional}`;
  const maximo = maximoDe(c);
  if (maximo === null) return `Elige las que quieras${opcional}`;
  return llevas > 0 ? `Llevas ${llevas} de ${maximo}` : `Elige hasta ${maximo}${opcional}`;
}

export default function ElegirCaracteristicas({
  caracteristicas, elecciones, onChange, avisar = false, todoOpcional = false, disabled = false, posiciones,
}: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const propias = useRef<Record<string, number>>({});
  const donde = posiciones ?? propias;
  const vigentes = ajustarElecciones(caracteristicas, elecciones);

  /** Reemplaza lo elegido en una característica y conserva lo demás (también lo escrito con espacios). */
  function poner(nombre: string, eleccion: EleccionCaracteristica | null) {
    onChange(caracteristicas.flatMap(g => {
      if (g.nombre === nombre) return eleccion ? [eleccion] : [];
      const otra = g.tipo === 'texto' ? elecciones.find(e => e.caracteristica === g.nombre) : vigentes.find(e => e.caracteristica === g.nombre);
      return otra ? [otra] : [];
    }));
  }

  return (
    <View>
      {caracteristicas.map(g => {
        const obligatoria = g.obligatoria && !todoOpcional;
        const elegidas = vigentes.find(e => e.caracteristica === g.nombre)?.opciones ?? [];
        const texto = elecciones.find(e => e.caracteristica === g.nombre)?.texto ?? '';
        const respondida = g.tipo === 'texto' ? !!texto.trim() : elegidas.length > 0;
        const falta = avisar && obligatoria && !respondida;
        const maximo = maximoDe(g);
        const lleno = g.tipo === 'varias' && maximo !== null && elegidas.length >= maximo;

        const tocar = (nombre: string, precio: number) => {
          const estaba = elegidas.some(e => e.nombre === nombre);
          // Lo obligatorio de una sola opción se cambia, no se deja vacío.
          if (estaba && g.tipo === 'una' && obligatoria) return;
          if (!estaba && lleno) return;
          const opciones = estaba
            ? elegidas.filter(e => e.nombre !== nombre)
            : g.tipo === 'una' ? [{ nombre, precio }] : [...elegidas, { nombre, precio }];
          poner(g.nombre, opciones.length ? { caracteristica: g.nombre, opciones } : null);
        };

        return (
          <View key={g.nombre} style={styles.grupo} onLayout={e => { donde.current[g.nombre] = e.nativeEvent.layout.y; }}>
            <TituloSeccion texto={g.nombre} />
            <Text style={[styles.ayuda, falta && styles.ayudaFalta]} accessibilityLiveRegion="polite">
              {falta ? (g.tipo === 'texto' ? 'Falta escribirlo' : 'Falta elegir') : ayudaDe(g, elegidas.length, obligatoria)}
            </Text>

            {g.tipo === 'texto' ? (
              <>
                <TextInput
                  style={[styles.input, { borderColor: falta ? c.danger : c.borderStrong }]}
                  value={texto}
                  onChangeText={t => poner(g.nombre, t ? { caracteristica: g.nombre, texto: t } : null)}
                  maxLength={MAX_TEXTO_ELECCION}
                  multiline
                  editable={!disabled}
                  accessibilityLabel={g.nombre}
                  placeholder="Escribe aquí"
                  placeholderTextColor={c.mutedSoft}
                />
                <Text style={[styles.cuenta, { opacity: texto.length > MAX_TEXTO_ELECCION - 40 ? 1 : 0 }]}>
                  {texto.length}/{MAX_TEXTO_ELECCION}
                </Text>
              </>
            ) : (
              <View style={styles.chips}>
                {g.opciones.map(o => {
                  const elegida = elegidas.some(e => e.nombre === o.nombre);
                  const muestra = esColor(g.nombre) ? muestraColor(o.nombre) : null;
                  const apagada = !o.disponible || (lleno && !elegida);
                  return (
                    // El borde y el fondo siempre están puestos: solo cambian de color u opacidad.
                    <Pressable
                      key={o.nombre}
                      style={[styles.chip, { borderColor: elegida ? c.accent : falta ? c.danger : c.borderStrong, opacity: apagada ? 0.45 : 1 }]}
                      disabled={disabled || !o.disponible}
                      accessibilityRole={g.tipo === 'una' ? 'radio' : 'checkbox'}
                      accessibilityState={{ checked: elegida, disabled: disabled || apagada }}
                      accessibilityLabel={`${g.nombre}: ${o.nombre}${o.disponible ? '' : ', se acabó'}`}
                      onPress={() => tocar(o.nombre, o.precio ?? 0)}>
                      <View style={[styles.chipFondo, { opacity: elegida ? 1 : 0 }]} />
                      {!!muestra && <View style={[styles.muestra, { backgroundColor: muestra }]} />}
                      <Text style={[styles.chipTxt, elegida && styles.chipTxtOn]}>{o.nombre}</Text>
                      {!o.disponible
                        ? <Text style={styles.chipNota}>Se acabó</Text>
                        : !!o.precio && <Text style={[styles.chipNota, elegida && styles.chipTxtOn]}>{precioExtra(o.precio)}</Text>}
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles(c => ({
  grupo: { marginTop: 22 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 18, marginTop: 4, marginBottom: 10 },
  ayudaFalta: { color: c.danger, fontFamily: font.semibold },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 42, maxWidth: '100%', borderRadius: 21, borderWidth: 1.5,
    paddingHorizontal: 14, paddingVertical: 8, overflow: 'hidden', backgroundColor: c.bg,
  },
  chipFondo: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: c.accentSoft },
  chipTxt: { flexShrink: 1, color: c.text, fontFamily: font.medium, fontSize: 14.5 },
  chipTxtOn: { color: c.goldText, fontFamily: font.semibold },
  chipNota: { color: c.muted, fontFamily: font.medium, fontSize: 12.5 },
  muestra: { width: 16, height: 16, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(127,127,127,0.45)' },
  input: {
    borderWidth: 1.5, borderRadius: radius.md, minHeight: 50, paddingHorizontal: 14, paddingVertical: 12,
    color: c.textStrong, backgroundColor: c.bg, fontFamily: font.regular, fontSize: 15, textAlignVertical: 'top',
  },
  cuenta: { alignSelf: 'flex-end', color: c.mutedSoft, fontFamily: font.regular, fontSize: 12, marginTop: 4 },
}));
