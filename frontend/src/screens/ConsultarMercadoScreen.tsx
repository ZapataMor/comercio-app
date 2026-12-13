/**
 * «Cotiza tu mercado»: la persona arma su lista (producto y cantidad), dice si
 * acepta otra marca y a dónde se la llevan. Las tiendas de barrio abiertas
 * cerca la cotizan con lo que tienen y le dicen qué les falta; ella elige
 * (pantalla Consulta). Puede repetir su última lista con un toque.
 */
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { crearListaMercado, getConsultas, ItemLista } from '../api';
import { useAuth } from '../AuthContext';
import { FadeInView, PressableScale } from '../components/anim';
import { ScrollTeclado } from '../components/EspacioTeclado';
import Icon from '../components/Icon';
import { Casilla, SelectorDireccionConsulta, useDireccionesConsulta } from '../components/PiezasConsulta';
import { messageFromError } from '../formErrors';
import { RootStackParamList } from '../navTypes';
import { font, makeStyles, radius, useTheme } from '../theme';
import { useToast } from '../Toast';

type Props = NativeStackScreenProps<RootStackParamList, 'ConsultarMercado'>;

/** Lo que más se compra en la tienda: un toque y queda en la lista. */
const FRECUENTES = ['Arroz', 'Huevos', 'Aceite', 'Azúcar', 'Leche', 'Pan', 'Café', 'Pasta', 'Frijoles', 'Papel higiénico', 'Jabón', 'Gaseosa'];

const MAX_ITEMS = 30;

export default function ConsultarMercadoScreen({ navigation, route }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  const { auth } = useAuth();
  const token = auth!.token;
  const toast = useToast();

  // «Pedir otra cotización» la trae ya escrita.
  const [lista, setLista] = useState<ItemLista[]>(route.params?.lista ?? []);
  const [nuevo, setNuevo] = useState('');
  const [nota, setNota] = useState('');
  const [reemplazos, setReemplazos] = useState(true);
  const [acepto, setAcepto] = useState(false);
  const [anterior, setAnterior] = useState<ItemLista[] | null>(null);
  const { direcciones, direccionId, setDireccionId } = useDireccionesConsulta(token);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const campo = useRef<TextInput>(null);

  // La última lista que pidió, para repetirla con un toque.
  useEffect(() => {
    getConsultas(token)
      .then(l => setAnterior(l.find(x => x.tipo === 'mercado' && x.datos.lista?.length)?.datos.lista ?? null))
      .catch(() => {});
  }, [token]);

  function agregar(nombre: string) {
    const limpio = nombre.trim().replace(/\s+/g, ' ');
    if (limpio.length < 2) return;
    setError(null);
    setLista(actual => {
      const i = actual.findIndex(x => x.nombre.toLowerCase() === limpio.toLowerCase());
      if (i >= 0) return actual.map((x, j) => (j === i ? { ...x, cantidad: Math.min(99, x.cantidad + 1) } : x));
      if (actual.length >= MAX_ITEMS) {
        setError(`Tu lista puede tener máximo ${MAX_ITEMS} productos.`);
        return actual;
      }
      return [...actual, { nombre: limpio.charAt(0).toUpperCase() + limpio.slice(1), cantidad: 1 }];
    });
  }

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
      toast.exito('¡Lista enviada!', `Le avisamos a ${consulta.negocios_avisados} tienda${consulta.negocios_avisados === 1 ? '' : 's'} cerca de ti.`);
      navigation.replace('Consulta', { id: consulta.id });
    } catch (e) {
      setError(messageFromError(e, 'No pudimos enviar tu lista. Intenta de nuevo.'));
    } finally {
      setEnviando(false);
    }
  }

  const unidades = lista.reduce((n, x) => n + x.cantidad, 0);

  return (
    <View style={styles.fondo}>
      <ScrollTeclado contentContainerStyle={styles.contenido} keyboardShouldPersistTaps="handled">
        <FadeInView>
          <View style={styles.cabecera}>
            <View style={styles.icono}>
              <Icon name="carrito" size={26} color={c.onAccent} />
            </View>
            <Text style={styles.titulo}>Cotiza tu mercado</Text>
            <Text style={styles.subtitulo}>
              Escribe tu lista. Las tiendas abiertas cerca de ti te dicen cuánto te sale todo y qué les falta, y tú eliges.
            </Text>
          </View>
        </FadeInView>

        <View style={styles.tarjeta}>
          <View style={styles.agregarFila}>
            <TextInput
              ref={campo}
              style={styles.campoNuevo}
              value={nuevo}
              onChangeText={setNuevo}
              placeholder="Ej.: Arroz Diana 1 kg"
              placeholderTextColor={c.mutedSoft}
              maxLength={80}
              returnKeyType="done"
              submitBehavior="submit"
              onSubmitEditing={() => {
                agregar(nuevo);
                setNuevo('');
              }}
              accessibilityLabel="Producto para agregar a la lista"
            />
            <PressableScale
              style={styles.botonMas}
              onPress={() => {
                agregar(nuevo);
                setNuevo('');
                campo.current?.focus();
              }}
              accessibilityRole="button"
              accessibilityLabel="Agregar a la lista">
              <Icon name="mas" size={20} color={c.onBrand} />
            </PressableScale>
          </View>
          <View style={styles.frecuentes}>
            {FRECUENTES.filter(f => !lista.some(x => x.nombre.toLowerCase() === f.toLowerCase())).map(f => (
              <Pressable key={f} style={styles.frecuente} onPress={() => agregar(f)} accessibilityRole="button" accessibilityLabel={`Agregar ${f}`}>
                <Text style={styles.frecuenteTxt}>+ {f}</Text>
              </Pressable>
            ))}
          </View>
          {!!anterior && lista.length === 0 && (
            <PressableScale style={styles.repetir} onPress={() => setLista(anterior)} accessibilityRole="button">
              <Icon name="refrescar" size={16} color={c.goldText} />
              <Text style={styles.repetirTxt} numberOfLines={1}>
                Repetir mi última lista ({anterior.length} producto{anterior.length === 1 ? '' : 's'})
              </Text>
            </PressableScale>
          )}
        </View>

        {lista.length > 0 && (
          <View style={styles.tarjeta}>
            <View style={styles.listaCabecera}>
              <Icon name="lista" size={16} color={c.text} />
              <Text style={styles.listaTitulo}>
                Tu lista · {lista.length} producto{lista.length === 1 ? '' : 's'}
                {unidades !== lista.length ? ` (${unidades} unidades)` : ''}
              </Text>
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
        <SelectorDireccionConsulta direcciones={direcciones} direccionId={direccionId} onCambiar={setDireccionId} />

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
  cabecera: { alignItems: 'center', gap: 8, marginBottom: 6 },
  icono: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: c.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.gold,
  },
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 26, textAlign: 'center' },
  subtitulo: { color: c.muted, fontFamily: font.regular, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  tarjeta: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 14, gap: 12, ...shadow.soft },
  agregarFila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  campoNuevo: {
    flex: 1,
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: c.borderStrong,
    paddingHorizontal: 14,
    color: c.textStrong,
    fontFamily: font.medium,
    fontSize: 16,
  },
  botonMas: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: c.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frecuentes: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  frecuente: { backgroundColor: c.accentSoft, borderRadius: 15, paddingHorizontal: 11, paddingVertical: 6 },
  frecuenteTxt: { color: c.goldText, fontFamily: font.semibold, fontSize: 12 },
  repetir: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: c.accent,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  repetirTxt: { flex: 1, color: c.goldText, fontFamily: font.semibold, fontSize: 14 },
  listaCabecera: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  listaTitulo: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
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
