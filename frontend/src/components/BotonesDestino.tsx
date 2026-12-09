/**
 * «¿A dónde vas?» con botones grandes: mi casa, los sitios conocidos, los
 * últimos viajes y, de último, marcarlo en el mapa. Letra grande y un solo
 * toque, para quien no se entiende con los mapas.
 */
import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { DestinosViaje, DestinoViaje } from '../api';
import { font, makeStyles, radius, useTheme } from '../theme';
import { PressableScale } from './anim';
import Icon, { iconoSeguro, IconName } from './Icon';

type Props = {
  /** null mientras llegan. */
  datos: DestinosViaje | null;
  onElegir: (d: DestinoViaje) => void;
  /** Marcar (o cambiar) dónde queda mi casa. */
  onCasa: () => void;
  onMapa: () => void;
  onMunicipios: () => void;
};

export default function BotonesDestino({ datos, onElegir, onCasa, onMapa, onMunicipios }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const casa = datos?.casa ?? null;

  return (
    <View>
      <View style={styles.rejilla}>
        <Boton icono="casa" texto="Mi casa" detalle={datos && !casa ? 'Toca para guardarla' : undefined} onPress={() => (casa ? onElegir(casa) : onCasa())} />
        {datos?.lugares.map(l => (
          <Boton key={l.nombre} icono={iconoSeguro(l.icono)} texto={l.nombre} onPress={() => onElegir(l)} />
        ))}
      </View>
      {!datos && <ActivityIndicator color={c.accent} style={styles.cargando} />}

      {datos?.recientes.map(r => (
        <FilaDestino key={`${r.lat},${r.lng}`} icono="reloj" texto={r.nombre} detalle="Ya fuiste ahí" onPress={() => onElegir(r)} />
      ))}
      {!!datos?.municipios?.length && (
        <FilaDestino icono="bus" texto="Otro municipio" detalle={`${datos.municipios.slice(0, 3).map(m => m.nombre).join(', ')}…`} onPress={onMunicipios} />
      )}
      <FilaDestino icono="mapa" texto="Otro lugar" detalle="Márcalo en el mapa" onPress={onMapa} />

      {!!casa && (
        <PressableScale style={styles.cambiar} onPress={onCasa} accessibilityRole="button">
          <Text style={styles.cambiarTxt}>Cambiar dónde queda mi casa</Text>
        </PressableScale>
      )}
    </View>
  );
}

function Boton({ icono, texto, detalle, onPress }: { icono: IconName; texto: string; detalle?: string; onPress: () => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <PressableScale style={styles.boton} onPress={onPress} accessibilityRole="button" accessibilityLabel={`Ir a ${texto}`}>
      <Icon name={icono} size={34} color={c.goldText} strokeWidth={2} />
      <Text style={styles.botonTxt} numberOfLines={2}>
        {texto}
      </Text>
      {!!detalle && <Text style={styles.botonDetalle}>{detalle}</Text>}
    </PressableScale>
  );
}

/** Una fila ancha: un viaje anterior, un resultado de la búsqueda o el mapa. */
export function FilaDestino({ icono, texto, detalle, onPress }: { icono: IconName; texto: string; detalle?: string | null; onPress: () => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <PressableScale style={styles.fila} scaleTo={0.98} onPress={onPress} accessibilityRole="button" accessibilityLabel={`Ir a ${texto}`}>
      <Icon name={icono} size={26} color={c.goldText} strokeWidth={2} />
      <View style={styles.lleno}>
        <Text style={styles.filaTxt} numberOfLines={2}>
          {texto}
        </Text>
        {!!detalle && (
          <Text style={styles.filaDetalle} numberOfLines={1}>
            {detalle}
          </Text>
        )}
      </View>
      <Icon name="chevron" size={20} color={c.chevron} />
    </PressableScale>
  );
}

const useStyles = makeStyles(c => ({
  lleno: { flex: 1 },
  rejilla: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  boton: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 104,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 10,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: c.borderStrong,
    backgroundColor: c.surface,
  },
  botonTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 19, textAlign: 'center' },
  botonDetalle: { color: c.muted, fontFamily: font.medium, fontSize: 14, textAlign: 'center', marginTop: -4 },
  cargando: { marginTop: 18 },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 68,
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: c.borderStrong,
    backgroundColor: c.surface,
  },
  filaTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 18 },
  filaDetalle: { color: c.muted, fontFamily: font.medium, fontSize: 14, marginTop: 1 },
  cambiar: { alignSelf: 'center', paddingVertical: 14, paddingHorizontal: 12 },
  cambiarTxt: { color: c.goldText, fontFamily: font.semibold, fontSize: 15 },
}));
