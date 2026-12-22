import {
  HOMBRO_I,
  MAX_PIEZAS,
  esfuerzoPorDistancia,
  muestrear,
  muestrearCelebracion,
  planearLanzamiento,
  poseEn,
  productoEn,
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
  const arco = (plan: typeof cerca) => plan.piezas[0].salida.y - plan.piezas[0].control.y;
  expect(arco(lejos)).toBeGreaterThan(arco(cerca));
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
  const { tiempos } = muestrear(plan);
  const producto = muestrear(plan).producto[0];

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
    const { tiempos } = muestrear(plan);
    const producto = muestrear(plan).producto[0];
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

describe('varias unidades', () => {
  const tarjeta = { x: 20, y: 300, w: 178, h: 300 };

  test('lleva un montoncito que pesa y entra al carrito una tras otra', () => {
    const una = planearLanzamiento({ desde: { x: 100, y: 700 }, hasta: carrito, ...pantalla, tarjeta });
    const tres = planearLanzamiento({ desde: { x: 100, y: 700 }, hasta: carrito, ...pantalla, tarjeta, cantidad: 3 });
    expect(tres.piezas).toHaveLength(3);
    // Pesa más: más esfuerzo que con una sola.
    expect(tres.esfuerzo).toBeGreaterThan(una.esfuerzo);

    const { tiempos, producto } = muestrear(tres);
    // En las manos van separadas (un montón, no una encima de otra).
    const alCargar = tiempos.indexOf(tres.t.carga);
    const [a, b] = [producto[0][alCargar], producto[1][alCargar]];
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(10);
    // Cada una llega al carrito, escalonadas; la última marca el aterrizaje.
    tres.piezas.forEach((pz, i) => {
      const llega = producto[i][tiempos.indexOf(pz.llega)];
      expect(llega.x).toBeCloseTo(carrito.x, 5);
      expect(llega.y).toBeCloseTo(carrito.y, 5);
      if (i > 0) expect(pz.llega).toBeGreaterThan(tres.piezas[i - 1].llega);
    });
    expect(tres.t.aterriza).toBe(tres.piezas[2].llega);
    // Ninguna se sale por arriba ni da saltos.
    producto.forEach(muestras => {
      muestras.forEach(p => expect(p.y).toBeGreaterThan(60));
      muestras.slice(1).forEach((p, j) => {
        expect(Math.hypot(p.x - muestras[j].x, p.y - muestras[j].y)).toBeLessThan(60);
      });
    });
  });

  test(`no dibuja más de ${MAX_PIEZAS}`, () => {
    const plan = planearLanzamiento({ desde: { x: 100, y: 700 }, hasta: carrito, ...pantalla, cantidad: 12 });
    expect(plan.piezas).toHaveLength(MAX_PIEZAS);
  });
});

describe('sigue lanzando', () => {
  const izquierda = { x: 20, y: 300, w: 178, h: 300 };
  const otra = { x: 212, y: 120, w: 178, h: 300 };

  test('el mismo muñequito, sin aparecer de nuevo, recibe lo nuevo y lo lanza', () => {
    const primero = planearLanzamiento({ desde: { x: 100, y: 700 }, hasta: carrito, ...pantalla, tarjeta: izquierda });
    const enVuelo = primero.t.suelta + 160;
    const previa = poseEn(primero, enVuelo);
    const foto = { x: otra.x + otra.w / 2, y: otra.y + otra.w / 2 };
    const segundo = planearLanzamiento({
      desde: { x: 300, y: 500 },
      tarjeta: otra,
      hasta: carrito,
      ...pantalla,
      piezas: [foto],
      sigue: { origen: primero.origen, dir: primero.dir, pose: previa },
    });

    // Se queda donde estaba (no salta a la otra tarjeta).
    expect(segundo.origen).toEqual(primero.origen);
    expect(segundo.dir).toBe(primero.dir);
    // Arranca exactamente en la pose que traía y no vuelve a aparecer.
    expect(poseEn(segundo, 0)).toEqual(previa);
    expect(poseEn(segundo, 400).aparece).toBe(1);
    // El producto nuevo sale de su tarjeta y llega a sus manos para el tiro.
    const inicio = productoEn(segundo, poseEn(segundo, 0), 0);
    expect(inicio.x).toBeCloseTo(foto.x, 5);
    expect(inicio.y).toBeCloseTo(foto.y, 5);
    const { tiempos, producto } = muestrear(segundo);
    const alCargar = producto[0][tiempos.indexOf(segundo.t.carga)];
    // En sus manos, frente a la barriga (donde está el muñequito, no en la otra tarjeta).
    const barriga = { x: segundo.origen.x + 100 * segundo.k, y: segundo.origen.y + 160 * segundo.k };
    expect(Math.hypot(alCargar.x - barriga.x, alCargar.y - barriga.y)).toBeLessThan(25);
    const alLlegar = producto[0][tiempos.indexOf(segundo.t.aterriza)];
    expect(alLlegar.x).toBeCloseTo(carrito.x, 5);
  });
});

test('al entregarse un pedido salta tres veces y queda quieto con los brazos arriba', () => {
  const { pose } = muestrearCelebracion();
  const alturas = pose.map(p => -p.salto);
  // Cada salto tiene un solo punto más alto.
  expect(alturas.filter((v, i) => v > (alturas[i - 1] ?? 0) && v >= (alturas[i + 1] ?? 0))).toHaveLength(3);
  const final = pose[pose.length - 1];
  expect(final).toEqual(expect.objectContaining({ salto: 0, aparece: 1, aprieta: 0 }));
  expect(final.manoI.y).toBeLessThan(HOMBRO_I.y);
  expect(final.manoD.y).toBeLessThan(HOMBRO_I.y);
});
