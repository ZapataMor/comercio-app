/**
 * Transporte (viajes al estilo «propón tu precio»): vehículos, estados y
 * textos en palabras sencillas. Sin React, para poder probarlo solo.
 */
import { EstadoViaje, PuntoViaje, Vehiculo, Salida, Viaje } from './api';
import { IconName } from './components/Icon';
import { pesos } from './propiedades';
import { cuandoTexto } from './salidas';

export const VEHICULOS: { valor: Vehiculo; texto: string; detalle: string; icono: IconName }[] = [
  { valor: 'moto', texto: 'Moto', detalle: 'Económico · 1 persona', icono: 'moto' },
  { valor: 'motocarro', texto: 'Motocarro', detalle: 'Hasta 3 personas o compras', icono: 'motocarro' },
  { valor: 'taxi', texto: 'Taxi', detalle: 'Hasta 4 personas', icono: 'taxi' },
  { valor: 'carro', texto: 'Carro', detalle: 'Particular · 4 personas', icono: 'carro' },
  { valor: 'carga', texto: 'Camión', detalle: 'Acarreos y mudanzas', icono: 'camion' },
];

export function vehiculo(v: Vehiculo | null | undefined) {
  return VEHICULOS.find(x => x.valor === v) ?? VEHICULOS[0];
}

/** Los precios se manejan de a 500 (no hay monedas de menos en la calle). */
export const PASO_PRECIO = 500;

export const redondearPrecio = (n: number) => Math.round(n / PASO_PRECIO) * PASO_PRECIO;

export { pesos };

/**
 * De a cuánto se mueve un precio con un toque: $1.000 en una carrera corta y
 * cerca del 10 % en un acarreo (donde $1.000 no cambian nada).
 */
const salto = (precio: number) => Math.max(PASO_PRECIO * 2, Math.round(precio / 10000) * 1000);

/** Los tres precios que el conductor puede proponer con un toque. */
export const contraofertas = (precio: number) => [1, 2, 3].map(n => precio + salto(precio) * n);

/** Cuánto más puede ofrecer el pasajero con un toque. */
export const aumentos = (precio: number) => [salto(precio) / 2, salto(precio), salto(precio) * 2];

/** 850 → '850 m'; 2350 → '2,4 km'; 23000 → '23 km'. */
export function distanciaTexto(m: number): string {
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  const km = m / 1000;
  return `${km < 10 ? km.toFixed(1).replace('.', ',') : Math.round(km)} km`;
}

/** Segundos → '6 min', '1 h 10 min'. */
export function duracionTexto(s: number): string {
  const min = Math.max(1, Math.round(s / 60));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const resto = min % 60;
  return resto ? `${h} h ${resto} min` : `${h} h`;
}

/** 4.83 → '4,8'; null → 'Nuevo'. */
export function estrellasTexto(e: number | null | undefined): string {
  return e == null ? 'Nuevo' : e.toFixed(1).replace('.', ',');
}

/** «Para en la Droguería La 15». */
export const paradaTexto = (p: PuntoViaje) => (p.texto ? `Para en: ${p.texto}` : 'Hace una parada en el camino');

/** «Carlos Pérez» → «Carlos». */
export const primerNombre = (nombre: string) => nombre.trim().split(/\s+/)[0] ?? nombre;

/** «AKT 125 negra · ABC12D». */
export function vehiculoDescripcion(c: { marca: string | null; color: string | null; placa: string | null }): string {
  return [[c.marca, c.color?.toLowerCase()].filter(Boolean).join(' '), c.placa].filter(Boolean).join(' · ');
}

/** Pasos del viaje para la barra de progreso (el cancelado no tiene paso). */
export const PASOS_VIAJE: EstadoViaje[] = ['buscando', 'aceptado', 'en_sitio', 'en_curso', 'terminado'];

/**
 * El título grande y la explicación de cada momento del viaje, contados a
 * quien lo mira (pasajero o conductor), en palabras de la calle.
 */
export function estadoTexto(v: Pick<Viaje, 'estado' | 'soy' | 'cancelado_por' | 'automatico' | 'para' | 'programado_para'> & { conductor?: { nombre: string } | null; pasajero?: { nombre: string } | null }): { titulo: string; texto: string } {
  const conductor = v.conductor ? primerNombre(v.conductor.nombre) : 'El conductor';
  const pasajero = v.pasajero ? primerNombre(v.pasajero.nombre) : 'el pasajero';
  if (v.estado === 'agendado') {
    const cuando = cuandoTexto(v.programado_para!);
    if (v.soy === 'conductor') return { titulo: cuando, texto: `Vas por ${pasajero}. Toca «Voy en camino» cuando salgas: si faltan 20 minutos y no has salido, buscamos a otro.` };
    const aQuien = v.para ? primerNombre(v.para.nombre) : null;
    return {
      titulo: cuando,
      texto: v.conductor ? `${conductor} ${aQuien ? `recoge a ${aQuien}` : 'te recoge'}. Te avisamos cuando salga.` : 'Les avisamos a los conductores. Te contamos apenas uno lo tome.',
    };
  }
  if (v.soy === 'pasajero' && v.para) {
    // Lo pedí para otra persona: a ella es a quien recogen.
    const quien = primerNombre(v.para.nombre);
    switch (v.estado) {
      case 'buscando':
        return { titulo: 'Buscando conductor…', texto: `El primero que acepte va por ${quien} y te avisamos.` };
      case 'aceptado':
        return { titulo: `${conductor} va por ${quien}`, texto: `Envíale los datos a ${quien} para que sepa quién llega.` };
      case 'en_sitio':
        return { titulo: `${conductor} llegó por ${quien}`, texto: `Avísale a ${quien} que salga y revise la placa.` };
      case 'en_curso':
        return { titulo: `${quien} va en camino`, texto: 'Puedes ver por dónde va en el mapa.' };
      case 'terminado':
        return { titulo: `${quien} llegó`, texto: 'Si todavía no le han pagado al conductor, págale tú. Y califica cómo les fue.' };
    }
  }
  if (v.soy === 'pasajero') {
    switch (v.estado) {
      case 'buscando':
        return v.automatico
          ? { titulo: 'Buscando conductor…', texto: 'Espera aquí. El primero que acepte va por ti y te avisamos.' }
          : { titulo: 'Buscando conductores…', texto: 'Les avisamos a los conductores cercanos. Sus ofertas aparecen aquí: elige la que más te guste.' };
      case 'aceptado':
        return { titulo: `${conductor} va por ti`, texto: 'Espera en el punto de recogida. Lo ves acercarse en el mapa.' };
      case 'en_sitio':
        return { titulo: `${conductor} llegó`, texto: 'Sal al punto de recogida. Revisa que la placa coincida antes de subir.' };
      case 'en_curso':
        return { titulo: 'Vas en camino', texto: 'Comparte tu viaje con alguien de confianza si quieres que te sigan.' };
      case 'terminado':
        return { titulo: '¡Llegaste!', texto: 'Págale al conductor lo acordado y califica cómo te fue.' };
      default:
        return {
          titulo: 'Viaje cancelado',
          texto: v.cancelado_por === 'sistema' ? 'Ningún conductor lo tomó a tiempo. Puedes pedirlo otra vez, quizá ofreciendo un poco más.' : 'Este viaje se canceló.',
        };
    }
  }
  switch (v.estado) {
    case 'aceptado':
      return { titulo: `Ve por ${pasajero}`, texto: 'Usa «Cómo llegar» y toca «Ya llegué» cuando estés en el punto de recogida.' };
    case 'en_sitio':
      return { titulo: `Esperando a ${pasajero}`, texto: 'Ya le avisamos que llegaste. Cuando se suba, toca «Empezar viaje».' };
    case 'en_curso':
      return { titulo: 'Viaje en curso', texto: 'Llévalo al destino. Al llegar, toca «Terminar viaje» y cobra lo acordado.' };
    case 'terminado':
      return { titulo: 'Viaje terminado', texto: 'Cobra lo acordado y califica al pasajero.' };
    case 'cancelado':
      return { titulo: 'Viaje cancelado', texto: v.cancelado_por === 'pasajero' ? 'El pasajero canceló el viaje.' : 'Este viaje se canceló.' };
    default:
      return { titulo: 'Solicitud abierta', texto: 'El pasajero todavía está eligiendo.' };
  }
}

/** El conductor puede salir a un viaje agendado desde una hora antes. */
export const puedeSalir = (v: Pick<Viaje, 'programado_para'>, ahora = Date.now()) => !!v.programado_para && Date.parse(v.programado_para) - ahora <= 3600_000;

/** Minutos y segundos que le quedan a una búsqueda (para el reloj). */
export function restanteTexto(expiraAt: string | null, ahora = Date.now()): string | null {
  if (!expiraAt) return null;
  const s = Math.max(0, Math.round((new Date(expiraAt).getTime() - ahora) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** «Emergencia» a la vista: con conductor y hasta una hora después (terminar el viaje no la quita). */
export const conEmergencia = (v: Pick<Viaje, 'estado' | 'terminado_at'>) =>
  ['aceptado', 'en_sitio', 'en_curso'].includes(v.estado) || (v.estado === 'terminado' && !!v.terminado_at && Date.now() - Date.parse(v.terminado_at) < 3600_000);

const enMapa = (p: { lat: number; lng: number }) => `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=17/${p.lat}/${p.lng}`;

/** Lo que le mando a la persona para quien pedí el viaje. */
export function mensajeParaPersona(v: Viaje): string {
  const c = v.conductor!;
  return [
    `Hola ${primerNombre(v.para!.nombre)}, te pedí un viaje en Vitrina hacia ${v.destino.texto ?? 'tu destino'}.`,
    `Te recoge ${c.nombre} en ${vehiculo(c.vehiculo).texto.toLowerCase()} ${vehiculoDescripcion(c)}.`,
    c.telefono ? `Su celular: ${c.telefono}.` : null,
    `Cuesta ${pesos(v.precio_final ?? v.precio_ofrecido)}. Revisa la placa antes de subir.`,
    v.seguimiento ? `Míralo llegar en vivo: ${v.seguimiento}` : null,
  ]
    .filter(Boolean)
    .join(' ');
}

/** Lo mismo para un viaje programado: con el enlace la familia ve por dónde va. */
export function mensajeCompartirSalida(s: Salida): string {
  const c = s.conductor;
  const carga = s.vehiculo === 'carga';
  return [
    s.soy_conductor ? `Voy manejando hacia ${s.destino}.` : `${carga ? 'Mi carga va' : 'Voy'} en un viaje de Vitrina de ${s.origen} a ${s.destino}.`,
    c && !s.soy_conductor ? `${carga ? 'La lleva' : 'Me lleva'} ${c.nombre}, ${vehiculo(c.vehiculo).texto.toLowerCase()} ${vehiculoDescripcion(c)}.` : null,
    `Síguelo en vivo: ${s.seguimiento}`,
    c?.telefono && !s.soy_conductor ? `Su celular: ${c.telefono}.` : null,
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Mensaje para compartir el viaje por WhatsApp (seguridad). Con el enlace de
 * seguimiento, quien lo recibe ve en vivo por dónde va; `aqui`: dónde va en
 * este momento, por si el enlace no abre (emergencia).
 */
export function mensajeCompartir(v: Viaje, aqui?: { lat: number; lng: number } | null): string {
  const c = v.conductor;
  const partes = [
    v.soy === 'conductor'
      ? `Estoy llevando a un pasajero de Vitrina hacia ${v.destino.texto ?? 'su destino'}.`
      : `${v.para ? `${primerNombre(v.para.nombre)} va` : 'Voy'} en un viaje de Vitrina hacia ${v.destino.texto ?? 'mi destino'}.`,
    c && v.soy === 'pasajero' ? `${v.para ? 'Conduce' : 'Me lleva'} ${c.nombre}, ${vehiculo(c.vehiculo).texto.toLowerCase()} ${vehiculoDescripcion(c)}.` : null,
    v.seguimiento ? `Síguelo en vivo: ${v.seguimiento}` : null,
    aqui ? `Ubicación en este momento: ${enMapa(aqui)}` : null,
    c?.telefono && v.soy === 'pasajero' ? `Su celular: ${c.telefono}.` : null,
    v.seguimiento ? null : `Ubicación de destino: ${enMapa(v.destino)}`,
  ];
  return partes.filter(Boolean).join(' ');
}
