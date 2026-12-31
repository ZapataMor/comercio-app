/**
 * La tienda cotiza una lista de mercado: una tarjeta por producto de la lista
 * con los de su catálogo que se le parecen (un toque lo elige con su precio) o
 * el precio escrito a mano. Lo que no cotice queda como «no lo tengo» y la
 * persona lo ve como «Le falta». «Cotizar con lo sugerido» llena de una vez
 * todo lo que tiene sugerencia.
 */
import ImagenConCarga from './ImagenConCarga';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { ConsultaNegocio, imagenUrl, ProductoSugerido } from '../api';
import { font, makeStyles, radius, useTheme } from '../theme';
import { PressableScale } from './anim';
import Icon from './Icon';
import { cop } from './PiezasConsulta';

/** Cómo cotizo un producto de la lista. El precio (por unidad) va como texto para poder editarlo. */
type Cotizado = { producto_id: number | null; nombre: string; precio: string; cantidad: number; reemplazo: boolean };

export type LineaLista = { item: number; producto_id: number | null; nombre: string; precio: number; cantidad: number; reemplazo: boolean };

const soloNumeros = (t: string) => t.replace(/[^0-9]/g, '');

export default function CotizarLista({
  consulta,
  domicilio,
  minutos,
  miPendiente,
  onEnviar,
  onNoLaTengo,
  onRetirar,
}: {
  consulta: ConsultaNegocio;
  domicilio: number | null;
  minutos: number | null;
  miPendiente: boolean;
  onEnviar: (lineas: LineaLista[], mensaje: string) => Promise<void>;
  onNoLaTengo: () => void;
  onRetirar: () => void;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const items = consulta.sugeridos_lista ?? [];
  const aceptaOtra = consulta.datos.acepta_reemplazos;
  // Si ya cotizé, arranco con mi oferta para cambiarla.
  const [cotizados, setCotizados] = useState<Record<number, Cotizado>>(() => {
    const inicio: Record<number, Cotizado> = {};
    for (const l of consulta.mi_oferta?.lineas ?? []) {
      if (l.item == null) continue;
      inicio[l.item] = { producto_id: l.producto_id, nombre: l.nombre, precio: String(l.precio), cantidad: l.cantidad, reemplazo: !!l.reemplazo };
    }
    return inicio;
  });
  const [mensaje, setMensaje] = useState(consulta.mi_oferta?.mensaje ?? '');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cotizadas = items.filter(it => Number(cotizados[it.item]?.precio) > 0);
  const faltan = items.filter(it => !(Number(cotizados[it.item]?.precio) > 0));
  const subtotal = cotizadas.reduce((s, it) => s + Number(cotizados[it.item].precio) * cotizados[it.item].cantidad, 0);
  const conSugerencia = items.filter(it => it.productos.length > 0 && !cotizados[it.item]);

  function poner(item: number, valor: Cotizado | null) {
    setError(null);
    setCotizados(actual => {
      const nuevo = { ...actual };
      if (valor) nuevo[item] = valor;
      else delete nuevo[item];
      return nuevo;
    });
  }

  function elegirProducto(item: number, cantidad: number, p: ProductoSugerido) {
    const actual = cotizados[item];
    if (actual?.producto_id === p.id) {
      poner(item, null);
      return;
    }
    // Los paquetes traen su propia cantidad: 30 huevos es un panal x30.
    poner(item, { producto_id: p.id, nombre: p.nombre, precio: String(p.precio), cantidad: p.cantidad ?? cantidad, reemplazo: actual?.reemplazo ?? false });
  }

  function llenarSugeridos() {
    setCotizados(actual => {
      const nuevo = { ...actual };
      for (const it of items) {
        const p = it.productos[0];
        if (p && !nuevo[it.item]) {
          nuevo[it.item] = { producto_id: p.id, nombre: p.nombre, precio: String(p.precio), cantidad: p.cantidad ?? it.cantidad, reemplazo: false };
        }
      }
      return nuevo;
    });
  }

  async function enviar() {
    if (enviando) return;
    if (cotizadas.length === 0) {
      setError('Ponle precio al menos a un producto de la lista.');
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      await onEnviar(
        cotizadas.map(it => {
          const x = cotizados[it.item];
          return { item: it.item, producto_id: x.producto_id, nombre: x.nombre, precio: Number(x.precio), cantidad: x.cantidad, reemplazo: aceptaOtra && x.reemplazo };
        }),
        mensaje,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos enviar tu cotización. Intenta de nuevo.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <View style={styles.recordatorio}>
        <Icon name="lista" size={16} color={c.info} />
        <Text style={styles.recordatorioTxt}>
          Ponle precio a lo que tienes; lo que no tengas déjalo así y la persona verá que te falta.
          {aceptaOtra ? ' Acepta otra marca parecida: márcala como «Otra marca».' : ' Quiere solo la marca que pidió.'}
        </Text>
      </View>
      {!!consulta.datos.nota && (
        <View style={styles.nota}>
          <Icon name="sobre" size={14} color={c.goldText} />
          <Text style={styles.notaTxt}>«{consulta.datos.nota}»</Text>
        </View>
      )}

      {conSugerencia.length > 0 && (
        <PressableScale style={styles.llenar} onPress={llenarSugeridos} accessibilityRole="button">
          <Icon name="check" size={16} color={c.goldText} />
          <Text style={styles.llenarTxt}>
            Cotizar con lo sugerido ({conSugerencia.length} producto{conSugerencia.length === 1 ? '' : 's'})
          </Text>
        </PressableScale>
      )}

      {items.map(it => {
        const x = cotizados[it.item];
        const tiene = Number(x?.precio) > 0;
        const trae = it.productos.find(p => p.id === x?.producto_id)?.trae ?? null;
        const ofrece = tiene ? x.cantidad * (trae ?? 1) : 0;
        return (
          <View key={it.item} style={styles.item}>
            <View style={styles.itemCabeza}>
              <Text style={styles.itemNombre} numberOfLines={2}>
                <Text style={styles.itemCant}>{it.cantidad} × </Text>
                {it.nombre}
              </Text>
              <Text style={[styles.itemValor, !tiene && styles.itemSin]}>{tiene ? cop(Number(x.precio) * x.cantidad) : 'No hay'}</Text>
            </View>

            {it.productos.map(p => {
              const marcado = x?.producto_id === p.id;
              return (
                <Pressable
                  key={p.id}
                  style={styles.producto}
                  onPress={() => elegirProducto(it.item, it.cantidad, p)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: marcado }}>
                  {p.imagen ? (
                    <ImagenConCarga source={{ uri: imagenUrl(p.imagen) }} resizeMethod="resize" style={styles.foto} />
                  ) : (
                    <View style={[styles.foto, styles.sinFoto]}>
                      <Icon name="caja" size={14} color={c.muted} />
                    </View>
                  )}
                  <Text style={styles.productoNombre} numberOfLines={1}>{p.nombre}</Text>
                  <Text style={styles.productoPrecio}>{cop(p.precio)}</Text>
                  {/* Borde siempre puesto; el relleno se muestra con opacidad. */}
                  <View style={styles.marca}>
                    <View style={[styles.marcaLlena, { opacity: marcado ? 1 : 0 }]}>
                      <Icon name="check" size={12} color={c.onAccent} />
                    </View>
                  </View>
                </Pressable>
              );
            })}

            <View style={styles.precioFila}>
              <Text style={styles.etiqueta}>Precio c/u</Text>
              <TextInput
                style={styles.precio}
                value={x?.precio ?? ''}
                onChangeText={t => {
                  const precio = soloNumeros(t);
                  if (!precio && !x) return;
                  poner(it.item, precio || x?.producto_id ? { ...(x ?? { producto_id: null, nombre: it.nombre, cantidad: it.cantidad, reemplazo: false }), precio } : null);
                }}
                placeholder="$"
                placeholderTextColor={c.mutedSoft}
                keyboardType="number-pad"
                maxLength={7}
                accessibilityLabel={`Precio por unidad de ${it.nombre}`}
              />
              {tiene && (
                <View style={styles.paso}>
                  <Pressable
                    style={styles.pasoBoton}
                    onPress={() => (x.cantidad <= 1 ? poner(it.item, null) : poner(it.item, { ...x, cantidad: x.cantidad - 1 }))}
                    accessibilityLabel={`Uno menos de ${it.nombre}`}>
                    <Icon name={x.cantidad <= 1 ? 'basura' : 'menos'} size={13} color={x.cantidad <= 1 ? c.danger : c.text} />
                  </Pressable>
                  <Text style={styles.pasoNum}>{x.cantidad}</Text>
                  <Pressable
                    style={styles.pasoBoton}
                    onPress={() => poner(it.item, { ...x, cantidad: Math.min(99, x.cantidad + 1) })}
                    accessibilityLabel={`Uno más de ${it.nombre}`}>
                    <Icon name="mas" size={13} color={c.text} />
                  </Pressable>
                </View>
              )}
            </View>
            {tiene && trae != null && ofrece >= it.cantidad && (
              <Text style={styles.paquete}>
                Pidió {it.cantidad} y este trae {trae}: le {x.cantidad === 1 ? 'alcanza con 1' : `cobras ${x.cantidad}`}.
              </Text>
            )}
            {tiene && ofrece < it.cantidad && (
              <Text style={styles.menos}>Pidió {it.cantidad}: le ofreces {ofrece}.</Text>
            )}
            {tiene && aceptaOtra && (
              <Pressable
                style={styles.otraMarca}
                onPress={() => poner(it.item, { ...x, reemplazo: !x.reemplazo })}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: x.reemplazo }}>
                <View style={styles.caja}>
                  <View style={[styles.cajaLlena, { opacity: x.reemplazo ? 1 : 0 }]}>
                    <Icon name="check" size={11} color={c.onAccent} />
                  </View>
                </View>
                <Text style={styles.otraMarcaTxt}>Es otra marca o presentación</Text>
              </Pressable>
            )}
          </View>
        );
      })}

      <View style={styles.resumen}>
        <Text style={styles.resumenTitulo}>Tu cotización</Text>
        <View style={styles.fila}>
          <Text style={styles.meta}>
            Tienes {cotizadas.length} de {items.length}
          </Text>
          <Text style={styles.valor}>{cop(subtotal)}</Text>
        </View>
        {faltan.length > 0 && cotizadas.length > 0 && (
          <Text style={styles.meta} numberOfLines={3}>
            Le dirás que te falta: {faltan.map(f => f.nombre).join(', ')}
          </Text>
        )}
        <View style={styles.fila}>
          <Text style={styles.meta}>{domicilio == null ? 'No haces domicilios: lo recoge' : 'Domicilio'}</Text>
          {domicilio != null && <Text style={styles.valor}>{cop(domicilio)}</Text>}
        </View>
        {minutos != null && domicilio != null && <Text style={styles.meta}>Le llegaría en ~{minutos} min (tu preparación + el camino).</Text>}
        <TextInput
          style={styles.mensaje}
          value={mensaje}
          onChangeText={setMensaje}
          placeholder="Nota para la persona (opcional). Ej.: El arroz Diana se me acabó, te puse Roa."
          placeholderTextColor={c.mutedSoft}
          multiline
          maxLength={300}
        />
        <View style={styles.fila}>
          <Text style={styles.totalTxt}>Total para la persona</Text>
          <Text style={styles.total}>{cop(subtotal + (domicilio ?? 0))}</Text>
        </View>
      </View>

      {!!error && <Text style={styles.error}>{error}</Text>}
      <PressableScale style={[styles.boton, enviando && styles.botonOff]} onPress={enviar} disabled={enviando} accessibilityRole="button">
        {enviando ? <ActivityIndicator color={c.onBrand} /> : <Text style={styles.botonTxt}>{miPendiente ? 'Cambiar mi cotización' : 'Enviar cotización'}</Text>}
      </PressableScale>
      {miPendiente ? (
        <Pressable style={styles.secundario} onPress={onRetirar}>
          <Text style={styles.peligroTxt}>Retirar mi cotización</Text>
        </Pressable>
      ) : (
        <Pressable style={styles.secundario} onPress={onNoLaTengo}>
          <Text style={styles.secundarioTxt}>No tengo casi nada de la lista</Text>
        </Pressable>
      )}
    </>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  recordatorio: { flexDirection: 'row', gap: 8, backgroundColor: c.infoSoft, borderRadius: radius.md, padding: 12 },
  recordatorioTxt: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
  nota: { flexDirection: 'row', gap: 8, backgroundColor: c.accentSoft, borderRadius: radius.md, padding: 12 },
  notaTxt: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 13, lineHeight: 18, fontStyle: 'italic' },
  llenar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: c.accent,
  },
  llenarTxt: { color: c.goldText, fontFamily: font.bold, fontSize: 14 },
  item: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 12, gap: 8, ...shadow.soft },
  itemCabeza: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  itemNombre: { flex: 1, color: c.textStrong, fontFamily: font.semibold, fontSize: 15 },
  itemCant: { color: c.goldText, fontFamily: font.bold },
  itemValor: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  itemSin: { color: c.muted, fontFamily: font.medium, fontSize: 13 },
  producto: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: c.surface2,
    borderRadius: radius.md,
    padding: 8,
  },
  foto: { width: 32, height: 32, borderRadius: radius.sm, backgroundColor: c.surface },
  sinFoto: { alignItems: 'center', justifyContent: 'center' },
  productoNombre: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 13 },
  productoPrecio: { color: c.goldText, fontFamily: font.bold, fontSize: 13 },
  marca: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: c.accent, overflow: 'hidden' },
  marcaLlena: { flex: 1, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' },
  precioFila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  etiqueta: { color: c.muted, fontFamily: font.medium, fontSize: 13 },
  precio: {
    width: 96,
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
  paso: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: c.borderStrong,
    height: 32,
  },
  pasoBoton: { width: 32, height: 30, alignItems: 'center', justifyContent: 'center' },
  pasoNum: { minWidth: 22, textAlign: 'center', color: c.textStrong, fontFamily: font.bold, fontSize: 14 },
  paquete: { color: c.muted, fontFamily: font.medium, fontSize: 12 },
  menos: { color: c.goldText, fontFamily: font.medium, fontSize: 12 },
  otraMarca: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  caja: { width: 18, height: 18, borderRadius: 5, borderWidth: 1.5, borderColor: c.info, overflow: 'hidden' },
  cajaLlena: { flex: 1, backgroundColor: c.info, alignItems: 'center', justifyContent: 'center' },
  otraMarcaTxt: { color: c.info, fontFamily: font.semibold, fontSize: 13 },
  resumen: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 14, gap: 8, ...shadow.soft },
  resumenTitulo: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 15 },
  fila: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  meta: { flex: 1, color: c.muted, fontFamily: font.regular, fontSize: 12 },
  valor: { color: c.text, fontFamily: font.semibold, fontSize: 14 },
  mensaje: {
    minHeight: 60,
    textAlignVertical: 'top',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: c.borderStrong,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: c.textStrong,
    fontFamily: font.regular,
    fontSize: 14,
  },
  totalTxt: { color: c.textStrong, fontFamily: font.bold, fontSize: 15 },
  total: { color: c.goldText, fontFamily: font.display, fontSize: 20 },
  error: { color: c.danger, fontFamily: font.semibold, fontSize: 13, textAlign: 'center' },
  boton: { backgroundColor: c.brand, borderRadius: 26, height: 52, alignItems: 'center', justifyContent: 'center', marginTop: 6, ...shadow.card },
  botonOff: { opacity: 0.7 },
  botonTxt: { color: c.onBrand, fontFamily: font.bold, fontSize: 16 },
  secundario: { alignItems: 'center', paddingVertical: 12 },
  secundarioTxt: { color: c.muted, fontFamily: font.semibold, fontSize: 14 },
  peligroTxt: { color: c.danger, fontFamily: font.semibold, fontSize: 14 },
}));
