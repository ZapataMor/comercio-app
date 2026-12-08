/**
 * La duración de un servicio se elige en minutos, horas, días, semanas o
 * meses y se guarda en minutos.
 * @format
 */
import { aMinutos, separarDuracion, textoDuracion } from '../src/duracion';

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
