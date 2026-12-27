/**
 * Piezas de las consultas («¿Qué necesitas?»: droguerías y listas de mercado)
 * que comparten la persona que pregunta y el negocio que responde.
 */
import CargaMascota from './mascota/CargaMascota';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ClienteDireccion, DatosConsulta, getClienteDirecciones } from '../api';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useLecturaEnFoco } from '../useLectura';
import { PressableScale } from './anim';
import EditarDireccion from './EditarDireccion';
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

/** De ese punto se miden las distancias: sin él no se puede preguntar. */
const tienePunto = (d: ClienteDireccion) => d.lat != null && d.lng != null;

/**
 * Todas las direcciones guardadas de la persona, con la principal elegida. A
 * las antiguas les puede faltar el punto en el mapa: también salen, pero hay
 * que completarlas antes de elegirlas.
 */
export function useDireccionesConsulta(token: string) {
  const [direcciones, setDirecciones] = useState<ClienteDireccion[] | null>(null);
  const [direccionId, setDireccionId] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const cargar = useCallback(() => {
    setError(false);
    getClienteDirecciones(token)
      .then(lista => {
        const conPunto = lista.filter(tienePunto);
        setDirecciones(lista);
        setDireccionId(actual =>
          actual && conPunto.some(d => d.id === actual) ? actual : (conPunto.find(d => d.es_principal) ?? conPunto[0])?.id ?? null,
        );
      })
      .catch(() => setError(true));
  }, [token]);
  useLecturaEnFoco(cargar);

  /** La que se acaba de agregar o completar queda en la lista y elegida. */
  const guardada = useCallback((d: ClienteDireccion) => {
    setDirecciones(prev => (prev?.some(v => v.id === d.id) ? prev.map(v => (v.id === d.id ? d : v)) : [...(prev ?? []), d]));
    if (tienePunto(d)) setDireccionId(d.id);
  }, []);

  return { direcciones, direccionId, setDireccionId, error, cargar, guardada };
}

/** «¿A dónde te lo llevan?»: una tarjeta por dirección guardada y el botón para agregar otra sin salir de la pantalla. */
export function SelectorDireccionConsulta({
  direcciones,
  direccionId,
  setDireccionId,
  error,
  cargar,
  guardada,
}: ReturnType<typeof useDireccionesConsulta>) {
  const { c } = useTheme();
  const styles = useStyles();
  // undefined: cerrado; null: dirección nueva; con dirección: completarla.
  const [editando, setEditando] = useState<ClienteDireccion | null | undefined>(undefined);
  if (direcciones === null) {
    return error ? (
      <PressableScale style={styles.sinDireccion} onPress={cargar} accessibilityRole="button">
        <Icon name="alerta" size={18} color={c.goldText} />
        <Text style={styles.sinDireccionTxt}>No pudimos cargar tus direcciones. Intentar de nuevo</Text>
      </PressableScale>
    ) : (
      <CargaMascota accion="ruta" texto="Buscando tus direcciones" compacto />
    );
  }
  return (
    <View style={styles.direcciones}>
      {direcciones.map(d => {
        const activa = d.id === direccionId;
        const completa = tienePunto(d);
        return (
          <Pressable
            key={d.id}
            style={[styles.direccion, activa && styles.direccionActiva]}
            onPress={() => (completa ? setDireccionId(d.id) : setEditando(d))}
            accessibilityRole="radio"
            accessibilityState={{ selected: activa }}>
            <Icon name={activa ? 'casa' : 'ubicacion'} size={16} color={activa ? c.goldText : c.muted} />
            <View style={styles.direccionTxt}>
              <Text style={styles.direccionNombre} numberOfLines={1}>{d.nombre || d.direccion}</Text>
              <Text style={styles.direccionBarrio} numberOfLines={1}>
                {d.nombre ? `${d.direccion} · ` : ''}Barrio {d.barrio}
              </Text>
              {!completa && <Text style={styles.direccionFalta}>Le falta el punto en el mapa. Toca para completarla.</Text>}
            </View>
          </Pressable>
        );
      })}
      <PressableScale style={styles.sinDireccion} onPress={() => setEditando(null)} accessibilityRole="button">
        <Icon name="ubicacion" size={18} color={c.goldText} />
        <Text style={styles.sinDireccionTxt}>{direcciones.length ? 'Agregar otra dirección' : 'Agrega tu dirección'}</Text>
      </PressableScale>
      {editando !== undefined && (
        <EditarDireccion
          direccion={editando}
          onCerrar={() => setEditando(undefined)}
          onGuardada={d => {
            guardada(d);
            setEditando(undefined);
          }}
        />
      )}
    </View>
  );
}

/** Casilla con su texto (aceptar que los negocios lean la consulta, aceptar otra marca…). */
export function Casilla({ marcada, onCambiar, texto }: { marcada: boolean; onCambiar: () => void; texto: string }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <Pressable style={styles.casilla} onPress={onCambiar} accessibilityRole="checkbox" accessibilityState={{ checked: marcada }}>
      {/* El borde va siempre: cambiarlo a una vista ya montada deja las esquinas rectas. */}
      <View style={styles.caja}>
        <View style={[styles.cajaLlena, { opacity: marcada ? 1 : 0 }]}>
          <Icon name="check" size={14} color={c.onAccent} />
        </View>
      </View>
      <Text style={styles.casillaTxt}>{texto}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles(c => ({
  direcciones: { gap: 8 },
  direccion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: c.surface,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: c.border,
    padding: 12,
  },
  direccionActiva: { borderColor: c.accent },
  direccionTxt: { flex: 1 },
  direccionNombre: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14 },
  direccionBarrio: { color: c.muted, fontFamily: font.regular, fontSize: 12 },
  direccionFalta: { color: c.goldText, fontFamily: font.semibold, fontSize: 12, marginTop: 2 },
  sinDireccion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: c.accentSoft,
    borderRadius: radius.md,
    padding: 14,
  },
  sinDireccionTxt: { color: c.goldText, fontFamily: font.semibold, fontSize: 14, flex: 1 },
  casilla: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  caja: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: c.accent,
    overflow: 'hidden',
    marginTop: 1,
  },
  cajaLlena: { flex: 1, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' },
  casillaTxt: { flex: 1, color: c.text, fontFamily: font.regular, fontSize: 13, lineHeight: 19 },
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
