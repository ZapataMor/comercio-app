/**
 * Empleos: la hoja de vida de quien se postula. Se adjunta en «Postularme»
 * (PDF, Word o foto de hasta 5 MB), se agrega después si no la subió y quien
 * publicó la vacante la abre desde la lista de postulados.
 * @format
 */
import { pick } from '@react-native-documents/picker';
import React from 'react';
import { Linking, Text } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Empleo, getEmpleo, hojaVidaUrl, postularmeEmpleo } from '../src/api';
import { API_URL } from '../src/config';
import EmpleoScreen from '../src/screens/EmpleoScreen';

const mockSesion: { auth: any } = { auth: { token: 't', user: { id: 7, name: 'Ana', roles: ['usuario'], telefono: '3001112233' } } };
const mockToast = { exito: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('../src/AuthContext', () => ({ useAuth: () => mockSesion }));
jest.mock('../src/components/Confirmacion', () => ({ useConfirmar: () => jest.fn() }));
jest.mock('../src/Toast', () => ({ useToast: () => mockToast }));
jest.mock('../src/api', () => ({
  ...jest.requireActual('../src/api'),
  getEmpleo: jest.fn(),
  postularmeEmpleo: jest.fn(),
}));
jest.mock('../src/usePolling', () => ({
  ...jest.requireActual('../src/usePolling'),
  useEnVivo: jest.fn(),
  usePolling: jest.fn(),
}));

function empleo(id: number, cambios: Partial<Empleo> = {}): Empleo {
  return {
    id, area: 'ventas', titulo: `Cajero ${id}`, empresa: 'Supermercado Mi Barrio', negocio_id: null, logo: null,
    jornada: 'completo', salario: 1600000, periodo_pago: 'mes', barrio: 'Centro', vacantes: 1, publicada_at: null,
    me_postule: false, descripcion: 'Manejo de caja.', requisitos: null, lugar: null, contacto_nombre: 'Luis',
    contacto_telefono: '3001234567', activa: true, vencida: false, vence_el: null, es_mia: false, postulaciones: null,
    lista_postulaciones: null, mi_postulacion: null, ...cambios,
  };
}

const PDF = { uri: 'content://docs/cv.pdf', name: 'Hoja de vida Ana.pdf', type: 'application/pdf', size: 120000 };
const HOJA = { nombre: 'Hoja de vida Ana.pdf', url: '/api/empleos/postulaciones/3/hoja-vida?expires=1&signature=abc' };

const espera = () => act(async () => { await new Promise<void>(r => setTimeout(() => r(), 20)); });
const textos = (raiz: ReactTestRenderer.ReactTestRenderer) => raiz.root.findAllByType(Text).map(t => t.props.children).flat().join('|');
const boton = (raiz: ReactTestRenderer.ReactTestRenderer, texto: string) =>
  raiz.root.findAll(n => n.props.onPress && n.findAllByType(Text).some(t => t.props.children === texto))[0];
const porEtiqueta = (raiz: ReactTestRenderer.ReactTestRenderer, etiqueta: string) =>
  raiz.root.findAll(n => n.props.onPress && n.props.accessibilityLabel === etiqueta)[0];

async function abrirDetalle(e: Empleo) {
  (getEmpleo as jest.Mock).mockResolvedValue(e);
  const navigation = { navigate: jest.fn(), setOptions: jest.fn(), goBack: jest.fn() };
  let raiz!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    raiz = ReactTestRenderer.create(<EmpleoScreen navigation={navigation as any} route={{ key: 'e', name: 'Empleo', params: { id: e.id } } as any} />);
  });
  await espera();
  return raiz;
}

beforeEach(() => jest.clearAllMocks());

test('al postularse puede adjuntar su hoja de vida (o quitarla) y se sube con la postulación', async () => {
  const raiz = await abrirDetalle(empleo(5));
  await act(async () => boton(raiz, 'Me postulo').props.onPress());
  expect(textos(raiz)).toContain('Hoja de vida (opcional)');

  // Pide solo PDF, Word o foto.
  (pick as jest.Mock).mockResolvedValueOnce([PDF]);
  await act(async () => boton(raiz, 'Adjuntar hoja de vida').props.onPress());
  expect((pick as jest.Mock).mock.calls[0][0].type).toEqual(expect.arrayContaining(['application/pdf', 'image/jpeg']));
  expect(textos(raiz)).toContain('Hoja de vida Ana.pdf');

  // Se puede quitar y volver a elegir.
  await act(async () => porEtiqueta(raiz, 'Quitar la hoja de vida').props.onPress());
  expect(textos(raiz)).not.toContain('Hoja de vida Ana.pdf');
  (pick as jest.Mock).mockResolvedValueOnce([PDF]);
  await act(async () => boton(raiz, 'Adjuntar hoja de vida').props.onPress());

  (postularmeEmpleo as jest.Mock).mockResolvedValueOnce(
    empleo(5, { me_postule: true, mi_postulacion: { telefono: '3001112233', mensaje: null, hoja_vida: HOJA, fecha: new Date().toISOString() } }),
  );
  await act(async () => boton(raiz, 'Enviar postulación').props.onPress());
  expect(postularmeEmpleo).toHaveBeenLastCalledWith('t', 5, '3001112233', null, {
    uri: PDF.uri, nombre: 'Hoja de vida Ana.pdf', tipo: 'application/pdf',
  });
  expect(textos(raiz)).toContain('Tu hoja de vida: Hoja de vida Ana.pdf');
  act(() => raiz.unmount());
});

test('no deja adjuntar un archivo de más de 5 MB; cancelar el selector no hace nada', async () => {
  const raiz = await abrirDetalle(empleo(6));
  await act(async () => boton(raiz, 'Me postulo').props.onPress());

  (pick as jest.Mock).mockResolvedValueOnce([{ ...PDF, size: 6 * 1024 * 1024 }]);
  await act(async () => boton(raiz, 'Adjuntar hoja de vida').props.onPress());
  expect(mockToast.error).toHaveBeenCalledWith('No se pudo adjuntar', 'La hoja de vida pesa más de 5 MB. Elige un archivo más liviano.');
  expect(textos(raiz)).not.toContain('Hoja de vida Ana.pdf');

  (pick as jest.Mock).mockResolvedValueOnce([]);
  await act(async () => boton(raiz, 'Adjuntar hoja de vida').props.onPress());
  expect(boton(raiz, 'Adjuntar hoja de vida')).toBeTruthy();

  // Sin hoja de vida la postulación va como siempre.
  (postularmeEmpleo as jest.Mock).mockResolvedValueOnce(empleo(6, { me_postule: true }));
  await act(async () => boton(raiz, 'Enviar postulación').props.onPress());
  expect(postularmeEmpleo).toHaveBeenLastCalledWith('t', 6, '3001112233', null);
  act(() => raiz.unmount());
});

test('si ya se postuló sin hoja de vida, la agrega sin cambiar su celular ni su mensaje', async () => {
  const mia = { telefono: '3109876543', mensaje: 'Tengo experiencia', fecha: new Date().toISOString() };
  const raiz = await abrirDetalle(empleo(7, { me_postule: true, mi_postulacion: { ...mia, hoja_vida: null } }));

  (pick as jest.Mock).mockResolvedValueOnce([PDF]);
  (postularmeEmpleo as jest.Mock).mockResolvedValueOnce(empleo(7, { me_postule: true, mi_postulacion: { ...mia, hoja_vida: HOJA } }));
  await act(async () => boton(raiz, 'Agregar mi hoja de vida').props.onPress());
  expect(postularmeEmpleo).toHaveBeenLastCalledWith('t', 7, '3109876543', 'Tengo experiencia', expect.objectContaining({ nombre: 'Hoja de vida Ana.pdf' }));
  expect(mockToast.exito).toHaveBeenCalledWith('Hoja de vida agregada', 'Luis ya la puede ver.');
  expect(boton(raiz, 'Agregar mi hoja de vida')).toBeUndefined();
  act(() => raiz.unmount());
});

test('quien publica abre la hoja de vida de un postulado; sin hoja no aparece el botón', async () => {
  const abrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  const raiz = await abrirDetalle(empleo(8, {
    es_mia: true,
    postulaciones: 2,
    lista_postulaciones: [
      { id: 3, nombre: 'Marta Díaz', telefono: '3115550000', mensaje: null, hoja_vida: HOJA, fecha: null },
      { id: 4, nombre: 'Pedro Ruiz', telefono: '3115550001', mensaje: null, hoja_vida: null, fecha: null },
    ],
  }));
  expect(raiz.root.findAllByType(Text).filter(t => t.props.children === 'Ver hoja de vida')).toHaveLength(1);
  await act(async () => porEtiqueta(raiz, 'Ver hoja de vida').props.onPress());
  expect(abrir).toHaveBeenCalledWith(`${API_URL}${HOJA.url}`);
  expect(hojaVidaUrl({ nombre: 'x', url: 'https://otro/x.pdf' })).toBe('https://otro/x.pdf');
  abrir.mockRestore();
  act(() => raiz.unmount());
});
