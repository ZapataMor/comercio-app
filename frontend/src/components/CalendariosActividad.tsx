import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { VisitasNegocio } from '../api';
import { font, makeStyles, radius, useTheme } from '../theme';
import Icon from './Icon';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const SEMANAS = 13;
const DIA = 86400000;
type Actividad = NonNullable<VisitasNegocio['actividad']>;

// Fechas civiles del servidor, sin desplazarlas por la zona horaria del teléfono.
function fecha(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}

function etiqueta(dia: string) {
  return Number(dia.slice(8)) + ' ' + MESES[Number(dia.slice(5, 7)) - 1] + ' ' + dia.slice(0, 4);
}

// La semana que contiene el día 1 marca el comienzo del mes.
function mesDeColumna(semana: string[], primera: boolean, fin: string) {
  const inicio = semana.find(dia => dia <= fin && dia.endsWith('-01'));
  if (!inicio && !primera) return '';
  const mes = MESES[Number((inicio ?? semana[0]).slice(5, 7)) - 1];
  return mes[0].toUpperCase() + mes.slice(1);
}

export default function CalendariosActividad({ actividad }: { actividad: Actividad }) {
  const { c, modo } = useTheme();
  const s = useStyles();
  const [pagina, cambiarPagina] = useState(0);
  const [diaElegido, elegir] = useState<string>();
  const hoy = Date.parse(actividad.hoy);
  const lunes = hoy - ((new Date(hoy).getUTCDay() + 6) % 7) * DIA;
  const inicio = lunes - ((pagina + 1) * SEMANAS - 1) * 7 * DIA;
  const semanas = Array.from({ length: SEMANAS }, (_, i) =>
    DIAS.map((_nombre, j) => fecha(inicio + (7 * i + j) * DIA)),
  );
  const fin = pagina === 0 ? actividad.hoy : semanas[SEMANAS - 1][6];
  const seleccionado = diaElegido && diaElegido >= semanas[0][0] && diaElegido <= fin ? diaElegido : fin;
  const noche = modo === 'noche';

  function avanzar(delta: number) {
    elegir(undefined);
    cambiarPagina(pagina + delta);
  }

  return (
    <View style={s.bloque}>
      <View style={s.fila}>
        <Pressable accessibilityRole="button" accessibilityLabel="13 semanas anteriores"
          disabled={semanas[0][0] <= actividad.inicio} onPress={() => avanzar(1)} style={s.atras}>
          <Icon name="chevron" size={19} color={semanas[0][0] <= actividad.inicio ? c.border : c.textStrong} />
        </Pressable>
        <Text style={s.periodo}>{etiqueta(semanas[0][0])} – {etiqueta(fin)}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="13 semanas siguientes"
          disabled={!pagina} onPress={() => avanzar(-1)} style={s.boton}>
          <Icon name="chevron" size={19} color={pagina ? c.textStrong : c.border} />
        </Pressable>
      </View>
      <Calendario titulo="Ventas por la app" icono="bolsa" color={noche ? '#ABA2FF' : '#6546CA'}
        datos={actividad.ventas} {...{ semanas, seleccionado, elegir, fin }} />
      <Calendario titulo="Vistas del catálogo" icono="ojo" color={noche ? '#65DBD1' : '#007970'}
        datos={actividad.vistas} {...{ semanas, seleccionado, elegir, fin }} />
      <Text style={s.nota}>Toca un cuadro para comparar el mismo día. El color más intenso indica más actividad en cada calendario.</Text>
      <Text style={s.nota}>Cada pedido entregado cuenta como una venta el día de la entrega.</Text>
    </View>
  );
}

function Calendario({ titulo, icono, color, datos, semanas, seleccionado, elegir, fin }: {
  titulo: string;
  icono: 'bolsa' | 'ojo';
  color: string;
  datos: Record<string, number>;
  semanas: string[][];
  seleccionado: string;
  elegir: (dia: string) => void;
  fin: string;
}) {
  const s = useStyles();
  const { c } = useTheme();
  const valores = semanas.flat().map(d => d <= fin ? datos[d] ?? 0 : 0);
  const maximo = Math.max(1, ...valores);
  const total = valores.reduce((a, b) => a + b, 0);

  return (
    <View style={s.tarjeta}>
      <View style={s.fila}>
        <Icon name={icono} color={color} size={19} />
        <Text style={s.titulo}>{titulo}</Text>
        <Text style={[s.total, { color }]}>{total.toLocaleString('es-CO')}</Text>
      </View>
      <View style={s.grilla}>
        <View style={s.fila}>
          <View style={s.margenDias} />
          {semanas.map((semana, i) => (
            <Text key={semana[0]} style={s.mes} numberOfLines={1} adjustsFontSizeToFit>
              {mesDeColumna(semana, i === 0, fin)}
            </Text>
          ))}
        </View>
        {DIAS.map((nombre, fila) => (
          <View key={nombre} style={s.fila}>
            <Text style={[s.margenDias, s.dia]}>{nombre}</Text>
            {semanas.map(semana => {
              const dia = semana[fila];
              if (dia > fin) return <View key={dia} style={s.celda} />;
              const n = datos[dia] ?? 0;
              const intensidad = Math.ceil(4 * n / maximo);
              const fondo = n ? color + ['', '40', '68', 'DD', 'FF'][intensidad] : c.surface2;
              return (
                <Pressable key={dia} accessibilityRole="button" accessibilityState={{ selected: dia === seleccionado }}
                  accessibilityLabel={titulo + ', ' + etiqueta(dia) + ', ' + n} onPress={() => elegir(dia)}
                  style={[s.celda, { backgroundColor: fondo }, dia === seleccionado && s.elegido]}>
                  {n > 0 && (
                    <Text numberOfLines={1} adjustsFontSizeToFit allowFontScaling={false}
                      style={[s.numero, { color: intensidad >= 3 ? c.surface : c.textStrong }]}>{n}</Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <View style={s.fila}>
        <Text style={s.fecha}>{etiqueta(seleccionado)}</Text>
        <Text style={[s.valor, { color }]}>{(datos[seleccionado] ?? 0).toLocaleString('es-CO')}</Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((c, shadow) => ({
  bloque: { marginTop: 16, gap: 10 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  atras: { padding: 12, transform: [{ rotate: '180deg' }] },
  boton: { padding: 12 },
  periodo: { flex: 1, textAlign: 'center', fontFamily: font.semibold, fontSize: 13, color: c.textStrong },
  tarjeta: { backgroundColor: c.surface, borderRadius: radius.lg, padding: 14, gap: 12, ...shadow.soft },
  titulo: { flex: 1, marginLeft: 5, fontFamily: font.displaySemi, fontSize: 16, color: c.textStrong },
  total: { fontFamily: font.bold, fontSize: 21 },
  grilla: { gap: 3 },
  margenDias: { width: 13 },
  mes: { flex: 1, maxWidth: 42, fontSize: 11, fontFamily: font.semibold, color: c.muted },
  dia: { fontSize: 10, fontFamily: font.medium, color: c.muted },
  celda: { flex: 1, aspectRatio: 1, maxWidth: 42, borderRadius: 4, justifyContent: 'center', alignItems: 'center' },
  elegido: { borderWidth: 1.5, borderColor: c.textStrong },
  numero: { fontSize: 11, fontFamily: font.bold },
  fecha: { flex: 1, fontSize: 13, fontFamily: font.medium, color: c.muted },
  valor: { fontSize: 16, fontFamily: font.bold },
  nota: { fontSize: 12, lineHeight: 17, fontFamily: font.regular, color: c.muted },
}));
