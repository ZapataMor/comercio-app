import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { getServiciosGenerales, ServiciosGenerales } from '../api';
import { font, makeStyles } from '../theme';
import { useLectura } from '../useLectura';

/** En cuántas secciones puede estar un servicio (igual que el servidor). */
export const MAX_SECCIONES = 5;

/**
 * En qué secciones de la ciudad («Técnico de aires», «Electricistas»…) pone el
 * negocio su servicio. Los clientes lo encuentran al tocar esas secciones en
 * Servicios, se llame como se llame el negocio.
 */
export default function SeccionesServicio({
  token,
  elegidas,
  onCambiar,
  disabled,
}: {
  token: string;
  elegidas: number[];
  onCambiar: (ids: number[]) => void;
  disabled?: boolean;
}) {
  const styles = useStyles();
  const [grupos, setGrupos] = useState<ServiciosGenerales['grupos'] | null>(null);
  const [fallo, setFallo] = useState(false);
  const [intento, setIntento] = useState(0);

  useLectura(() => {
    let vigente = true;
    setFallo(false);
    getServiciosGenerales(token)
      .then(r => { if (vigente) setGrupos(r.grupos); })
      .catch(() => { if (vigente) setFallo(true); });
    return () => { vigente = false; };
  }, [token, intento]);

  const lleno = elegidas.length >= MAX_SECCIONES;

  return (
    <View style={styles.contenedor}>
      <Text style={styles.titulo}>¿En qué secciones sale?</Text>
      <Text style={styles.ayuda}>
        Los clientes lo encuentran al tocar esas secciones en Servicios. Elige hasta {MAX_SECCIONES}
        {elegidas.length ? ` (llevas ${elegidas.length})` : ''}.
      </Text>
      {fallo && !grupos && (
        <TouchableOpacity accessibilityRole="button" onPress={() => setIntento(v => v + 1)}>
          <Text style={styles.reintentar}>No pudimos cargar las secciones. Toca para reintentar.</Text>
        </TouchableOpacity>
      )}
      {(grupos ?? []).map(g => (
        <View key={g.clave}>
          <Text style={styles.grupo}>{g.nombre}</Text>
          <View style={styles.chips}>
            {g.servicios.map(s => {
              const puesta = elegidas.includes(s.id);
              const inactiva = disabled || (lleno && !puesta);
              return (
                <TouchableOpacity
                  key={s.id}
                  style={[styles.chip, puesta && styles.chipPuesto, inactiva && !puesta && styles.chipApagado]}
                  accessibilityRole="checkbox"
                  accessibilityLabel={`Sección ${s.nombre}`}
                  accessibilityState={{ checked: puesta, disabled: inactiva }}
                  disabled={inactiva}
                  onPress={() => onCambiar(puesta ? elegidas.filter(id => id !== s.id) : [...elegidas, s.id])}>
                  <Text style={[styles.chipTxt, puesta && styles.chipTxtPuesto]}>{s.nombre}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

const ALTO_CHIP = 36;

const useStyles = makeStyles(c => ({
  contenedor: { marginVertical: 12 },
  titulo: { color: c.textStrong, fontSize: 15, fontFamily: font.semibold },
  ayuda: { color: c.muted, fontSize: 14, lineHeight: 20, marginTop: 4 },
  reintentar: { color: c.danger, fontFamily: font.medium, paddingVertical: 10 },
  grupo: { color: c.muted, fontFamily: font.semibold, fontSize: 13, marginTop: 14, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  // Fondo y borde siempre puestos: solo cambian de color (Android).
  chip: {
    height: ALTO_CHIP,
    borderRadius: ALTO_CHIP / 2,
    borderWidth: 1,
    borderColor: c.borderStrong,
    backgroundColor: c.surface,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  chipPuesto: { backgroundColor: c.brand, borderColor: c.brand },
  chipApagado: { opacity: 0.45 },
  chipTxt: { color: c.text, fontFamily: font.medium, fontSize: 13.5 },
  chipTxtPuesto: { color: c.onBrand },
}));
