/**
 * Un viaje programado. Quien viaja ve cuándo y de dónde sale, el conductor y su
 * vehículo, cuántos cupos quedan, y aparta los suyos (o los cambia o los
 * suelta mientras no haya salido). El conductor ve quiénes van, los llama y
 * marca «Ya salimos» y «Terminar», o cancela y se les avisa. Al llegar, los
 * dos se califican. Si el conductor también vuelve, desde aquí se va al regreso
 * (o él lo publica con lo mismo de la ida). Desde que salen, quienes van
 * comparten un enlace para que la familia los siga en vivo.
 */
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Share, Text, TextInput, View } from 'react-native';
import { apartarCupos, avanzarSalida, calificarSalida, cancelarSalida, getSalida, pararSerieSalida, Salida, soltarCupos } from '../api';
import { useAuth } from '../AuthContext';
import { PressableScale } from '../components/anim';
import BotonesContacto from '../components/BotonesContacto';
import { useConfirmar } from '../components/Confirmacion';
import ErrorCarga from '../components/ErrorCarga';
import { ScrollTeclado } from '../components/EspacioTeclado';
import Icon, { IconName } from '../components/Icon';
import InfoConCuenta from '../components/InfoConCuenta';
import CargaMascota from '../components/mascota/CargaMascota';
import { AvisoPago, ElegirEstrellas, FotoVehiculo, TarjetaConductor } from '../components/PiezasViaje';
import { PuntosCupos } from '../components/TarjetaSalida';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { cuandoTexto, cuposTexto, diaDe, esCarga, estadoSalida, repiteTexto, restantesTexto, rutaTexto, totalTexto } from '../salidas';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { useCompartirUbicacion } from '../ubicacion';
import { useExigirCuenta } from '../useExigirCuenta';
import { useLectura } from '../useLectura';
import { usePolling } from '../usePolling';
import { mensajeCompartirSalida, pesos, primerNombre } from '../viajes';

type Props = NativeStackScreenProps<RootStackParamList, 'Salida'>;

export default function SalidaScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const confirmar = useConfirmar();
  const exigirCuenta = useExigirCuenta();
  const { auth } = useAuth();
  const token = auth?.token ?? '';
  const [s, setS] = useState<Salida | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [elegidos, setElegidos] = useState<number | null>(null);
  const [notas, setNotas] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const cargar = useCallback(() => {
    getSalida(token, id)
      .then(r => {
        setS(r);
        setError(null);
      })
      .catch(e => setError(messageFromError(e)));
  }, [token, id]);
  useLectura(cargar, [cargar]);
  usePolling(cargar, 30000, ['salidas']);

  // En la carretera el conductor comparte por dónde va (también con la app cerrada). Apagarlo le toca a RastreoConductor.
  useCompartirUbicacion(token, auth?.user.id ?? 0, s?.soy_conductor && s.estado === 'en_camino' && s.seguimiento ? true : null, motivo =>
    toast.error(motivo === 'permiso' ? 'Activa tu ubicación' : 'Enciende el GPS', 'Así las familias de quienes llevas ven por dónde van.'),
  );

  async function hacer(accion: () => Promise<{ salida: Salida; message?: string }>, titulo: string) {
    if (enviando) return;
    setEnviando(true);
    try {
      const r = await accion();
      setS(r.salida);
      setElegidos(null);
      setNotas(null);
      toast.exito(titulo, r.message === titulo ? undefined : r.message);
    } catch (e) {
      toast.error('No se pudo', messageFromError(e));
      cargar();
    } finally {
      setEnviando(false);
    }
  }

  if (!s) {
    return <View style={styles.centro}>{error ? <ErrorCarga mensaje={error} reintentar={cargar} /> : <CargaMascota accion="ruta" texto="Abriendo el viaje" />}</View>;
  }

  const carga = esCarga(s);
  const mia = s.mi_reserva?.estado === 'confirmada' ? s.mi_reserva : null;
  // Los míos también cuentan: si está lleno puedo quedarme con los que tengo.
  const maximo = s.restantes + (mia?.cupos ?? 0);
  const cupos = Math.min(Math.max(1, elegidos ?? mia?.cupos ?? 1), Math.max(1, maximo));
  const nota = notas ?? mia?.notas ?? '';
  const cambio = !mia || cupos !== mia.cupos || nota.trim() !== (mia.notas ?? '');
  // El servidor deja marcar la salida desde una hora antes.
  const puedeSalir = Date.now() >= Date.parse(s.sale_at) - 3_600_000;
  const faltaCarga = carga && !nota.trim();

  function apartar() {
    if (!exigirCuenta('Para apartar cupos entra con tu celular o crea tu cuenta: el conductor necesita cómo llamarte.')) return;
    hacer(() => apartarCupos(token, id, cupos, nota.trim() || null), mia ? 'Cambiaste tus cupos' : `Apartaste ${cuposTexto(cupos, carga)}`);
  }

  function soltar() {
    confirmar({
      icono: 'alerta',
      titulo: '¿Ya no vas?',
      texto: 'Se liberan tus cupos y le avisamos al conductor.',
      textoBoton: 'Soltar mis cupos',
      textoCancelar: 'Sí voy',
      peligro: true,
      accion: () => hacer(() => soltarCupos(token, id), 'Listo'),
    });
  }

  function pararSerie() {
    confirmar({
      icono: 'alerta',
      titulo: '¿Dejar de repetirlo?',
      texto: 'No se publican más. Los que ya tienen gente siguen en pie, y los demás se quitan.',
      textoBoton: 'Dejar de repetirlo',
      textoCancelar: 'Volver',
      peligro: true,
      accion: async () => {
        try {
          const r = await pararSerieSalida(token, s!.serie!.id);
          toast.exito('Dejó de repetirse', r.message);
          // Si nadie lo había apartado, este también se quitó.
          if (s!.apartados) cargar();
          else navigation.goBack();
        } catch (e) {
          toast.error('No se pudo', messageFromError(e));
        }
      },
    });
  }

  function publicarRegreso() {
    navigation.push('PublicarSalida', {
      inicial: { origen: s!.destino, destino: s!.origen, fecha: diaDe(s!.sale_at), cupos: s!.cupos, precio: s!.precio_cupo, notas: s!.notas ?? undefined, dias: s!.serie?.dias, regreso: true },
    });
  }

  function cancelar() {
    confirmar({
      icono: 'alerta',
      titulo: '¿Cancelar este viaje?',
      texto: s!.apartados ? 'Les avisamos a quienes ya apartaron para que busquen otro.' : 'Deja de verse en la lista.',
      textoBoton: 'Cancelar el viaje',
      textoCancelar: 'Volver',
      peligro: true,
      accion: () => hacer(() => cancelarSalida(token, id), 'Viaje cancelado'),
    });
  }

  return (
    <ScrollTeclado style={styles.container} contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
      <Text style={styles.cuando}>{cuandoTexto(s.sale_at)}</Text>
      <Text style={styles.ruta}>{rutaTexto(s)}</Text>

      {s.estado !== 'programada' && (
        <View style={[styles.estado, { backgroundColor: s.estado === 'cancelada' ? c.dangerSoft : c.successSoft }]}>
          <Text style={styles.estadoTitulo}>{estadoSalida[s.estado]}</Text>
          {!!s.motivo_cancelacion && <Text style={styles.estadoTexto}>{s.motivo_cancelacion}</Text>}
        </View>
      )}

      {s.estado === 'en_camino' && !!s.seguimiento && (
        <View style={styles.tarjeta}>
          <Text style={styles.titulo}>{carga ? 'Que vean por dónde va' : 'Que tu familia vea por dónde vas'}</Text>
          <Text style={styles.estadoTexto}>Mándales el enlace: lo abren sin instalar nada. En la carretera puede perderse la señal por ratos.</Text>
          <PressableScale style={styles.boton} onPress={() => Share.share({ message: mensajeCompartirSalida(s) }).catch(() => {})} accessibilityRole="button">
            <Text style={styles.botonTxt}>Compartir en vivo</Text>
          </PressableScale>
        </View>
      )}

      {/* Al llegar, lo primero: cómo les fue. */}
      {s.estado === 'terminada' && !!mia && !!s.conductor && (
        <View style={styles.tarjeta}>
          <Text style={styles.califica}>{mia.mis_estrellas ? '¡Gracias por calificar!' : `¿Cómo te fue con ${primerNombre(s.conductor.nombre)}?`}</Text>
          <ElegirEstrellas valor={mia.mis_estrellas ?? null} disabled={enviando} onCambiar={n => hacer(() => calificarSalida(token, id, n), '¡Gracias por calificar!')} />
        </View>
      )}

      <View style={styles.tarjeta}>
        {s.limitado ? (
          <InfoConCuenta que="el precio y el punto de encuentro" style={styles.conCuenta} />
        ) : (
          <>
            <Dato icono="ubicacion" titulo="Se encuentran en" texto={s.punto_encuentro} />
            <Dato icono="efectivo" titulo={carga ? 'Cada espacio' : 'Cada cupo'} texto={pesos(s.precio_cupo)} />
          </>
        )}
        {!!s.notas && <Dato icono="sobre" titulo="El conductor dice" texto={s.notas} />}
        {s.estado === 'programada' && (
          <View style={styles.quedan}>
            <Text style={[styles.quedanTxt, { color: s.restantes ? c.success : c.muted }]}>{restantesTexto(s)}</Text>
            <PuntosCupos total={s.cupos} apartados={s.apartados} />
          </View>
        )}
      </View>

      {!s.soy_conductor && !!s.conductor && (
        <View style={styles.tarjeta}>
          <TarjetaConductor conductor={s.conductor} />
          {!!s.conductor.foto_vehiculo && (
            <View style={styles.foto}>
              <FotoVehiculo conductor={s.conductor} />
            </View>
          )}
          <BotonesContacto telefono={s.conductor.telefono} mensaje={`Hola, aparté ${cuposTexto(mia?.cupos ?? 1, carga)} en tu viaje ${rutaTexto(s)} (${cuandoTexto(s.sale_at)}).`} />
        </View>
      )}

      {/* Apartar, cambiar o soltar mis cupos. */}
      {!s.soy_conductor && s.abierta && maximo > 0 && (
        <View style={styles.tarjeta}>
          <Text style={styles.titulo}>{mia ? `Apartaste ${cuposTexto(mia.cupos, carga)}` : carga ? '¿Cuántos espacios necesitas?' : '¿Cuántos cupos apartas?'}</Text>
          <View style={styles.contador}>
            <Boton icono="menos" etiqueta="Quitar uno" off={cupos <= 1} onPress={() => setElegidos(cupos - 1)} />
            <Text style={styles.numero} accessibilityLabel={cuposTexto(cupos, carga)}>
              {cupos}
            </Text>
            <Boton icono="mas" etiqueta="Agregar uno" off={cupos >= maximo} onPress={() => setElegidos(cupos + 1)} />
          </View>
          <TextInput
            style={styles.campo}
            value={nota}
            onChangeText={setNotas}
            placeholder={carga ? '¿Qué vas a llevar? (ej.: una nevera y 3 cajas)' : 'Algo que deba saber (opcional): llevo una maleta'}
            placeholderTextColor={c.muted}
            maxLength={200}
            multiline
            accessibilityLabel={carga ? 'Qué vas a llevar' : 'Nota para el conductor'}
          />
          <AvisoPago texto={`Le pagas ${s.limitado ? '' : `${totalTexto(s, cupos)} `}directo al conductor, en efectivo o por transferencia.`} />
          {cambio && (
            <PressableScale style={[styles.boton, faltaCarga && styles.off]} onPress={apartar} disabled={enviando || faltaCarga} accessibilityRole="button">
              {enviando ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.botonTxt}>{mia ? 'Guardar el cambio' : `Apartar ${cuposTexto(cupos, carga)}`}</Text>}
            </PressableScale>
          )}
        </View>
      )}
      {!s.soy_conductor && s.abierta && maximo <= 0 && <Text style={styles.lleno2}>Este viaje ya se llenó. Mira otro día u otro carro.</Text>}
      {!!mia && s.estado === 'programada' && (
        <PressableScale style={styles.soltar} onPress={soltar} disabled={enviando}>
          <Text style={styles.peligro}>Ya no voy: soltar mis cupos</Text>
        </PressableScale>
      )}

      {/* El regreso: quien va lo aparta; el conductor lo ve o lo publica. */}
      {!!s.regreso && (
        <PressableScale style={styles.regreso} scaleTo={0.98} onPress={() => navigation.push('Salida', { id: s.regreso!.id })} accessibilityRole="button">
          <Icon name="refrescar" size={20} color={c.goldText} />
          <View style={styles.lleno}>
            <Text style={styles.regresoTitulo}>{s.soy_conductor ? 'Tu regreso' : `También vuelve a ${s.origen}`}</Text>
            <Text style={styles.datoTitulo}>{`${cuandoTexto(s.regreso.sale_at)} · ${restantesTexto({ ...s, ...s.regreso })}`}</Text>
          </View>
          <Icon name="chevron" size={16} color={c.chevron} />
        </PressableScale>
      )}
      {s.soy_conductor && !s.regreso && s.origen !== s.destino && (s.estado === 'programada' || s.estado === 'en_camino') && (
        <PressableScale style={styles.regreso} scaleTo={0.98} onPress={publicarRegreso} accessibilityRole="button">
          <Icon name="refrescar" size={20} color={c.goldText} />
          <View style={styles.lleno}>
            <Text style={styles.regresoTitulo}>Publicar el regreso</Text>
            <Text style={styles.datoTitulo}>{`${s.destino} → ${s.origen}, con los mismos cupos y precio`}</Text>
          </View>
          <Icon name="chevron" size={16} color={c.chevron} />
        </PressableScale>
      )}

      {!!s.serie && (
        <View style={styles.serie}>
          <Icon name="calendario" size={20} color={c.goldText} />
          <View style={styles.lleno}>
            <Text style={styles.regresoTitulo}>Se repite {repiteTexto(s.serie.dias)}</Text>
            <PressableScale onPress={pararSerie} hitSlop={10} accessibilityRole="button">
              <Text style={styles.pararTxt}>Dejar de repetirlo</Text>
            </PressableScale>
          </View>
        </View>
      )}

      {/* Lo del conductor: quiénes van y los pasos del viaje. */}
      {s.soy_conductor && (
        <>
          <Text style={styles.seccion}>{s.pasajeros.length ? `${s.estado === 'terminada' ? 'Fueron' : 'Van'} ${cuposTexto(s.apartados, carga)}` : 'Nadie ha apartado todavía'}</Text>
          {!s.pasajeros.length && s.estado === 'programada' && <Text style={styles.estadoTexto}>Te avisamos apenas alguien aparte.</Text>}
          {s.pasajeros.map(p => (
            <View key={p.id} style={styles.tarjeta}>
              <View style={styles.pasajero}>
                <Text style={[styles.titulo, styles.lleno]}>{p.nombre}</Text>
                <Text style={styles.pasajeroCupos}>{cuposTexto(p.cupos, carga)}</Text>
              </View>
              {!!p.notas && <Text style={styles.estadoTexto}>{p.notas}</Text>}
              <Text style={styles.paga}>{s.estado === 'terminada' ? 'Pagó' : 'Paga'} {totalTexto(s, p.cupos)}</Text>
              {s.estado === 'terminada' && (
                <>
                  <Text style={styles.califica}>{p.mis_estrellas ? 'Ya lo calificaste' : `¿Cómo te fue con ${primerNombre(p.nombre)}?`}</Text>
                  <ElegirEstrellas valor={p.mis_estrellas ?? null} disabled={enviando} onCambiar={n => hacer(() => calificarSalida(token, id, n, p.id), '¡Gracias por calificar!')} />
                </>
              )}
              <BotonesContacto telefono={p.telefono} mensaje={`Hola, soy el conductor de tu viaje ${rutaTexto(s)} (${cuandoTexto(s.sale_at)}).`} />
            </View>
          ))}
          {s.estado === 'programada' && !puedeSalir && <Text style={styles.espera}>Desde una hora antes podrás marcar aquí que ya salieron.</Text>}
          {((s.estado === 'programada' && puedeSalir) || s.estado === 'en_camino') && (
            <PressableScale
              style={styles.boton}
              disabled={enviando}
              accessibilityRole="button"
              onPress={() => (s.estado === 'programada' ? hacer(() => avanzarSalida(token, id, 'salir'), 'Buen viaje') : hacer(() => avanzarSalida(token, id, 'terminar'), 'Viaje terminado'))}>
              {enviando ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.botonTxt}>{s.estado === 'programada' ? 'Ya salimos' : 'Terminar viaje'}</Text>}
            </PressableScale>
          )}
          {s.estado === 'programada' && (
            <PressableScale style={styles.soltar} onPress={cancelar} disabled={enviando}>
              <Text style={styles.peligro}>Cancelar este viaje</Text>
            </PressableScale>
          )}
        </>
      )}
    </ScrollTeclado>
  );
}

function Dato({ icono, titulo, texto }: { icono: IconName; titulo: string; texto: string }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.dato}>
      <Icon name={icono} size={20} color={c.goldText} />
      <View style={styles.lleno}>
        <Text style={styles.datoTitulo}>{titulo}</Text>
        <Text style={styles.datoTxt}>{texto}</Text>
      </View>
    </View>
  );
}

function Boton({ icono, etiqueta, off, onPress }: { icono: IconName; etiqueta: string; off: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <PressableScale style={[styles.redondo, off && styles.off]} onPress={onPress} disabled={off} accessibilityRole="button" accessibilityLabel={etiqueta} accessibilityState={{ disabled: off }}>
      <Icon name={icono} size={22} color={c.textStrong} strokeWidth={2.4} />
    </PressableScale>
  );
}

const useStyles = makeStyles(c => ({
  container: { flex: 1, backgroundColor: c.bg },
  contenido: { padding: 16, paddingBottom: 40 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: c.bg },
  lleno: { flex: 1 },
  cuando: { color: c.goldText, fontFamily: font.bold, fontSize: 16 },
  ruta: { color: c.textStrong, fontFamily: font.display, fontSize: 25, lineHeight: 32, marginTop: 2 },
  estado: { marginTop: 14, padding: 14, borderRadius: radius.md },
  estadoTitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 16 },
  estadoTexto: { color: c.text, fontFamily: font.regular, fontSize: 14, lineHeight: 20, marginTop: 4 },
  tarjeta: { marginTop: 14, padding: 16, borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
  conCuenta: { marginBottom: 12 },
  dato: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  datoTitulo: { color: c.muted, fontFamily: font.regular, fontSize: 13 },
  datoTxt: { color: c.textStrong, fontFamily: font.semibold, fontSize: 16, marginTop: 1 },
  quedan: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.border },
  quedanTxt: { fontFamily: font.bold, fontSize: 16 },
  foto: { marginTop: 12 },
  titulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 17 },
  califica: { color: c.textStrong, fontFamily: font.bold, fontSize: 17, textAlign: 'center', marginTop: 8 },
  contador: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 26, marginVertical: 14 },
  numero: { minWidth: 48, textAlign: 'center', color: c.textStrong, fontFamily: font.display, fontSize: 38 },
  redondo: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, borderColor: c.borderStrong, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.35 },
  campo: { minHeight: 52, marginBottom: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.md, borderWidth: 1, borderColor: c.borderStrong, color: c.textStrong, fontFamily: font.medium, fontSize: 15, backgroundColor: c.surface },
  regreso: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14, padding: 14, borderRadius: radius.md, backgroundColor: c.accentSoft },
  serie: { flexDirection: 'row', gap: 12, marginTop: 14, padding: 14, borderRadius: radius.md, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border },
  pararTxt: { color: c.danger, fontFamily: font.semibold, fontSize: 14, marginTop: 6 },
  regresoTitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 16 },
  boton: { alignItems: 'center', justifyContent: 'center', marginTop: 14, paddingVertical: 15, borderRadius: radius.md, backgroundColor: c.brand },
  botonTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
  lleno2: { color: c.muted, fontFamily: font.medium, fontSize: 15, textAlign: 'center', marginTop: 18 },
  soltar: { alignItems: 'center', paddingVertical: 14, marginTop: 10 },
  peligro: { color: c.danger, fontFamily: font.semibold, fontSize: 15 },
  seccion: { color: c.textStrong, fontFamily: font.display, fontSize: 18, marginTop: 24 },
  espera: { color: c.muted, fontFamily: font.regular, fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 16 },
  pasajero: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pasajeroCupos: { color: c.goldText, fontFamily: font.bold, fontSize: 15 },
  paga: { color: c.success, fontFamily: font.semibold, fontSize: 14, marginTop: 4 },
}));
