/**
 * Editor del horario semanal del negocio: con el horario activo, el negocio
 * se abre y se cierra solo a esas horas (el switch Abierto/Cerrado sigue
 * sirviendo para abrir o cerrar a mano un rato).
 *
 * Las horas se escriben en formato 24 h ("07:00", "20:30"). Si la hora de
 * cierre es menor que la de apertura, cierra al día siguiente (18:00 → 02:00).
 *
 * Al final va "Festivo": el horario de los días festivos de Colombia, que
 * esos días reemplaza al del día de la semana (el servidor sabe cuáles son).
 *
 * Arriba se elige cómo atiende: a mano (null), con horario (los días) o
 * abierto 24/7 ({ siempre: true }), que no se cierra solo.
 */
import React, { useRef, useState } from 'react';
import { Pressable, Switch, Text, TextInput, TextInputProps, TouchableOpacity, View } from 'react-native';
import { ClaveHorario, FranjaHorario, HorarioSemana } from '../api';
import { font, makeStyles, radius, useTheme } from '../theme';

export const DIAS: { clave: ClaveHorario; nombre: string }[] = [
  { clave: 'lun', nombre: 'Lunes' },
  { clave: 'mar', nombre: 'Martes' },
  { clave: 'mie', nombre: 'Miércoles' },
  { clave: 'jue', nombre: 'Jueves' },
  { clave: 'vie', nombre: 'Viernes' },
  { clave: 'sab', nombre: 'Sábado' },
  { clave: 'dom', nombre: 'Domingo' },
  { clave: 'fes', nombre: 'Festivo' },
];

const FRANJA_TIPICA = { abre: '07:00', cierra: '20:00' };

/** Horario de arranque: lunes a sábado de 7:00 a 20:00; domingos y festivos no abre. */
export function horarioInicial(): HorarioSemana {
  return {
    lun: { ...FRANJA_TIPICA }, mar: { ...FRANJA_TIPICA }, mie: { ...FRANJA_TIPICA }, jue: { ...FRANJA_TIPICA },
    vie: { ...FRANJA_TIPICA }, sab: { ...FRANJA_TIPICA }, dom: null, fes: null,
  };
}

/** Abierto las 24 horas, los 7 días y festivos (como lo guarda el servidor). */
export function horario247(): HorarioSemana {
  return { siempre: true, lun: null, mar: null, mie: null, jue: null, vie: null, sab: null, dom: null, fes: null };
}

type Modo = 'mano' | 'horario' | 'siempre';

const MODOS: { modo: Modo; texto: string; etiqueta: string; ayuda: string }[] = [
  { modo: 'mano', texto: 'A mano', etiqueta: 'Abrir y cerrar a mano', ayuda: 'Solo abres y cierras a mano.' },
  {
    modo: 'horario', texto: 'Con horario', etiqueta: 'Con horario automático',
    ayuda: 'Horario automático: el negocio se abre y se cierra solo a estas horas.',
  },
  {
    modo: 'siempre', texto: '24/7', etiqueta: 'Abierto las 24 horas, todos los días',
    ayuda: 'Abierto las 24 horas, todos los días y festivos. Si lo cierras a mano un rato, sigue cerrado hasta que lo vuelvas a abrir.',
  },
];

function modoDe(h: HorarioSemana | null): Modo {
  return !h ? 'mano' : h.siempre ? 'siempre' : 'horario';
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** "07:00" → "7:00 a. m."; "20:30" → "8:30 p. m." (como lo escribe el servidor). */
export function hora12(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

/** Mensaje de error si alguna hora está mal escrita, o null si todo bien. */
export function errorHorario(h: HorarioSemana | null): string | null {
  if (!h || h.siempre) return null;
  for (const { clave, nombre } of DIAS) {
    const f = h[clave] ?? null;
    if (!f) continue;
    if (!HORA.test(f.abre) || !HORA.test(f.cierra)) {
      return `${nombre}: escribe las horas como 07:00 o 20:30.`;
    }
    if (f.abre === f.cierra) {
      return `${nombre}: la hora de abrir y la de cerrar no pueden ser iguales.`;
    }
    if (f.almuerzo) {
      if (!HORA.test(f.almuerzo.inicio) || !HORA.test(f.almuerzo.fin)) return `${nombre}: escribe las horas de almuerzo como 12:00 o 13:00.`;
      const min = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
      const offset = (s: string) => (min(s) - min(f.abre) + 1440) % 1440;
      if (offset(f.almuerzo.inicio) <= 0 || offset(f.almuerzo.fin) <= offset(f.almuerzo.inicio) || offset(f.almuerzo.fin) >= offset(f.cierra)) {
        return `${nombre}: el almuerzo debe comenzar y terminar dentro del horario de atención, en ese orden.`;
      }
    }
  }
  return null;
}

/**
 * Mientras se escribe solo pone los dos puntos ("2030" → "20:30"); no rellena
 * con ceros, para que borrar con la tecla de retroceso no rehaga la hora.
 */
export function formatearHora(texto: string): string {
  const d = texto.replace(/\D/g, '').slice(0, 4);
  return d.length <= 2 ? d : `${d.slice(0, 2)}:${d.slice(2)}`;
}

/** Al salir del campo completa la hora: "8" → "08:00", "730" → "07:30". */
export function completarHora(texto: string): string {
  const d = texto.replace(/\D/g, '');
  if (d.length === 0) return texto;
  if (d.length <= 2) return `${d.padStart(2, '0')}:00`;
  if (d.length === 3) return `0${d[0]}:${d.slice(1)}`;
  return `${d.slice(0, 2)}:${d.slice(2, 4)}`;
}

type Props = {
  valor: HorarioSemana | null;
  onCambiar: (h: HorarioSemana | null) => void;
  disabled?: boolean;
};

export default function EditorHorario({ valor, onCambiar, disabled }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const modo = modoDe(valor);
  const activo = modo === 'horario';
  // Los días que tenía al pasar a "A mano" o "24/7": si vuelve a "Con horario", se recuperan.
  const semanaGuardada = useRef<HorarioSemana | null>(null);

  function elegirModo(nuevo: Modo) {
    if (nuevo === modo) return;
    if (modo === 'horario') semanaGuardada.current = valor;
    onCambiar(nuevo === 'mano' ? null : nuevo === 'siempre' ? horario247() : semanaGuardada.current ?? horarioInicial());
  }

  function cambiarDia(dia: ClaveHorario, franja: FranjaHorario | null) {
    if (!valor) return;
    onCambiar({ ...valor, [dia]: franja });
  }

  function copiarLunes() {
    if (!valor) return;
    const lunes = valor.lun;
    const nuevo = { ...valor };
    DIAS.forEach(({ clave }) => {
      if (clave !== 'lun' && clave !== 'dom' && clave !== 'fes') nuevo[clave] = lunes ? { ...lunes } : null;
    });
    onCambiar(nuevo);
  }

  return (
    <View style={styles.contenedor}>
      <Text style={[styles.titulo, styles.tituloModos]}>Horario de atención</Text>
      <View style={styles.modos} accessibilityRole="radiogroup">
        {MODOS.map(m => {
          const elegido = m.modo === modo;
          return (
            <Pressable
              key={m.modo}
              style={styles.modo}
              onPress={() => elegirModo(m.modo)}
              disabled={disabled}
              accessibilityRole="radio"
              accessibilityLabel={m.etiqueta}
              accessibilityState={{ selected: elegido, disabled }}>
              {/* Fondo siempre montado: en Android un fondo que aparece en una vista ya dibujada sale sin esquinas. */}
              <View style={[styles.modoFondo, !elegido && styles.oculto]} />
              <Text style={[styles.modoTxt, elegido && styles.modoTxtOn]}>{m.texto}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={[styles.sub, styles.ayudaModo]}>{MODOS.find(m => m.modo === modo)!.ayuda}</Text>

      {activo &&
        DIAS.map(({ clave, nombre }) => {
          const franja = valor![clave] ?? null;
          return (
            // El festivo va aparte, bajo una línea: no es un día de la semana.
            <View key={clave}>
            <View style={[styles.dia, clave === 'fes' && styles.festivo]}>
              <Switch
                value={franja !== null}
                onValueChange={v => cambiarDia(clave, v ? { ...FRANJA_TIPICA } : null)}
                disabled={disabled}
                trackColor={{ true: c.accent, false: c.switchOff }}
                thumbColor={c.switchThumb}
              />
              <Text style={[styles.diaNombre, !franja && styles.diaCerrado]}>{nombre}</Text>
              {franja ? (
                <View style={styles.horas}>
                  <CampoHora
                    value={franja.abre}
                    onChangeText={t => cambiarDia(clave, { ...franja, abre: formatearHora(t) })}
                    onBlur={() => cambiarDia(clave, { ...franja, abre: completarHora(franja.abre) })}
                    placeholder="07:00"
                    editable={!disabled}
                  />
                  <Text style={styles.a}>a</Text>
                  <CampoHora
                    value={franja.cierra}
                    onChangeText={t => cambiarDia(clave, { ...franja, cierra: formatearHora(t) })}
                    onBlur={() => cambiarDia(clave, { ...franja, cierra: completarHora(franja.cierra) })}
                    placeholder="20:00"
                    editable={!disabled}
                  />
                </View>
              ) : (
                <Text style={styles.noAbre}>No abre</Text>
              )}
            </View>
            {franja && <View style={styles.almuerzo}>
              <View style={styles.fila}>
                <Text style={styles.sub}>Descanso de almuerzo (opcional)</Text>
                <Switch accessibilityLabel={`Almuerzo ${nombre}`} value={!!franja.almuerzo} disabled={disabled}
                  onValueChange={v => cambiarDia(clave, { ...franja, almuerzo: v ? { inicio: '12:00', fin: '13:00' } : null })} />
              </View>
              {franja.almuerzo && <View style={styles.horas}>
                {(['inicio', 'fin'] as const).map(campo => <CampoHora key={campo}
                  accessibilityLabel={`${campo === 'inicio' ? 'Inicio' : 'Fin'} del almuerzo ${nombre}`}
                  value={franja.almuerzo![campo]} editable={!disabled}
                  onChangeText={t => cambiarDia(clave, { ...franja, almuerzo: { ...franja.almuerzo!, [campo]: formatearHora(t) } })}
                  onBlur={() => cambiarDia(clave, { ...franja, almuerzo: { ...franja.almuerzo!, [campo]: completarHora(franja.almuerzo![campo]) } })} />)}
              </View>}
            </View>}
            </View>
          );
        })}

      {activo && (
        <Text style={styles.ayuda}>Festivo: rige los días festivos en lugar del día de la semana.</Text>
      )}

      {activo && (
        <TouchableOpacity onPress={copiarLunes} disabled={disabled}>
          <Text style={styles.copiar}>Copiar el horario del lunes de martes a sábado</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

/**
 * Casilla de una hora. En Android un TextInput con el texto centrado se queda
 * con el dedo y la pantalla no baja si el gesto empieza sobre él: mientras no
 * se está escribiendo lo recibe el recuadro, y al tocarlo se enfoca. Sin
 * `collapsable={false}`, Android recoloca la casilla al enfocarla y pierde el foco.
 */
function CampoHora({ onBlur, editable = true, ...props }: TextInputProps) {
  const { c } = useTheme();
  const styles = useStyles();
  const ref = useRef<TextInput>(null);
  const [escribiendo, setEscribiendo] = useState(false);
  return (
    <Pressable style={styles.casilla} onPress={() => ref.current?.focus()} disabled={!editable} accessible={false}>
      <View collapsable={false} pointerEvents={escribiendo ? 'auto' : 'none'}>
        <TextInput
          ref={ref}
          {...props}
          editable={editable}
          style={styles.hora}
          keyboardType="number-pad"
          maxLength={5}
          placeholderTextColor={c.mutedSoft}
          onFocus={() => setEscribiendo(true)}
          onBlur={e => {
            setEscribiendo(false);
            onBlur?.(e);
          }}
        />
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles(c => ({
  almuerzo: { paddingLeft: 12, marginBottom: 8, gap: 6 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 },
  titulo: { fontSize: 13, fontFamily: font.semibold, color: c.text },
  tituloModos: { marginTop: 8, marginBottom: 8 },
  // Selector de tres partes: el radio es la mitad del alto (con radius.pill Android a veces lo dibuja sin esquinas).
  modos: {
    flexDirection: 'row', padding: 3, borderRadius: 21, borderWidth: 1, borderColor: c.borderStrong,
  },
  modo: { flex: 1, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  modoFondo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 17, backgroundColor: c.brand },
  oculto: { opacity: 0 },
  ayudaModo: { marginTop: 6 },
  modoTxt: { fontFamily: font.medium, fontSize: 14, color: c.text },
  modoTxtOn: { fontFamily: font.semibold, color: c.onBrand },
  sub: { fontSize: 12, fontFamily: font.regular, color: c.muted, marginTop: 2 },
  dia: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  diaNombre: { width: 82, fontFamily: font.medium, fontSize: 14, color: c.textStrong },
  diaCerrado: { color: c.muted },
  horas: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  casilla: { flex: 1 },
  hora: {
    borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.sm, paddingVertical: 7,
    textAlign: 'center', fontFamily: font.semibold, fontSize: 15, color: c.textStrong,
  },
  a: { color: c.muted, fontFamily: font.regular },
  noAbre: { flex: 1, color: c.muted, fontFamily: font.regular, fontSize: 13 },
  festivo: { borderTopWidth: 1, borderTopColor: c.border, paddingTop: 10, marginTop: 12 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 12, marginTop: 6 },
  copiar: { color: c.goldText, fontFamily: font.semibold, fontSize: 13, marginTop: 12 },
  // Aire antes del switch "Negocio abierto" que va debajo en el formulario.
  contenedor: { marginBottom: 18 },
}));
