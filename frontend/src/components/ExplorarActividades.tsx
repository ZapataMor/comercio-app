/**
 * Actividades del cliente (Explorar → Más → «Actividades»): planes para
 * reunirse con otras personas, como salir a trotar, rodar en bicicleta, correr
 * una maratón o ir a bailoterapia. Por ahora es solo la vista: actividades de
 * ejemplo, sin API ni inscripciones.
 */
import React from 'react';
import { IconName } from './Icon';
import VistaPreviaCatalogo, { ElementoVistaPrevia } from './VistaPreviaCatalogo';

const TIPOS: { valor: string; texto: string; icono: IconName }[] = [
  { valor: 'trote', texto: 'Trote', icono: 'correr' },
  { valor: 'bicicleta', texto: 'Bicicleta', icono: 'bicicleta' },
  { valor: 'baile', texto: 'Baile', icono: 'fiesta' },
  { valor: 'carreras', texto: 'Carreras', icono: 'bandera' },
];

const actividad = (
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

const ACTIVIDADES_EJEMPLO: ElementoVistaPrevia[] = [
  actividad('1', 'trote', 'Trote al amanecer', 'Parque Simón Bolívar · Centro', 'Gratis', 'Martes y jueves · 5:30 a. m. · 24 van'),
  actividad('2', 'baile', 'Bailoterapia en el parque', 'Cancha de San José', '$ 3.000 la clase', 'Lunes a viernes · 6:30 p. m.'),
  actividad('3', 'bicicleta', 'Rodada a Paraguachón', 'Salida desde la Plaza Majupay', 'Gratis', 'Domingo · 6:00 a. m. · 38 km ida y vuelta'),
  actividad('4', 'carreras', 'Media maratón Maicao 21K', 'Inscripciones abiertas', 'Inscripción $ 40.000', 'Domingo 18 de enero · 5:00 a. m.'),
  actividad('5', 'trote', 'Club de corredores principiantes', 'Estadio Hernán Gaviria', 'Gratis', 'Sábados · 6:00 a. m. · a tu ritmo'),
  actividad('6', 'baile', 'Rumba aeróbica', 'Gimnasio Cuerpo Sano · Los Olivos', '$ 5.000 la clase', 'Martes y jueves · 7:00 p. m.'),
];

export default function ExplorarActividades() {
  return (
    <VistaPreviaCatalogo
      saludo="Actividades en Maicao"
      titular="¿Con quién sales hoy?"
      aviso={{
        icono: 'correr',
        titulo: '¿Organizas una actividad?',
        texto: 'Pronto podrás publicar tu grupo, el lugar y la hora para que otros se unan.',
      }}
      filtros={TIPOS}
      elementos={ACTIVIDADES_EJEMPLO}
    />
  );
}
