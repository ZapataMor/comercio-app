/**
 * «Mi llegada» en el Inicio del trabajador (módulo Personal de Vitrina
 * Gestión): una sola tarjeta que muestra lo que toca ahora y nada más.
 *
 * - Antes de llegar: su hora de entrada, su sede y un botón grande, que se
 *   enciende media hora antes de su entrada.
 * - Ya llegó: la hora (a tiempo o cuánto tarde, sin regaños) y un botón
 *   discreto para marcar la salida. Si falta mucho para su hora de salida, le
 *   pregunta antes si ya se va (un toque sin querer le cerraría el día).
 * - Terminó: un resumen corto del día.
 * - Descansa: cuándo vuelve, y un enlace por si igual vino a trabajar.
 *
 * Si su sede lo pide (hoy.con_codigo), los botones abren la cámara para
 * escanear el código de la pantalla de la sede, en vez de marcar de una.
 *
 * Solo se muestra si el negocio lleva las llegadas (negocio.marca_llegada).
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TextInput, View } from 'react-native';
import { decirSalidaOlvidada, getMiLlegada, marcarConCodigo, marcarLlegada, marcarSalida, MiLlegada as Hoy } from '../api';
import { messageFromError } from '../formErrors';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { usePolling } from '../usePolling';
import { PressableScale } from './anim';
import EscanerQR, { codigoDeQrSede } from './EscanerQR';
import Icon from './Icon';

type Props = { token: string; negocioId: number };

/** «20 min tarde», «1 h tarde», «1 h 53 min tarde» (igual que en la web). */
export function textoTarde(minutos: number): string {
  if (minutos < 60) return `${minutos} min tarde`;
  const resto = minutos % 60;
  return `${Math.floor(minutos / 60)} h${resto ? ` ${resto} min` : ''} tarde`;
}

/** «Llegaste 7:24 a. m.» + cómo le fue con la hora. */
export function textoPuntualidad(hoy: Hoy): string | null {
  if (hoy.minutos_tarde === null) return null;
  return hoy.minutos_tarde > 0 ? textoTarde(hoy.minutos_tarde) : 'A tiempo';
}

/** «17:30» → «5:30 p. m.» (como lo dice el servidor). */
export function textoHora(hora: string): string {
  const [h, m] = hora.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

/** Horas para elegir a qué hora salió: cada media hora después de su llegada, hasta las 11:30 p. m. */
export function horasDespuesDe(desde: string): string[] {
  const [h, m] = desde.split(':').map(Number);
  const horas: string[] = [];
  for (let minutos = Math.floor((h * 60 + m) / 30) * 30 + 30; minutos < 24 * 60; minutos += 30) {
    horas.push(`${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`);
  }
  return horas;
}

/**
 * «Ayer no marcaste tu salida»: se ofrece primero la salida de su horario y,
 * si no fue esa, las horas de la tarde para tocar una. Sin teclado.
 */
function AvisoOlvido({ olvido, ocupado, decir }: { olvido: NonNullable<Hoy['olvido']>; ocupado: boolean; decir: (hora: string) => void }) {
  const styles = useStyles();
  const [otraHora, setOtraHora] = useState(false);
  const esperada = olvido.salida_esperada && olvido.salida_esperada > olvido.desde ? olvido.salida_esperada : null;
  // La fila de horas arranca ya ubicada cerca de su hora de salida (no en la mañana).
  const filaHoras = useRef<ScrollView>(null);

  return (
    <View style={styles.olvido}>
      <Text style={styles.olvidoTitulo}>{olvido.dia === 'ayer' ? 'Ayer' : `El ${olvido.dia.replace(/^el /, '')}`} no marcaste tu salida</Text>
      {/* Sin punto después de la hora: ya termina en «a. m.». */}
      <Text style={styles.detalle}>Llegaste a las {olvido.llegada} ¿A qué hora saliste?</Text>
      {!otraHora ? (
        <View style={styles.olvidoBotones}>
          {!!esperada && (
            <PressableScale
              style={styles.olvidoPrincipal}
              disabled={ocupado}
              accessibilityRole="button"
              accessibilityLabel={`Salí a las ${textoHora(esperada)}`}
              onPress={() => decir(esperada)}>
              <Text style={styles.olvidoPrincipalTxt}>Salí a las {textoHora(esperada)}</Text>
            </PressableScale>
          )}
          <PressableScale hitSlop={8} disabled={ocupado} accessibilityRole="button" accessibilityLabel="Elegir otra hora" onPress={() => setOtraHora(true)}>
            <Text style={styles.enlace}>{esperada ? 'Otra hora' : 'Elegir la hora'}</Text>
          </PressableScale>
        </View>
      ) : (
        <ScrollView ref={filaHoras} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horas} accessibilityLabel="Horas de salida">
          {horasDespuesDe(olvido.desde).map(hora => (
            <PressableScale
              key={hora}
              onLayout={hora === esperada ? e => filaHoras.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 140), animated: false }) : undefined}
              style={[styles.hora, hora === esperada && styles.horaEsperada]}
              disabled={ocupado}
              accessibilityRole="button"
              accessibilityLabel={`Salí a las ${textoHora(hora)}`}
              onPress={() => decir(hora)}>
              <Text style={styles.horaTxt}>{textoHora(hora)}</Text>
            </PressableScale>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

export default function MiLlegada({ token, negocioId }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const toast = useToast();
  const [hoy, setHoy] = useState<Hoy | null>(null);
  const [marcando, setMarcando] = useState(false);
  // «¿Ya te vas?»: se pregunta en la misma tarjeta, sin ventana encima.
  const [confirmarSalida, setConfirmarSalida] = useState(false);
  // Con el código de la sede: qué se marca al escanearlo (null = cámara cerrada).
  const [escanear, setEscanear] = useState<'llegada' | 'salida' | null>(null);
  // Si la cámara no lee el QR: el código corto de la pantalla, escrito a mano.
  const [escribir, setEscribir] = useState<'llegada' | 'salida' | null>(null);
  const [escrito, setEscrito] = useState('');
  const negocioActual = useRef(negocioId);
  negocioActual.current = negocioId;

  const cargar = useCallback(() => {
    getMiLlegada(token, negocioId)
      .then(d => { if (negocioActual.current === negocioId) setHoy(d); })
      .catch(() => {});
  }, [token, negocioId]);

  // Al cambiar de negocio no se ve la del anterior. Cada minuto, por si cambia el día.
  useEffect(() => { setHoy(null); setConfirmarSalida(false); cargar(); }, [cargar]);
  usePolling(cargar, 60000);

  async function decirSalida(hora: string) {
    if (!hoy?.olvido) return;
    setMarcando(true);
    try {
      const d = await decirSalidaOlvidada(token, negocioId, hoy.olvido.id, hora);
      setHoy(d.hoy);
      toast.exito('Salida guardada', d.message);
    } catch (e) {
      toast.error('No se pudo guardar', messageFromError(e));
      cargar();
    } finally {
      setMarcando(false);
    }
  }

  async function marcar(que: 'llegada' | 'salida') {
    setConfirmarSalida(false);
    if (hoy?.con_codigo) {
      setEscanear(que);
      return;
    }
    setMarcando(true);
    try {
      const d = await (que === 'llegada' ? marcarLlegada : marcarSalida)(token, negocioId);
      setHoy(d.hoy);
      toast.exito(que === 'llegada' ? 'Llegada marcada' : 'Salida marcada', d.message);
    } catch (e) {
      toast.error('No se pudo marcar', messageFromError(e));
      cargar();
    } finally {
      setMarcando(false);
    }
  }

  function alEscanear(codigo: string) {
    const que = escanear;
    setEscanear(null);
    if (que) marcarConElCodigo(codigo, que);
  }

  /** De la cámara a escribirlo: se cierra el escáner y aparece el campo en la tarjeta. */
  function pasarAEscribir() {
    setEscribir(escanear ?? 'llegada');
    setEscanear(null);
    setEscrito('');
  }

  async function marcarConElCodigo(codigo: string, que: 'llegada' | 'salida') {
    setMarcando(true);
    try {
      const d = await marcarConCodigo(token, codigo, que);
      setEscribir(null);
      // Si el código es de otro negocio donde también trabaja, aquí solo se recarga.
      if (d.negocio_id === negocioActual.current) setHoy(d.hoy);
      else cargar();
      toast.exito(que === 'llegada' ? 'Llegada marcada' : 'Salida marcada', d.message);
    } catch (e) {
      toast.error('No se pudo marcar', messageFromError(e));
      cargar();
    } finally {
      setMarcando(false);
    }
  }

  if (!hoy) return null;
  const puntualidad = textoPuntualidad(hoy);
  const conCodigo = !!hoy.con_codigo;
  // Mientras escribe el código, el campo va en lugar del botón.
  const escribiendo = conCodigo && escribir !== null;

  return (
    <View style={styles.tarjeta} accessibilityRole="summary">
      {!!hoy.olvido && <AvisoOlvido olvido={hoy.olvido} ocupado={marcando} decir={decirSalida} />}

      {hoy.estado === 'por_marcar' && (
        <>
          <Text style={styles.titulo}>{hoy.entrada_esperada ? `Hoy entras a las ${hoy.entrada_esperada}` : 'Marca tu llegada'}</Text>
          {!!hoy.sede && <Text style={styles.detalle}>📍 {hoy.sede}</Text>}
          {escribiendo ? null : hoy.marca_desde ? (
            // Muy temprano: el botón espera (la tarjeta se revisa cada minuto y se enciende sola).
            <View style={styles.botonEspera} accessibilityRole="text">
              <Icon name="reloj" size={20} color={c.muted} />
              {/* «desde las 7:00 a. m.» va junto: si no cabe, pasa entero a la segunda línea. */}
              <Text style={styles.botonEsperaTxt}>Podrás marcar tu llegada {`desde las ${hoy.marca_desde}`.replace(/ /g, '\u00a0')}</Text>
            </View>
          ) : (
            <PressableScale
              style={[styles.botonGrande, marcando && styles.botonOcupado]}
              disabled={marcando}
              accessibilityRole="button"
              accessibilityLabel={conCodigo ? 'Escanear el código de la sede para marcar la llegada' : 'Marcar llegada'}
              accessibilityState={{ busy: marcando }}
              onPress={() => marcar('llegada')}>
              {marcando ? <ActivityIndicator color={c.onBrand} /> : <Icon name={conCodigo ? 'camara' : 'reloj'} size={22} color={c.onBrand} />}
              <Text style={styles.botonGrandeTxt}>{conCodigo ? 'Escanear el código' : 'Marcar llegada'}</Text>
            </PressableScale>
          )}
          {conCodigo && !hoy.marca_desde && !escribiendo && <Text style={styles.ayudaCodigo}>Está en la pantalla de la sede.</Text>}
        </>
      )}

      {(hoy.estado === 'trabajando' || hoy.estado === 'termino') && (
        <>
          <View style={styles.fila}>
            <View style={styles.circuloOk}><Icon name="check" size={22} color={c.success} /></View>
            <View style={styles.cuerpo}>
              <Text style={styles.titulo}>{hoy.estado === 'termino' ? 'Terminaste por hoy' : `Llegaste ${hoy.llegada}`}</Text>
              {hoy.estado === 'termino' ? (
                <Text style={styles.detalle}>Llegaste {hoy.llegada} · Saliste {hoy.salida}</Text>
              ) : (
                !!puntualidad && <Text style={[styles.detalle, hoy.minutos_tarde === 0 && styles.aTiempo]}>{puntualidad}</Text>
              )}
            </View>
          </View>
          {hoy.estado === 'trabajando' && !confirmarSalida && !escribiendo && (
            <PressableScale
              style={styles.botonSuave}
              disabled={marcando}
              accessibilityRole="button"
              accessibilityLabel={conCodigo ? 'Escanear el código de la sede para marcar la salida' : 'Marcar salida'}
              accessibilityState={{ busy: marcando }}
              onPress={() => (hoy.salida_temprano ? setConfirmarSalida(true) : marcar('salida'))}>
              {marcando ? <ActivityIndicator color={c.textStrong} /> : (
                <Text style={styles.botonSuaveTxt}>{conCodigo ? 'Escanear para salir' : 'Marcar salida'}{hoy.salida_esperada ? ` · ${hoy.salida_esperada}` : ''}</Text>
              )}
            </PressableScale>
          )}
          {hoy.estado === 'trabajando' && confirmarSalida && (
            <View style={styles.confirmar} accessibilityLiveRegion="polite">
              <Text style={styles.confirmarTitulo}>¿Ya te vas?</Text>
              {/* Sin punto final: la hora ya termina en «p. m.». */}
              <Text style={styles.detalle}>Tu salida es a las {hoy.salida_esperada}</Text>
              <View style={styles.confirmarBotones}>
                <PressableScale
                  style={[styles.confirmarSi, marcando && styles.botonOcupado]}
                  disabled={marcando}
                  accessibilityRole="button"
                  accessibilityLabel="Sí, marcar mi salida"
                  accessibilityState={{ busy: marcando }}
                  onPress={() => marcar('salida')}>
                  <Text style={styles.confirmarSiTxt}>{conCodigo ? 'Sí, escanear' : 'Sí, ya me voy'}</Text>
                </PressableScale>
                <PressableScale hitSlop={8} accessibilityRole="button" accessibilityLabel="Todavía no me voy" onPress={() => setConfirmarSalida(false)}>
                  <Text style={styles.enlaceSolo}>Todavía no</Text>
                </PressableScale>
              </View>
            </View>
          )}
        </>
      )}

      {escribiendo && (hoy.estado === 'por_marcar' || hoy.estado === 'trabajando') && (
        <View style={styles.escribir}>
          <Text style={styles.detalle}>Escribe el código de 6 letras y números que sale debajo del QR, en la pantalla de la sede.</Text>
          <TextInput
            style={styles.input}
            value={escrito}
            onChangeText={t => setEscrito(t.toUpperCase().replace(/[^A-Z0-9 ]/g, ''))}
            placeholder="K7P 2M4"
            placeholderTextColor={c.muted}
            autoCapitalize="characters"
            autoCorrect={false}
            autoFocus
            maxLength={7}
            accessibilityLabel="Código de la pantalla de la sede"
            editable={!marcando}
            onSubmitEditing={() => escrito.replace(/ /g, '').length === 6 && marcarConElCodigo(escrito, escribir ?? 'llegada')}
          />
          <View style={styles.confirmarBotones}>
            <PressableScale
              style={[styles.confirmarSi, (marcando || escrito.replace(/ /g, '').length !== 6) && styles.botonOcupado]}
              disabled={marcando || escrito.replace(/ /g, '').length !== 6}
              accessibilityRole="button"
              accessibilityState={{ busy: marcando }}
              onPress={() => marcarConElCodigo(escrito, escribir ?? 'llegada')}>
              {marcando ? <ActivityIndicator color={c.onBrand} /> : (
                <Text style={styles.confirmarSiTxt}>{escribir === 'salida' ? 'Marcar mi salida' : 'Marcar mi llegada'}</Text>
              )}
            </PressableScale>
            <PressableScale hitSlop={8} accessibilityRole="button" onPress={() => setEscribir(null)}>
              <Text style={styles.enlaceSolo}>Cancelar</Text>
            </PressableScale>
          </View>
        </View>
      )}

      {hoy.estado === 'descansa' && (
        <View style={styles.fila}>
          <View style={styles.circuloNeutro}><Icon name="cama" size={22} color={c.muted} /></View>
          <View style={styles.cuerpo}>
            <Text style={styles.titulo}>Hoy descansas</Text>
            {!!hoy.razon && <Text style={[styles.detalle, styles.razon]}>{hoy.razon}</Text>}
            {/* Sin punto final: la hora ya termina en «a. m.». */}
            {!!hoy.vuelve && <Text style={styles.detalle}>Vuelves {hoy.vuelve}</Text>}
            <PressableScale
              hitSlop={8}
              disabled={marcando}
              accessibilityRole="button"
              accessibilityLabel="Vine a trabajar hoy: marcar llegada"
              onPress={() => marcar('llegada')}>
              <Text style={styles.enlace}>{marcando ? 'Marcando…' : 'Vine a trabajar hoy ›'}</Text>
            </PressableScale>
          </View>
        </View>
      )}

      <EscanerQR
        visible={escanear !== null}
        onCodigo={alEscanear}
        onCerrar={() => setEscanear(null)}
        leer={codigoDeQrSede}
        titulo={escanear === 'salida' ? 'Escanea para marcar tu salida' : 'Escanea para marcar tu llegada'}
        texto="Apunta al código que muestra la pantalla de la sede."
        invalido="Ese código no es de la pantalla de la sede."
        cerrar="Cancelar"
        otro={{ texto: 'Escribir el código', onPress: pasarAEscribir }}
        sinCamara="Sin permiso de cámara no se puede escanear el código de la sede. Si no puedes, pídele a tu jefe que te agregue la llegada."
      />
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  tarjeta: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 18, marginBottom: 14, gap: 12, ...shadow.low },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  cuerpo: { flex: 1, gap: 2 },
  titulo: { fontFamily: font.displaySemi, fontSize: 19, color: c.textStrong },
  detalle: { fontFamily: font.regular, fontSize: 14, color: c.muted },
  aTiempo: { color: c.success, fontFamily: font.semibold },
  razon: { color: c.goldText, fontFamily: font.semibold },
  circuloOk: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.successSoft, alignItems: 'center', justifyContent: 'center' },
  circuloNeutro: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' },
  botonGrande: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: c.brand, borderRadius: radius.md, paddingVertical: 18, marginTop: 2,
  },
  botonOcupado: { opacity: 0.8 },
  botonEspera: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    backgroundColor: c.bg, borderRadius: radius.md, paddingVertical: 16, paddingHorizontal: 16, marginTop: 2,
  },
  // Puede partirse en dos líneas en teléfonos angostos.
  botonEsperaTxt: { flexShrink: 1, textAlign: 'center', fontFamily: font.semibold, fontSize: 15, lineHeight: 21, color: c.muted },
  botonGrandeTxt: { fontFamily: font.bold, fontSize: 17, color: c.onBrand },
  botonSuave: { borderWidth: 1, borderColor: c.borderStrong, borderRadius: radius.md, paddingVertical: 12, alignItems: 'center' },
  botonSuaveTxt: { fontFamily: font.semibold, fontSize: 15, color: c.textStrong },
  enlace: { fontFamily: font.semibold, fontSize: 14, color: c.goldText, marginTop: 6 },
  escribir: { gap: 10 },
  input: {
    borderWidth: 1, borderColor: c.border, borderRadius: radius.md, backgroundColor: c.bg, color: c.textStrong,
    paddingVertical: 12, paddingHorizontal: 14, fontFamily: font.bold, fontSize: 22, letterSpacing: 4, textAlign: 'center',
  },
  ayudaCodigo: { fontFamily: font.regular, fontSize: 13, color: c.muted, textAlign: 'center', marginTop: -4 },
  // «¿Ya te vas?» antes de marcar la salida muy temprano.
  confirmar: { backgroundColor: c.bg, borderRadius: radius.md, padding: 14, gap: 4 },
  confirmarTitulo: { fontFamily: font.bold, fontSize: 15, color: c.textStrong },
  confirmarBotones: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 8 },
  confirmarSi: { backgroundColor: c.brand, borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: 18 },
  confirmarSiTxt: { fontFamily: font.bold, fontSize: 14, color: c.onBrand },
  enlaceSolo: { fontFamily: font.semibold, fontSize: 14, color: c.goldText },
  // Aviso de la salida olvidada: suave, arriba de la tarjeta.
  olvido: { backgroundColor: c.accentSoft, borderRadius: radius.md, padding: 14, gap: 6 },
  olvidoTitulo: { fontFamily: font.bold, fontSize: 15, color: c.textStrong },
  olvidoBotones: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 4 },
  olvidoPrincipal: { backgroundColor: c.brand, borderRadius: radius.md, paddingVertical: 10, paddingHorizontal: 16 },
  olvidoPrincipalTxt: { fontFamily: font.bold, fontSize: 14, color: c.onBrand },
  horas: { gap: 8, paddingVertical: 4 },
  hora: { borderWidth: 1, borderColor: c.borderStrong, backgroundColor: c.surface, borderRadius: radius.pill, paddingVertical: 8, paddingHorizontal: 14 },
  horaEsperada: { borderColor: c.accent },
  horaTxt: { fontFamily: font.semibold, fontSize: 14, color: c.textStrong },
}));
