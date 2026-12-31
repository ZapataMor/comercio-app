/**
 * Transporte (Explorar → «Transporte»). Dos pestañas:
 *
 *  - Ahora: pedir un viaje en moto, motocarro, taxi, carro o camión en tres
 *    toques: a dónde, en qué, pedir. A quien nunca ha viajado se le explica.
 *    Los destinos de un toque (mi casa, hospital…) salen al abrir el buscador.
 *  - Programados: carros a otra ciudad y camiones con fecha y cupos
 *    (SalidasProgramadas).
 *
 * Lo mío va antes de las pestañas: el viaje andando, los que pedí para más tarde, el próximo que aparté y,
 * si soy conductor, el modo conductor (a los demás se les invita al final).
 * Sin cuenta también se ve; para pedir o apartar hay que entrar.
 */
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { getHistorialViajes, getMisSalidas, getViajeActual, getViajesAgendados, Salida, Viaje } from '../api';
import { useAuth } from '../AuthContext';
import { RootStackParamList } from '../navTypes';
import { cuandoTexto, cuposTexto, esCarga, rutaTexto } from '../salidas';
import { font, makeStyles, radius, useTheme } from '../theme';
import { Objetivo } from '../tutorial/Objetivo';
import { useExigirCuenta } from '../useExigirCuenta';
import { useLecturaEnFoco } from '../useLectura';
import { usePolling } from '../usePolling';
import { estadoTexto, pesos, primerNombre, VEHICULOS } from '../viajes';
import { FadeInView, PressableScale } from './anim';
import { useDesplazarCatalogo } from './BarraCatalogo';
import Icon, { IconName } from './Icon';
import { BordeDestello } from './BordeDestello';
import SalidasProgramadas from './SalidasProgramadas';
import SelectorSegmentos from './SelectorSegmentos';

type Props = { navigation: NativeStackNavigationProp<RootStackParamList> };

const PASOS: { icono: IconName; titulo: string; texto: string }[] = [
  { icono: 'ubicacion', titulo: 'Toca a dónde vas', texto: 'Te recogemos donde estás.' },
  { icono: 'moto', titulo: 'Elige en qué te vas', texto: 'Cada vehículo ya dice cuánto cuesta.' },
  { icono: 'check', titulo: 'Toca «Pedir»', texto: 'El primer conductor que acepte va por ti.' },
];

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function fechaCorta(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getDate()} ${MESES[d.getMonth()]}`;
}

export default function ExplorarTransporte({ navigation }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { alDesplazar, espacioAbajo } = useDesplazarCatalogo();
  const { auth } = useAuth();
  const token = auth?.token ?? '';
  const exigirCuenta = useExigirCuenta();
  const [actual, setActual] = useState<Viaje | null>(null);
  // null: todavía no se sabe (para no mostrar la explicación y quitarla enseguida).
  const [recientes, setRecientes] = useState<Viaje[] | null>(token ? null : []);
  const [apartadas, setApartadas] = useState<Salida[]>([]);
  /** El programado que ya hice y no he calificado. */
  const [porCalificar, setPorCalificar] = useState<Salida | null>(null);
  /** Los que pedí para más tarde. */
  const [agendados, setAgendados] = useState<Viaje[]>([]);
  const [verTodos, setVerTodos] = useState(false);
  const [modo, setModo] = useState<'ahora' | 'programados'>('ahora');
  const esConductor = !!auth?.user.conductor;

  const cargar = useCallback(() => {
    if (!token) return;
    getViajeActual(token)
      .then(setActual)
      .catch(() => {});
    getViajesAgendados(token)
      .then(setAgendados)
      .catch(() => {});
    getHistorialViajes(token)
      .then(vs => setRecientes(vs.filter(v => v.estado === 'terminado').slice(0, 3)))
      .catch(() => {});
    getMisSalidas(token)
      .then(r => {
        setApartadas(r.apartadas.filter(s => s.estado !== 'terminada'));
        setPorCalificar(r.apartadas.filter(s => s.estado === 'terminada' && !s.mi_reserva?.mis_estrellas).pop() ?? null);
      })
      .catch(() => {});
  }, [token]);

  useLecturaEnFoco(cargar);
  usePolling(cargar, 30000, ['viajes', 'salidas']);

  function pedir(params?: RootStackParamList['PedirViaje']) {
    if (!exigirCuenta('Para pedir un viaje entra con tu celular o crea tu cuenta: el conductor necesita cómo llamarte.')) return;
    if (actual && actual.estado !== 'terminado' && actual.estado !== 'cancelado') {
      navigation.navigate('Viaje', { id: actual.id });
      return;
    }
    navigation.navigate('PedirViaje', params);
  }

  function conducir() {
    if (!exigirCuenta('Para ser conductor entra con tu celular o crea tu cuenta.')) return;
    navigation.navigate('Conductor', undefined, { pop: true });
  }

  const andando = actual && actual.estado !== 'cancelado' ? actual : null;
  /** Lo que tengo pendiente, del más próximo al más lejano: se ve el primero y los demás con un toque. */
  const mios = [
    ...agendados.map(v => ({
      clave: `v${v.id}`,
      cuando: v.programado_para!,
      icono: 'reloj' as IconName,
      titulo: cuandoTexto(v.programado_para!),
      texto: `A ${v.destino.texto} · ${v.conductor ? `va ${primerNombre(v.conductor.nombre)}` : 'buscando conductor'}`,
      abrir: () => navigation.navigate('Viaje', { id: v.id }),
    })),
    ...apartadas
      .filter(s => s.estado === 'en_camino' || s.estado === 'programada')
      .map(s => ({
        clave: `s${s.id}`,
        cuando: s.sale_at,
        icono: 'calendario' as IconName,
        titulo: s.estado === 'en_camino' ? 'Tu viaje va en camino' : cuandoTexto(s.sale_at),
        texto: `${rutaTexto(s)} · ${cuposTexto(s.mi_reserva?.cupos ?? 1, esCarga(s))}`,
        abrir: () => navigation.navigate('Salida', { id: s.id }),
      })),
  ].sort((a, b) => new Date(a.cuando).getTime() - new Date(b.cuando).getTime());
  const estado = andando ? estadoTexto(andando) : null;

  const conductor = (
    <Objetivo id="transporte.conductor">
      <PressableScale style={styles.conductor} scaleTo={0.98} onPress={conducir}>
        <View style={styles.conductorIcono}>
          <Icon name="moto" size={22} color={c.goldText} strokeWidth={2} />
        </View>
        <View style={styles.lleno}>
          <Text style={styles.conductorTitulo}>{esConductor ? 'Modo conductor' : '¿Tienes moto, motocarro, taxi o camión?'}</Text>
          <Text style={styles.conductorTexto}>
            {esConductor ? 'Conéctate y mira las solicitudes cerca de ti.' : 'Gana llevando pasajeros. Tú pones el precio y no cobramos comisión.'}
          </Text>
        </View>
        <Icon name="chevron" size={18} color={c.chevron} />
      </PressableScale>
    </Objetivo>
  );

  return (
    <ScrollView
      style={styles.container}
      // También manda en el buscador de «Sale de» / «Va para»: sin esto el primer toque solo baja el teclado.
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: espacioAbajo + 24 }}
      onScroll={alDesplazar}
      scrollEventThrottle={16}>
      <View style={styles.cabecera}>
        <Text style={styles.saludo}>En Maicao y a otros municipios</Text>
        <Text style={styles.titular}>Transporte</Text>
      </View>

      {!!andando && !!estado && (
        <FadeInView>
          <PressableScale style={styles.actual} onPress={() => navigation.navigate('Viaje', { id: andando.id })}>
            <Icon name={VEHICULOS.find(v => v.valor === andando.vehiculo)?.icono ?? 'carro'} size={22} color={c.onAccent} />
            <View style={styles.lleno}>
              <Text style={styles.actualTitulo}>{estado.titulo}</Text>
              <Text style={styles.actualTexto} numberOfLines={1}>
                {andando.estado === 'buscando' && andando.ofertas.length > 0
                  ? `${andando.ofertas.length} ${andando.ofertas.length === 1 ? 'oferta' : 'ofertas'} esperando · toca para elegir`
                  : `Hacia ${andando.destino.texto} · toca para ver`}
              </Text>
            </View>
            <Icon name="chevron" size={18} color={c.onAccent} />
          </PressableScale>
        </FadeInView>
      )}

      {modo === 'ahora' &&
        (verTodos ? mios : mios.slice(0, 1)).map(m => (
          <PressableScale key={m.clave} style={styles.proxima} scaleTo={0.98} onPress={m.abrir} accessibilityRole="button" accessibilityLabel={`${m.titulo}: ${m.texto}`}>
            <Icon name={m.icono} size={22} color={c.goldText} />
            <View style={styles.lleno}>
              <Text style={styles.proximaTitulo}>{m.titulo}</Text>
              <Text style={styles.proximaTexto} numberOfLines={1}>{m.texto}</Text>
            </View>
            <Icon name="chevron" size={18} color={c.chevron} />
          </PressableScale>
        ))}
      {modo === 'ahora' && mios.length > 1 && (
        <PressableScale style={styles.masViajes} onPress={() => setVerTodos(v => !v)} accessibilityRole="button">
          <Text style={styles.masViajesTxt}>{verTodos ? 'Ver solo el próximo' : mios.length === 2 ? 'Tienes 1 viaje más' : `Tienes ${mios.length - 1} viajes más`}</Text>
        </PressableScale>
      )}

      {!!porCalificar && (
        <PressableScale style={styles.proxima} scaleTo={0.98} onPress={() => navigation.navigate('Salida', { id: porCalificar.id })} accessibilityRole="button">
          <Icon name="estrella" size={22} color={c.goldText} />
          <View style={styles.lleno}>
            <Text style={styles.proximaTitulo}>¿Cómo te fue con {primerNombre(porCalificar.conductor?.nombre ?? 'el conductor')}?</Text>
            <Text style={styles.proximaTexto} numberOfLines={1}>
              {rutaTexto(porCalificar)} · toca para calificar
            </Text>
          </View>
          <Icon name="chevron" size={18} color={c.chevron} />
        </PressableScale>
      )}

      {esConductor && conductor}

      <Objetivo id="transporte.modos" style={styles.modos}>
        <SelectorSegmentos
          valor={modo}
          opciones={[
            { valor: 'ahora', texto: 'Ahora', icono: 'reloj', ayuda: 'pedir un viaje ya' },
            { valor: 'programados', texto: 'Programados', icono: 'calendario', ayuda: 'viajes con fecha y cupos' },
          ]}
          onCambiar={setModo}
        />
      </Objetivo>

      {modo === 'programados' ? (
        <SalidasProgramadas navigation={navigation} mias={apartadas} />
      ) : (
        <>
          <View style={styles.pedir}>
            <Text style={styles.pregunta}>¿A dónde vas?</Text>

            <Objetivo id="transporte.pedir">
              <PressableScale style={styles.buscador} scaleTo={0.98} onPress={() => pedir({ abrir: 'buscar' })} accessibilityRole="button" accessibilityLabel="Pedir un viaje: ¿A dónde vas?">
                <BordeDestello radio={29} style={styles.buscadorBorde} contenidoStyle={styles.buscadorContenido}>
                  <View style={styles.buscadorIcono}>
                    <Icon name="lupa" size={18} color={c.onAccent} strokeWidth={2.2} />
                  </View>
                  <Text style={styles.buscadorTxt}>Dirección o sitio</Text>
                  <Icon name="chevron" size={18} color={c.chevron} />
                </BordeDestello>
              </PressableScale>
            </Objetivo>
          </View>

          {/* Los vehículos: un toque y abre el pedido con ese ya elegido. */}
          <Text style={styles.seccion}>¿Qué vehículo necesitas?</Text>
          <View style={styles.vehiculos}>
            {VEHICULOS.map(v => (
              <PressableScale key={v.valor} style={styles.vehiculo} onPress={() => pedir({ vehiculo: v.valor })} accessibilityLabel={`Pedir ${v.texto}: ${v.detalle}`}>
                <View style={styles.vehiculoIcono}>
                  <Icon name={v.icono} size={28} color={c.goldText} />
                </View>
                <Text style={styles.vehiculoTxt}>{v.texto}</Text>
                <Text style={styles.vehiculoDetalle} numberOfLines={2}>
                  {v.detalle}
                </Text>
              </PressableScale>
            ))}
          </View>

          {!!recientes?.length && (
            <>
              <Text style={styles.seccion}>Tus últimos viajes</Text>
              {recientes.map(v => (
                <PressableScale key={v.id} style={styles.reciente} onPress={() => navigation.navigate('Viaje', { id: v.id })}>
                  <Icon name={VEHICULOS.find(x => x.valor === v.vehiculo)?.icono ?? 'carro'} size={20} color={c.muted} />
                  <View style={styles.lleno}>
                    <Text style={styles.recienteTxt} numberOfLines={1}>
                      {v.soy === 'conductor' ? 'Llevaste a alguien a ' : ''}
                      {v.destino.texto}
                    </Text>
                    <Text style={styles.recienteFecha}>{fechaCorta(v.terminado_at ?? v.creado_at)}</Text>
                  </View>
                  <Text style={styles.recientePrecio}>{pesos(v.precio_final ?? v.precio_ofrecido)}</Text>
                </PressableScale>
              ))}
            </>
          )}

          {recientes?.length === 0 && (
            <>
              <Text style={styles.seccion}>Así de fácil</Text>
              <View style={styles.tarjeta}>
                {PASOS.map((p, i) => (
                  <View key={p.titulo} style={[styles.paso, i > 0 && styles.pasoSeparado]}>
                    <View style={styles.pasoNumero}>
                      <Text style={styles.pasoNumeroTxt}>{i + 1}</Text>
                    </View>
                    <View style={styles.lleno}>
                      <Text style={styles.pasoTitulo}>{p.titulo}</Text>
                      <Text style={styles.pasoTexto}>{p.texto}</Text>
                    </View>
                    <Icon name={p.icono} size={20} color={c.goldText} />
                  </View>
                ))}
              </View>
            </>
          )}
        </>
      )}

      {!esConductor && conductor}
    </ScrollView>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  container: { flex: 1, backgroundColor: c.bg },
  lleno: { flex: 1 },
  cabecera: { paddingHorizontal: 20, paddingTop: 22 },
  saludo: { color: c.muted, fontFamily: font.medium, fontSize: 14, marginBottom: 2 },
  titular: { color: c.textStrong, fontFamily: font.display, fontSize: 26, lineHeight: 33 },
  // El borde y el fondo los pone BordeDestello; la sombra queda en la píldora.
  buscador: { height: 58, marginTop: 12, borderRadius: 29, backgroundColor: c.surface, ...shadow.soft },
  buscadorBorde: { flex: 1 },
  buscadorContenido: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 8.5, paddingRight: 14.5 },
  buscadorIcono: { width: 40, height: 40, borderRadius: 20, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' },
  buscadorTxt: { flex: 1, color: c.textStrong, fontFamily: font.semibold, fontSize: 17 },
  actual: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 20,
    marginTop: 16,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: c.accent,
    ...shadow.gold,
  },
  actualTitulo: { color: c.onAccent, fontFamily: font.bold, fontSize: 15 },
  actualTexto: { color: c.onAccent, fontFamily: font.medium, fontSize: 13, marginTop: 1, opacity: 0.85 },
  vehiculos: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 20, marginTop: 12 },
  vehiculo: {
    flexGrow: 1,
    flexBasis: '30%',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 6,
    borderRadius: radius.lg,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  vehiculoIcono: { width: 52, height: 52, borderRadius: 26, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  vehiculoTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 16, marginTop: 8 },
  vehiculoDetalle: { color: c.muted, fontFamily: font.regular, fontSize: 13, textAlign: 'center', marginTop: 2, lineHeight: 17 },
  seccion: { color: c.textStrong, fontFamily: font.display, fontSize: 18, marginTop: 26, marginHorizontal: 20 },
  tarjeta: { marginHorizontal: 20, marginTop: 10, padding: 16, borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
  paso: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pasoSeparado: { marginTop: 14 },
  pasoNumero: { width: 30, height: 30, borderRadius: 15, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center' },
  pasoNumeroTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 14 },
  pasoTitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 17 },
  pasoTexto: { color: c.muted, fontFamily: font.regular, fontSize: 15, marginTop: 1, lineHeight: 20 },
  conductor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 20,
    marginTop: 16,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: c.surface,
    ...shadow.soft,
  },
  modos: { marginHorizontal: 20, marginTop: 16 },
  pedir: { paddingHorizontal: 20, marginTop: 20 },
  pregunta: { color: c.textStrong, fontFamily: font.display, fontSize: 21, lineHeight: 28 },
  proxima: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 20,
    marginTop: 16,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: c.accentSoft,
  },
  masViajes: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 16 },
  masViajesTxt: { color: c.goldText, fontFamily: font.semibold, fontSize: 15 },
  proximaTitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  proximaTexto: { color: c.text, fontFamily: font.medium, fontSize: 13, marginTop: 1 },
  conductorIcono: { width: 42, height: 42, borderRadius: radius.sm, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
  conductorTitulo: { color: c.textStrong, fontFamily: font.semibold, fontSize: 15 },
  conductorTexto: { color: c.muted, fontFamily: font.regular, fontSize: 12.5, marginTop: 1, lineHeight: 17 },
  reciente: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 20,
    marginTop: 10,
    padding: 14,
    borderRadius: radius.md,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.border,
  },
  recienteTxt: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14 },
  recienteFecha: { color: c.muted, fontFamily: font.regular, fontSize: 12, marginTop: 1 },
  recientePrecio: { color: c.textStrong, fontFamily: font.bold, fontSize: 14 },
}));
