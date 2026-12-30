/**
 * A dónde va el cliente: la dirección, el punto en el mapa y «Cómo llegar».
 * `DondeRecoger`: su pedido para recoger ya está listo. `DondeAtienden`: su cita
 * con alguien que trabaja en su casa quedó confirmada. Si es una casa, solo se ve
 * en esos momentos: después el servidor deja de mandarla.
 */
import React from 'react';
import { Text, View } from 'react-native';
import { Cita, Coordenadas, SeguimientoPedido } from '../api';
import { comoLlegar } from '../comoLlegar';
import { font, makeStyles, radius, useTheme } from '../theme';
import { PressableScale } from './anim';
import Icon from './Icon';
import { MapaVitrina, PinEntrega, PinNegocio, vistaDe, ZOOM } from './Mapa';

export default function DondeRecoger({ pedido }: { pedido: SeguimientoPedido }) {
  return (
    <Donde
      titulo="Dónde recogerlo"
      nota="Es la casa del vendedor. Usa la dirección solo para recoger tu pedido."
      nombre={pedido.negocio ?? 'Negocio'}
      direccion={pedido.negocio_direccion}
      punto={pedido.negocio_ubicacion}
      desdeCasa={pedido.desde_casa}
      conMapa
    />
  );
}

/** Sin mapa: puede haber varias citas en la lista y «Cómo llegar» ya abre el punto. */
export function DondeAtienden({ cita }: { cita: Cita }) {
  return (
    <Donde
      titulo="Dónde te atienden"
      nota="Es su casa. Usa la dirección solo para ir a tu cita."
      nombre={cita.negocio_nombre}
      direccion={cita.negocio_direccion}
      punto={cita.negocio_ubicacion}
      desdeCasa={cita.desde_casa}
    />
  );
}

function Donde({ titulo, nota, nombre, direccion, punto, desdeCasa, conMapa }: {
  titulo: string;
  nota: string;
  nombre: string;
  direccion?: string | null;
  punto?: Coordenadas | null;
  desdeCasa?: boolean;
  conMapa?: boolean;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  if (!punto && !direccion) return null;

  return (
    <View style={styles.caja}>
      <Text style={styles.titulo}>{titulo}</Text>
      {!!direccion && <Text style={styles.direccion}>{direccion}</Text>}
      {desdeCasa && <Text style={styles.nota}>{nota}</Text>}
      {!!punto && conMapa && (
        <View style={styles.mapa} pointerEvents="none">
          <MapaVitrina style={styles.lleno} vistaInicial={vistaDe(punto, ZOOM.cuadra)} vista={vistaDe(punto, ZOOM.cuadra)} quieto recortado>
            {desdeCasa ? <PinEntrega punto={punto} nombre={nombre} icono="casa" /> : <PinNegocio punto={punto} nombre={nombre} />}
          </MapaVitrina>
        </View>
      )}
      <PressableScale
        style={styles.boton}
        accessibilityRole="button"
        onPress={() => comoLlegar(
          punto ? { punto, nombre, tipo: 'negocio', detalle: direccion } : `${direccion}, Maicao, La Guajira`,
          { elegirModo: true },
        )}>
        <Icon name="mapa" size={16} color={c.text} />
        <Text style={styles.botonTxt}>Cómo llegar</Text>
      </PressableScale>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  caja: { marginTop: 14 },
  titulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  direccion: { color: c.text, fontFamily: font.medium, fontSize: 15, marginTop: 2 },
  nota: { color: c.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 18, marginTop: 4 },
  mapa: { height: 170, borderRadius: radius.md, overflow: 'hidden', backgroundColor: c.surface2, marginTop: 10 },
  lleno: { flex: 1 },
  boton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 10,
    borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md, paddingVertical: 11,
  },
  botonTxt: { color: c.text, fontFamily: font.semibold, fontSize: 14 },
}));
