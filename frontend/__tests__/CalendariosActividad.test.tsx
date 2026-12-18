import React from 'react';
import { Text } from 'react-native';
import Renderer, { act } from 'react-test-renderer';
import CalendariosActividad from '../src/components/CalendariosActividad';

test('compara días, omite el futuro y permite recorrer las 52 semanas', () => {
  let vista!: Renderer.ReactTestRenderer;
  act(() => {
    vista = Renderer.create(<CalendariosActividad actividad={{
      inicio: '2025-01-06',
      hoy: '2026-01-01',
      ventas: { '2025-12-31': 2 },
      vistas: { '2025-12-31': 15 },
    }} />);
  });
  const boton = (nombre: string) => vista.root.findAllByProps({ accessibilityLabel: nombre })[0];
  const tocar = (nombre: string) => act(() => boton(nombre)!.props.onPress());
  const meses = () => vista.root.findAllByType(Text)
    .map(t => t.props.children)
    .filter(t => typeof t === 'string' && /^[A-Z][a-z]{2}$/.test(t));
  const trimestre = ['Oct', 'Nov', 'Dic', 'Ene'];
  expect(meses()).toEqual([...trimestre, ...trimestre]);
  expect(boton('Ventas por la app, 2 ene 2026, 0')).toBeUndefined();
  expect(boton('Ventas por la app, 1 ene 2026, 0')?.props.accessibilityState.selected).toBe(true);
  tocar('Vistas del catálogo, 31 dic 2025, 15');
  expect(boton('Ventas por la app, 31 dic 2025, 2')?.props.accessibilityState.selected).toBe(true);
  tocar('13 semanas anteriores');
  const anterior = ['Jul', 'Ago', 'Sep', 'Oct'];
  expect(meses()).toEqual([...anterior, ...anterior]);
  for (let i = 0; i < 2; i++) tocar('13 semanas anteriores');
  expect(boton('13 semanas anteriores')?.props.disabled).toBe(true);
  expect(boton('Ventas por la app, 6 ene 2025, 0')).toBeDefined();
  for (let i = 0; i < 3; i++) tocar('13 semanas siguientes');
  expect(boton('13 semanas siguientes')?.props.disabled).toBe(true);
  act(() => vista.unmount());
});
