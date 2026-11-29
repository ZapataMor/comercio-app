/**
 * Transporte del cliente (Explorar → «Transporte»): mototaxis, taxis, rutas
 * intermunicipales y acarreos. Por ahora es solo la vista: servicios de
 * ejemplo, sin API ni reservas.
 */
import React from 'react';
import { IconName } from './Icon';
import VistaPreviaCatalogo, { ElementoVistaPrevia } from './VistaPreviaCatalogo';

const TIPOS: { valor: string; texto: string; icono: IconName }[] = [
  { valor: 'mototaxi', texto: 'Mototaxi', icono: 'moto' },
  { valor: 'taxi', texto: 'Taxi', icono: 'carro' },
  { valor: 'intermunicipal', texto: 'Intermunicipal', icono: 'bus' },
  { valor: 'acarreos', texto: 'Acarreos', icono: 'caja' },
];

const servicio = (
  id: string,
  filtro: string,
  titulo: string,
  subtitulo: string,
  destacado: string,
  pie: string,
): ElementoVistaPrevia => {
  const tipo = TIPOS.find(t => t.valor === filtro)!;
  return { id, filtro, icono: tipo.icono, titulo, subtitulo, etiqueta: tipo.texto, destacado, pie };
};

const SERVICIOS_EJEMPLO: ElementoVistaPrevia[] = [
  servicio('1', 'intermunicipal', 'Maicao → Riohacha', 'Expreso La Guajira', 'Desde $ 25.000', 'Salidas cada 30 min · 5:00 a. m. a 7:00 p. m.'),
  servicio('2', 'mototaxi', 'Mototaxis del Centro', 'Dentro del casco urbano', 'Desde $ 3.000', 'Todos los días · 5:00 a. m. a 10:00 p. m.'),
  servicio('3', 'taxi', 'Taxis Maicao 24 horas', 'Servicio puerta a puerta', 'Carrera mínima $ 7.000', 'Las 24 horas'),
  servicio('4', 'intermunicipal', 'Maicao → Valledupar', 'Rápido del Caribe', 'Desde $ 60.000', 'Tres salidas al día · desde las 6:00 a. m.'),
  servicio('5', 'intermunicipal', 'Maicao → Uribia', 'Colectivos La Alta Guajira', 'Desde $ 20.000', 'Salen al llenarse · 6:00 a. m. a 5:00 p. m.'),
  servicio('6', 'acarreos', 'Acarreos y mudanzas', 'Camión de 3,5 toneladas', 'Se cotiza', 'Lunes a sábado · con ayudantes'),
];

export default function ExplorarTransporte() {
  return (
    <VistaPreviaCatalogo
      saludo="Transporte en Maicao"
      titular="¿Para dónde vas?"
      aviso={{
        icono: 'bus',
        titulo: '¿Tienes un servicio de transporte?',
        texto: 'Pronto podrás publicar tus rutas, horarios y tarifas para que te contacten.',
      }}
      filtros={TIPOS}
      elementos={SERVICIOS_EJEMPLO}
    />
  );
}
