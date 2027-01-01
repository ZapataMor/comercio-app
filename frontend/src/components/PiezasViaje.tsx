/**
 * Piezas de Transporte que comparten las pantallas de pedir viaje, el viaje
 * (pasajero y conductor) y las solicitudes del conductor: los pines de
 * recogida y destino, la línea del recorrido, las estrellas, la tarjeta del
 * conductor y el control para subir o bajar un precio de a $500.
 */
import ImagenConCarga from './ImagenConCarga';
import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native';
import React, { useMemo } from 'react';
import { Text, TextInput, View } from 'react-native';
import { ConductorViaje, Coordenadas, imagenUrl, Vehiculo } from '../api';
import { font, makeStyles, radius, useTheme } from '../theme';
import { estrellasTexto, PASO_PRECIO, pesos, vehiculo, vehiculoDescripcion } from '../viajes';
import { PressableScale } from './anim';
import Icon from './Icon';
import { PinDomiciliario, PinEntrega } from './Mapa';

const PINES = {
  recogida: { nombre: 'Punto de recogida', icono: 'usuario' },
  parada: { nombre: 'Parada', icono: 'ubicacion' },
  destino: { nombre: 'Destino', icono: 'bandera' },
} as const;

/** Recogida (una persona), parada en el camino o destino (la bandera, con el color que tenía al buscarlo). */
export function PinViaje({ punto, tipo }: { punto: Coordenadas; tipo: keyof typeof PINES }) {
  const { c } = useTheme();
  return <PinEntrega punto={punto} {...PINES[tipo]} color={tipo === 'destino' ? c.brand : undefined} />;
}

/** El conductor en el mapa con el dibujo de su vehículo. */
export function PinConductor({ punto, tipo, nombre }: { punto: Coordenadas; tipo: Vehiculo | null; nombre?: string }) {
  return <PinDomiciliario punto={punto} nombre={nombre ?? 'Conductor'} icono={vehiculo(tipo).icono} />;
}

/**
 * Línea del recorrido. Con la ruta por calles, esa; si no hay, una recta
 * punteada entre los puntos, pasando por la parada si hay (`por`).
 * Azul, salvo que se pida otro `color`. `carril` la corre a la derecha de su
 * sentido: una que va y otra que vuelve por la misma calle quedan lado a lado.
 */
export function LineaViaje({ linea, desde, por, hasta, id = 'viaje', color, carril = 0 }: { linea?: [number, number][] | null; desde: Coordenadas; por?: Coordenadas | null; hasta: Coordenadas; id?: string; color?: string; carril?: number }) {
  const { c } = useTheme();
  const recta = !linea || linea.length < 2;
  const [porLat, porLng] = [por?.lat, por?.lng];
  const datos = useMemo(
    () => ({
      type: 'Feature' as const,
      properties: {},
      geometry: {
        type: 'LineString' as const,
        coordinates: recta ? [[desde.lng, desde.lat], ...(porLat != null ? [[porLng!, porLat]] : []), [hasta.lng, hasta.lat]] : linea!,
      },
    }),
    [linea, recta, desde.lat, desde.lng, porLat, porLng, hasta.lat, hasta.lng],
  );

  // Capa distinta para la recta y para la ruta: al quitarle el punteado a una
  // capa ya dibujada MapLibre lo deja puesto.
  const capa = recta ? 'recta' : 'ruta';
  return (
    <GeoJSONSource id={`${id}-fuente`} data={datos}>
      <Layer
        key={`${capa}-borde`}
        id={`${id}-${capa}-borde`}
        type="line"
        layout={{ 'line-cap': 'round', 'line-join': 'round' }}
        paint={{ 'line-color': c.surface, 'line-width': 9, 'line-offset': carril }}
      />
      <Layer
        key={`${capa}-linea`}
        id={`${id}-${capa}-linea`}
        type="line"
        layout={{ 'line-cap': 'round', 'line-join': 'round' }}
        paint={{ 'line-color': color ?? c.info, 'line-width': 5, 'line-offset': carril, ...(recta ? { 'line-dasharray': [1.2, 1.6] } : null) }}
      />
    </GeoJSONSource>
  );
}

/** ★ 4,8 · 120 viajes (o «Nuevo» si nadie lo ha calificado; sin «0 viajes»). */
export function Estrellas({ estrellas, viajes, claro }: { estrellas: number | null; viajes?: number; claro?: boolean }) {
  const { c } = useTheme();
  const styles = useStyles();
  const color = claro ? c.muted : c.text;
  return (
    <View style={styles.estrellas} accessibilityLabel={estrellas == null ? 'Conductor nuevo' : `${estrellasTexto(estrellas)} estrellas`}>
      <Icon name="estrella" size={13} color={c.accent} strokeWidth={2.4} />
      <Text style={[styles.estrellasTxt, { color }]}>{estrellasTexto(estrellas)}</Text>
      {!!viajes && <Text style={[styles.estrellasViajes, { color: c.muted }]}>· {viajes === 1 ? '1 viaje' : `${viajes} viajes`}</Text>}
    </View>
  );
}

/** Cinco estrellas para tocar (calificar de 1 a 5). */
export function ElegirEstrellas({ valor, onCambiar, disabled }: { valor: number | null; onCambiar: (n: number) => void; disabled?: boolean }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.elegir} accessibilityRole="radiogroup">
      {[1, 2, 3, 4, 5].map(n => {
        const llena = valor != null && n <= valor;
        return (
          <PressableScale
            key={n}
            onPress={() => onCambiar(n)}
            disabled={disabled}
            hitSlop={6}
            accessibilityRole="radio"
            accessibilityState={{ selected: valor === n }}
            accessibilityLabel={n === 1 ? '1 estrella' : `${n} estrellas`}>
            <Icon name="estrella" size={36} color={llena ? c.accent : c.chevron} strokeWidth={llena ? 2.6 : 1.6} />
          </PressableScale>
        );
      })}
    </View>
  );
}

/**
 * Quién es el conductor: su foto (o la inicial), nombre, estrellas y su vehículo con la
 * placa resaltada (para revisarla antes de subirse).
 */
export function TarjetaConductor({ conductor, derecha }: { conductor: ConductorViaje; derecha?: React.ReactNode }) {
  const { c } = useTheme();
  const styles = useStyles();
  const v = vehiculo(conductor.vehiculo);
  return (
    <View style={styles.conductor}>
      <View style={styles.avatar}>
        {conductor.foto_persona ? (
          <ImagenConCarga source={{ uri: imagenUrl(conductor.foto_persona) }} style={styles.avatarFoto} resizeMethod="resize" accessibilityLabel={`Foto de ${conductor.nombre}`} />
        ) : (
          <Text style={styles.avatarTxt}>{conductor.nombre.trim().charAt(0).toUpperCase()}</Text>
        )}
        <View style={styles.avatarVehiculo}>
          <Icon name={v.icono} size={12} color={c.onAccent} strokeWidth={2.2} />
        </View>
      </View>
      <View style={styles.lleno}>
        <Text style={styles.conductorNombre} numberOfLines={1}>
          {conductor.nombre}
        </Text>
        <Estrellas estrellas={conductor.estrellas} viajes={conductor.viajes} />
        <Text style={styles.conductorVehiculo} numberOfLines={2}>
          {/* Con algo a la derecha (el precio de una oferta) la placa va sobre la foto del vehículo o, si no hay, aquí. */}
          {derecha && !conductor.foto_vehiculo ? vehiculoDescripcion(conductor) : [conductor.marca, conductor.color?.toLowerCase()].filter(Boolean).join(' ')}
        </Text>
      </View>
      {derecha ?? (!!conductor.placa && (
        <View style={styles.placa} accessibilityLabel={`Placa ${conductor.placa}`}>
          <Text style={styles.placaTxt}>{conductor.placa}</Text>
        </View>
      ))}
    </View>
  );
}

/** La foto del vehículo, para reconocerlo en la calle (nada si no la hay); `conPlaca` la escribe encima. */
export function FotoVehiculo({ conductor, alto = 150, conPlaca }: { conductor: ConductorViaje; alto?: number; conPlaca?: boolean }) {
  const styles = useStyles();
  if (!conductor.foto_vehiculo) return null;
  return (
    <View>
      <ImagenConCarga
        source={{ uri: imagenUrl(conductor.foto_vehiculo) }}
        style={[styles.fotoVehiculo, { height: alto }]}
        resizeMethod="resize"
        accessibilityLabel={`${vehiculo(conductor.vehiculo).texto} de ${conductor.nombre}`}
      />
      {conPlaca && !!conductor.placa && (
        <View style={[styles.placa, styles.placaSobreFoto]} accessibilityLabel={`Placa ${conductor.placa}`}>
          <Text style={styles.placaTxt}>{conductor.placa}</Text>
        </View>
      )}
    </View>
  );
}

/** Texto corto del vehículo para listas: «Moto · AKT negra · ABC12D». */
export function textoVehiculo(conductor: ConductorViaje): string {
  return [vehiculo(conductor.vehiculo).texto, vehiculoDescripcion(conductor)].filter(Boolean).join(' · ');
}

/**
 * El precio grande con − y + a los lados (de a $500) y el número editable en
 * el medio. No baja de `minimo` (si se da).
 */
export function ControlPrecio({
  valor,
  onCambiar,
  minimo,
  maximo,
  editable = true,
}: {
  valor: number;
  onCambiar: (n: number) => void;
  minimo?: number;
  maximo?: number;
  editable?: boolean;
}) {
  const { c } = useTheme();
  const styles = useStyles();
  const bajarOff = minimo != null && valor - PASO_PRECIO < minimo;
  const subirOff = maximo != null && valor + PASO_PRECIO > maximo;

  return (
    <View style={styles.precio}>
      <PressableScale
        style={[styles.precioBoton, bajarOff && styles.precioBotonOff]}
        onPress={() => !bajarOff && onCambiar(valor - PASO_PRECIO)}
        accessibilityRole="button"
        accessibilityLabel="Bajar 500 pesos"
        accessibilityState={{ disabled: bajarOff }}>
        <Icon name="menos" size={22} color={c.textStrong} strokeWidth={2.4} />
      </PressableScale>
      <View style={styles.precioCentro}>
        <Text style={styles.precioSigno}>$</Text>
        <TextInput
          style={styles.precioInput}
          value={valor ? valor.toLocaleString('es-CO') : ''}
          onChangeText={t => onCambiar(Number(t.replace(/\D/g, '')) || 0)}
          keyboardType="number-pad"
          editable={editable}
          maxLength={9}
          selectTextOnFocus
          accessibilityLabel="Precio en pesos"
        />
      </View>
      <PressableScale
        style={[styles.precioBoton, subirOff && styles.precioBotonOff]}
        onPress={() => !subirOff && onCambiar(valor + PASO_PRECIO)}
        accessibilityRole="button"
        accessibilityLabel="Subir 500 pesos"
        accessibilityState={{ disabled: subirOff }}>
        <Icon name="mas" size={22} color={c.textStrong} strokeWidth={2.4} />
      </PressableScale>
    </View>
  );
}

/** «Sin comisiones: le pagas todo al conductor, en efectivo o por transferencia.» */
export function AvisoPago({ precio, texto }: { precio?: number | null; texto?: string }) {
  const { c } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.pago}>
      <Icon name="efectivo" size={18} color={c.success} />
      <Text style={styles.pagoTxt}>
        {texto ?? (precio ? `Le pagas ${pesos(precio)} directo al conductor, en efectivo o por transferencia.` : 'Le pagas directo al conductor, en efectivo o por transferencia.')}
      </Text>
    </View>
  );
}

const useStyles = makeStyles(c => ({
  lleno: { flex: 1 },
  estrellas: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  estrellasTxt: { fontFamily: font.semibold, fontSize: 13 },
  estrellasViajes: { fontFamily: font.regular, fontSize: 12 },
  elegir: { flexDirection: 'row', justifyContent: 'center', gap: 10, paddingVertical: 6 },
  conductor: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: c.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTxt: { color: c.onBrand, fontFamily: font.display, fontSize: 20 },
  avatarFoto: { width: 60, height: 60, borderRadius: 30 },
  fotoVehiculo: { width: '100%', borderRadius: radius.md, backgroundColor: c.surface2 },
  avatarVehiculo: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: c.accent,
    borderWidth: 2,
    borderColor: c.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  conductorNombre: { color: c.textStrong, fontFamily: font.bold, fontSize: 16 },
  conductorVehiculo: { color: c.muted, fontFamily: font.regular, fontSize: 13, marginTop: 2 },
  placa: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: c.textStrong,
    backgroundColor: c.warningSoft,
  },
  placaSobreFoto: { position: 'absolute', left: 8, bottom: 8, backgroundColor: c.surface },
  placaTxt: { color: c.textStrong, fontFamily: font.extra, fontSize: 20, letterSpacing: 1 },
  precio: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  precioBoton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: c.borderStrong,
    backgroundColor: c.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  precioBotonOff: { opacity: 0.35 },
  precioCentro: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  precioSigno: { color: c.textStrong, fontFamily: font.display, fontSize: 30 },
  precioInput: {
    color: c.textStrong,
    fontFamily: font.display,
    fontSize: 34,
    paddingVertical: 0,
    minWidth: 90,
    textAlign: 'center',
  },
  pago: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: c.successSoft,
  },
  pagoTxt: { flex: 1, color: c.text, fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
}));
