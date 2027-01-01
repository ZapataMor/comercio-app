/**
 * Las ofertas de mi lista lado a lado: una fila por producto y una columna por
 * tienda, en el orden en que llegaron. En verde, el precio más bajo de cada
 * producto; una raya es que no lo tiene. Con más tiendas de las que caben, las
 * columnas se deslizan y los nombres se quedan quietos.
 */
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { ItemLista, OfertaConsulta } from '../api';
import { compararOfertas } from '../mercado';
import { font, makeStyles, radius } from '../theme';
import { cop } from './PiezasConsulta';

/** Productos que se ven antes de «Ver los N». */
const VISTOS = 6;
/** Tres tiendas caben completas en un celular normal; con más, se asoma la siguiente. */
const ANCHO_MINIMO = 76;

export default function CompararOfertas({
  lista,
  ofertas,
  onVer,
}: {
  lista: ItemLista[];
  ofertas: OfertaConsulta[];
  onVer: (oferta: OfertaConsulta) => void;
}) {
  const styles = useStyles();
  const [todos, setTodos] = useState(false);
  const [libre, setLibre] = useState(0);
  const filas = compararOfertas(lista, ofertas);
  const vistas = todos ? filas : filas.slice(0, VISTOS);
  const ancho = Math.max(ANCHO_MINIMO, Math.floor(libre / ofertas.length));

  return (
    <View style={styles.tarjeta}>
      <Text style={styles.titulo}>Compara precio por precio</Text>
      <View style={styles.tabla}>
        <View style={styles.nombres}>
          <View style={styles.cabeza} />
          {vistas.map(f => (
            <View key={f.nombre} style={styles.fila}>
              <Text style={styles.nombre} numberOfLines={2}>
                {f.cantidad > 1 ? <Text style={styles.cantidad}>{f.cantidad} × </Text> : null}
                {f.nombre}
              </Text>
            </View>
          ))}
          <View style={styles.pie}>
            <Text style={styles.totalNombre}>Total con domicilio</Text>
          </View>
        </View>
        <ScrollView
          horizontal
          style={styles.columnas}
          showsHorizontalScrollIndicator={false}
          onLayout={e => setLibre(e.nativeEvent.layout.width)}>
          {libre > 0 &&
            ofertas.map((o, i) => (
              <Pressable
                key={o.id}
                style={{ width: ancho }}
                onPress={() => onVer(o)}
                accessibilityRole="button"
                accessibilityLabel={`${o.negocio.nombre}: ${cop(o.total)}, tiene ${o.cobertura?.tiene ?? 0} de ${lista.length}. Ver la oferta`}>
                <View style={styles.cabeza}>
                  <Text style={styles.tienda} numberOfLines={2}>{o.negocio.nombre}</Text>
                </View>
                {vistas.map(f => {
                  const v = f.valores[i];
                  return (
                    <View key={f.nombre} style={styles.fila}>
                      <Text style={[styles.valor, !v && styles.noTiene, v?.menor && styles.menor]}>{v ? cop(v.total) : '—'}</Text>
                      {!!v?.reemplazo && <Text style={styles.otraMarca}>Otra marca</Text>}
                    </View>
                  );
                })}
                <View style={styles.pie}>
                  <Text style={styles.total}>{cop(o.total)}</Text>
                  <Text style={[styles.cobertura, o.cobertura?.faltan.length ? styles.faltan : styles.completa]}>
                    {o.cobertura?.faltan.length ? `Le falta${o.cobertura.faltan.length === 1 ? '' : 'n'} ${o.cobertura.faltan.length}` : 'Completa'}
                  </Text>
                </View>
              </Pressable>
            ))}
        </ScrollView>
      </View>
      {filas.length > VISTOS && (
        <Pressable onPress={() => setTodos(t => !t)} hitSlop={6} accessibilityRole="button">
          <Text style={styles.verTodos}>{todos ? 'Ver menos' : `Ver los ${filas.length} productos`}</Text>
        </Pressable>
      )}
      <Text style={styles.nota}>
        En verde, el más barato de cada producto.
        {ofertas.some(o => o.costo_domicilio == null) ? ' Hay tiendas que son solo para recoger: su total no lleva domicilio.' : ''}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  tarjeta: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 14, gap: 10, ...shadow.soft },
  titulo: { color: c.textStrong, fontFamily: font.displaySemi, fontSize: 15 },
  tabla: { flexDirection: 'row' },
  nombres: { width: 96 },
  columnas: { flex: 1 },
  // Alturas fijas: los nombres y las columnas van en vistas distintas y deben coincidir.
  cabeza: { height: 40, justifyContent: 'center', paddingLeft: 6 },
  fila: { height: 44, justifyContent: 'center', paddingLeft: 6, borderTopWidth: 1, borderTopColor: c.border },
  pie: { height: 56, justifyContent: 'center', paddingLeft: 6, borderTopWidth: 1, borderTopColor: c.borderStrong },
  tienda: { color: c.textStrong, fontFamily: font.semibold, fontSize: 11, lineHeight: 14, textAlign: 'right' },
  nombre: { color: c.text, fontFamily: font.medium, fontSize: 13, lineHeight: 17, marginLeft: -6 },
  cantidad: { color: c.goldText, fontFamily: font.bold },
  valor: { color: c.text, fontFamily: font.medium, fontSize: 13, textAlign: 'right' },
  menor: { color: c.success, fontFamily: font.bold },
  noTiene: { color: c.muted },
  otraMarca: { color: c.info, fontFamily: font.semibold, fontSize: 10, textAlign: 'right' },
  totalNombre: { color: c.textStrong, fontFamily: font.semibold, fontSize: 13, lineHeight: 17, marginLeft: -6 },
  total: { color: c.goldText, fontFamily: font.bold, fontSize: 14, textAlign: 'right' },
  cobertura: { fontFamily: font.semibold, fontSize: 11, textAlign: 'right' },
  completa: { color: c.success },
  faltan: { color: c.danger },
  verTodos: { color: c.goldText, fontFamily: font.semibold, fontSize: 13 },
  nota: { color: c.muted, fontFamily: font.regular, fontSize: 12, lineHeight: 17 },
}));
