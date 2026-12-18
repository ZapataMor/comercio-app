/**
 * «No tengo un producto»: el comerciante marca qué líneas del pedido no
 * tiene y, si quiere, le ofrece al cliente otros productos de su catálogo
 * (los parecidos salen primero). El cliente elige el cambio o cancela.
 *
 * Sin marcar ninguna línea (por ejemplo, se acabó un ingrediente) la nota
 * es obligatoria.
 */
import ImagenConCarga from './ImagenConCarga';
import CargaMascota from './mascota/CargaMascota';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ComercioPedido, getProductosParecidos, imagenUrl, MAX_OFRECIDOS, ProductoOfrecido } from '../api';
import { textoCantidad } from '../cantidades';
import { font, makeStyles, radius, useTheme } from '../theme';
import { PressableScale } from './anim';
import { EspacioTecladoModal } from './EspacioTeclado';
import Icon from './Icon';
import { BordeDestello } from './BordeDestello';

const cop = (n: number) => '$' + Math.round(n).toLocaleString('es-CO');

/** Sin tildes ni mayúsculas, para filtrar el catálogo al escribir. */
const normal = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

type Props = {
  visible: boolean;
  pedido: ComercioPedido;
  token: string;
  negocioId: number;
  enviando: boolean;
  onCerrar: () => void;
  onConfirmar: (datos: { items: number[]; ofrecidos: number[]; motivo?: string }) => void;
};

/** Casilla siempre montada: el relleno cambia de opacidad (fondos condicionales pierden el radio en Android). */
function Casilla({ marcada }: { marcada: boolean }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.casilla, { borderColor: marcada ? c.accent : c.borderStrong }]}>
      <View style={[styles.casillaRelleno, { opacity: marcada ? 1 : 0 }]} />
      {marcada && <Icon name="check" size={14} color={c.onAccent} />}
    </View>
  );
}

export default function InformarFaltante({ visible, pedido, token, negocioId, enviando, onCerrar, onConfirmar }: Props) {
  const { c } = useTheme();
  const styles = useStyles();
  // El Modal ocupa toda la pantalla (borde a borde): el título va bajo la barra de estado.
  const insets = useSafeAreaInsets();
  const [faltan, setFaltan] = useState<number[]>([]);
  const [ofrecidos, setOfrecidos] = useState<number[]>([]);
  const [nota, setNota] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [productos, setProductos] = useState<ProductoOfrecido[]>([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  const lineas = useMemo(() => (pedido.items ?? []).filter(i => i.id != null), [pedido.items]);

  useEffect(() => {
    if (!visible) return;
    setFaltan([]);
    setOfrecidos([]);
    setNota('');
    setBusqueda('');
    setError('');
  }, [visible]);

  // Al cambiar lo que falta, se vuelven a ordenar los productos para ofrecer.
  const claveFaltan = faltan.join(',');
  useEffect(() => {
    if (!visible || faltan.length === 0) {
      setProductos([]);
      return;
    }
    let vigente = true;
    setCargando(true);
    setError('');
    getProductosParecidos(token, negocioId, pedido.id, faltan)
      .then(lista => {
        if (!vigente) return;
        setProductos(lista);
        // Lo ya elegido que siga en el catálogo se conserva.
        setOfrecidos(prev => prev.filter(id => lista.some(p => p.id === id)));
      })
      .catch(e => vigente && setError(e instanceof Error ? e.message : 'No se pudo cargar tu catálogo.'))
      .finally(() => vigente && setCargando(false));
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, claveFaltan, token, negocioId, pedido.id]);

  const filtrados = useMemo(() => {
    const q = normal(busqueda.trim());
    if (!q) return productos;
    return productos.filter(p => normal(p.nombre).includes(q));
  }, [productos, busqueda]);
  // Sin escribir nada se ven los parecidos y unos pocos más; buscando, todo lo que coincida.
  const mostrados = busqueda.trim() ? filtrados.slice(0, 40) : filtrados.slice(0, Math.max(12, filtrados.filter(p => p.parecido).length));

  const motivo = nota.trim();
  const puedeEnviar = !enviando && (faltan.length > 0 || motivo.length >= 5);

  function alternar(lista: number[], id: number, max = Infinity) {
    if (lista.includes(id)) return lista.filter(v => v !== id);
    return lista.length >= max ? lista : [...lista, id];
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={() => !enviando && onCerrar()}>
      <EspacioTecladoModal style={styles.fondo}>
        <ScrollView style={styles.fondo} contentContainerStyle={[styles.contenido, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 48 }]} keyboardShouldPersistTaps="handled">
          <Text style={styles.titulo}>¿Qué producto no tienes?</Text>
          <Text style={styles.texto}>
            Márcalo y, si quieres, ofrécele al cliente algo parecido. Él elige el cambio o cancela el pedido.
          </Text>

          {lineas.map(it => {
            const marcada = faltan.includes(it.id!);
            return (
              <TouchableOpacity
                key={it.id}
                style={[styles.fila, { borderColor: marcada ? c.accent : c.border }]}
                onPress={() => setFaltan(prev => alternar(prev, it.id!))}
                disabled={enviando}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: marcada }}>
                <Casilla marcada={marcada} />
                <View style={styles.filaTexto}>
                  <Text style={styles.nombre}>
                    {textoCantidad(it)} {it.nombre}
                  </Text>
                  {!!it.detalle && <Text style={styles.sub}>{it.detalle}</Text>}
                </View>
                {marcada && <Text style={styles.noHay}>No hay</Text>}
              </TouchableOpacity>
            );
          })}

          {faltan.length > 0 && (
            <>
              <View style={styles.encabezado}>
                <Text style={styles.seccion}>Ofrécele algo parecido</Text>
                <Text style={styles.contador}>
                  {ofrecidos.length} de {MAX_OFRECIDOS}
                </Text>
              </View>
              <Text style={styles.sub}>Opcional. Los parecidos salen primero; busca si quieres ofrecer otro.</Text>
              <BordeDestello radio={radius.md} style={styles.buscador} contenidoStyle={styles.buscadorContenido}>
                <Icon name="lupa" size={16} color={c.muted} />
                <TextInput
                  style={styles.buscadorInput}
                  value={busqueda}
                  onChangeText={setBusqueda}
                  placeholder="Buscar en tu catálogo"
                  placeholderTextColor={c.mutedSoft}
                  editable={!enviando}
                />
              </BordeDestello>
              {cargando && <CargaMascota accion="empacar" texto="Cargando productos" compacto />}
              {!cargando && mostrados.length === 0 && (
                <Text style={styles.sub}>{busqueda.trim() ? 'Nada con ese nombre.' : 'No tienes otros productos disponibles.'}</Text>
              )}
              {mostrados.map(p => {
                const marcado = ofrecidos.includes(p.id);
                const lleno = !marcado && ofrecidos.length >= MAX_OFRECIDOS;
                return (
                  <TouchableOpacity
                    key={p.id}
                    style={[styles.fila, { borderColor: marcado ? c.accent : c.border, opacity: lleno ? 0.5 : 1 }]}
                    onPress={() => setOfrecidos(prev => alternar(prev, p.id, MAX_OFRECIDOS))}
                    disabled={enviando || lleno}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: marcado, disabled: lleno }}>
                    <Casilla marcada={marcado} />
                    <View style={styles.foto}>
                      {p.imagen ? (
                        <ImagenConCarga source={{ uri: imagenUrl(p.imagen) }} style={styles.fotoImg} resizeMode="cover" resizeMethod="resize" />
                      ) : (
                        <Icon name="imagen" size={18} color={c.muted} />
                      )}
                    </View>
                    <View style={styles.filaTexto}>
                      <Text style={styles.nombre} numberOfLines={2}>{p.nombre}</Text>
                      <Text style={styles.precio}>{cop(p.precio)}</Text>
                    </View>
                    {p.parecido && (
                      <View style={styles.etiqueta}>
                        <Text style={styles.etiquetaTxt}>Parecido</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </>
          )}

          <Text style={styles.seccion}>{faltan.length > 0 ? 'Nota para el cliente (opcional)' : 'O cuéntale qué falta'}</Text>
          <TextInput
            style={styles.input}
            value={nota}
            onChangeText={setNota}
            placeholder={faltan.length > 0 ? 'Ej.: solo me queda en presentación grande' : 'Ej.: se acabó el queso, la hago sin queso o con mozzarella'}
            placeholderTextColor={c.mutedSoft}
            maxLength={500}
            multiline
            editable={!enviando}
          />

          {!!error && <Text style={styles.error}>{error}</Text>}

          <PressableScale
            style={[styles.boton, !puedeEnviar && styles.botonApagado]}
            disabled={!puedeEnviar}
            onPress={() => onConfirmar({ items: faltan, ofrecidos, motivo: motivo || undefined })}>
            {enviando ? <ActivityIndicator color={c.onAccent} /> : <Text style={styles.botonTxt}>Avisar al cliente</Text>}
          </PressableScale>
          <TouchableOpacity onPress={onCerrar} disabled={enviando}>
            <Text style={styles.volver}>Volver al pedido</Text>
          </TouchableOpacity>
        </ScrollView>
      </EspacioTecladoModal>
    </Modal>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  fondo: { flex: 1, backgroundColor: c.bg },
  contenido: { padding: 20, paddingBottom: 48 },
  titulo: { color: c.textStrong, fontFamily: font.display, fontSize: 22, lineHeight: 28, marginTop: 8 },
  texto: { color: c.text, fontFamily: font.regular, fontSize: 14, lineHeight: 20, marginTop: 6, marginBottom: 14 },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    marginBottom: 8,
    borderRadius: radius.md,
    borderWidth: 1.5,
    backgroundColor: c.surface,
    ...shadow.card,
  },
  filaTexto: { flex: 1 },
  nombre: { color: c.textStrong, fontFamily: font.semibold, fontSize: 15, lineHeight: 20 },
  sub: { color: c.muted, fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
  precio: { color: c.goldText, fontFamily: font.bold, fontSize: 14, marginTop: 2 },
  noHay: { color: c.danger, fontFamily: font.bold, fontSize: 12 },
  casilla: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  casillaRelleno: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.accent },
  foto: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: c.bg,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fotoImg: { width: 44, height: 44 },
  etiqueta: { backgroundColor: c.accentSoft, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  etiquetaTxt: { color: c.goldText, fontFamily: font.semibold, fontSize: 11 },
  encabezado: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 18 },
  seccion: { color: c.textStrong, fontFamily: font.bold, fontSize: 16, marginTop: 18, marginBottom: 4 },
  contador: { color: c.muted, fontFamily: font.medium, fontSize: 13 },
  // El borde y el fondo los pone BordeDestello.
  buscador: { marginVertical: 10 },
  buscadorContenido: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 11 },
  buscadorInput: { flex: 1, paddingVertical: 10, fontSize: 15, fontFamily: font.regular, color: c.textStrong },
  input: {
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    minHeight: 70,
    textAlignVertical: 'top',
    fontSize: 15,
    fontFamily: font.regular,
    color: c.textStrong,
    backgroundColor: c.surface,
  },
  error: { color: c.danger, fontFamily: font.medium, fontSize: 13, marginTop: 10 },
  boton: { backgroundColor: c.accent, borderRadius: radius.md, paddingVertical: 15, alignItems: 'center', marginTop: 22, ...shadow.gold },
  botonApagado: { opacity: 0.5 },
  botonTxt: { color: c.onAccent, fontFamily: font.bold, fontSize: 16 },
  volver: { textAlign: 'center', color: c.muted, fontFamily: font.semibold, marginTop: 16, paddingVertical: 6 },
}));
