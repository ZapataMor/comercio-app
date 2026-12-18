/**
 * Una cotización que un negocio le mandó al cliente (desde «Mis cotizaciones»
 * o un push). Muestra lo que se cobra, las fechas, la garantía y las fotos;
 * mientras esté vigente se aprueba (el negocio empieza el trabajo) o se
 * rechaza con un motivo opcional. Después de aprobada, cómo va el trabajo.
 * Abrirla le avisa al negocio que ya la viste.
 */
import ImagenConCarga from '../components/ImagenConCarga';
import CargaMascota from '../components/mascota/CargaMascota';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  CotizacionCliente,
  getMiCotizacion,
  imagenUrl,
  responderCotizacion,
} from '../api';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import BotonesContacto from '../components/BotonesContacto';
import { useConfirmar } from '../components/Confirmacion';
import ErrorCarga from '../components/ErrorCarga';
import { BloqueTeclado, ScrollTeclado } from '../components/EspacioTeclado';
import Icon from '../components/Icon';
import { chipCotizacion, fechaCorta, PASOS_TRABAJO } from '../cotizaciones';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { pesos } from '../propiedades';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { useLecturaEnFoco } from '../useLectura';
import { useEnVivo } from '../usePolling';

type Props = NativeStackScreenProps<RootStackParamList, 'Cotizacion'>;

export default function CotizacionScreen({ route, navigation }: Props) {
  const { id } = route.params;
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth!.token;
  const toast = useToast();
  const confirmar = useConfirmar();
  const [cot, setCot] = useState<CotizacionCliente | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);

  const cargar = useCallback(() => {
    getMiCotizacion(token, id)
      .then(x => {
        setCot(x);
        setError(null);
        navigation.setOptions({ title: x.codigo });
      })
      .catch(e =>
        setError(messageFromError(e, 'No se pudo abrir la cotización.')),
      );
  }, [token, id, navigation]);

  useLecturaEnFoco(useCallback(() => cargar(), [cargar]));
  useEnVivo(
    aviso =>
      aviso.tema === 'cotizaciones' &&
      (aviso.id === undefined || aviso.id === id),
    () => cargar(),
  );

  async function responder(accion: 'aprobar' | 'rechazar') {
    if (enviando) return;
    setEnviando(true);
    try {
      const r = await responderCotizacion(
        token,
        id,
        accion,
        accion === 'rechazar' ? motivo.trim() : undefined,
      );
      setCot(r.cotizacion);
      setRechazando(false);
      toast.exito(
        accion === 'aprobar' ? '¡Cotización aprobada!' : 'Respuesta enviada',
        r.message,
      );
    } catch (e) {
      toast.error(
        'No se pudo enviar tu respuesta',
        messageFromError(e, 'Intenta de nuevo.'),
      );
      cargar();
    } finally {
      setEnviando(false);
    }
  }

  if (error && !cot) {
    return (
      <View style={styles.fondo}>
        <ErrorCarga mensaje={error} reintentar={cargar} />
      </View>
    );
  }
  if (!cot) {
    return (
      <CargaMascota accion="leer" texto="Revisando la cotización" />
    );
  }

  const chip = chipCotizacion(cot, c);
  const pasoActual = cot.trabajo
    ? PASOS_TRABAJO.findIndex(p => p.clave === cot.trabajo!.estado)
    : -1;
  const datos: [string, string][] = [
    cot.valida_hasta && cot.estado !== 'aprobada'
      ? ['Válida hasta', fechaCorta(cot.valida_hasta)]
      : null,
    cot.entrega_estimada && cot.trabajo?.estado !== 'entregado'
      ? ['Entrega estimada', fechaCorta(cot.entrega_estimada)]
      : null,
    cot.trabajo?.entregado_at
      ? ['Entregado', fechaCorta(cot.trabajo.entregado_at)]
      : null,
    [
      'Garantía',
      cot.trabajo?.garantia_hasta
        ? `Hasta el ${fechaCorta(cot.trabajo.garantia_hasta)}`
        : `${cot.garantia_texto ?? ''}${
            cot.garantia_meses ? ' desde la entrega' : ''
          }`,
    ],
  ].filter(Boolean) as [string, string][];

  return (
    <ScrollTeclado
      style={styles.fondo}
      contentContainerStyle={styles.contenido}
      keyboardShouldPersistTaps="handled"
    >
      <FadeInView>
        <View style={styles.tarjeta}>
          <View style={styles.fila}>
            <Text style={styles.negocio} numberOfLines={1}>
              {cot.negocio.nombre}
            </Text>
            <View style={[styles.chip, { backgroundColor: chip.fondo }]}>
              <Text style={[styles.chipTxt, { color: chip.color }]}>
                {chip.texto}
              </Text>
            </View>
          </View>
          <Text style={styles.titulo}>{cot.titulo}</Text>
          {!!cot.enviada_at && (
            <Text style={styles.apagado}>
              Te la mandaron el {fechaCorta(cot.enviada_at)}
            </Text>
          )}
          {!!cot.descripcion && (
            <Text style={styles.texto}>{cot.descripcion}</Text>
          )}
          {!!cot.medidas && (
            <View style={styles.medidas}>
              <Icon name="area" size={16} color={c.accent} />
              <Text style={styles.medidasTxt}>{cot.medidas}</Text>
            </View>
          )}
        </View>
      </FadeInView>

      {/* Cómo va el trabajo, después de aprobada. */}
      {cot.trabajo && (
        <FadeInView delay={40}>
          <View style={styles.tarjeta}>
            <Text style={styles.seccion}>Tu trabajo</Text>
            <View style={styles.pasos}>
              {PASOS_TRABAJO.map((p, i) => {
                const hecho = i <= pasoActual;
                return (
                  <View key={p.clave} style={styles.paso}>
                    <View
                      style={[
                        styles.punto,
                        hecho && {
                          backgroundColor: c.success,
                          borderColor: c.success,
                        },
                      ]}
                    >
                      {hecho && (
                        <Icon name="check" size={12} color={c.onBrand} />
                      )}
                    </View>
                    <Text
                      style={[
                        styles.pasoTxt,
                        i === pasoActual && styles.pasoActual,
                      ]}
                    >
                      {p.texto}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        </FadeInView>
      )}

      <FadeInView delay={80}>
        <View style={styles.tarjeta}>
          <Text style={styles.seccion}>Lo que se cobra</Text>
          {(cot.lineas ?? []).map((l, i) => (
            <View key={i} style={styles.linea}>
              <View style={styles.lineaTexto}>
                <Text style={styles.texto}>{l.descripcion}</Text>
                {l.cantidad !== 1 && (
                  <Text style={styles.apagado}>
                    {String(l.cantidad).replace('.', ',')} × {pesos(l.precio)}
                  </Text>
                )}
              </View>
              <Text style={styles.subtotal}>{pesos(l.subtotal)}</Text>
            </View>
          ))}
          <View style={[styles.linea, styles.totalFila]}>
            <Text style={styles.totalTxt}>Total</Text>
            <Text style={styles.total}>{pesos(cot.total)}</Text>
          </View>
          {datos.map(([k, v]) => (
            <View key={k} style={styles.dato}>
              <Text style={styles.apagado}>{k}</Text>
              <Text style={styles.datoValor}>{v}</Text>
            </View>
          ))}
          {!!cot.notas && (
            <Text style={[styles.texto, styles.notas]}>{cot.notas}</Text>
          )}
        </View>
      </FadeInView>

      {!!cot.fotos?.length && (
        <FadeInView delay={120}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.fotos}
          >
            {cot.fotos.map(f => (
              <ImagenConCarga
                key={f}
                source={{ uri: imagenUrl(f) }}
                style={styles.foto}
                accessibilityLabel="Foto de la cotización"
              />
            ))}
          </ScrollView>
        </FadeInView>
      )}

      {/* Responder: aprobar o no aceptar (con motivo opcional). */}
      {cot.puede_responder ? (
        <View style={styles.acciones}>
          {rechazando ? (
            // Al abrir el teclado se ve el campo y también su botón.
            <BloqueTeclado style={styles.tarjeta}>
              {campo => (
                <>
                  <Text style={styles.seccion}>¿Por qué no la aceptas?</Text>
                  <Text style={styles.apagado}>
                    Opcional. Le ayuda al negocio a mejorarla o a ofrecerte otra
                    opción.
                  </Text>
                  <TextInput
                    {...campo}
                    style={styles.input}
                    value={motivo}
                    onChangeText={setMotivo}
                    placeholder="Me pareció cara, ya lo hice con otro…"
                    placeholderTextColor={c.muted}
                    multiline
                    maxLength={500}
                  />
                  <PressableScale
                    style={[styles.boton, styles.botonPeligro]}
                    disabled={enviando}
                    onPress={() => responder('rechazar')}
                  >
                    {enviando ? (
                      <ActivityIndicator color={c.onBrand} />
                    ) : (
                      <Text style={styles.botonTxt}>No la acepto</Text>
                    )}
                  </PressableScale>
                  <PressableScale
                    style={styles.botonClaro}
                    onPress={() => setRechazando(false)}
                  >
                    <Text style={styles.botonClaroTxt}>Volver</Text>
                  </PressableScale>
                </>
              )}
            </BloqueTeclado>
          ) : (
            <>
              <PressableScale
                style={styles.boton}
                disabled={enviando}
                onPress={() =>
                  confirmar({
                    icono: 'check',
                    titulo: '¿Aprobar la cotización?',
                    texto: `${cot.negocio.nombre} empezará tu trabajo «${
                      cot.titulo
                    }» por ${pesos(
                      cot.total,
                    )}. Pónganse de acuerdo con el pago y la entrega.`,
                    textoBoton: 'Aprobar',
                    accion: () => responder('aprobar'),
                  })
                }
              >
                <Text style={styles.botonTxt}>Aprobar cotización</Text>
              </PressableScale>
              <PressableScale
                style={styles.botonClaro}
                onPress={() => setRechazando(true)}
              >
                <Text style={styles.botonClaroTxt}>No la acepto</Text>
              </PressableScale>
            </>
          )}
        </View>
      ) : (
        cot.estado !== 'aprobada' && (
          <View style={styles.aviso}>
            <Icon name="alerta" size={18} color={c.muted} />
            <Text style={styles.avisoTxt}>
              {cot.estado === 'vencida'
                ? 'Esta cotización ya venció. Pídele al negocio que te la actualice.'
                : `No la aceptaste${
                    cot.motivo_rechazo && cot.respondida_en_app
                      ? `: «${cot.motivo_rechazo}»`
                      : '.'
                  }`}
            </Text>
          </View>
        )
      )}

      {!!cot.negocio.telefono && (
        <View style={styles.contacto}>
          <Text style={styles.apagado}>¿Dudas? Escríbele al negocio</Text>
          <BotonesContacto
            telefono={cot.negocio.telefono}
            mensaje={`Hola, te escribo por la cotización ${cot.codigo} (${cot.titulo}).`}
          />
        </View>
      )}
    </ScrollTeclado>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  fondo: { flex: 1, backgroundColor: c.bg },
  contenido: { padding: 20, paddingBottom: 48, gap: 12 },
  tarjeta: {
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    padding: 16,
    gap: 8,
    ...shadow.soft,
  },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  negocio: { flex: 1, color: c.muted, fontFamily: font.semibold, fontSize: 13 },
  chip: {
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  chipTxt: { fontFamily: font.semibold, fontSize: 12 },
  titulo: {
    color: c.textStrong,
    fontFamily: font.bold,
    fontSize: 20,
    lineHeight: 26,
  },
  seccion: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  texto: {
    color: c.text,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  apagado: { color: c.muted, fontFamily: font.regular, fontSize: 13 },
  medidas: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: c.accentSoft,
    borderRadius: radius.sm,
    padding: 10,
  },
  medidasTxt: {
    flex: 1,
    color: c.textStrong,
    fontFamily: font.medium,
    fontSize: 14,
  },
  pasos: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  paso: { flex: 1, alignItems: 'center', gap: 6 },
  punto: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: c.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pasoTxt: {
    color: c.muted,
    fontFamily: font.medium,
    fontSize: 12,
    textAlign: 'center',
  },
  pasoActual: { color: c.textStrong, fontFamily: font.bold },
  linea: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: c.border,
  },
  lineaTexto: { flex: 1, gap: 2 },
  subtotal: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14 },
  totalFila: { borderBottomWidth: 0, alignItems: 'center', paddingTop: 10 },
  totalTxt: {
    flex: 1,
    color: c.textStrong,
    fontFamily: font.bold,
    fontSize: 16,
  },
  total: { color: c.textStrong, fontFamily: font.bold, fontSize: 20 },
  dato: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  datoValor: {
    color: c.textStrong,
    fontFamily: font.medium,
    fontSize: 13,
    flexShrink: 1,
    textAlign: 'right',
  },
  notas: { marginTop: 6, color: c.muted },
  fotos: { gap: 10 },
  foto: {
    width: 150,
    height: 112,
    borderRadius: radius.md,
    backgroundColor: c.surface2,
  },
  acciones: { gap: 10, marginTop: 4 },
  boton: {
    backgroundColor: c.brand,
    borderRadius: radius.pill,
    paddingVertical: 14,
    alignItems: 'center',
  },
  botonPeligro: { backgroundColor: c.danger, marginTop: 4 },
  botonTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 15 },
  botonClaro: {
    borderRadius: radius.pill,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: c.border,
  },
  botonClaroTxt: {
    color: c.textStrong,
    fontFamily: font.semibold,
    fontSize: 14,
  },
  input: {
    minHeight: 80,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: radius.md,
    padding: 12,
    color: c.textStrong,
    fontFamily: font.regular,
    fontSize: 14,
    textAlignVertical: 'top',
    backgroundColor: c.bg,
  },
  aviso: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: c.surface2,
    borderRadius: radius.md,
    padding: 14,
  },
  avisoTxt: {
    flex: 1,
    color: c.text,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  contacto: { gap: 8, marginTop: 8, alignItems: 'center' },
}));
