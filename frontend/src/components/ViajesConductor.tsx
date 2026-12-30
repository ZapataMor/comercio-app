/**
 * Los viajes del conductor, en su pantalla de inicio (ConductorScreen):
 *
 *  - ViajeEnCurso: a quién lleva ahora, de dónde a dónde y cuánto le paga.
 *  - AvisoProximoViaje: el recordatorio del próximo, en «Solicitudes».
 *  - ViajesProgramados: el próximo con todo a la vista (punto de encuentro,
 *    quiénes van, cuánto recibe) y los demás en corto, con publicar otro.
 *  - UltimosViajes: los que ya terminó.
 */
import React, { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { getHistorialViajes, EsperaSalida, getMisSalidas, Salida, Viaje } from '../api';
import { useAuth } from '../AuthContext';
import { navigationRef } from '../RootNavigation';
import { cuandoTexto, cuposTexto, esCarga, estadoSalida, recordatorioTexto, restantesTexto, rutaTexto, totalTexto } from '../salidas';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useLecturaEnFoco } from '../useLectura';
import { usePolling } from '../usePolling';
import { estadoTexto, pesos, primerNombre, vehiculo } from '../viajes';
import { PressableScale } from './anim';
import EsperanViaje from './EsperanViaje';
import Icon, { IconName } from './Icon';
import TarjetaSalida, { PuntosCupos } from './TarjetaSalida';

const abrirSalida = (id: number) => navigationRef.navigate('Salida', { id });
const abrirViaje = (id: number) => navigationRef.navigate('Viaje', { id });

export function ViajeEnCurso({ viaje: v }: { viaje: Viaje }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <PressableScale style={styles.enCurso} scaleTo={0.98} onPress={() => abrirViaje(v.id)} accessibilityRole="button" accessibilityLabel={`Tu viaje en curso hacia ${v.destino.texto}`}>
      <View style={styles.fila}>
        <Icon name={vehiculo(v.vehiculo).icono} size={24} color={c.onAccent} />
        <Text style={[styles.enCursoTitulo, styles.lleno]}>{estadoTexto(v).titulo}</Text>
        <Text style={styles.enCursoTitulo}>{pesos(v.precio_final ?? v.precio_ofrecido)}</Text>
      </View>
      <Text style={styles.enCursoTxt}>Recoges en {v.origen.texto}</Text>
      <Text style={styles.enCursoTxt}>Llevas a {v.destino.texto}</Text>
      <Text style={styles.enCursoAbrir}>Toca para ver el viaje</Text>
    </PressableScale>
  );
}

export type Publicados = { salidas: Salida[]; esperan: EsperaSalida[] };

/** Los viajes con fecha y cupos que publicó y no han terminado, y quién espera otros (null: cargando). */
export function useViajesPublicados(activo: boolean): Publicados | null {
  const { auth } = useAuth();
  const token = auth!.token;
  const [salidas, setSalidas] = useState<Publicados | null>(null);
  const cargar = useCallback(() => {
    if (!activo) return;
    getMisSalidas(token)
      .then(r => setSalidas({ salidas: r.publicadas.filter(s => s.estado === 'programada' || s.estado === 'en_camino'), esperan: r.esperan ?? [] }))
      .catch(() => {});
  }, [token, activo]);
  useLecturaEnFoco(cargar);
  usePolling(cargar, 60000, ['salidas']);
  return salidas;
}

/** En «Solicitudes», un recordatorio de su próximo viaje: que no se le pase. */
export function AvisoProximoViaje({ salidas }: { salidas: Salida[] | null }) {
  const { c } = useTheme();
  const styles = useStyles();
  const s = salidas?.[0];
  if (!s) return null;
  return (
    <PressableScale style={styles.avisoProximo} onPress={() => abrirSalida(s.id)} accessibilityRole="button">
      <Icon name="calendario" size={20} color={c.goldText} />
      <Text style={[styles.avisoProximoTxt, styles.lleno]}>{recordatorioTexto(s)}</Text>
      <Icon name="chevron" size={16} color={c.chevron} />
    </PressableScale>
  );
}

/** Los que se repiten cada semana son muchos: sin esto, publicar quedaba muy abajo. */
const A_LA_VISTA = 2;

/** La pestaña «Programados»: el próximo, los demás y publicar otro. */
export function ViajesProgramados({ publicados }: { publicados: Publicados | null }) {
  const { c } = useTheme();
  const styles = useStyles();
  const salidas = publicados?.salidas;
  const [proximo, ...otros] = salidas ?? [];
  const [todos, setTodos] = useState(false);
  return (
    <>
      {!!proximo && (
        <>
          <Text style={styles.seccion}>{proximo.estado === 'en_camino' ? 'Tu viaje de ahora' : 'Tu próximo viaje'}</Text>
          <Proximo salida={proximo} />
        </>
      )}
      {otros.length > 0 && (
        <>
          <Text style={styles.seccion}>Después</Text>
          {(todos ? otros : otros.slice(0, A_LA_VISTA)).map(s => (
            <TarjetaSalida key={s.id} salida={s} onPress={() => abrirSalida(s.id)} />
          ))}
          {!todos && otros.length > A_LA_VISTA && (
            <PressableScale style={styles.verTodos} onPress={() => setTodos(true)} accessibilityRole="button">
              <Text style={styles.verTodosTxt}>{`Ver los otros ${otros.length - A_LA_VISTA}`}</Text>
            </PressableScale>
          )}
        </>
      )}
      {salidas?.length === 0 && (
        <>
          <Text style={styles.seccion}>Tus viajes programados</Text>
          <Text style={styles.ayuda}>Publica cuándo sales y cuántos cupos llevas: la gente los aparta desde la app.</Text>
        </>
      )}
      <PressableScale style={styles.publicar} onPress={() => navigationRef.navigate('PublicarSalida')} accessibilityRole="button">
        <Icon name="mas" size={20} color={c.onBrand} strokeWidth={2.4} />
        <Text style={styles.publicarTxt}>Publicar un viaje</Text>
      </PressableScale>
      <EsperanViaje esperan={publicados?.esperan ?? []} />
    </>
  );
}

function Proximo({ salida: s }: { salida: Salida }) {
  const { c } = useTheme();
  const styles = useStyles();
  const carga = esCarga(s);
  return (
    <PressableScale style={styles.tarjeta} scaleTo={0.98} onPress={() => abrirSalida(s.id)} accessibilityRole="button" accessibilityLabel={`${rutaTexto(s)}, ${cuandoTexto(s.sale_at)}. ${restantesTexto(s)}`}>
      <Text style={styles.cuando}>{s.estado === 'en_camino' ? estadoSalida.en_camino : cuandoTexto(s.sale_at)}</Text>
      <Text style={styles.ruta}>{rutaTexto(s)}</Text>
      <Dato icono="ubicacion" texto={s.punto_encuentro} />
      <Dato icono="efectivo" texto={s.apartados ? `Recibes ${totalTexto(s, s.apartados)}` : `${pesos(s.precio_cupo)} cada ${carga ? 'espacio' : 'cupo'}`} />
      <View style={styles.cupos}>
        <Text style={[styles.cuposTxt, { color: s.restantes ? c.success : c.textStrong }]}>{restantesTexto(s)}</Text>
        <PuntosCupos total={s.cupos} apartados={s.apartados} />
      </View>
      {s.pasajeros.length === 0 ? (
        <Text style={styles.ayuda}>Nadie ha apartado todavía. Te avisamos apenas alguien lo haga.</Text>
      ) : (
        s.pasajeros.map(p => (
          <View key={p.id} style={styles.pasajero}>
            <Icon name="usuario" size={18} color={c.muted} />
            <View style={styles.lleno}>
              <Text style={styles.pasajeroNombre}>{p.nombre}</Text>
              {!!p.notas && <Text style={styles.pasajeroNota}>{p.notas}</Text>}
            </View>
            <Text style={styles.pasajeroCupos}>{cuposTexto(p.cupos, carga)}</Text>
          </View>
        ))
      )}
    </PressableScale>
  );
}

function Dato({ icono, texto }: { icono: IconName; texto: string }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.fila, styles.dato]}>
      <Icon name={icono} size={18} color={c.goldText} />
      <Text style={[styles.datoTxt, styles.lleno]}>{texto}</Text>
    </View>
  );
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function UltimosViajes() {
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth!.token;
  const [viajes, setViajes] = useState<Viaje[]>([]);
  const cargar = useCallback(() => {
    getHistorialViajes(token)
      .then(vs => setViajes(vs.filter(v => v.soy === 'conductor' && v.estado === 'terminado').slice(0, 5)))
      .catch(() => {});
  }, [token]);
  useLecturaEnFoco(cargar);

  if (!viajes.length) return null;
  return (
    <>
      <Text style={styles.seccion}>Los últimos que hiciste</Text>
      {viajes.map(v => {
        const d = v.terminado_at ? new Date(v.terminado_at) : null;
        return (
          <PressableScale key={v.id} style={styles.ultimo} onPress={() => abrirViaje(v.id)} accessibilityRole="button">
            <View style={styles.lleno}>
              <Text style={styles.pasajeroNombre} numberOfLines={1}>
                {v.pasajero ? `${primerNombre(v.pasajero.nombre)} · ` : ''}
                {v.destino.texto}
              </Text>
              {!!d && <Text style={styles.pasajeroNota}>{`${d.getDate()} ${MESES[d.getMonth()]}`}</Text>}
            </View>
            <Text style={styles.ultimoPrecio}>{pesos(v.precio_final ?? v.precio_ofrecido)}</Text>
            <Icon name="chevron" size={16} color={c.chevron} />
          </PressableScale>
        );
      })}
    </>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  lleno: { flex: 1 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  seccion: { color: c.textStrong, fontFamily: font.display, fontSize: 18, marginTop: 22 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 14, lineHeight: 20, marginTop: 6 },
  avisoProximo: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12, padding: 14, borderRadius: radius.md, backgroundColor: c.accentSoft },
  avisoProximoTxt: { color: c.textStrong, fontFamily: font.semibold, fontSize: 15, lineHeight: 21 },
  enCurso: { marginTop: 14, padding: 16, borderRadius: radius.lg, backgroundColor: c.accent, ...shadow.gold },
  enCursoTitulo: { color: c.onAccent, fontFamily: font.display, fontSize: 18 },
  enCursoTxt: { color: c.onAccent, fontFamily: font.medium, fontSize: 15, lineHeight: 21, marginTop: 6 },
  enCursoAbrir: { color: c.onAccent, fontFamily: font.bold, fontSize: 14, marginTop: 10 },
  tarjeta: { marginTop: 12, padding: 16, borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, ...shadow.low },
  cuando: { color: c.goldText, fontFamily: font.bold, fontSize: 15 },
  ruta: { color: c.textStrong, fontFamily: font.display, fontSize: 21, lineHeight: 28, marginTop: 1 },
  dato: { marginTop: 10 },
  datoTxt: { color: c.text, fontFamily: font.semibold, fontSize: 15 },
  cupos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.border },
  cuposTxt: { fontFamily: font.bold, fontSize: 15 },
  pasajero: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  pasajeroNombre: { color: c.textStrong, fontFamily: font.semibold, fontSize: 15 },
  pasajeroNota: { color: c.muted, fontFamily: font.regular, fontSize: 13, marginTop: 1 },
  pasajeroCupos: { color: c.goldText, fontFamily: font.bold, fontSize: 14 },
  verTodos: { alignItems: 'center', paddingVertical: 14 },
  verTodosTxt: { color: c.goldText, fontFamily: font.semibold, fontSize: 16 },
  publicar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 14, paddingVertical: 14, borderRadius: radius.md, backgroundColor: c.brand },
  publicarTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
  ultimo: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10, padding: 14, borderRadius: radius.md, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
  ultimoPrecio: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
}));
