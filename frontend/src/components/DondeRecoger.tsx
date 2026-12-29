/**
 * Pedido para recoger que ya está listo: el punto en el mapa, la dirección y
 * «Cómo llegar». Si el vendedor trabaja desde su casa, es el único momento en
 * que el cliente la ve: el servidor deja de mandarla al entregarlo.
 */
import React from 'react';
import { Text, View } from 'react-native';
import { SeguimientoPedido } from '../api';
import { comoLlegar } from '../comoLlegar';
import { font, makeStyles, radius, useTheme } from '../theme';
import { PressableScale } from './anim';
import Icon from './Icon';
import { MapaVitrina, PinEntrega, PinNegocio, vistaDe, ZOOM } from './Mapa';

export default function DondeRecoger({ pedido }: { pedido: SeguimientoPedido }) {
  const { c } = useTheme();
  const styles = useStyles();
  const punto = pedido.negocio_ubicacion;
  const direccion = pedido.negocio_direccion;
  const nombre = pedido.negocio ?? 'Negocio';
  if (!punto && !direccion) return null;

  return (
    <View style={styles.caja}>
      <Text style={styles.titulo}>Dónde recogerlo</Text>
      {!!direccion && <Text style={styles.direccion}>{direccion}</Text>}
      {pedido.desde_casa && (
        <Text style={styles.nota}>Es la casa del vendedor. Usa la dirección solo para recoger tu pedido.</Text>
      )}
      {!!punto && (
        <View style={styles.mapa} pointerEvents="none">
          <MapaVitrina style={styles.lleno} vistaInicial={vistaDe(punto, ZOOM.cuadra)} vista={vistaDe(punto, ZOOM.cuadra)} quieto recortado>
            {pedido.desde_casa ? <PinEntrega punto={punto} nombre={nombre} icono="casa" /> : <PinNegocio punto={punto} nombre={nombre} />}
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
