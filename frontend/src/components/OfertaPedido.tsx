/**
 * Oferta de pedido para el domiciliario en turno, encima de cualquier pantalla
 * (también las de cliente) mientras la app está abierta. Se cierra al aceptar o
 * rechazar, o si deja de estar disponible porque otro lo tomó.
 *
 * Aceptar sigue el proceso normal: pregunta en cuánto lo recoge (MinutosRecogida)
 * y, ya tomado, lleva a "Mis entregas". Es lo mismo que pasa al tocar Aceptar en
 * la notificación con la app cerrada (ver ofertasPedidos.ts).
 *
 * Mientras se ve, los Toast quedan detrás del Modal.
 *
 * Como vive en toda la app, también envía la posición del domiciliario cuando el
 * servidor lo pide (en turno, con entregas o debiendo dinero): no importa en qué
 * pantalla esté, y sigue con la app en segundo plano o cerrada (ver ubicacion.ts).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, Modal, Text, View } from 'react-native';
import { getDisponibles, Pedido, tomarPedido } from '../api';
import { useAuth } from '../AuthContext';
import { alAceptarOferta, ofertasRechazadas, quitarOferta, rechazarOferta, sonarOferta } from '../ofertasPedidos';
import { abrirEntregas, navigationRef } from '../RootNavigation';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { messageFromError } from '../formErrors';
import { textoCobro, textoEntrega } from '../ofertaTextos';
import { useCompartirUbicacion } from '../ubicacion';
import { alCambiarEnVivo } from '../enVivo';
import { alCambiarDesdePush, avisarCambioDesdePush, RESPALDO_EN_VIVO_URGENTE, respaldoEnVivo } from '../usePolling';
import { PressableScale } from './anim';
import FondoModalPedido from './FondoModalPedido';
import Icon from './Icon';
import MinutosRecogida from './MinutosRecogida';

/** Cada cuánto se pregunta al servidor con la app abierta, por si un push no llegó. */
const CADA_MS = 10000;

function cop(n: number) {
  return '$' + Math.round(n).toLocaleString('es-CO');
}

export default function OfertaPedido() {
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth!.token;
  const toast = useToast();
  const [ofertas, setOfertas] = useState<Pedido[]>([]);
  const [descartados, setDescartados] = useState<number[]>([]);
  // Pedido aceptado: se está preguntando en cuántos minutos lo recoge.
  const [porTomar, setPorTomar] = useState<Pedido | null>(null);
  const [tomando, setTomando] = useState(false);
  // null hasta la primera respuesta: al reabrir la app no se apaga el GPS que
  // siguió compartiendo con la app cerrada.
  const [compartir, setCompartir] = useState<boolean | null>(null);

  useCompartirUbicacion(token, auth!.user.id, compartir, motivo =>
    toast.error(
      motivo === 'permiso' ? 'Activa tu ubicación' : 'Enciende la ubicación',
      'Así el cliente y el negocio te ven en el mapa mientras llevas el pedido.',
    ),
  );

  const revisar = useCallback(async () => {
    const [{ pedidos, en_turno: enTurno, vetado, compartir_ubicacion: compartirUbicacion }, rechazados] =
      await Promise.all([getDisponibles(token), ofertasRechazadas()]);
    setCompartir(compartirUbicacion);
    setDescartados(rechazados);
    // Del más viejo al más nuevo: el que lleva más tiempo esperando va primero.
    setOfertas(enTurno && !vetado ? [...pedidos].sort((a, b) => a.id - b.id) : []);
    return pedidos;
  }, [token]);

  // Sin red no se toca nada: lo que se está viendo sigue ahí.
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    // Con el WebSocket conectado los avisos traen las ofertas: el respaldo se espacia.
    const respaldo = respaldoEnVivo(RESPALDO_EN_VIVO_URGENTE);
    const consultar = () => {
      respaldo.marcar();
      revisar().catch(() => {});
    };
    const iniciar = () => {
      consultar();
      if (!timer) {
        timer = setInterval(() => {
          if (respaldo.toca()) consultar();
        }, CADA_MS);
      }
    };
    const detener = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };

    if (AppState.currentState === 'active') iniciar();
    const sub = AppState.addEventListener('change', estado => (estado === 'active' ? iniciar() : detener()));
    const quitarOyente = alCambiarDesdePush(consultar);
    // En vivo: un pedido queda listo, otro domiciliario lo toma o se cancela.
    const quitarVivo = alCambiarEnVivo(a => {
      if (['disponibles', 'perfil', 'reputacion', '*'].includes(a.tema)) consultar();
    });

    return () => {
      detener();
      sub.remove();
      quitarOyente();
      quitarVivo();
    };
  }, [revisar]);

  // Aceptó en la notificación: se trae el pedido y se pregunta el tiempo.
  useEffect(
    () =>
      alAceptarOferta(pedidoId => {
        revisar()
          .then(pedidos => {
            const pedido = pedidos.find(p => p.id === pedidoId);
            if (pedido) {
              setPorTomar(pedido);
            } else {
              toast.info('Ese pedido ya no está disponible', 'Otro domiciliario lo tomó primero.');
            }
          })
          .catch(e => toast.error('No pudimos abrir el pedido', messageFromError(e)));
      }),
    [revisar, toast],
  );

  const pedido = ofertas.find(p => !descartados.includes(p.id)) ?? null;
  const pedidoId = pedido?.id ?? null;

  // Suena como el pedido nuevo de un negocio mientras se ve la oferta (la
  // alarma es la notificación). Se calla al aceptar (pregunta los minutos), al
  // rechazar o si otro la toma.
  const sonando = pedido && !porTomar ? pedido : null;
  const sonandoId = sonando?.id ?? null;
  const sonandoNegocio = sonando?.negocio?.nombre ?? 'Un negocio';
  useEffect(() => {
    if (sonandoId == null) return;
    sonarOferta(sonandoId, 'Pedido listo para recoger 🛵', `${sonandoNegocio} tiene un pedido listo. ¡Tómalo antes que otro!`).catch(() => {});
    return () => {
      quitarOferta(sonandoId).catch(() => {});
    };
  }, [sonandoId, sonandoNegocio]);

  function rechazar() {
    if (pedidoId == null) return;
    setDescartados(lista => [...lista, pedidoId]);
    rechazarOferta(pedidoId).catch(() => {});
  }

  async function tomar(minutos: number) {
    if (!porTomar) return;
    setTomando(true);
    try {
      await tomarPedido(token, porTomar.id, minutos);
      setDescartados(lista => [...lista, porTomar.id]);
      if (navigationRef.isReady()) abrirEntregas();
      toast.exito('Pedido tomado', `Ve por él a la tienda: dijiste que llegas en ${minutos} min.`);
    } catch (e) {
      // Puede que otro lo haya tomado.
      toast.error('No pudiste tomar el pedido', messageFromError(e, 'Puede que otro domiciliario lo haya tomado primero.'));
    } finally {
      setTomando(false);
      setPorTomar(null);
      avisarCambioDesdePush();
    }
  }

  return (
    <>
      <Modal
        visible={!!pedido && !porTomar}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {}}>
        {pedido && (
          <View style={styles.fondo}>
            <View style={styles.tarjeta} accessibilityViewIsModal>
              <FondoModalPedido />
              <View style={styles.icono}>
                <Icon name="moto" size={28} color={c.goldText} />
              </View>
              <Text style={styles.titulo}>¡Pedido disponible!</Text>
              <Text style={styles.ganancia}>Domicilio {cop(pedido.costo_domicilio)}</Text>

              <View style={styles.fila}>
                <Icon name="tienda" size={15} color={c.text} />
                <Text style={styles.linea}>
                  Recoger: {pedido.negocio?.nombre} — {pedido.negocio?.direccion ?? 's/d'}
                </Text>
              </View>
              <View style={styles.fila}>
                <Icon name="casa" size={15} color={c.text} />
                <Text style={styles.linea}>{textoEntrega(pedido)}</Text>
              </View>
              <View style={styles.fila}>
                <Icon name="tarjeta" size={15} color={c.text} />
                <Text style={styles.linea}>
                  {pedido.cobrar > 0
                    ? textoCobro(pedido)
                    : pedido.domicilio_lo_entrega_negocio && pedido.costo_domicilio > 0
                      ? `Pagado por transferencia: no cobres nada. El negocio te entrega ${cop(pedido.costo_domicilio)} del domicilio al recoger.`
                      : 'Pagado: no cobres nada'}
                </Text>
              </View>

              <PressableScale style={styles.aceptar} onPress={() => setPorTomar(pedido)}>
                <Text style={styles.aceptarTxt}>Aceptar</Text>
              </PressableScale>
              <PressableScale style={styles.rechazar} onPress={rechazar}>
                <Text style={styles.rechazarTxt}>Rechazar</Text>
              </PressableScale>
            </View>
          </View>
        )}
      </Modal>

      <MinutosRecogida pedido={porTomar} enviando={tomando} onCerrar={() => setPorTomar(null)} onAceptar={tomar} />
    </>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  fondo: { flex: 1, backgroundColor: c.scrim, justifyContent: 'center', padding: 24 },
  tarjeta: { padding: 24 },
  icono: {
    alignSelf: 'center',
    width: 60,
    height: 60,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.accentSoft,
    marginBottom: 14,
  },
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 22, lineHeight: 28, textAlign: 'center' },
  ganancia: { color: c.goldText, fontFamily: font.extra, fontSize: 20, textAlign: 'center', marginTop: 6, marginBottom: 12 },
  fila: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 8 },
  linea: { flex: 1, color: c.text, fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
  aceptar: {
    backgroundColor: c.accent,
    borderRadius: radius.md,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 20,
    ...shadow.gold,
  },
  aceptarTxt: { color: c.onAccent, fontFamily: font.bold, fontSize: 16 },
  rechazar: { paddingVertical: 13, alignItems: 'center', marginTop: 6 },
  rechazarTxt: { color: c.danger, fontFamily: font.semibold, fontSize: 15 },
}));
