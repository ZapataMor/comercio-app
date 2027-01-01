/**
 * «Cotiza tu mercado»: la persona arma su lista (producto y cantidad), dice si
 * acepta otra marca y a dónde se la llevan. Las tiendas de barrio abiertas
 * cerca la cotizan con lo que tienen y le dicen qué les falta; ella elige
 * (pantalla Consulta). Al escribir le sugiere lo que venden cerca, la lista a
 * medio hacer se guarda en el celular y puede repetir las anteriores.
 */
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { crearListaMercado, getConsultas, getTiendasCerca, ItemLista } from '../api';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import { useConfirmar } from '../components/Confirmacion';
import { ScrollTeclado } from '../components/EspacioTeclado';
import Icon from '../components/Icon';
import { Casilla, SelectorDireccionConsulta, useDireccionesConsulta } from '../components/PiezasConsulta';
import { messageFromError } from '../formErrors';
import {
  esDe,
  guardarBorrador,
  leerBorrador,
  leerItem,
  listasAnteriores,
  MAX_ITEMS,
  partirTexto,
  productosPedidos,
  productosRapidos,
  resumenLista,
  sugerirProductos,
  sumarALista,
} from '../mercado';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';
import { usePolling } from '../usePolling';

type Props = NativeStackScreenProps<RootStackParamList, 'ConsultarMercado'>;

export default function ConsultarMercadoScreen({ navigation, route }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth!.token;
  const userId = auth!.user.id;
  const toast = useToast();
  const confirmar = useConfirmar();

  // «Pedir otra cotización» la trae ya escrita.
  const [lista, setLista] = useState<ItemLista[]>(route.params?.lista ?? []);
  const [nuevo, setNuevo] = useState('');
  const [nota, setNota] = useState('');
  const [reemplazos, setReemplazos] = useState(true);
  const [acepto, setAcepto] = useState(false);
  const [anteriores, setAnteriores] = useState<ItemLista[][]>([]);
  /** Lo que ha pedido antes; null mientras se sabe, para que los botones no cambien de puesto. */
  const [pedidos, setPedidos] = useState<string[] | null>(null);
  const rapidos = useMemo(() => (pedidos ? productosRapidos(pedidos) : []), [pedidos]);
  /** Lo que hay cerca de la dirección elegida; null mientras se sabe. */
  const [cerca, setCerca] = useState<{ tiendas: number; productos: string[] } | null>(null);
  /** Hasta leer lo guardado no se guarda: si no, la lista vacía del comienzo lo borraría. */
  const [leido, setLeido] = useState(!!route.params?.lista);
  const entrega = useDireccionesConsulta(token);
  const { direccionId } = entrega;
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const campo = useRef<TextInput>(null);

  // Las últimas listas que pidió, para repetirlas con un toque.
  useEffect(() => {
    getConsultas(token)
      .then(l => {
        const mias = l.filter(x => x.tipo === 'mercado');
        setAnteriores(listasAnteriores(mias));
        setPedidos(productosPedidos(mias));
      })
      .catch(() => setPedidos([]));
  }, [token]);

  // La lista a medio hacer: sigue donde la dejó.
  useEffect(() => {
    if (leido) return;
    let vigente = true;
    leerBorrador(userId).then(b => {
      if (!vigente) return;
      if (b) {
        // Lo que alcanzó a agregar mientras se leía no se pierde.
        setLista(actual => sumarALista(b.lista, actual).lista);
        setNota(actual => actual || b.nota);
        setReemplazos(b.reemplazos);
      }
      setLeido(true);
    });
    return () => {
      vigente = false;
    };
  }, [leido, userId]);

  const enviada = useRef(false);
  useEffect(() => {
    if (leido && !enviada.current) guardarBorrador(userId, { lista, nota, reemplazos });
  }, [leido, userId, lista, nota, reemplazos]);

  // Se sabe si hay quién cotice antes de llenar todo, no al enviar.
  const verCerca = useCallback(() => {
    if (!direccionId) return;
    getTiendasCerca(token, direccionId)
      .then(r => direccionVigente.current === direccionId && setCerca(r))
      .catch(() => {});
  }, [token, direccionId]);
  const direccionVigente = useRef(direccionId);
  useEffect(() => {
    direccionVigente.current = direccionId;
    setCerca(null);
    verCerca();
  }, [direccionId, verCerca]);
  usePolling(verCerca, 60000);

  function agregar(nuevos: ItemLista[]) {
    if (nuevos.length === 0) return;
    const r = sumarALista(lista, nuevos);
    setLista(r.lista);
    setError(r.sobraron > 0 ? `Tu lista puede tener máximo ${MAX_ITEMS} productos.` : null);
  }

  /**
   * Una lista pegada con renglones entra completa. Las comas no se parten aquí
   * sino al agregar: el teclado va por delante de la pantalla y, escribiendo
   * rápido, el mismo producto entraría varias veces.
   */
  function escribir(texto: string) {
    if (!texto.includes('\n')) {
      setNuevo(texto);
      return;
    }
    agregar(partirTexto(texto).items);
    setNuevo('');
  }

  function agregarEscrito() {
    agregar(partirTexto(nuevo).items);
    setNuevo('');
  }

  const { items: escritos, anteriores: yaEscritos, ultimo } = partirTexto(nuevo);
  const sugeridos = sugerirProductos(ultimo, cerca?.productos ?? [], lista, pedidos ?? []);

  function cambiarCantidad(i: number, delta: number) {
    setLista(actual => actual.map((x, j) => (j === i ? { ...x, cantidad: Math.max(1, Math.min(99, x.cantidad + delta)) } : x)));
  }

  const faltante = lista.length === 0
    ? 'Agrega al menos un producto a tu lista.'
    : !direccionId
      ? 'Elige a dónde te lo llevan.'
      : !acepto
        ? 'Acepta que las tiendas lean tu lista.'
        : null;

  async function publicar() {
    if (enviando) return;
    if (faltante) {
      setError(faltante);
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      const consulta = await crearListaMercado(token, { lista, nota, aceptaReemplazos: reemplazos, direccionId: direccionId! });
      enviada.current = true;
      guardarBorrador(userId, null);
      toast.exito('¡Lista enviada!', `Le avisamos a ${consulta.negocios_avisados} tienda${consulta.negocios_avisados === 1 ? '' : 's'} cerca de ti.`);
      navigation.replace('Consulta', { id: consulta.id });
    } catch (e) {
      setError(messageFromError(e, 'No pudimos enviar tu lista. Intenta de nuevo.'));
    } finally {
      setEnviando(false);
    }
  }

  function vaciar() {
    confirmar({
      icono: 'basura',
      titulo: '¿Vaciar tu lista?',
      texto: `Se quitan ${lista.length === 1 ? 'el producto' : `los ${lista.length} productos`} que agregaste.`,
      textoBoton: 'Vaciar',
      peligro: true,
      accion: () => setLista([]),
    });
  }

  const unidades = lista.reduce((n, x) => n + x.cantidad, 0);

  return (
    <View style={styles.fondo}>
      <ScrollTeclado contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
        <FadeInView>
          <View style={styles.cabecera}>
            <Text style={styles.subtitulo}>
              Escribe tu lista. Las tiendas te dicen cuánto sale todo y qué les falta, y tú eliges.
            </Text>
            {!!cerca && (
              <View style={styles.cerca}>
                <View style={[styles.punto, cerca.tiendas === 0 && styles.puntoSin]} />
                <Text style={styles.cercaTxt}>
                  {cerca.tiendas === 0
                    ? 'Ahora no hay tiendas abiertas cerca de tu dirección. Arma tu lista: queda guardada para cuando abran.'
                    : `${cerca.tiendas} tienda${cerca.tiendas === 1 ? ' abierta cerca te puede' : 's abiertas cerca te pueden'} cotizar`}
                </Text>
              </View>
            )}
          </View>
        </FadeInView>

        <View style={styles.tarjeta}>
          <View style={styles.agregarFila}>
            <TextInput
              ref={campo}
              style={styles.campoNuevo}
              value={nuevo}
              onChangeText={escribir}
              placeholder="Ej.: 2 arroz, leche"
              placeholderTextColor={c.mutedSoft}
              // Con renglones se puede pegar una lista entera.
              multiline
              numberOfLines={1}
              maxLength={2000}
              returnKeyType="done"
              submitBehavior="submit"
              onSubmitEditing={agregarEscrito}
              accessibilityLabel="Producto para agregar a la lista"
            />
            <PressableScale
              style={[styles.botonAgregar, escritos.length === 0 && styles.botonAgregarOff]}
              disabled={escritos.length === 0}
              onPress={() => {
                agregarEscrito();
                campo.current?.focus();
              }}
              accessibilityRole="button"
              accessibilityState={{ disabled: escritos.length === 0 }}
              accessibilityLabel="Agregar a la lista">
              <Text style={styles.botonAgregarTxt}>Agregar</Text>
            </PressableScale>
          </View>
          {sugeridos.length > 0 ? (
            <View>
              {sugeridos.map(s => (
                <Pressable
                  key={s}
                  style={styles.sugerido}
                  onPress={() => {
                    agregar([...yaEscritos, { nombre: s, cantidad: leerItem(ultimo)?.cantidad ?? 1 }]);
                    setNuevo('');
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Agregar ${s}`}>
                  <Text style={styles.sugeridoTxt} numberOfLines={1}>{s}</Text>
                  <Icon name="mas" size={15} color={c.goldText} />
                </Pressable>
              ))}
            </View>
          ) : rapidos.length > 0 && (
            <View style={styles.rapidos}>
              <Text style={styles.rapidosTitulo}>Agrega con un toque</Text>
              {[0, 3, 6, 9].map(desde => (
                <View key={desde} style={styles.rapidosFila}>
                  {rapidos.slice(desde, desde + 3).map(p => {
                    // El que ya está se queda en su puesto, marcado: así no se corren los demás.
                    const puesto = lista.some(x => esDe(x.nombre, p));
                    return (
                      <Pressable
                        key={p}
                        style={[styles.rapido, puesto && styles.rapidoPuesto]}
                        onPress={() => agregar([{ nombre: p, cantidad: 1 }])}
                        disabled={puesto}
                        accessibilityRole="button"
                        accessibilityState={{ disabled: puesto }}
                        accessibilityLabel={puesto ? `${p}, ya está en tu lista` : `Agregar ${p}`}>
                        <Text style={styles.rapidoTxt} numberOfLines={2}>{puesto ? `✓ ${p}` : p}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          )}
        </View>

        {anteriores.length > 0 && lista.length === 0 && leido && (
          <View style={styles.tarjeta}>
            <Text style={styles.listaTitulo}>Repetir una lista</Text>
            {anteriores.map((a, i) => (
              <Pressable
                key={i}
                style={styles.item}
                onPress={() => setLista(a)}
                accessibilityRole="button"
                accessibilityLabel={`Repetir la lista: ${resumenLista(a)}`}>
                <Icon name="refrescar" size={16} color={c.goldText} />
                <Text style={styles.itemNombre} numberOfLines={1}>{resumenLista(a)}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {lista.length > 0 && (
          <View style={styles.tarjeta}>
            <View style={styles.listaCabecera}>
              <Icon name="lista" size={16} color={c.text} />
              <Text style={styles.listaTitulo}>
                Tu lista · {lista.length} producto{lista.length === 1 ? '' : 's'}
                {unidades !== lista.length ? ` (${unidades} unidades)` : ''}
              </Text>
              <Pressable onPress={vaciar} hitSlop={8} accessibilityRole="button">
                <Text style={styles.vaciar}>Vaciar</Text>
              </Pressable>
            </View>
            {lista.map((item, i) => (
              <View key={item.nombre} style={styles.item}>
                <Text style={styles.itemNombre} numberOfLines={2}>{item.nombre}</Text>
                <View style={styles.paso}>
                  <Pressable
                    style={styles.pasoBoton}
                    onPress={() => (item.cantidad === 1 ? setLista(l => l.filter((_, j) => j !== i)) : cambiarCantidad(i, -1))}
                    accessibilityRole="button"
                    accessibilityLabel={item.cantidad === 1 ? `Quitar ${item.nombre}` : `Uno menos de ${item.nombre}`}>
                    <Icon name={item.cantidad === 1 ? 'basura' : 'menos'} size={15} color={item.cantidad === 1 ? c.danger : c.text} />
                  </Pressable>
                  <Text style={styles.pasoNum}>{item.cantidad}</Text>
                  <Pressable
                    style={styles.pasoBoton}
                    onPress={() => cambiarCantidad(i, 1)}
                    accessibilityRole="button"
                    accessibilityLabel={`Uno más de ${item.nombre}`}>
                    <Icon name="mas" size={15} color={c.text} />
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}

        <Text style={styles.seccion}>Nota para la tienda (opcional)</Text>
        <TextInput
          style={styles.campo}
          value={nota}
          onChangeText={setNota}
          placeholder="Ej.: Los huevos, rojos. El pan, de hoy."
          placeholderTextColor={c.mutedSoft}
          maxLength={200}
        />

        <View style={styles.reemplazos}>
          <Casilla
            marcada={reemplazos}
            onCambiar={() => setReemplazos(r => !r)}
            texto="Si no tienen la marca que pedí, acepto que me ofrezcan otra parecida (te la marcan como «otra marca»)."
          />
        </View>

        <Text style={styles.seccion}>¿A dónde te lo llevan?</Text>
        <SelectorDireccionConsulta {...entrega} />

        <View style={styles.acepto}>
          <Casilla
            marcada={acepto}
            onCambiar={() => setAcepto(a => !a)}
            texto="Acepto que las tiendas cercanas lean mi lista. No ven mi nombre ni mi celular: solo el barrio, hasta que elija una."
          />
        </View>

        {!!error && <Text style={styles.error}>{error}</Text>}

        <PressableScale style={[styles.boton, enviando && styles.botonOff]} onPress={publicar} disabled={enviando} accessibilityRole="button">
          {enviando ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.botonTxt}>Pedir que me coticen</Text>}
        </PressableScale>
        <Text style={styles.pie}>Pagas en efectivo o por transferencia directa a la tienda que elijas. Vitrina no cobra comisión.</Text>
      </ScrollTeclado>
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  fondo: { flex: 1, backgroundColor: c.bg },
  contenido: { padding: 20, paddingBottom: 48, gap: 10 },
  cabecera: { gap: 8, marginBottom: 4 },
  subtitulo: { color: c.muted, fontFamily: font.regular, fontSize: 14, lineHeight: 20 },
  cerca: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  punto: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.success },
  puntoSin: { backgroundColor: c.warning },
  cercaTxt: { flex: 1, color: c.text, fontFamily: font.semibold, fontSize: 13, lineHeight: 18 },
  tarjeta: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 14, gap: 12, ...shadow.soft },
  agregarFila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  campoNuevo: {
    flex: 1,
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: c.borderStrong,
    paddingHorizontal: 14,
    paddingVertical: 0,
    textAlignVertical: 'center',
    color: c.textStrong,
    fontFamily: font.medium,
    fontSize: 16,
  },
  sugerido: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 44,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
  sugeridoTxt: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 15 },
  botonAgregar: {
    height: 48,
    paddingHorizontal: 16,
    borderRadius: radius.md,
    backgroundColor: c.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonAgregarOff: { opacity: 0.45 },
  botonAgregarTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 15 },
  rapidos: { gap: 6 },
  rapidosTitulo: { color: c.muted, fontFamily: font.semibold, fontSize: 13 },
  rapidosFila: { flexDirection: 'row', gap: 6 },
  rapido: {
    flex: 1,
    // Caben dos renglones: marcarlo no cambia el alto de la fila.
    minHeight: 44,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 12,
    backgroundColor: c.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rapidoPuesto: { opacity: 0.5 },
  rapidoTxt: { color: c.goldText, fontFamily: font.semibold, fontSize: 13, textAlign: 'center' },
  listaCabecera: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  vaciar: { color: c.muted, fontFamily: font.semibold, fontSize: 13 },
  listaTitulo: { flexShrink: 1, flexGrow: 1, color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: c.border,
  },
  itemNombre: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 15 },
  paso: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: c.borderStrong,
    height: 36,
  },
  pasoBoton: { width: 36, height: 34, alignItems: 'center', justifyContent: 'center' },
  pasoNum: { minWidth: 26, textAlign: 'center', color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  seccion: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 15, marginTop: 10 },
  campo: {
    backgroundColor: c.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: c.borderStrong,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: c.textStrong,
    fontFamily: font.regular,
    fontSize: 15,
  },
  reemplazos: { marginTop: 6 },
  acepto: { marginTop: 12 },
  error: { color: c.danger, fontFamily: font.semibold, fontSize: 13, textAlign: 'center' },
  boton: {
    backgroundColor: c.brand,
    borderRadius: 26,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    ...shadow.card,
  },
  botonOff: { opacity: 0.7 },
  botonTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
  pie: { color: c.muted, fontFamily: font.regular, fontSize: 12, lineHeight: 17, textAlign: 'center' },
}));
