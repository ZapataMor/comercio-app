/**
 * Pedido nuevo en una tienda que no vende comida: en vez del aviso grande
 * que tapa la pantalla, un mensaje arriba a la derecha (debajo de la barra,
 * como los Toast) para que el comerciante revise primero si tiene lo que
 * pidieron.
 *
 * No se cierra solo ni deslizándolo: sigue ahí hasta que alguien del negocio
 * acepta o rechaza el pedido, o vence (el servidor deja de traerlo). Al
 * tocarlo abre el detalle del pedido sobre la lista «En espera», y el mensaje
 * sigue a la vista mientras tanto con su cuenta regresiva.
 */
import { StackActions } from '@react-navigation/native';
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PedidoEnEspera } from '../alarmaPedidos';
import { navigationRef } from '../RootNavigation';
import { font, makeStyles, radius, useTheme } from '../theme';
import { PressableScale } from './anim';
import { ALTO_CONTENIDO_HEADER, altoBarraEstado } from './HeaderVitrina';
import Icon from './Icon';

/** Cuántos mensajes se ven a la vez; los demás se cuentan en el último. */
const MAX_VISIBLES = 3;

function cop(n: number) {
  return '$' + Math.round(n).toLocaleString('es-CO');
}

/** 272 → "4:32". */
function tiempo(segundos: number) {
  const s = Math.max(0, segundos);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Abre el detalle del pedido. Si es del negocio que tiene abierto, encima de
 * su lista de pedidos (que arranca en «En espera»): al volver, ve los demás.
 * Si ya lo tiene abierto, no apila otro igual.
 */
export function abrirPedidoEnEspera(pedido: PedidoEnEspera, negocioActual: number | null) {
  if (!navigationRef.isReady()) return;
  const actual = navigationRef.getCurrentRoute();
  const params = actual?.params as { pedidoId?: number; pedido?: { id: number } } | undefined;
  if (actual?.name === 'ComercioPedidoDetalle' && (params?.pedidoId ?? params?.pedido?.id) === pedido.id) return;
  if (pedido.negocio_id === negocioActual && actual?.name !== 'PedidosNegocio') {
    navigationRef.navigate('PedidosNegocio', undefined, { pop: true });
  }
  navigationRef.dispatch(StackActions.push('ComercioPedidoDetalle', { pedidoId: pedido.id, negocioId: pedido.negocio_id }));
}

export default function AvisoPedidoTienda({ pedidos, negocioActual }: { pedidos: PedidoEnEspera[]; negocioActual: number | null }) {
  const { c } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [ahora, setAhora] = useState(() => Date.now());

  const hay = pedidos.length > 0;
  useEffect(() => {
    if (!hay) return;
    setAhora(Date.now());
    const t = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(t);
  }, [hay]);

  const vigentes = pedidos.filter(p => p.vence > ahora);
  if (vigentes.length === 0) return null;
  const visibles = vigentes.slice(0, MAX_VISIBLES);
  const resto = vigentes.length - visibles.length;

  return (
    // box-none: fuera de los mensajes, los toques siguen llegando a la pantalla.
    <View
      style={[styles.capa, { top: altoBarraEstado(insets.top) + ALTO_CONTENIDO_HEADER + 8 }]}
      pointerEvents="box-none">
      {visibles.map((p, i) => {
        const segundos = Math.ceil((p.vence - ahora) / 1000);
        const ultimo = i === visibles.length - 1;
        return (
          <PressableScale
            key={p.id}
            style={styles.mensaje}
            onPress={() => abrirPedidoEnEspera(p, negocioActual)}
            accessibilityRole="button"
            accessibilityLabel={`Pedido nuevo número ${p.codigo}${p.negocio ? ` en ${p.negocio}` : ''}, ${cop(p.total)}. Vence en ${tiempo(segundos)}. Toca para revisarlo.`}
            testID={`aviso-pedido-tienda-${p.id}`}>
            <View style={styles.barra} />
            <View style={styles.icono}>
              <Icon name="carrito" size={18} color={c.goldText} />
            </View>
            <View style={styles.texto}>
              <Text style={styles.titulo} numberOfLines={1}>
                Pedido nuevo · #{p.codigo}
              </Text>
              <Text style={styles.detalle} numberOfLines={1}>
                {p.negocio ? `${p.negocio} · ` : ''}
                {cop(p.total)}
              </Text>
              <Text style={[styles.vence, segundos <= 60 && styles.venceUrgente]} numberOfLines={1}>
                Toca para revisarlo · vence en {tiempo(segundos)}
              </Text>
              {ultimo && resto > 0 && (
                <Text style={styles.resto}>{resto === 1 ? 'y 1 pedido más' : `y ${resto} pedidos más`}</Text>
              )}
            </View>
          </PressableScale>
        );
      })}
    </View>
  );
}

/** Como los Toast: compacto, pegado a la derecha. */
const ANCHO_MAXIMO = 300;

const useStyles = makeStyles((c, shadow) => ({
  capa: { position: 'absolute', right: 12, left: 12, alignItems: 'flex-end', zIndex: 900, elevation: 12 },
  mensaje: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: ANCHO_MAXIMO,
    marginBottom: 8,
    paddingVertical: 10,
    paddingRight: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: c.accent,
    backgroundColor: c.surface,
    overflow: 'hidden',
    ...shadow.card,
    elevation: 8,
  },
  barra: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, backgroundColor: c.accent },
  icono: {
    width: 34,
    height: 34,
    borderRadius: 17,
    marginLeft: 14,
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.accentSoft,
  },
  texto: { flexShrink: 1 },
  titulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 14, lineHeight: 18 },
  detalle: { color: c.text, fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
  vence: { color: c.goldText, fontFamily: font.semibold, fontSize: 12, lineHeight: 16, marginTop: 1 },
  venceUrgente: { color: c.danger },
  resto: { color: c.muted, fontFamily: font.medium, fontSize: 12, lineHeight: 16, marginTop: 2 },
}));
