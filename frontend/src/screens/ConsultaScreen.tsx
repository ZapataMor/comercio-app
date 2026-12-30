/**
 * Mi consulta a las droguerías (o mi lista de mercado a las tiendas): las
 * ofertas llegan en vivo, en el orden en que llegaron (no por precio), y elijo
 * la que prefiera. En una lista, cada oferta dice cuánto de la lista tiene,
 * qué le falta y qué cambió de marca. Al elegir digo cómo pago
 * y si me lo traen o lo recojo, y queda un pedido normal ya aceptado
 * (PedidoDetalle). También puedo reportar una oferta que no es seria o
 * cancelar la consulta.
 */
import ImagenConCarga from '../components/ImagenConCarga';
import CargaMascota from '../components/mascota/CargaMascota';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import {
  cancelarConsulta,
  Consulta,
  elegirOfertaConsulta,
  getConsulta,
  imagenUrl,
  OfertaConsulta,
  reportarOfertaConsulta,
} from '../api';
import { useAuth } from '../AuthContext';
import { billetesPara } from '../billetes';
import { FadeInView, PressableScale } from '../components/anim';
import { useConfirmar } from '../components/Confirmacion';
import { EspacioTecladoModal } from '../components/EspacioTeclado';
import ErrorCarga from '../components/ErrorCarga';
import Icon from '../components/Icon';
import { ChipsDatosConsulta, cop, distanciaTexto, haceTexto, restanteTexto, useSegundosRestantes } from '../components/PiezasConsulta';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { useLecturaEnFoco } from '../useLectura';
import { usePolling } from '../usePolling';

type Props = NativeStackScreenProps<RootStackParamList, 'Consulta'>;

const MOTIVOS_REPORTE = ['Precio absurdo', 'No es lo que pedí', 'Necesita fórmula y no la subí', 'Otro'];
const MOTIVOS_REPORTE_LISTA = ['Precio absurdo', 'No es lo que pedí', 'Otro'];

/** Productos de la lista que se ven antes de «Ver todos». */
const VISTOS = 5;

export default function ConsultaScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth!.token;
  const toast = useToast();
  const confirmar = useConfirmar();
  const [consulta, setConsulta] = useState<Consulta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [eligiendo, setEligiendo] = useState<OfertaConsulta | null>(null);
  const [reportando, setReportando] = useState<OfertaConsulta | null>(null);
  const [, setTic] = useState(0);
  const segundos = useSegundosRestantes(consulta?.expira_at);

  const cargar = useCallback(() => {
    getConsulta(token, id)
      .then(x => {
        setConsulta(x);
        setError(null);
      })
      .catch(e => setError(messageFromError(e, 'No pudimos abrir tu consulta.')));
  }, [token, id]);

  useLecturaEnFoco(cargar);
  usePolling(cargar, 10000, ['solicitudes']);

  // «hace 2 min» se pone al día solo.
  useEffect(() => {
    const t = setInterval(() => setTic(n => n + 1), 30000);
    return () => clearInterval(t);
  }, []);

  // Al llegar a cero, la consulta se cierra en el servidor: se pide de nuevo.
  useEffect(() => {
    if (consulta?.estado === 'abierta' && segundos === 0) cargar();
  }, [segundos, consulta?.estado, cargar]);

  // El título de la barra según lo que se pidió.
  const tipo = consulta?.tipo;
  useEffect(() => {
    if (tipo) navigation.setOptions({ title: tipo === 'mercado' ? 'Tu lista de mercado' : 'Tu consulta' });
  }, [tipo, navigation]);

  if (error && !consulta) {
    return (
      <View style={styles.fondo}>
        <ErrorCarga serio mensaje={error} reintentar={cargar} />
      </View>
    );
  }
  if (!consulta) {
    return <CargaMascota accion="leer" texto="Consultando ofertas" icono="sobre" />;
  }

  const abierta = consulta.estado === 'abierta' && segundos > 0;
  const mercado = consulta.tipo === 'mercado';
  const negocios = mercado ? 'tiendas' : 'droguerías';
  const visibles = consulta.ofertas.filter(o => o.estado !== 'no_elegida' || consulta.estado !== 'abierta');
  const elegida = consulta.ofertas.find(o => o.id === consulta.oferta_id) ?? null;

  function cancelar() {
    confirmar({
      icono: 'cerrar',
      titulo: mercado ? '¿Cancelar tu lista?' : '¿Cancelar la consulta?',
      texto: `Las ${negocios} ya no podrán ofrecerte nada y se borran las ofertas que llegaron.`,
      textoBoton: mercado ? 'Cancelar lista' : 'Cancelar consulta',
      textoCancelar: 'Seguir esperando',
      peligro: true,
      accion: async () => {
        try {
          setConsulta(await cancelarConsulta(token, id));
        } catch (e) {
          toast.error('No se pudo cancelar', messageFromError(e, 'Intenta de nuevo.'));
        }
      },
    });
  }

  return (
    <View style={styles.fondo}>
      <ScrollView contentContainerStyle={styles.contenido}>
        <View style={styles.tarjeta}>
          <Text style={styles.etiqueta}>{mercado ? 'Tu lista' : 'Tu consulta'}</Text>
          {mercado ? (
            <ListaPedida consulta={consulta} />
          ) : (
            <>
              <Text style={styles.texto}>«{consulta.texto}»</Text>
              <ChipsDatosConsulta datos={consulta.datos} tieneFormula={consulta.tiene_formula} />
            </>
          )}
          <View style={styles.estadoFila}>
            {abierta ? (
              <>
                <View style={styles.punto} />
                <Text style={styles.estadoTxt}>
                  Recibiendo ofertas · se cierra en <Text style={styles.reloj}>{restanteTexto(segundos)}</Text>
                </Text>
              </>
            ) : (
              <Text style={styles.estadoTxt}>
                {consulta.estado === 'elegida' ? 'Ya elegiste una oferta' : consulta.estado === 'cancelada' ? 'Cancelaste esta consulta' : 'Se cerró el tiempo para ofrecer'}
              </Text>
            )}
          </View>
          <Text style={styles.avisados}>
            Le avisamos a {consulta.negocios_avisados} {mercado ? 'tienda' : 'droguería'}{consulta.negocios_avisados === 1 ? '' : 's'} cerca
            {consulta.negocios_sin > 0 ? ` · ${consulta.negocios_sin} no ${mercado ? 'la' : 'lo'} tiene${consulta.negocios_sin === 1 ? '' : 'n'}` : ''}.
          </Text>
        </View>

        {consulta.estado === 'elegida' && elegida && (
          <FadeInView>
            <PressableScale style={styles.elegidaCard} onPress={() => consulta.pedido_id && navigation.navigate('PedidoDetalle', { id: consulta.pedido_id })}>
              <Icon name="check" size={20} color={c.success} />
              <View style={styles.flex}>
                <Text style={styles.elegidaTitulo}>Elegiste {elegida.negocio.nombre}</Text>
                <Text style={styles.elegidaTxt}>Ver el seguimiento de tu pedido ›</Text>
              </View>
            </PressableScale>
          </FadeInView>
        )}

        {abierta && visibles.length === 0 && (
          <View style={styles.esperando}>
            <ActivityIndicator color={c.accent} />
            <Text style={styles.esperandoTitulo}>Esperando ofertas…</Text>
            <Text style={styles.esperandoTxt}>Te avisamos apenas llegue la primera. Puedes salir de esta pantalla.</Text>
          </View>
        )}

        {!abierta && consulta.estado !== 'elegida' && (
          <PressableScale
            style={styles.otraVez}
            onPress={() =>
              mercado
                ? navigation.replace('ConsultarMercado', { lista: consulta.datos.lista ?? undefined })
                : navigation.replace('ConsultarDrogueria', { texto: consulta.texto })
            }>
            <Icon name="refrescar" size={16} color={c.goldText} />
            <Text style={styles.otraVezTxt}>{mercado ? 'Pedir otra cotización' : 'Preguntar otra vez'}</Text>
          </PressableScale>
        )}

        {visibles.length > 0 && (
          <Text style={styles.seccion}>
            Ofertas en el orden en que llegaron ({visibles.length}/{consulta.max_ofertas})
          </Text>
        )}

        {visibles.map((o, i) => (
          <FadeInView key={o.id} delay={i * 40}>
            <TarjetaOferta
              oferta={o}
              mercado={mercado}
              puedeElegir={abierta && o.estado === 'pendiente'}
              onElegir={() => setEligiendo(o)}
              onReportar={() => setReportando(o)}
            />
          </FadeInView>
        ))}

        {consulta.estado === 'abierta' && (
          <Pressable style={styles.cancelar} onPress={cancelar}>
            <Text style={styles.cancelarTxt}>{mercado ? 'Cancelar lista' : 'Cancelar consulta'}</Text>
          </Pressable>
        )}
      </ScrollView>

      {!!eligiendo && (
        <ElegirOferta
          oferta={eligiendo}
          negocio={mercado ? 'tienda' : 'droguería'}
          telefonoInicial={auth!.user.telefono ?? ''}
          onCerrar={() => setEligiendo(null)}
          onConfirmar={async datos => {
            const r = await elegirOfertaConsulta(token, id, eligiendo.id, datos);
            setEligiendo(null);
            setConsulta(r.consulta);
            toast.exito('¡Pedido hecho!', r.message);
            navigation.replace('PedidoDetalle', { id: r.pedidoId });
          }}
        />
      )}

      <Modal visible={!!reportando} transparent animationType="fade" onRequestClose={() => setReportando(null)}>
        <View style={styles.velo}>
          <View style={styles.hoja}>
            <Text style={styles.hojaTitulo}>¿Qué pasa con esta oferta?</Text>
            <Text style={styles.hojaTxt}>
              La quitamos de las ofertas. Si {mercado ? 'una tienda' : 'una droguería'} junta varios reportes, deja de recibir consultas un tiempo.
            </Text>
            {(mercado ? MOTIVOS_REPORTE_LISTA : MOTIVOS_REPORTE).map(m => (
              <PressableScale
                key={m}
                style={styles.motivo}
                onPress={async () => {
                  const oferta = reportando;
                  setReportando(null);
                  if (!oferta) return;
                  try {
                    setConsulta(await reportarOfertaConsulta(token, id, oferta.id, m));
                    toast.exito('Gracias por avisar', 'Quitamos esa oferta.');
                  } catch (e) {
                    toast.error('No se pudo reportar', messageFromError(e, 'Intenta de nuevo.'));
                  }
                }}>
                <Text style={styles.motivoTxt}>{m}</Text>
              </PressableScale>
            ))}
            <Pressable style={styles.cancelar} onPress={() => setReportando(null)}>
              <Text style={styles.cancelarTxt}>Volver</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

/** La lista que pedí, con la nota y si acepto otra marca. Las largas se abren con «Ver todos». */
function ListaPedida({ consulta }: { consulta: Consulta }) {
  const { c } = useTheme();
  const styles = useStyles();
  const [todos, setTodos] = useState(false);
  const lista = consulta.datos.lista ?? [];
  const vistos = todos ? lista : lista.slice(0, VISTOS);
  return (
    <View style={styles.lista}>
      {vistos.map(item => (
        <Text key={item.nombre} style={styles.listaItem} numberOfLines={1}>
          <Text style={styles.listaCant}>{item.cantidad} × </Text>
          {item.nombre}
        </Text>
      ))}
      {lista.length > VISTOS && (
        <Pressable onPress={() => setTodos(t => !t)} hitSlop={6} accessibilityRole="button">
          <Text style={styles.verTodos}>{todos ? 'Ver menos' : `Ver los ${lista.length} productos`}</Text>
        </Pressable>
      )}
      {!!consulta.datos.nota && <Text style={styles.listaNota}>«{consulta.datos.nota}»</Text>}
      <View style={styles.chipFila}>
        <Icon name={consulta.datos.acepta_reemplazos ? 'check' : 'cerrar'} size={12} color={c.muted} />
        <Text style={styles.listaNota}>{consulta.datos.acepta_reemplazos ? 'Aceptas otra marca parecida' : 'Solo la marca que pediste'}</Text>
      </View>
    </View>
  );
}

function TarjetaOferta({
  oferta: o,
  mercado,
  puedeElegir,
  onElegir,
  onReportar,
}: {
  oferta: OfertaConsulta;
  mercado: boolean;
  puedeElegir: boolean;
  onElegir: () => void;
  onReportar: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const [todas, setTodas] = useState(false);
  const apagada = o.estado === 'no_elegida';
  const cob = o.cobertura;
  const completa = !!cob && cob.faltan.length === 0;
  const lineas = mercado && !todas ? o.lineas.slice(0, VISTOS) : o.lineas;
  return (
    <View style={[styles.oferta, apagada && styles.ofertaApagada, o.estado === 'elegida' && styles.ofertaElegida]}>
      <View style={styles.ofertaCabeza}>
        <View style={styles.orden}>
          <Text style={styles.ordenTxt}>{o.orden}</Text>
        </View>
        {o.negocio.imagen ? (
          <ImagenConCarga source={{ uri: imagenUrl(o.negocio.imagen) }} resizeMethod="resize" style={styles.logo} />
        ) : (
          <View style={[styles.logo, styles.logoVacio]}>
            <Icon name={mercado ? 'tienda' : 'hospital'} size={18} color={c.muted} />
          </View>
        )}
        <View style={styles.flex}>
          <Text style={styles.negocio} numberOfLines={1}>{o.negocio.nombre}</Text>
          <Text style={styles.meta} numberOfLines={1}>
            {o.negocio.resenas.promedio != null ? `★ ${o.negocio.resenas.promedio.toFixed(1)} · ` : ''}
            a {distanciaTexto(o.distancia_m)} · {haceTexto(o.creada_at)}
          </Text>
        </View>
      </View>

      {!!cob && (
        <View style={styles.cobertura}>
          {/* Los dos fondos van siempre montados: solo cambia cuál se ve. */}
          <View style={[styles.coberturaFondo, styles.coberturaCompleta, { opacity: completa ? 1 : 0 }]} />
          <View style={[styles.coberturaFondo, styles.coberturaParcial, { opacity: completa ? 0 : 1 }]} />
          <Icon name={completa ? 'check' : 'lista'} size={15} color={completa ? c.success : c.goldText} />
          <Text style={[styles.coberturaTxt, { color: completa ? c.success : c.goldText }]}>
            {completa ? `Tiene toda tu lista (${cob.de})` : `Tiene ${cob.tiene} de ${cob.de}`}
            {cob.reemplazos > 0 ? ` · ${cob.reemplazos} de otra marca` : ''}
          </Text>
        </View>
      )}
      {!!cob && cob.faltan.length > 0 && (
        <Text style={styles.faltan}>
          <Text style={styles.faltanEtiqueta}>Le falta: </Text>
          {cob.faltan.join(', ')}
        </Text>
      )}

      <View style={styles.lineas}>
        {lineas.map((l, i) => (
          <View key={i} style={styles.linea}>
            <View style={styles.flex}>
              <Text style={styles.lineaNombre} numberOfLines={2}>
                {l.cantidad > 1 ? `${l.cantidad} × ` : ''}{l.nombre}
              </Text>
              {!!l.reemplazo && <Text style={styles.otraMarca}>Otra marca</Text>}
            </View>
            <Text style={styles.lineaPrecio}>{cop(l.precio * l.cantidad)}</Text>
          </View>
        ))}
        {mercado && o.lineas.length > VISTOS && (
          <Pressable onPress={() => setTodas(t => !t)} hitSlop={6} accessibilityRole="button">
            <Text style={styles.verTodos}>{todas ? 'Ver menos' : `Ver los ${o.lineas.length} productos`}</Text>
          </Pressable>
        )}
      </View>

      {!!o.mensaje && (
        <View style={styles.consejo}>
          <Icon name="sobre" size={14} color={c.info} />
          <Text style={styles.consejoTxt}>{o.mensaje}</Text>
        </View>
      )}

      <View style={styles.resumen}>
        <Text style={styles.resumenTxt}>
          {o.costo_domicilio == null ? `Solo para recoger en la ${mercado ? 'tienda' : 'droguería'}` : `Domicilio ${cop(o.costo_domicilio)} · llega en ~${o.minutos} min`}
        </Text>
        <Text style={styles.total}>{cop(o.total)}</Text>
      </View>

      {puedeElegir && (
        <View style={styles.acciones}>
          <Pressable onPress={onReportar} hitSlop={8} accessibilityRole="button">
            <Text style={styles.reportar}>Reportar</Text>
          </Pressable>
          <PressableScale style={styles.elegir} onPress={onElegir} accessibilityRole="button">
            <Text style={styles.elegirTxt}>Elegir esta</Text>
          </PressableScale>
        </View>
      )}
      {o.estado === 'elegida' && <Text style={styles.elegidaMarca}>✓ La elegiste</Text>}
    </View>
  );
}

type DatosEleccion = Parameters<typeof elegirOfertaConsulta>[3];

/** La hoja para elegir: entrega, pago y celular. */
function ElegirOferta({
  oferta,
  negocio,
  telefonoInicial,
  onCerrar,
  onConfirmar,
}: {
  oferta: OfertaConsulta;
  /** «droguería» o «tienda», para los textos. */
  negocio: string;
  telefonoInicial: string;
  onCerrar: () => void;
  onConfirmar: (e: DatosEleccion) => Promise<void>;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const hace = oferta.costo_domicilio != null;
  const [entrega, setEntrega] = useState<'domicilio' | 'recoger'>(hace ? 'domicilio' : 'recoger');
  const [pago, setPago] = useState<'efectivo' | 'transferencia'>('efectivo');
  const [pagaCon, setPagaCon] = useState<number | null>(null);
  const [telefono, setTelefono] = useState(telefonoInicial);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const total = oferta.subtotal + (entrega === 'domicilio' ? oferta.costo_domicilio ?? 0 : 0);

  async function confirmar() {
    if (enviando) return;
    setEnviando(true);
    setError(null);
    try {
      await onConfirmar({ metodoPago: pago, tipoEntrega: entrega, telefono: telefono.trim(), pagaCon: pago === 'efectivo' ? pagaCon : null });
    } catch (e) {
      setError(messageFromError(e, 'No pudimos hacer el pedido. Intenta de nuevo.'));
      setEnviando(false);
    }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onCerrar}>
      <Pressable style={styles.veloAbajo} onPress={onCerrar}>
        <EspacioTecladoModal pegado>
          <Pressable style={styles.hojaAbajo} onPress={() => {}}>
            <Text style={styles.hojaTitulo}>Pedir a {oferta.negocio.nombre}</Text>

            <Text style={styles.hojaSeccion}>¿Cómo lo recibes?</Text>
            <View style={styles.par}>
              <Eleccion texto="A domicilio" activa={entrega === 'domicilio'} deshabilitada={!hace} onPress={() => setEntrega('domicilio')} />
              <Eleccion texto="Lo recojo" activa={entrega === 'recoger'} onPress={() => setEntrega('recoger')} />
            </View>

            <Text style={styles.hojaSeccion}>¿Cómo pagas?</Text>
            <View style={styles.par}>
              <Eleccion texto="Efectivo" activa={pago === 'efectivo'} onPress={() => setPago('efectivo')} />
              <Eleccion
                texto="Transferencia"
                activa={pago === 'transferencia'}
                deshabilitada={!oferta.negocio.acepta_transferencia}
                onPress={() => setPago('transferencia')}
              />
            </View>
            {!oferta.negocio.acepta_transferencia && <Text style={styles.nota}>Esta {negocio} solo recibe efectivo.</Text>}

            {pago === 'efectivo' && entrega === 'domicilio' && (
              <>
                <Text style={styles.hojaSeccion}>¿Con cuánto pagas?</Text>
                <View style={styles.par}>
                  <Eleccion texto="Exacto" activa={pagaCon == null} onPress={() => setPagaCon(null)} />
                  {billetesPara(total).map(b => (
                    <Eleccion key={b} texto={cop(b)} activa={pagaCon === b} onPress={() => setPagaCon(b)} />
                  ))}
                </View>
              </>
            )}

            <Text style={styles.hojaSeccion}>Tu celular</Text>
            <TextInput
              style={styles.campo}
              value={telefono}
              onChangeText={setTelefono}
              keyboardType="phone-pad"
              maxLength={10}
              placeholder="3001234567"
              placeholderTextColor={c.mutedSoft}
            />

            <View style={styles.totalFila}>
              <Text style={styles.totalTxt}>Total</Text>
              <Text style={styles.total}>{cop(total)}</Text>
            </View>
            {!!oferta.cobertura?.faltan.length && (
              <Text style={styles.nota}>No incluye: {oferta.cobertura.faltan.join(', ')}.</Text>
            )}
            <Text style={styles.nota}>Le pagas directo a la {negocio}. Vitrina no cobra comisión.</Text>
            {!!error && <Text style={styles.error}>{error}</Text>}

            <PressableScale style={[styles.boton, enviando && styles.botonOff]} onPress={confirmar} disabled={enviando}>
              {enviando ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.botonTxt}>Confirmar pedido</Text>}
            </PressableScale>
          </Pressable>
        </EspacioTecladoModal>
      </Pressable>
    </Modal>
  );
}

function Eleccion({ texto, activa, deshabilitada, onPress }: { texto: string; activa: boolean; deshabilitada?: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      style={[styles.opcion, deshabilitada && styles.opcionOff]}
      onPress={deshabilitada ? undefined : onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: activa, disabled: deshabilitada }}>
      <View style={[styles.opcionFondo, { opacity: activa ? 1 : 0 }]} />
      <Text style={[styles.opcionTxt, activa && styles.opcionTxtActiva]}>{texto}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  fondo: { flex: 1, backgroundColor: c.bg },
  flex: { flex: 1 },
  contenido: { padding: 16, paddingBottom: 48, gap: 12 },
  tarjeta: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 16, gap: 10, ...shadow.soft },
  etiqueta: { color: c.muted, fontFamily: font.semibold, fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.6 },
  texto: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 18, lineHeight: 24 },
  estadoFila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  punto: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.success },
  estadoTxt: { color: c.text, fontFamily: font.medium, fontSize: 13 },
  reloj: { fontFamily: font.bold, color: c.textStrong },
  avisados: { color: c.muted, fontFamily: font.regular, fontSize: 12 },
  seccion: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 15, marginTop: 6 },
  esperando: { alignItems: 'center', gap: 6, paddingVertical: 28 },
  esperandoTitulo: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 16 },
  esperandoTxt: { color: c.muted, fontFamily: font.regular, fontSize: 13, textAlign: 'center', paddingHorizontal: 24 },
  otraVez: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.accentSoft,
    borderRadius: 22,
    height: 44,
  },
  otraVezTxt: { color: c.goldText, fontFamily: font.bold, fontSize: 14 },
  elegidaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: c.successSoft,
    borderRadius: radius.lg,
    padding: 14,
  },
  elegidaTitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  elegidaTxt: { color: c.success, fontFamily: font.semibold, fontSize: 13 },
  oferta: {
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    padding: 14,
    gap: 10,
    borderWidth: 1.5,
    borderColor: c.surface,
    ...shadow.soft,
  },
  ofertaApagada: { opacity: 0.55 },
  ofertaElegida: { borderColor: c.success },
  ofertaCabeza: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  orden: { width: 26, height: 26, borderRadius: 13, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center' },
  ordenTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 13 },
  logo: { width: 40, height: 40, borderRadius: 20, backgroundColor: c.surface2 },
  logoVacio: { alignItems: 'center', justifyContent: 'center' },
  negocio: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  meta: { color: c.muted, fontFamily: font.regular, fontSize: 12 },
  lineas: { gap: 6 },
  linea: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  lineaNombre: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 14 },
  lineaPrecio: { color: c.text, fontFamily: font.semibold, fontSize: 14 },
  otraMarca: { color: c.info, fontFamily: font.semibold, fontSize: 11, marginTop: 1 },
  verTodos: { color: c.goldText, fontFamily: font.semibold, fontSize: 13 },
  lista: { gap: 4 },
  listaItem: { color: c.text, fontFamily: font.medium, fontSize: 15 },
  listaCant: { color: c.goldText, fontFamily: font.bold },
  listaNota: { color: c.muted, fontFamily: font.regular, fontSize: 12 },
  chipFila: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  cobertura: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    overflow: 'hidden',
  },
  coberturaFondo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  coberturaCompleta: { backgroundColor: c.successSoft },
  coberturaParcial: { backgroundColor: c.accentSoft },
  coberturaTxt: { fontFamily: font.bold, fontSize: 13 },
  faltan: { color: c.text, fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
  faltanEtiqueta: { color: c.danger, fontFamily: font.semibold },
  consejo: { flexDirection: 'row', gap: 8, backgroundColor: c.infoSoft, borderRadius: radius.sm, padding: 10 },
  consejoTxt: { flex: 1, color: c.text, fontFamily: font.regular, fontSize: 13, lineHeight: 18, fontStyle: 'italic' },
  resumen: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: c.border,
    paddingTop: 10,
  },
  resumenTxt: { flex: 1, color: c.muted, fontFamily: font.regular, fontSize: 12 },
  total: { color: c.goldText, fontFamily: font.display, fontSize: 20 },
  acciones: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reportar: { color: c.muted, fontFamily: font.semibold, fontSize: 13, textDecorationLine: 'underline' },
  elegir: { backgroundColor: c.accent, borderRadius: 20, height: 40, paddingHorizontal: 22, justifyContent: 'center', ...shadow.gold },
  elegirTxt: { color: c.onAccent, fontFamily: font.bold, fontSize: 14 },
  elegidaMarca: { color: c.success, fontFamily: font.bold, fontSize: 13 },
  cancelar: { alignItems: 'center', paddingVertical: 12 },
  cancelarTxt: { color: c.danger, fontFamily: font.semibold, fontSize: 14 },
  velo: { flex: 1, backgroundColor: c.scrim, justifyContent: 'center', padding: 24 },
  veloAbajo: { flex: 1, backgroundColor: c.scrim, justifyContent: 'flex-end' },
  hoja: { backgroundColor: c.surface, borderRadius: radius.xl, padding: 20, gap: 10, ...shadow.card },
  hojaAbajo: {
    backgroundColor: c.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: 20,
    paddingBottom: 28,
    gap: 8,
  },
  hojaTitulo: { color: c.textStrong, fontFamily: font.display, fontSize: 19 },
  hojaTxt: { color: c.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
  hojaSeccion: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14, marginTop: 6 },
  par: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcion: {
    borderRadius: 19,
    borderWidth: 1,
    borderColor: c.borderStrong,
    paddingHorizontal: 14,
    height: 38,
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: c.surface,
  },
  opcionOff: { opacity: 0.4 },
  opcionFondo: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.brand },
  opcionTxt: { color: c.text, fontFamily: font.semibold, fontSize: 14 },
  opcionTxtActiva: { color: c.onBrand },
  motivo: { backgroundColor: c.surface2, borderRadius: radius.md, padding: 14 },
  motivoTxt: { color: c.textStrong, fontFamily: font.semibold, fontSize: 14 },
  campo: {
    backgroundColor: c.bg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: c.borderStrong,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: c.textStrong,
    fontFamily: font.regular,
    fontSize: 15,
  },
  totalFila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  totalTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 16 },
  nota: { color: c.muted, fontFamily: font.regular, fontSize: 12 },
  error: { color: c.danger, fontFamily: font.semibold, fontSize: 13 },
  boton: { backgroundColor: c.brand, borderRadius: 26, height: 52, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  botonOff: { opacity: 0.7 },
  botonTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
}));
