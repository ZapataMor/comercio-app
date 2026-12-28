/**
 * Cotizar una lista de mercado que llegó cerca: arriba de qué barrio es y
 * cuánto queda, abajo la lista producto por producto (CotizarLista). La
 * persona ve las ofertas en el orden en que llegan. «No lo tengo» la saca de
 * la bandeja.
 */
import CargaMascota from '../components/mascota/CargaMascota';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import {
  ConsultaNegocio,
  descartarConsulta,
  getConsultaNegocio,
  ofrecerConsulta,
  retirarOfertaConsulta,
} from '../api';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import { ScrollTeclado } from '../components/EspacioTeclado';
import CotizarLista, { LineaLista } from '../components/CotizarLista';
import ErrorCarga from '../components/ErrorCarga';
import Icon from '../components/Icon';
import { distanciaTexto, restanteTexto, useSegundosRestantes } from '../components/PiezasConsulta';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { useLecturaEnFoco } from '../useLectura';
import { usePolling } from '../usePolling';

type Props = NativeStackScreenProps<RootStackParamList, 'ResponderConsulta'>;

export default function ResponderConsultaScreen({ navigation, route }: Props) {
  const { id, negocioId } = route.params;
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth!.token;
  const toast = useToast();
  const [consulta, setConsulta] = useState<ConsultaNegocio | null>(null);
  const [domicilio, setDomicilio] = useState<number | null>(null);
  const [minutos, setMinutos] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const segundos = useSegundosRestantes(consulta?.estado === 'abierta' ? consulta.expira_at : null);

  const cargar = useCallback(() => {
    getConsultaNegocio(token, negocioId, id)
      .then(r => {
        setConsulta(r.consulta);
        setDomicilio(r.costoDomicilio);
        setMinutos(r.minutos);
        setError(null);
      })
      .catch(e => setError(messageFromError(e, 'No pudimos abrir la lista.')));
  }, [token, negocioId, id]);

  useLecturaEnFoco(cargar);
  usePolling(cargar, 20000, ['solicitudes']);

  if (error && !consulta) {
    return (
      <View style={styles.fondo}>
        <ErrorCarga serio mensaje={error} reintentar={cargar} />
      </View>
    );
  }
  if (!consulta) {
    return <CargaMascota accion="leer" texto="Abriendo la lista" icono="sobre" />;
  }

  const abierta = consulta.estado === 'abierta' && segundos > 0;
  const miPendiente = consulta.mi_oferta?.estado === 'pendiente';
  const puedeOfrecer = abierta && (!consulta.llena || miPendiente) && consulta.mi_oferta?.estado !== 'reportada';

  async function noLoTengo() {
    try {
      await descartarConsulta(token, negocioId, id);
      navigation.goBack();
    } catch (e) {
      toast.error('No se pudo quitar', messageFromError(e, 'Intenta de nuevo.'));
    }
  }

  async function retirar() {
    try {
      const nueva = await retirarOfertaConsulta(token, negocioId, id);
      // La respuesta no trae las sugerencias: se conservan las que había.
      setConsulta(antes => ({ ...nueva, sugeridos: nueva.sugeridos ?? antes?.sugeridos ?? null, sugeridos_lista: nueva.sugeridos_lista ?? antes?.sugeridos_lista ?? null }));
      toast.exito('Retiraste tu oferta');
    } catch (e) {
      toast.error('No se pudo retirar', messageFromError(e, 'Intenta de nuevo.'));
    }
  }

  async function enviarLista(lineas: LineaLista[], nota: string) {
    try {
      const r = await ofrecerConsulta(token, negocioId, id, lineas, nota);
      setConsulta(r.consulta);
      toast.exito(r.message);
      navigation.goBack();
    } catch (e) {
      cargar();
      throw new Error(messageFromError(e, 'No pudimos enviar tu cotización. Intenta de nuevo.'));
    }
  }

  return (
    <View style={styles.fondo}>
      <ScrollTeclado contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
        <View style={styles.tarjeta}>
          <View style={styles.fila}>
            <Text style={styles.meta}>
              Barrio {consulta.barrio ?? '—'} · a {distanciaTexto(consulta.distancia_m)}
            </Text>
            <Text style={styles.reloj}>{abierta ? restanteTexto(segundos) : 'Cerrada'}</Text>
          </View>
          <Text style={styles.texto}>🛒 Lista de {consulta.datos.lista?.length ?? 0} producto{consulta.datos.lista?.length === 1 ? '' : 's'}</Text>
          <Text style={styles.ayuda}>{consulta.texto}</Text>
          {abierta && (
            <Text style={styles.ofertasVan}>
              {consulta.ofertas} oferta{consulta.ofertas === 1 ? '' : 's'} hasta ahora · la persona las ve en el orden en que llegan.
            </Text>
          )}
        </View>

        {consulta.estado === 'te_eligieron' && (
          <FadeInView>
            <PressableScale
              style={styles.elegida}
              onPress={() => consulta.pedido_id && navigation.navigate('ComercioPedidoDetalle', { pedidoId: consulta.pedido_id, negocioId })}>
              <Icon name="check" size={20} color={c.success} />
              <Text style={styles.elegidaTxt}>¡Te eligieron! Ver el pedido ›</Text>
            </PressableScale>
          </FadeInView>
        )}
        {consulta.estado === 'eligio_otra' && <Text style={styles.cerrada}>La persona eligió otra oferta. ¡Gracias por responder!</Text>}
        {!abierta && consulta.estado === 'abierta' && <Text style={styles.cerrada}>Se acabó el tiempo para ofrecer.</Text>}
        {consulta.estado === 'cerrada' && <Text style={styles.cerrada}>Esta lista ya se cerró.</Text>}
        {abierta && consulta.llena && !miPendiente && <Text style={styles.cerrada}>Esta persona ya recibió todas las ofertas que caben.</Text>}
        {consulta.mi_oferta?.estado === 'reportada' && <Text style={styles.cerrada}>La persona reportó tu oferta.</Text>}

        {puedeOfrecer && (
          <CotizarLista
            consulta={consulta}
            domicilio={domicilio}
            minutos={minutos}
            miPendiente={miPendiente}
            onEnviar={enviarLista}
            onNoLaTengo={noLoTengo}
            onRetirar={retirar}
          />
        )}
      </ScrollTeclado>
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  fondo: { flex: 1, backgroundColor: c.bg },
  contenido: { padding: 16, paddingBottom: 48, gap: 10 },
  tarjeta: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 14, gap: 10, ...shadow.soft },
  fila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  meta: { flex: 1, color: c.muted, fontFamily: font.regular, fontSize: 12 },
  reloj: { color: c.goldText, fontFamily: font.bold, fontSize: 14 },
  texto: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 18, lineHeight: 24 },
  ofertasVan: { color: c.muted, fontFamily: font.regular, fontSize: 12 },
  elegida: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.successSoft, borderRadius: radius.lg, padding: 14 },
  elegidaTxt: { color: c.success, fontFamily: font.bold, fontSize: 15 },
  cerrada: { color: c.muted, fontFamily: font.medium, fontSize: 14, textAlign: 'center', paddingVertical: 8 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 13 },
  // Como `campo`, pero el borde y el fondo los pone BordeDestello.
}));
