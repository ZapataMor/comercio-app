import {
  esfuerzoPorDistancia,
  muestrear,
  planearLanzamiento,
  poseEn,
} from '../src/components/mascota/lanzamiento';

const pantalla = { ancho: 400, alto: 850 };
const carrito = { x: 340, y: 780 };

test('cerca del carrito es un tiro suave; lejos cuesta más', () => {
  const cerca = planearLanzamiento({ desde: { x: 300, y: 720 }, hasta: carrito, ...pantalla });
  const lejos = planearLanzamiento({ desde: { x: 80, y: 160 }, hasta: carrito, ...pantalla });

  expect(cerca.esfuerzo).toBe(0);
  expect(lejos.esfuerzo).toBe(1);
  // Lejos: más carga, vuelo más largo y parábola más alta.
  expect(lejos.t.envion - lejos.t.carga).toBeGreaterThan(cerca.t.envion - cerca.t.carga);
  expect(lejos.t.aterriza - lejos.t.suelta).toBeGreaterThan(cerca.t.aterriza - cerca.t.suelta);
  expect(lejos.salida.y - lejos.control.y).toBeGreaterThan(cerca.salida.y - cerca.control.y);
  // Lejos se agacha más, salta más y aprieta los ojos.
  const cargaLejos = poseEn(lejos, lejos.t.envion);
  const cargaCerca = poseEn(cerca, cerca.t.envion);
  expect(cargaLejos.altoTorso).toBeLessThan(cargaCerca.altoTorso);
  expect(cargaLejos.aprieta).toBe(1);
  expect(cargaCerca.aprieta).toBe(0);
});

test('el esfuerzo crece con la distancia y queda entre 0 y 1', () => {
  expect(esfuerzoPorDistancia(50)).toBe(0);
  expect(esfuerzoPorDistancia(300)).toBeGreaterThan(0);
  expect(esfuerzoPorDistancia(300)).toBeLessThan(1);
  expect(esfuerzoPorDistancia(2000)).toBe(1);
});

test('el producto sale de las manos sin saltos y termina en el carrito', () => {
  const plan = planearLanzamiento({ desde: { x: 120, y: 150 }, hasta: carrito, ...pantalla });
  const { tiempos, producto } = muestrear(plan);

  // Tiempos crecientes, como pide interpolate.
  tiempos.slice(1).forEach((t, i) => expect(t).toBeGreaterThan(tiempos[i]));
  // Arranca donde tocó el cliente.
  expect(Math.abs(producto[0].x - 120)).toBeLessThan(2);
  // Llega al carrito.
  const alLlegar = producto[tiempos.indexOf(plan.t.aterriza)];
  expect(alLlegar.x).toBeCloseTo(carrito.x, 5);
  expect(alLlegar.y).toBeCloseTo(carrito.y, 5);
  // No se sale por arriba de la pantalla.
  producto.forEach(p => expect(p.y).toBeGreaterThan(60));
  // Entre muestras seguidas no hay teletransportes.
  producto.slice(1).forEach((p, i) => {
    expect(Math.hypot(p.x - producto[i].x, p.y - producto[i].y)).toBeLessThan(60);
  });
});

test('si el carrito queda a la izquierda, el muñequito se voltea', () => {
  const plan = planearLanzamiento({ desde: { x: 360, y: 300 }, hasta: { x: 40, y: 780 }, ...pantalla });
  expect(plan.dir).toBe(-1);
  // Y no se sale de la pantalla.
  expect(plan.origen.x + 200 * plan.k).toBeLessThanOrEqual(pantalla.ancho);
});

describe('al lado de la tarjeta', () => {
  // Dos columnas de 178 de ancho con 14 de separación.
  const izquierda = { x: 20, y: 300, w: 178, h: 300 };
  const derecha = { x: 212, y: 300, w: 178, h: 300 };
  const fotoDe = (r: typeof izquierda) => ({ x: r.x + r.w / 2, y: r.y + r.w / 2 });
  /** Caja visible del muñequito (sin el margen vacío del dibujo). */
  const cuerpo = (plan: ReturnType<typeof planearLanzamiento>) => ({
    desde: plan.origen.x + 14 * plan.k,
    hasta: plan.origen.x + (200 - 14) * plan.k,
  });

  test('columna izquierda: aparece a la derecha sin taparla', () => {
    const plan = planearLanzamiento({ desde: { x: 100, y: 700 }, hasta: carrito, ...pantalla, tarjeta: izquierda });
    expect(cuerpo(plan).desde).toBeGreaterThanOrEqual(izquierda.x + izquierda.w);
  });

  test('columna derecha: aparece a la izquierda sin taparla', () => {
    const plan = planearLanzamiento({ desde: { x: 300, y: 700 }, hasta: carrito, ...pantalla, tarjeta: derecha });
    expect(cuerpo(plan).hasta).toBeLessThanOrEqual(derecha.x);
  });

  test('toma el producto de la foto y lo lleva a las manos', () => {
    const plan = planearLanzamiento({ desde: { x: 100, y: 700 }, hasta: carrito, ...pantalla, tarjeta: izquierda });
    const { tiempos, producto } = muestrear(plan);
    expect(producto[0].x).toBeCloseTo(fotoDe(izquierda).x, 5);
    expect(producto[0].y).toBeCloseTo(fotoDe(izquierda).y, 5);
    // Al cargar el tiro ya lo tiene frente a la barriga, al lado de la tarjeta.
    const alCargar = producto[tiempos.indexOf(plan.t.carga)];
    expect(alCargar.x).toBeGreaterThan(izquierda.x + izquierda.w);
    expect(alCargar.opacidad).toBe(1);
    // Y lo lanza hasta el carrito.
    const alLlegar = producto[tiempos.indexOf(plan.t.aterriza)];
    expect(alLlegar.x).toBeCloseTo(carrito.x, 5);
  });
});
