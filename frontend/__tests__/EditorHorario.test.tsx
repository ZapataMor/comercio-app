/**
 * Editor del horario del negocio: elegir a mano, con horario o abierto 24/7.
 * @format
 */

import React, { useState } from 'react';
import { Text, TextInput } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { HorarioSemana } from '../src/api';
import EditorHorario, { errorHorario, horario247, horarioInicial } from '../src/components/EditorHorario';

let raiz: ReactTestRenderer.ReactTestRenderer;
const cambios: (HorarioSemana | null)[] = [];

function Envoltura({ inicial }: { inicial: HorarioSemana | null }) {
  const [valor, setValor] = useState(inicial);
  return <EditorHorario valor={valor} onCambiar={h => { cambios.push(h); setValor(h); }} />;
}

async function montar(inicial: HorarioSemana | null) {
  cambios.length = 0;
  await act(async () => {
    raiz = ReactTestRenderer.create(<Envoltura inicial={inicial} />);
  });
}

const textos = () => raiz.root.findAllByType(Text).map(t => [t.props.children].flat(Infinity).join(''));
const opcion = (etiqueta: string) =>
  raiz.root.findAll(n => n.props.accessibilityRole === 'radio' && n.props.accessibilityLabel === etiqueta)[0];
const elegido = (etiqueta: string) => !!opcion(etiqueta).props.accessibilityState?.selected;

async function tocar(etiqueta: string) {
  await act(async () => {
    opcion(etiqueta).props.onPress();
  });
}

it('al crear un negocio deja elegir abierto 24/7 y oculta los días', async () => {
  await montar(null);
  expect(elegido('Abrir y cerrar a mano')).toBe(true);
  expect(raiz.root.findAllByType(TextInput)).toHaveLength(0);

  await tocar('Abierto las 24 horas, todos los días');
  expect(cambios.at(-1)).toEqual(horario247());
  expect(elegido('Abierto las 24 horas, todos los días')).toBe(true);
  expect(raiz.root.findAllByType(TextInput)).toHaveLength(0);
  expect(textos().join(' ')).toContain('Abierto las 24 horas, todos los días y festivos');
});

it('al volver de 24/7 a "Con horario" recupera los días que tenía', async () => {
  const semana = { ...horarioInicial(), lun: { abre: '06:00', cierra: '14:00' } };
  await montar(semana);
  expect(elegido('Con horario automático')).toBe(true);
  expect(raiz.root.findAllByType(TextInput).length).toBeGreaterThan(0);

  await tocar('Abierto las 24 horas, todos los días');
  await tocar('Con horario automático');
  expect(cambios.at(-1)).toEqual(semana);

  await tocar('Abrir y cerrar a mano');
  expect(cambios.at(-1)).toBeNull();
});

it('un horario 24/7 no tiene horas que revisar', () => {
  expect(errorHorario(horario247())).toBeNull();
  expect(errorHorario({ ...horarioInicial(), lun: { abre: '07:00', cierra: '07:00' } })).toContain('Lunes');
});
