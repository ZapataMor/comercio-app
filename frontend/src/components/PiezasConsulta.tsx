/**
 * Piezas de las consultas a droguerías («¿Qué necesitas?») que comparten la
 * persona que pregunta y la droguería que responde.
 */
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { DatosConsulta } from '../api';
import { font, makeStyles, radius, useTheme } from '../theme';
import Icon from './Icon';

export function cop(n: number): string {
  return '$' + Math.round(n).toLocaleString('es-CO');
}

export function distanciaTexto(metros: number): string {
  return metros < 1000 ? `${Math.max(50, Math.round(metros / 50) * 50)} m` : `${(metros / 1000).toFixed(1).replace('.', ',')} km`;
}

/** «hace 2 min», «hace un momento». */
export function haceTexto(iso: string | null, ahora = Date.now()): string {
  if (!iso) return '';
  const min = Math.floor((ahora - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'hace un momento';
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  return h === 1 ? 'hace 1 hora' : `hace ${h} horas`;
}

/** Segundos que le quedan a la consulta para recibir ofertas (0 si ya venció). Se actualiza solo. */
export function useSegundosRestantes(expiraAt: string | null | undefined): number {
  const calcular = () => (expiraAt ? Math.max(0, Math.round((new Date(expiraAt).getTime() - Date.now()) / 1000)) : 0);
  const [segundos, setSegundos] = useState(calcular);
  useEffect(() => {
    setSegundos(calcular());
    const t = setInterval(() => setSegundos(calcular()), 1000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expiraAt]);
  return segundos;
}

export function restanteTexto(segundos: number): string {
  if (segundos <= 0) return 'Se cerró';
  const m = Math.floor(segundos / 60);
  const s = segundos % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Para quién, desde cuándo y las alergias, en chips. Las alergias van resaltadas: son lo que no se puede pasar por alto. */
export function ChipsDatosConsulta({ datos, tieneFormula }: { datos: DatosConsulta; tieneFormula?: boolean }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.chips}>
      {!!datos.para_texto && (
        <View style={styles.chip}>
          <Icon name="usuario" size={12} color={c.text} />
          <Text style={styles.chipTxt}>{datos.para_texto}</Text>
        </View>
      )}
      {!!datos.desde_texto && (
        <View style={styles.chip}>
          <Icon name="reloj" size={12} color={c.text} />
          <Text style={styles.chipTxt}>{datos.desde_texto}</Text>
        </View>
      )}
      {!!tieneFormula && (
        <View style={[styles.chip, styles.chipInfo]}>
          <Icon name="imagen" size={12} color={c.info} />
          <Text style={[styles.chipTxt, { color: c.info }]}>Con fórmula</Text>
        </View>
      )}
      {!!datos.alergias && (
        <View style={[styles.chip, styles.chipAlerta]}>
          <Icon name="alerta" size={12} color={c.danger} />
          <Text style={[styles.chipTxt, { color: c.danger }]} numberOfLines={2}>Alergia: {datos.alergias}</Text>
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles(c => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: c.surface2,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    maxWidth: '100%',
  },
  chipInfo: { backgroundColor: c.infoSoft },
  chipAlerta: { backgroundColor: c.dangerSoft },
  chipTxt: { color: c.text, fontFamily: font.semibold, fontSize: 12, flexShrink: 1 },
}));
