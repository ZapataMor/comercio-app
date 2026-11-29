/**
 * Ofertas laborales del cliente (Explorar → «Empleos»). Por ahora es solo la
 * vista: ofertas de ejemplo, sin API ni publicación.
 */
import React from 'react';
import VistaPreviaCatalogo, { ElementoVistaPrevia } from './VistaPreviaCatalogo';

const JORNADAS = [
  { valor: 'completo', texto: 'Tiempo completo' },
  { valor: 'medio', texto: 'Medio tiempo' },
  { valor: 'dias', texto: 'Por días' },
];

const jornada = (valor: string) => JORNADAS.find(j => j.valor === valor)!.texto;

const oferta = (
  id: string,
  filtro: string,
  titulo: string,
  subtitulo: string,
  destacado: string,
  pie: string,
): ElementoVistaPrevia => ({ id, filtro, icono: 'maletin', titulo, subtitulo, etiqueta: jornada(filtro), destacado, pie });

const OFERTAS_EJEMPLO: ElementoVistaPrevia[] = [
  oferta('1', 'completo', 'Vendedor(a) de mostrador', 'Almacén La Esquina · Centro', '$ 1.500.000 al mes', 'Publicada hace 2 horas'),
  oferta('2', 'dias', 'Domiciliario con moto propia', 'Comidas El Fogón · San José', '$ 60.000 el día', 'Publicada hace 5 horas'),
  oferta('3', 'medio', 'Auxiliar de cocina', 'Restaurante Sabor Guajiro · Los Olivos', '$ 800.000 al mes', 'Publicada ayer'),
  oferta('4', 'completo', 'Cajero(a)', 'Supermercado Mi Barrio · Centro', '$ 1.600.000 al mes', 'Publicada hace 2 días'),
  oferta('5', 'dias', 'Ayudante de latonería y pintura', 'Taller El Progreso · Villa Inés', '$ 50.000 el día', 'Publicada hace 3 días'),
  oferta('6', 'medio', 'Mesero(a) fines de semana', 'Asadero La Brasa · Majupay', '$ 45.000 el turno', 'Publicada hace 4 días'),
];

export default function ExplorarEmpleos() {
  return (
    <VistaPreviaCatalogo
      saludo="Empleos en Maicao"
      titular="Ofertas laborales"
      aviso={{
        icono: 'maletin',
        titulo: '¿Tu negocio busca personal?',
        texto: 'Pronto podrás publicar tus vacantes y recibir interesados por WhatsApp.',
      }}
      filtros={JORNADAS}
      elementos={OFERTAS_EJEMPLO}
    />
  );
}
