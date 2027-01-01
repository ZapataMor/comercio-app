/**
 * «¿Cuándo?» al pedir un viaje: ahora, o el día y la hora en que hay que
 * recogerlo (desde dentro de una hora y hasta una semana).
 */
import React, { useMemo, useState } from 'react';
import { Text } from 'react-native';
import { hoyColombia, sumarDias } from '../citas';
import { cuandoTexto, horasParaPublicar } from '../salidas';
import { font, makeStyles, radius } from '../theme';
import { PressableScale } from './anim';
import CalendarioCitas from './CalendarioCitas';
import RelojHoras from './RelojHoras';

/** Lo mismo que exige el servidor (config/viajes.php, agendados), con un minuto de aire. */
const MINUTOS_ANTES = 61;
const DIAS_ADELANTE = 7;

/** `valor` y `onListo`: «AAAA-MM-DD HH:mm», o null para ahora. */
export default function CuandoViaje({ valor, onListo }: { valor: string | null; onListo: (para: string | null) => void }) {
  const styles = useStyles();
  const [fecha, setFecha] = useState(() => {
    if (valor) return valor.slice(0, 10);
    const hoy = hoyColombia();
    return horasParaPublicar(hoy, new Date(), MINUTOS_ANTES).length ? hoy : sumarDias(hoy, 1);
  });
  const [hora, setHora] = useState(valor?.slice(11) ?? '');
  const horas = useMemo(() => horasParaPublicar(fecha, new Date(), MINUTOS_ANTES), [fecha]);
  const listo = horas.includes(hora);

  return (
    <>
      <Text style={styles.titulo}>¿Cuándo es el viaje?</Text>
      <PressableScale style={styles.ahora} onPress={() => onListo(null)} accessibilityRole="button">
        <Text style={styles.ahoraTxt}>Ahora</Text>
      </PressableScale>
      <Text style={styles.subtitulo}>Más tarde</Text>
      <Text style={styles.ayuda}>Un conductor lo toma desde ya y les recordamos a los dos.</Text>
      <CalendarioCitas fecha={fecha} onCambiar={setFecha} diasAdelante={DIAS_ADELANTE} />
      {horas.length ? <RelojHoras horas={horas} valor={hora} onCambiar={setHora} sugerida={horas.includes('06:00') ? '06:00' : horas[0]} /> : <Text style={styles.ayuda}>Por hoy ya es tarde: elige otro día.</Text>}
      <PressableScale style={[styles.primario, !listo && styles.off]} onPress={() => onListo(`${fecha} ${hora}`)} disabled={!listo} accessibilityRole="button">
        <Text style={styles.primarioTxt}>{listo ? `Recógeme ${cuandoTexto(`${fecha}T${hora}`).toLowerCase()}` : 'Elige la hora'}</Text>
      </PressableScale>
    </>
  );
}

const useStyles = makeStyles(c => ({
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 28, lineHeight: 35 },
  subtitulo: { color: c.textStrong, fontFamily: font.display, fontSize: 23, marginTop: 24 },
  ayuda: { color: c.text, fontFamily: font.regular, fontSize: 16, lineHeight: 22, marginTop: 4, marginBottom: 12 },
  ahora: { marginTop: 12, minHeight: 60, borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  ahoraTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 18 },
  primario: { marginTop: 14, minHeight: 60, paddingHorizontal: 12, backgroundColor: c.brand, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.5 },
  primarioTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 19, textAlign: 'center' },
}));
