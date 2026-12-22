/**
 * Bandeja de consultas de la droguería: lo que la gente cercana pregunta
 * («Tengo cólicos») y espera respuesta, y lo que ya respondí hoy (esperando,
 * me eligieron, eligió otra). No se ve quién pregunta: solo el barrio y a qué
 * distancia está. Tocar una abre ResponderConsulta.
 */
import CargaMascota from '../components/mascota/CargaMascota';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { BandejaConsultas, ConsultaNegocio, getBandejaConsultas } from '../api';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import ErrorCarga from '../components/ErrorCarga';
import Icon from '../components/Icon';
import { ChipsDatosConsulta, cop, distanciaTexto, haceTexto, restanteTexto, useSegundosRestantes } from '../components/PiezasConsulta';
import { messageFromError } from '../formErrors';
import { useNegocio } from '../NegocioContext';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useLecturaEnFoco } from '../useLectura';
import { RESPALDO_EN_VIVO_URGENTE, temasDelNegocio, usePolling } from '../usePolling';

type Props = NativeStackScreenProps<RootStackParamList, 'ConsultasNegocio'>;

export default function ConsultasNegocioScreen({ navigation, route }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth!.token;
  const { negocio } = useNegocio();
  const negocioId = route.params?.negocioId ?? negocio?.id ?? null;
  const [bandeja, setBandeja] = useState<BandejaConsultas | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refrescando, setRefrescando] = useState(false);

  const cargar = useCallback(
    (manual = false) => {
      if (!negocioId) return;
      if (manual) setRefrescando(true);
      getBandejaConsultas(token, negocioId)
        .then(b => {
          setBandeja(b);
          setError(null);
        })
        .catch(e => setError(messageFromError(e, 'No pudimos cargar las consultas.')))
        .finally(() => setRefrescando(false));
    },
    [token, negocioId],
  );

  useLecturaEnFoco(useCallback(() => cargar(), [cargar]));
  usePolling(cargar, RESPALDO_EN_VIVO_URGENTE, temasDelNegocio(['solicitudes'], negocioId));

  if (!negocioId) {
    return (
      <View style={styles.fondo}>
        <Text style={styles.vacio}>Elige primero un negocio.</Text>
      </View>
    );
  }
  if (error && !bandeja) {
    return (
      <View style={styles.fondo}>
        <ErrorCarga serio mensaje={error} reintentar={() => cargar()} />
      </View>
    );
  }
  if (!bandeja) {
    return <CargaMascota accion="leer" texto="Abriendo consultas" icono="sobre" />;
  }

  const abrir = (s: ConsultaNegocio) => navigation.navigate('ResponderConsulta', { id: s.id, negocioId });

  return (
    <ScrollView
      style={styles.fondo}
      contentContainerStyle={styles.contenido}
      refreshControl={<RefreshControl refreshing={refrescando} onRefresh={() => cargar(true)} colors={[c.accent]} tintColor={c.accent} />}>
      {!bandeja.recibe && (
        <View style={styles.aviso}>
          <Icon name="alerta" size={16} color={c.warning} />
          <Text style={styles.avisoTxt}>Las consultas les llegan a las droguerías y las listas de mercado a los minimercados y supermercados. Revisa el tipo en Mi negocio.</Text>
        </View>
      )}
      {bandeja.recibe && !bandeja.abierto && (
        <View style={styles.aviso}>
          <Icon name="reloj" size={16} color={c.warning} />
          <Text style={styles.avisoTxt}>Tu negocio está cerrado: solo te llegan consultas nuevas mientras esté abierto.</Text>
        </View>
      )}

      <Text style={styles.seccion}>
        Esperan tu respuesta{bandeja.por_responder.length ? ` (${bandeja.por_responder.length})` : ''}
      </Text>
      {bandeja.por_responder.length === 0 ? (
        <View style={styles.vacioBox}>
          <Icon name="lista" size={22} color={c.muted} />
          <Text style={styles.vacio}>No hay consultas por responder. Te avisamos apenas alguien cerca pregunte.</Text>
        </View>
      ) : (
        bandeja.por_responder.map((s, i) => (
          <FadeInView key={s.id} delay={i * 40}>
            <TarjetaConsulta consulta={s} onPress={() => abrir(s)} />
          </FadeInView>
        ))
      )}

      {bandeja.respondidas.length > 0 && <Text style={styles.seccion}>Respondidas hoy</Text>}
      {bandeja.respondidas.map(s => (
        <TarjetaConsulta key={s.id} consulta={s} onPress={() => abrir(s)} />
      ))}
    </ScrollView>
  );
}

function TarjetaConsulta({ consulta: s, onPress }: { consulta: ConsultaNegocio; onPress: () => void }) {
  const { estadoColor } = useTheme();
  const styles = useStyles();
  const segundos = useSegundosRestantes(s.estado === 'abierta' ? s.expira_at : null);
  const estado = estadoDeMiOferta(s);
  const colores = estadoColor(estado.color);
  return (
    <PressableScale style={styles.tarjeta} onPress={onPress}>
      <View style={styles.fila}>
        <Text style={styles.meta}>
          Barrio {s.barrio ?? '—'} · a {distanciaTexto(s.distancia_m)} · {haceTexto(s.creada_at)}
        </Text>
        {s.estado === 'abierta' && <Text style={styles.reloj}>{restanteTexto(segundos)}</Text>}
      </View>
      {s.tipo === 'mercado' ? (
        <Text style={styles.texto} numberOfLines={3}>
          🛒 {s.datos.lista?.length ?? 0} producto{s.datos.lista?.length === 1 ? '' : 's'}: {s.texto}
        </Text>
      ) : (
        <>
          <Text style={styles.texto} numberOfLines={3}>«{s.texto}»</Text>
          <ChipsDatosConsulta datos={s.datos} tieneFormula={s.tiene_formula} />
        </>
      )}
      {!!s.mi_oferta?.cobertura && (
        <Text style={styles.meta}>
          Cotizaste {s.mi_oferta.cobertura.tiene} de {s.mi_oferta.cobertura.de}
        </Text>
      )}
      <View style={styles.fila}>
        <View style={[styles.badge, { backgroundColor: colores.bg }]}>
          <Text style={[styles.badgeTxt, { color: colores.fg }]}>{estado.texto}</Text>
        </View>
        <Text style={styles.ofertas}>
          {s.mi_oferta ? cop(s.mi_oferta.subtotal + (s.mi_oferta.costo_domicilio ?? 0)) + ' · ' : ''}
          {s.ofertas} oferta{s.ofertas === 1 ? '' : 's'}
        </Text>
      </View>
    </PressableScale>
  );
}

/** Cómo va mi parte en la consulta, con el color de los estados de pedido. */
function estadoDeMiOferta(s: ConsultaNegocio): { texto: string; color: string } {
  if (s.estado === 'te_eligieron') return { texto: '¡Te eligieron!', color: 'entregado' };
  if (s.estado === 'eligio_otra') return { texto: 'Eligió otra', color: 'cancelado' };
  if (s.estado === 'cerrada') return { texto: 'Se cerró', color: 'cancelado' };
  if (s.mi_oferta?.estado === 'pendiente') return { texto: 'Esperando que elija', color: 'listo' };
  if (s.llena) return { texto: 'Ya no caben ofertas', color: 'cancelado' };
  return { texto: 'Responder', color: 'pendiente' };
}

const useStyles = makeStyles((c, shadow) => ({
  fondo: { flex: 1, backgroundColor: c.bg },
  contenido: { padding: 16, paddingBottom: 48, gap: 10 },
  seccion: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 16, marginTop: 8 },
  aviso: { flexDirection: 'row', gap: 8, backgroundColor: c.warningSoft, borderRadius: radius.md, padding: 12 },
  avisoTxt: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
  vacioBox: { alignItems: 'center', gap: 8, backgroundColor: c.surface, borderRadius: radius.lg, padding: 20 },
  vacio: { color: c.muted, fontFamily: font.regular, fontSize: 14, textAlign: 'center' },
  tarjeta: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 14, gap: 8, ...shadow.soft },
  fila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  meta: { flex: 1, color: c.muted, fontFamily: font.regular, fontSize: 12 },
  reloj: { color: c.goldText, fontFamily: font.bold, fontSize: 13 },
  texto: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 16, lineHeight: 22 },
  badge: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  badgeTxt: { fontFamily: font.bold, fontSize: 12 },
  ofertas: { color: c.muted, fontFamily: font.semibold, fontSize: 12 },
}));
