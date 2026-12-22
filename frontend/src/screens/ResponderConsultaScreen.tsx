/**
 * Responder una consulta (droguería): arriba lo que la persona cuenta, para
 * quién es, sus alergias y su fórmula si la subió. Abajo, los productos de mi
 * catálogo que le sirven: un toque los agrega a la oferta con su precio. Lo
 * que no salió se busca en el catálogo o se escribe a mano. Un consejo
 * opcional («Una cada 8 horas») y «Enviar oferta».
 *
 * La persona ve las ofertas en el orden en que llegan: responder rápido
 * cuenta. «No lo tengo» la saca de la bandeja.
 *
 * Una lista de mercado (tienda) se cotiza producto por producto en
 * CotizarLista.
 */
import ImagenConCarga from '../components/ImagenConCarga';
import CargaMascota from '../components/mascota/CargaMascota';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, TextInput, View } from 'react-native';
import {
  buscarProductosConsulta,
  ConsultaNegocio,
  descartarConsulta,
  getConsultaNegocio,
  imagenUrl,
  ofrecerConsulta,
  ProductoSugerido,
  retirarOfertaConsulta,
  rutaFormulaConsulta,
} from '../api';
import { useAuth } from '../AuthContext';
import { API_URL } from '../config';
import { FadeInView, PressableScale } from '../components/anim';
import { ScrollTeclado } from '../components/EspacioTeclado';
import CotizarLista, { LineaLista } from '../components/CotizarLista';
import ErrorCarga from '../components/ErrorCarga';
import Icon from '../components/Icon';
import { BordeDestello } from '../components/BordeDestello';
import { ChipsDatosConsulta, cop, distanciaTexto, restanteTexto, useSegundosRestantes } from '../components/PiezasConsulta';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { useLecturaEnFoco } from '../useLectura';
import { usePolling } from '../usePolling';

type Props = NativeStackScreenProps<RootStackParamList, 'ResponderConsulta'>;

/** Un renglón de mi oferta mientras la armo. El precio va como texto para poder editarlo. */
type Renglon = { clave: string; producto_id: number | null; nombre: string; precio: string; cantidad: number };

const soloNumeros = (t: string) => t.replace(/[^0-9]/g, '');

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
  const [renglones, setRenglones] = useState<Renglon[]>([]);
  const [mensaje, setMensaje] = useState('');
  const [buscar, setBuscar] = useState('');
  const [encontrados, setEncontrados] = useState<ProductoSugerido[]>([]);
  const [aMano, setAMano] = useState({ nombre: '', precio: '' });
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [verFormula, setVerFormula] = useState(false);
  const cargoOferta = useRef(false);
  const segundos = useSegundosRestantes(consulta?.estado === 'abierta' ? consulta.expira_at : null);

  const cargar = useCallback(() => {
    getConsultaNegocio(token, negocioId, id)
      .then(r => {
        setConsulta(r.consulta);
        setDomicilio(r.costoDomicilio);
        setMinutos(r.minutos);
        setError(null);
        // Si ya ofrecí, arranco con mi oferta para cambiarla (una sola vez: no piso lo que estoy editando).
        if (!cargoOferta.current && r.consulta.mi_oferta) {
          cargoOferta.current = true;
          setRenglones(
            r.consulta.mi_oferta.lineas.map((l, i) => ({
              clave: `o${i}`,
              producto_id: l.producto_id,
              nombre: l.nombre,
              precio: String(l.precio),
              cantidad: l.cantidad,
            })),
          );
          setMensaje(r.consulta.mi_oferta.mensaje ?? '');
        }
      })
      .catch(e => setError(messageFromError(e, 'No pudimos abrir la consulta.')));
  }, [token, negocioId, id]);

  useLecturaEnFoco(cargar);
  usePolling(cargar, 20000, ['solicitudes']);

  // Búsqueda en mi catálogo, con una pausa corta mientras escribe.
  useEffect(() => {
    const texto = buscar.trim();
    if (texto.length < 2) {
      setEncontrados([]);
      return;
    }
    const t = setTimeout(() => {
      buscarProductosConsulta(token, negocioId, id, texto).then(setEncontrados).catch(() => setEncontrados([]));
    }, 350);
    return () => clearTimeout(t);
  }, [buscar, token, negocioId, id]);

  if (error && !consulta) {
    return (
      <View style={styles.fondo}>
        <ErrorCarga serio mensaje={error} reintentar={cargar} />
      </View>
    );
  }
  if (!consulta) {
    return <CargaMascota accion="leer" texto="Abriendo la consulta" icono="sobre" />;
  }

  const abierta = consulta.estado === 'abierta' && segundos > 0;
  const miPendiente = consulta.mi_oferta?.estado === 'pendiente';
  const puedeOfrecer = abierta && (!consulta.llena || miPendiente) && consulta.mi_oferta?.estado !== 'reportada';
  const subtotal = renglones.reduce((s, r) => s + (Number(r.precio) || 0) * r.cantidad, 0);
  const elegido = (p: ProductoSugerido) => renglones.some(r => r.producto_id === p.id);

  function alternar(p: ProductoSugerido) {
    setRenglones(rs =>
      rs.some(r => r.producto_id === p.id)
        ? rs.filter(r => r.producto_id !== p.id)
        : [...rs, { clave: `p${p.id}`, producto_id: p.id, nombre: p.nombre, precio: String(p.precio), cantidad: 1 }],
    );
  }

  function agregarAMano() {
    const nombre = aMano.nombre.trim();
    if (nombre.length < 2 || !Number(aMano.precio)) return;
    setRenglones(rs => [...rs, { clave: `m${Date.now()}`, producto_id: null, nombre, precio: aMano.precio, cantidad: 1 }]);
    setAMano({ nombre: '', precio: '' });
  }

  function cambiar(clave: string, cambios: Partial<Renglon>) {
    setRenglones(rs => rs.map(r => (r.clave === clave ? { ...r, ...cambios } : r)).filter(r => r.cantidad > 0));
  }

  async function enviar() {
    if (enviando) return;
    if (renglones.length === 0) {
      setErrorEnvio('Agrega al menos un producto.');
      return;
    }
    if (renglones.some(r => !Number(r.precio))) {
      setErrorEnvio('Escribe el precio de cada producto.');
      return;
    }
    setEnviando(true);
    setErrorEnvio(null);
    try {
      const r = await ofrecerConsulta(
        token,
        negocioId,
        id,
        renglones.map(x => ({ producto_id: x.producto_id, nombre: x.nombre, precio: Number(x.precio), cantidad: x.cantidad })),
        mensaje,
      );
      setConsulta(r.consulta);
      toast.exito(r.message);
      navigation.goBack();
    } catch (e) {
      setErrorEnvio(messageFromError(e, 'No pudimos enviar tu oferta. Intenta de nuevo.'));
      cargar();
    } finally {
      setEnviando(false);
    }
  }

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

  const mercado = consulta.tipo === 'mercado';
  const sugeridos = consulta.sugeridos ?? [];
  const formulaFuente = { uri: `${API_URL}${rutaFormulaConsulta(id)}`, headers: { Authorization: `Bearer ${token}` } };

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
          {mercado ? (
            <>
              <Text style={styles.texto}>🛒 Lista de {consulta.datos.lista?.length ?? 0} producto{consulta.datos.lista?.length === 1 ? '' : 's'}</Text>
              <Text style={styles.ayuda}>{consulta.texto}</Text>
            </>
          ) : (
            <>
              <Text style={styles.texto}>«{consulta.texto}»</Text>
              <ChipsDatosConsulta datos={consulta.datos} tieneFormula={consulta.tiene_formula} />
            </>
          )}
          {consulta.tiene_formula && (
            <PressableScale style={styles.formula} onPress={() => setVerFormula(true)}>
              <ImagenConCarga source={formulaFuente} resizeMethod="resize" style={styles.formulaMini} />
              <Text style={styles.formulaTxt}>Ver la fórmula ›</Text>
            </PressableScale>
          )}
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
        {consulta.estado === 'cerrada' && <Text style={styles.cerrada}>Esta consulta ya se cerró.</Text>}
        {abierta && consulta.llena && !miPendiente && <Text style={styles.cerrada}>Esta persona ya recibió todas las ofertas que caben.</Text>}
        {consulta.mi_oferta?.estado === 'reportada' && <Text style={styles.cerrada}>La persona reportó tu oferta.</Text>}

        {puedeOfrecer && mercado && (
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
        {puedeOfrecer && !mercado && (
          <>
            <View style={styles.recordatorio}>
              <Icon name="escudo" size={16} color={c.info} />
              <Text style={styles.recordatorioTxt}>
                Ofrece solo medicamentos de venta libre{consulta.tiene_formula ? ', o los de la fórmula que subió' : ''}. Revisa la edad y las alergias.
              </Text>
            </View>

            <Text style={styles.seccion}>De tu catálogo</Text>
            {sugeridos.length === 0 ? (
              <Text style={styles.ayuda}>No encontramos productos tuyos para esto. Búscalos o escríbelos abajo.</Text>
            ) : (
              <Text style={styles.ayuda}>Un toque los agrega a tu oferta.</Text>
            )}
            {sugeridos.map(p => (
              <FilaProducto key={p.id} producto={p} elegido={elegido(p)} onPress={() => alternar(p)} />
            ))}

            <BordeDestello radio={radius.md}>
              <TextInput
                style={styles.campoBusqueda}
                value={buscar}
                onChangeText={setBuscar}
                placeholder="Buscar otro producto de tu catálogo"
                placeholderTextColor={c.mutedSoft}
              />
            </BordeDestello>
            {encontrados
              .filter(p => !sugeridos.some(s => s.id === p.id))
              .map(p => (
                <FilaProducto key={p.id} producto={p} elegido={elegido(p)} onPress={() => alternar(p)} />
              ))}

            <Text style={styles.ayuda}>¿No lo tienes publicado? Escríbelo:</Text>
            <View style={styles.aMano}>
              <TextInput
                style={[styles.campo, styles.flex]}
                value={aMano.nombre}
                onChangeText={nombre => setAMano(a => ({ ...a, nombre }))}
                placeholder="Producto"
                placeholderTextColor={c.mutedSoft}
                maxLength={120}
              />
              <TextInput
                style={[styles.campo, styles.precioCampo]}
                value={aMano.precio}
                onChangeText={precio => setAMano(a => ({ ...a, precio: soloNumeros(precio) }))}
                placeholder="Precio"
                placeholderTextColor={c.mutedSoft}
                keyboardType="number-pad"
                maxLength={7}
              />
              <PressableScale style={styles.mas} onPress={agregarAMano} accessibilityLabel="Agregar producto">
                <Text style={styles.masTxt}>+</Text>
              </PressableScale>
            </View>

            {renglones.length > 0 && (
              <View style={styles.tarjeta}>
                <Text style={styles.seccionDentro}>Tu oferta</Text>
                {renglones.map(r => (
                  <View key={r.clave} style={styles.renglon}>
                    <Text style={styles.renglonNombre} numberOfLines={2}>{r.nombre}</Text>
                    <View style={styles.contador}>
                      <Pressable style={styles.paso} onPress={() => cambiar(r.clave, { cantidad: r.cantidad - 1 })} hitSlop={6}>
                        <Text style={styles.pasoTxt}>−</Text>
                      </Pressable>
                      <Text style={styles.cantidad}>{r.cantidad}</Text>
                      <Pressable style={styles.paso} onPress={() => cambiar(r.clave, { cantidad: Math.min(20, r.cantidad + 1) })} hitSlop={6}>
                        <Text style={styles.pasoTxt}>+</Text>
                      </Pressable>
                    </View>
                    <TextInput
                      style={styles.precioRenglon}
                      value={r.precio}
                      onChangeText={t => cambiar(r.clave, { precio: soloNumeros(t) })}
                      keyboardType="number-pad"
                      maxLength={7}
                      accessibilityLabel={`Precio de ${r.nombre}`}
                    />
                  </View>
                ))}
                <TextInput
                  style={[styles.campo, styles.mensaje]}
                  value={mensaje}
                  onChangeText={setMensaje}
                  placeholder="Consejo para la persona (opcional). Ej.: Una tableta cada 8 horas, con comida."
                  placeholderTextColor={c.mutedSoft}
                  multiline
                  maxLength={300}
                />
                <View style={styles.fila}>
                  <Text style={styles.meta}>Productos</Text>
                  <Text style={styles.valor}>{cop(subtotal)}</Text>
                </View>
                <View style={styles.fila}>
                  <Text style={styles.meta}>{domicilio == null ? 'No haces domicilios: lo recoge' : 'Domicilio'}</Text>
                  {domicilio != null && <Text style={styles.valor}>{cop(domicilio)}</Text>}
                </View>
                {minutos != null && domicilio != null && <Text style={styles.meta}>Le llegaría en ~{minutos} min (tu preparación + el camino).</Text>}
                <View style={styles.fila}>
                  <Text style={styles.totalTxt}>Total para la persona</Text>
                  <Text style={styles.total}>{cop(subtotal + (domicilio ?? 0))}</Text>
                </View>
              </View>
            )}

            {!!errorEnvio && <Text style={styles.error}>{errorEnvio}</Text>}
            <PressableScale style={[styles.boton, enviando && styles.botonOff]} onPress={enviar} disabled={enviando}>
              {enviando ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.botonTxt}>{miPendiente ? 'Cambiar mi oferta' : 'Enviar oferta'}</Text>}
            </PressableScale>
            {miPendiente ? (
              <Pressable style={styles.secundario} onPress={retirar}>
                <Text style={styles.peligroTxt}>Retirar mi oferta</Text>
              </Pressable>
            ) : (
              <Pressable style={styles.secundario} onPress={noLoTengo}>
                <Text style={styles.secundarioTxt}>No lo tengo</Text>
              </Pressable>
            )}
          </>
        )}
      </ScrollTeclado>

      <Modal visible={verFormula} transparent animationType="fade" onRequestClose={() => setVerFormula(false)}>
        <Pressable style={styles.veloFoto} onPress={() => setVerFormula(false)}>
          <ImagenConCarga source={formulaFuente} resizeMethod="resize" resizeMode="contain" style={styles.fotoGrande} />
          <Text style={styles.cerrarFoto}>Toca para cerrar</Text>
        </Pressable>
      </Modal>
    </View>
  );
}

function FilaProducto({ producto: p, elegido, onPress }: { producto: ProductoSugerido; elegido: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <PressableScale style={styles.producto} onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: elegido }}>
      {p.imagen ? (
        <ImagenConCarga source={{ uri: imagenUrl(p.imagen) }} resizeMethod="resize" style={styles.productoFoto} />
      ) : (
        <View style={[styles.productoFoto, styles.productoSinFoto]}>
          <Icon name="caja" size={16} color={c.muted} />
        </View>
      )}
      <Text style={styles.productoNombre} numberOfLines={2}>{p.nombre}</Text>
      <Text style={styles.productoPrecio}>{cop(p.precio)}</Text>
      {/* Borde siempre puesto; el relleno se muestra con opacidad. */}
      <View style={styles.marca}>
        <View style={[styles.marcaLlena, { opacity: elegido ? 1 : 0 }]}>
          <Icon name="check" size={13} color={c.onAccent} />
        </View>
      </View>
    </PressableScale>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  fondo: { flex: 1, backgroundColor: c.bg },
  flex: { flex: 1 },
  contenido: { padding: 16, paddingBottom: 48, gap: 10 },
  tarjeta: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 14, gap: 10, ...shadow.soft },
  fila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  meta: { flex: 1, color: c.muted, fontFamily: font.regular, fontSize: 12 },
  reloj: { color: c.goldText, fontFamily: font.bold, fontSize: 14 },
  texto: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 18, lineHeight: 24 },
  formula: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  formulaMini: { width: 48, height: 48, borderRadius: radius.sm, backgroundColor: c.surface2 },
  formulaTxt: { color: c.info, fontFamily: font.semibold, fontSize: 14 },
  ofertasVan: { color: c.muted, fontFamily: font.regular, fontSize: 12 },
  elegida: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.successSoft, borderRadius: radius.lg, padding: 14 },
  elegidaTxt: { color: c.success, fontFamily: font.bold, fontSize: 15 },
  cerrada: { color: c.muted, fontFamily: font.medium, fontSize: 14, textAlign: 'center', paddingVertical: 8 },
  recordatorio: { flexDirection: 'row', gap: 8, backgroundColor: c.infoSoft, borderRadius: radius.md, padding: 12 },
  recordatorioTxt: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
  seccion: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 15, marginTop: 6 },
  seccionDentro: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 15 },
  ayuda: { color: c.muted, fontFamily: font.regular, fontSize: 13 },
  producto: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: c.surface,
    borderRadius: radius.md,
    padding: 10,
    ...shadow.low,
  },
  productoFoto: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: c.surface2 },
  productoSinFoto: { alignItems: 'center', justifyContent: 'center' },
  productoNombre: { flex: 1, color: c.textStrong, fontFamily: font.semibold, fontSize: 14 },
  productoPrecio: { color: c.goldText, fontFamily: font.bold, fontSize: 14 },
  marca: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: c.accent, overflow: 'hidden' },
  marcaLlena: { flex: 1, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' },
  campo: {
    backgroundColor: c.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: c.borderStrong,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: c.textStrong,
    fontFamily: font.regular,
    fontSize: 14,
  },
  // Como `campo`, pero el borde y el fondo los pone BordeDestello.
  campoBusqueda: { paddingHorizontal: 11, paddingVertical: 9, color: c.textStrong, fontFamily: font.regular, fontSize: 14 },
  aMano: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  precioCampo: { width: 92 },
  mas: { width: 42, height: 42, borderRadius: 21, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center' },
  masTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 22, marginTop: -2 },
  renglon: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  renglonNombre: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 14 },
  contador: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  paso: { width: 28, height: 28, borderRadius: 14, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' },
  pasoTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 16 },
  cantidad: { color: c.textStrong, fontFamily: font.bold, fontSize: 14, minWidth: 18, textAlign: 'center' },
  precioRenglon: {
    width: 84,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: c.borderStrong,
    paddingHorizontal: 8,
    paddingVertical: 6,
    color: c.textStrong,
    fontFamily: font.semibold,
    fontSize: 14,
    textAlign: 'right',
  },
  mensaje: { minHeight: 64, textAlignVertical: 'top' },
  valor: { color: c.text, fontFamily: font.semibold, fontSize: 14 },
  totalTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  total: { color: c.goldText, fontFamily: font.display, fontSize: 20 },
  error: { color: c.danger, fontFamily: font.semibold, fontSize: 13, textAlign: 'center' },
  boton: { backgroundColor: c.brand, borderRadius: 26, height: 52, alignItems: 'center', justifyContent: 'center', marginTop: 6, ...shadow.card },
  botonOff: { opacity: 0.7 },
  botonTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
  secundario: { alignItems: 'center', paddingVertical: 12 },
  secundarioTxt: { color: c.muted, fontFamily: font.semibold, fontSize: 14 },
  peligroTxt: { color: c.danger, fontFamily: font.semibold, fontSize: 14 },
  veloFoto: { flex: 1, backgroundColor: c.scrim, alignItems: 'center', justifyContent: 'center', padding: 16 },
  fotoGrande: { width: '100%', height: '85%' },
  cerrarFoto: { color: c.onHeader, fontFamily: font.semibold, fontSize: 13, marginTop: 8 },
}));
