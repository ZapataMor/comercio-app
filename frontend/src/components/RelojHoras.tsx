import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { font, makeStyles, radius } from '../theme';

/**
 * Reloj para elegir la hora de una cita: primero la hora en la carátula y
 * luego los minutos (de 15 en 15, o de 5 en 5 con `paso`). Solo se pueden
 * tocar las horas de `horas`.
 *
 * Fondos y manecilla siempre montados, cambiando solo su opacidad: en Android
 * un fondo agregado a una vista con borde redondeado ya montada sale cuadrado.
 */
const TAMANO = 264;
const BOTON = 44;
const RADIO = TAMANO / 2 - BOTON / 2 - 6;

type Periodo = 'am' | 'pm';
const dos = (n: number) => String(n).padStart(2, '0');
const periodoDe = (h: string): Periodo => (Number(h.slice(0, 2)) < 12 ? 'am' : 'pm');

export default function RelojHoras({
  horas,
  valor,
  onCambiar,
  disabled,
  paso = 15,
  sugerida,
  sinMarco,
}: {
  /** Horas que se pueden elegir, en formato HH:mm y múltiplos de `paso`. */
  horas: string[];
  valor: string;
  onCambiar: (hora: string) => void;
  disabled?: boolean;
  /** Minutos entre opciones: 15 (citas) o 5. */
  paso?: 5 | 15;
  /** Hora con la que abre el reloj (a. m. o p. m.) si no hay una elegida. */
  sugerida?: string;
  /** Sin borde: para ponerlo dentro de una tarjeta. */
  sinMarco?: boolean;
}) {
  const styles = useStyles();
  const minutos = Array.from({ length: 60 / paso }, (_, i) => dos(i * paso));
  const inicial = valor || sugerida || horas[0] || '';
  const [periodo, setPeriodo] = useState<Periodo>(inicial ? periodoDe(inicial) : 'am');
  const [hora24, setHora24] = useState<number | null>(valor ? Number(valor.slice(0, 2)) : null);
  const [modo, setModo] = useState<'hora' | 'minuto'>(valor ? 'minuto' : 'hora');

  // Otra fecha u otro profesional: si la hora elegida ya no está, vuelve a empezar.
  const clave = horas.join(',');
  useEffect(() => {
    if (valor && horas.includes(valor)) return;
    setHora24(null);
    setModo('hora');
    const base = sugerida || horas[0];
    if (base) setPeriodo(periodoDe(base));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);

  const hayEn = (p: Periodo) => horas.some(h => periodoDe(h) === p);
  const libreHora = (h: number) => horas.some(x => x.startsWith(`${dos(h)}:`));
  const a24 = (n: number) => (n % 12) + (periodo === 'pm' ? 12 : 0);
  const minutoSel = valor && hora24 !== null && Number(valor.slice(0, 2)) === hora24 ? valor.slice(3) : null;

  function elegirHora(n: number) {
    setHora24(a24(n));
    setModo('minuto');
    if (valor) onCambiar('');
  }

  const opciones =
    modo === 'hora'
      ? [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(n => ({
          clave: `h${n}`,
          texto: String(n),
          angulo: (n % 12) * 30,
          activa: libreHora(a24(n)),
          elegida: hora24 === a24(n),
          etiqueta: `Hora ${n} ${periodo === 'am' ? 'a. m.' : 'p. m.'}`,
          tocar: () => elegirHora(n),
        }))
      : minutos.map(m => {
          const hhmm = `${dos(hora24 ?? 0)}:${m}`;
          return {
            clave: `m${m}`,
            texto: m,
            angulo: Number(m) * 6,
            activa: horas.includes(hhmm),
            elegida: minutoSel === m,
            etiqueta: `Elegir hora ${hhmm}`,
            tocar: () => onCambiar(hhmm),
          };
        });
  const elegida = opciones.find(o => o.elegida);

  return (
    <View style={[styles.reloj, sinMarco && styles.sinMarco]}>
      <View style={styles.pantalla}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Cambiar la hora"
          disabled={disabled}
          onPress={() => setModo('hora')}
        >
          <Text style={[styles.digitos, modo === 'hora' && styles.digitosActivos]}>
            {hora24 === null ? '--' : hora24 % 12 === 0 ? 12 : hora24 % 12}
          </Text>
        </TouchableOpacity>
        <Text style={styles.digitos}>:</Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Cambiar los minutos"
          disabled={disabled || hora24 === null}
          onPress={() => setModo('minuto')}
        >
          <Text style={[styles.digitos, modo === 'minuto' && styles.digitosActivos]}>
            {minutoSel ?? '--'}
          </Text>
        </TouchableOpacity>
        <View style={styles.periodos}>
          {(['am', 'pm'] as Periodo[]).map(p => (
            <TouchableOpacity
              key={p}
              accessibilityRole="button"
              accessibilityState={{ selected: periodo === p, disabled: !hayEn(p) }}
              disabled={disabled || !hayEn(p)}
              style={styles.periodo}
              onPress={() => {
                if (p === periodo) return;
                setPeriodo(p);
                setHora24(null);
                setModo('hora');
                if (valor) onCambiar('');
              }}
            >
              <View style={[styles.periodoFondo, periodo === p ? styles.visible : styles.oculto]} />
              <Text
                style={[
                  styles.periodoTexto,
                  periodo === p && styles.textoElegido,
                  !hayEn(p) && styles.inactivo,
                ]}
              >
                {p === 'am' ? 'a. m.' : 'p. m.'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
      <View style={styles.caratula}>
        <View
          pointerEvents="none"
          style={[
            styles.giro,
            elegida ? styles.visible : styles.oculto,
            { transform: [{ rotate: `${elegida?.angulo ?? 0}deg` }] },
          ]}
        >
          <View style={styles.manecilla} />
        </View>
        <View pointerEvents="none" style={styles.centro} />
        {opciones.map(o => {
          const rad = (o.angulo * Math.PI) / 180;
          return (
            <TouchableOpacity
              key={o.clave}
              accessibilityRole="button"
              accessibilityLabel={o.etiqueta}
              accessibilityState={{ selected: o.elegida, disabled: !o.activa }}
              disabled={disabled || !o.activa}
              onPress={o.tocar}
              style={[
                styles.numero,
                {
                  left: TAMANO / 2 + RADIO * Math.sin(rad) - BOTON / 2,
                  top: TAMANO / 2 - RADIO * Math.cos(rad) - BOTON / 2,
                },
              ]}
            >
              <View style={[styles.numeroFondo, o.elegida ? styles.visible : styles.oculto]} />
              <Text
                style={[
                  styles.numeroTexto,
                  o.elegida && styles.textoElegido,
                  !o.activa && styles.inactivo,
                ]}
              >
                {o.texto}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <Text style={styles.ayuda}>
        {modo === 'hora'
          ? 'Toca la hora; las grises no están disponibles.'
          : 'Ahora elige los minutos.'}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  reloj: {
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: c.borderStrong,
  },
  sinMarco: { borderWidth: 0, padding: 0 },
  pantalla: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  digitos: { color: c.muted, fontFamily: font.display, fontSize: 40 },
  digitosActivos: { color: c.goldText },
  periodos: { marginLeft: 12, gap: 6 },
  periodo: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: c.borderStrong,
    overflow: 'hidden',
    alignItems: 'center',
  },
  periodoFondo: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: c.accent,
  },
  periodoTexto: { color: c.textStrong, fontFamily: font.medium },
  caratula: {
    width: TAMANO,
    height: TAMANO,
    borderRadius: TAMANO / 2,
    backgroundColor: c.surface2,
  },
  giro: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: TAMANO,
    height: TAMANO,
    alignItems: 'center',
  },
  manecilla: {
    marginTop: TAMANO / 2 - RADIO,
    width: 2,
    height: RADIO,
    backgroundColor: c.accent,
  },
  centro: {
    position: 'absolute',
    top: TAMANO / 2 - 4,
    left: TAMANO / 2 - 4,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: c.accent,
  },
  numero: {
    position: 'absolute',
    width: BOTON,
    height: BOTON,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numeroFondo: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: BOTON,
    height: BOTON,
    borderRadius: BOTON / 2,
    backgroundColor: c.accent,
  },
  numeroTexto: { color: c.textStrong, fontFamily: font.semibold, fontSize: 16 },
  textoElegido: { color: c.onAccent },
  inactivo: { opacity: 0.3 },
  visible: { opacity: 1 },
  oculto: { opacity: 0 },
  ayuda: { color: c.muted, fontFamily: font.regular },
}));
