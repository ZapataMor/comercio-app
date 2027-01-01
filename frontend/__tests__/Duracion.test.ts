/**
 * Los dos tiempos de un servicio se guardan en minutos: lo que dura la cita y
 * lo que demora la entrega del trabajo (días, semanas, meses…).
 * @format
 */
import { aMinutos, diaEntrega, separarDuracion, textoDuracion, textoEntrega, tiempoServicio } from '../src/duracion';

test('convierte cada unidad a minutos', () => {
  expect(aMinutos(45, 'minutos')).toBe(45);
  expect(aMinutos(2, 'horas')).toBe(120);
  expect(aMinutos(1, 'dias')).toBe(1440);
  expect(aMinutos(2, 'semanas')).toBe(20160);
  expect(aMinutos(12, 'meses')).toBe(518400);
});

test('al editar, elige la unidad más grande que divide exacto', () => {
  expect(separarDuracion(90)).toEqual({ cantidad: 90, unidad: 'minutos' });
  expect(separarDuracion(180)).toEqual({ cantidad: 3, unidad: 'horas' });
  expect(separarDuracion(10080)).toEqual({ cantidad: 1, unidad: 'semanas' });
  expect(separarDuracion(86400)).toEqual({ cantidad: 2, unidad: 'meses' });
});

test('el texto usa singular y plural', () => {
  expect(textoDuracion(30)).toBe('30 min');
  expect(textoDuracion(60)).toBe('1 hora');
  expect(textoDuracion(2880)).toBe('2 días');
  expect(textoDuracion(43200)).toBe('1 mes');
  expect(textoDuracion(undefined)).toBe('30 min');
});

test('la entrega dice en cuánto queda listo y hacia qué día', () => {
  expect(textoEntrega(null)).toBeNull();
  expect(textoEntrega(1440)).toBe('Listo en 1 día');
  expect(textoEntrega(4320)).toBe('Listo en unos 3 días');
  expect(textoEntrega(20160)).toBe('Listo en unas 2 semanas');
  expect(textoEntrega(24 * 43200)).toBe('Listo en unos 24 meses');
  expect(diaEntrega(4320, '2026-12-30', '14:00')).toMatch(/s.bado, 2 de enero de 2027/);
  // El mismo día no hace falta decir la fecha; y el tope que cabe en el campo no falla.
  expect(diaEntrega(300, '2026-12-30', '14:00')).toBeNull();
  expect(diaEntrega(9999 * 43200, '2026-12-30', '14:00')).toMatch(/2848/);
});

test('la tarjeta muestra la entrega si es un encargo y si no la duración', () => {
  expect(tiempoServicio({ duracion_minutos: 30, entrega_minutos: 4320 })).toBe('Listo en unos 3 días');
  expect(tiempoServicio({ duracion_minutos: 30, entrega_minutos: null })).toBe('30 min');
});
