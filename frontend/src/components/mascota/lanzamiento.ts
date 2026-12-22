/**
 * Coreografía del muñequito Vitrina cuando lanza un producto al carrito.
 *
 * Todo se calcula aquí, en JS puro, una sola vez por lanzamiento: la pose del
 * muñequito y la posición del producto se muestrean cada ~16 ms y la vista las
 * reproduce con `interpolate` sobre un único reloj (native driver, 60 fps).
 *
 * El lanzamiento es «de abuelita» a dos manos: sostiene el producto frente a
 * la barriga, lo baja hacia atrás agachándose, lo sube de un envión con un
 * saltico y lo suelta. La distancia al carrito marca el esfuerzo (0 a 1):
 * cerca es un tirito suave; lejos se agacha más, entrecierra los ojos, suda,
 * salta más alto y el producto vuela en una parábola más alta y más larga.
 *
 * Si se conoce la tarjeta del producto, el muñequito aparece a su lado (a la
 * derecha si la tarjeta está en la columna izquierda y al revés), sin taparla:
 * estira las manos, toma el producto de la foto y lo lanza desde ahí.
 *
 * Con varias unidades lleva un montoncito (hasta `MAX_PIEZAS`) que pesa: el
 * esfuerzo sube con cada una. Al soltarlo, las piezas se abren un poco en el
 * aire y entran al carrito una tras otra.
 *
 * Si el cliente agrega otra cosa mientras el muñequito sigue en pantalla, no
 * aparece otro: con `sigue` el mismo, desde donde está y en la pose en que va,
 * recibe los productos nuevos (vuelan desde su tarjeta a sus manos) y lanza
 * otra vez.
 *
 * Unidades: «u» son las del dibujo (caja de 200 × 232); `k` las pasa a px.
 * El muñequito se dibuja mirando a la derecha; si el carrito queda a la
 * izquierda, la vista lo voltea (`dir = -1`) y aquí se refleja la X.
 */

export type Punto = { x: number; y: number };
/** Rectángulo en px (como lo da measureInWindow). */
export type Rect = { x: number; y: number; w: number; h: number };

/** Caja del dibujo del muñequito, en u. */
export const ANCHO_U = 200;
export const ALTO_U = 232;

/** Puntos del esqueleto, en u (marco del torso, mirando a la derecha). */
export const HOMBRO_I: Punto = { x: 54, y: 116 };
export const HOMBRO_D: Punto = { x: 146, y: 116 };
export const LARGO_BRAZO = 62;
/** El torso se inclina y se aplasta alrededor de la cadera. */
export const PIVOTE_TORSO: Punto = { x: 100, y: 178 };
/** La cabeza cabecea desde el cuello. */
export const CUELLO: Punto = { x: 100, y: 100 };
export const CADERA_I: Punto = { x: 94, y: 172 };
export const CADERA_D: Punto = { x: 106, y: 172 };
/** El muñequito aparece y desaparece creciendo desde los pies. */
export const PIES: Punto = { x: 100, y: 230 };
/** Centro de los ojos (para el parpadeo). */
export const ALTO_OJOS = 70;

/** Dónde sostiene el producto en reposo (frente a la barriga). */
const SOSTENER: Punto = { x: 100, y: 160 };
/** Manos sueltas, colgando a los lados. */
const REPOSO_I: Punto = { x: 30, y: 166 };
const REPOSO_D: Punto = { x: 170, y: 166 };

export type Pose = {
  /** Contenedor: salto (u, negativo = arriba) y escala de aparición. */
  salto: number;
  aparece: number;
  /** Torso: inclinación (grados, + = hacia el carrito) y aplastamiento. */
  inclina: number;
  anchoTorso: number;
  altoTorso: number;
  /** Cabeza: cabeceo en grados. */
  cabeza: number;
  /** Piernas: giro en grados desde la cadera. */
  piernaI: number;
  piernaD: number;
  /** Manos en el marco del torso (u). */
  manoI: Punto;
  manoD: Punto;
  /** Brazos: giro en grados desde el hombro y estiramiento (1 = largo normal). */
  brazoI: number;
  estiraI: number;
  brazoD: number;
  estiraD: number;
  /** Ojos: hacia dónde miran (u), parpadeo (alto 0–1) y ojos apretados (0–1). */
  miraX: number;
  miraY: number;
  parpado: number;
  aprieta: number;
  /** Gota de sudor (marco de la cabeza, u) y su opacidad. */
  gotaX: number;
  gotaY: number;
  gota: number;
};

export type PoseProducto = { x: number; y: number; escala: number; giro: number; opacidad: number };

/** Cada producto del montoncito. */
export type PiezaPlan = {
  /** De dónde viene (px): la foto de su tarjeta o el toque. Sin él, nace en las manos. */
  inicio?: Punto;
  /** Su lugar en el montón (u, desde el centro de las manos). */
  off: Punto;
  /** Cuándo se separa de las manos y cuándo entra al carrito (ms). */
  sale: number;
  llega: number;
  /** Vuelo: dónde se suelta y punto de control de la parábola (px). */
  salida: Punto;
  control: Punto;
};

export type Plan = {
  /** 0 = el carrito está al lado; 1 = está lejos. */
  esfuerzo: number;
  /** 1 si el carrito queda a la derecha del muñequito; -1 si a la izquierda. */
  dir: 1 | -1;
  /** px por u. */
  k: number;
  /** Esquina superior izquierda del muñequito en el overlay (px). */
  origen: Punto;
  /** Lado del producto en px. */
  ladoProducto: number;
  /** Momentos clave (ms). */
  t: {
    aparecio: number;
    carga: number;
    envion: number;
    suelta: number;
    aterriza: number;
    fiesta: number;
    sale: number;
    fin: number;
  };
  carrito: Punto;
  piezas: PiezaPlan[];
  /** Hasta dónde estira las manos para tomarlo de la tarjeta (u, marco del torso). */
  alcance?: Punto;
  /** Ya estaba en pantalla (no aparece) y arranca desde esta pose. */
  previa?: Pose;
};

/** Cuántos productos caben en el montoncito (más unidades no se dibujan). */
export const MAX_PIEZAS = 5;
/** Cuánto esfuerzo suma cada producto de más. */
const PESO_PIEZA = 0.12;
/** Lugar de cada pieza en el montón (en lados de producto), según cuántas son. */
const PILA: Punto[][] = [
  [{ x: 0, y: 0 }],
  [
    { x: -0.3, y: 0 },
    { x: 0.3, y: 0 },
  ],
  [
    { x: -0.3, y: 0.05 },
    { x: 0.3, y: 0.05 },
    { x: 0, y: -0.45 },
  ],
  [
    { x: -0.3, y: 0.05 },
    { x: 0.3, y: 0.05 },
    { x: -0.15, y: -0.45 },
    { x: 0.15, y: -0.45 },
  ],
  [
    { x: -0.3, y: 0.05 },
    { x: 0.3, y: 0.05 },
    { x: -0.15, y: -0.45 },
    { x: 0.15, y: -0.45 },
    { x: 0, y: -0.9 },
  ],
];
/** Al seguir lanzando, lo que tardan los productos nuevos en llegar a sus manos (ms). */
const RECOGER = 260;
/** Lo que tarda en pasar de la pose que traía a la del nuevo lanzamiento (ms). */
const MEZCLA = 160;

// --- Utilidades de tiempo y curvas -----------------------------------------

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpP = (a: Punto, b: Punto, t: number): Punto => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
const sat = (t: number) => Math.min(1, Math.max(0, t));
const tramo = (t: number, t0: number, t1: number) => sat((t - t0) / (t1 - t0));
/** Entra y sale suave. */
const suave = (t: number) => t * t * (3 - 2 * t);
/** Arranca rápido y frena. */
const frena = (t: number) => 1 - Math.pow(1 - t, 3);
/** Arranca lento y acelera (un envión). */
const acelera = (t: number) => t * t;
/** Se pasa un poquito y vuelve (aparición con rebote). */
const rebota = (t: number) => {
  const s = 1.9;
  const u = t - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
};
const campana = (t: number) => Math.sin(Math.PI * sat(t));
/** Bézier cuadrática. */
const bezier = (a: Punto, c: Punto, b: Punto, t: number): Punto => {
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
  };
};

/** Giro (grados) y estiramiento de un brazo que va del hombro a la mano. */
function brazo(hombro: Punto, mano: Punto) {
  const dx = mano.x - hombro.x;
  const dy = mano.y - hombro.y;
  // El brazo se dibuja colgando hacia abajo; girar θ (horario) lleva (0,1) a
  // (−sen θ, cos θ).
  const giro = (Math.atan2(-dx, dy) * 180) / Math.PI;
  const estira = Math.max(0.55, Math.hypot(dx, dy) / LARGO_BRAZO);
  return { giro, estira };
}

// --- Plan --------------------------------------------------------------------

/** Esfuerzo según la distancia en px entre el producto y el carrito. */
export function esfuerzoPorDistancia(distancia: number) {
  return sat((distancia - 120) / 440);
}

/** Margen vacío (u) a cada lado del dibujo, entre la caja y las manos en reposo. */
const MARGEN_DIBUJO_U = 14;

/** Centro de la foto de una tarjeta (el cuadro de arriba): de ahí sale el producto. */
export function centroFoto(tarjeta: Rect): Punto {
  return { x: tarjeta.x + tarjeta.w / 2, y: tarjeta.y + Math.min(tarjeta.w, tarjeta.h) / 2 };
}

export function planearLanzamiento({
  desde,
  hasta,
  ancho,
  alto,
  tarjeta,
  cantidad = 1,
  piezas: fuentes,
  sigue,
  k = 0.42,
  ladoProducto = 32,
}: {
  /** Dónde tocó el cliente (px del overlay): ahí sostiene el producto si no hay tarjeta. */
  desde: Punto;
  /** Tarjeta del producto (px del overlay): el muñequito aparece a su lado. */
  tarjeta?: Rect | null;
  /** Centro del botón Carrito (px del overlay). */
  hasta: Punto;
  /** Tamaño del overlay (px). */
  ancho: number;
  alto: number;
  /** Unidades que lanza (sin `piezas`, todas salen de la misma tarjeta). */
  cantidad?: number;
  /** De dónde sale cada producto del montón (px); `undefined` = nace en las manos. */
  piezas?: (Punto | undefined)[];
  /** Ya está en pantalla: se queda donde está y arranca desde esta pose. */
  sigue?: { origen: Punto; dir: 1 | -1; pose: Pose };
  k?: number;
  ladoProducto?: number;
}): Plan {
  const anchoPx = ANCHO_U * k;
  const margen = 8;
  let inicio: Punto | undefined;
  let origen: Punto;
  let dir: 1 | -1;
  if (sigue) {
    origen = sigue.origen;
    dir = sigue.dir;
  } else {
    // Sin tarjeta, sostiene el producto donde tocó el cliente.
    let deseado = { x: desde.x - SOSTENER.x * k, y: desde.y - SOSTENER.y * k };
    if (tarjeta && tarjeta.w > 0) {
      // Al lado de la tarjeta, del lado del centro de la pantalla, a la altura
      // de la foto (el cuadro de arriba de la tarjeta).
      inicio = centroFoto(tarjeta);
      const pegado = MARGEN_DIBUJO_U * k - 2;
      deseado = {
        x: inicio.x < ancho / 2 ? tarjeta.x + tarjeta.w - pegado : tarjeta.x - anchoPx + pegado,
        y: inicio.y - SOSTENER.y * k,
      };
    }
    origen = {
      x: Math.min(Math.max(deseado.x, margen), Math.max(margen, ancho - anchoPx - margen)),
      y: Math.min(Math.max(deseado.y, 56), Math.max(56, alto - ALTO_U * k - margen)),
    };
    dir = hasta.x >= origen.x + (ANCHO_U / 2) * k ? 1 : -1;
  }
  const centroX = origen.x + (ANCHO_U / 2) * k;
  const manos = { x: centroX, y: origen.y + SOSTENER.y * k };

  // El montoncito: de dónde sale cada producto y su lugar entre las manos.
  const desdeCada = fuentes ?? Array.from({ length: Math.max(1, Math.round(cantidad)) }, () => inicio);
  const n = Math.min(MAX_PIEZAS, Math.max(1, desdeCada.length));
  const ladoU = ladoProducto / k;
  // Cada producto de más pesa: se nota en el esfuerzo aunque el carrito esté cerca.
  const e = sat(esfuerzoPorDistancia(Math.hypot(hasta.x - manos.x, hasta.y - manos.y)) + PESO_PIEZA * (n - 1));

  // Al seguir lanzando no aparece: le da tiempo a que lleguen los productos.
  const aparecio = sigue ? RECOGER : 220;
  // Si lo toma de la tarjeta, le da tiempo de traerlo a la barriga; con más
  // productos, un poco más para acomodar el montón.
  const carga = aparecio + (inicio ? 230 : 90) + 50 * e + 40 * (n - 1); // lo sostiene y mira el carrito
  const envion = carga + 230 + 380 * e; // se agacha con el producto atrás
  const suelta = envion + 130 + 70 * e; // lo sube de un envión y lo suelta
  const vuelo = 340 + 420 * e; // el producto vuela al carrito
  // Las piezas se despegan una tras otra y entran escalonadas.
  const piezas: PiezaPlan[] = PILA[n - 1].map((o, i) => ({
    inicio: desdeCada[i],
    off: { x: o.x * ladoU, y: o.y * ladoU },
    sale: suelta + 30 * i,
    llega: suelta + 30 * i + vuelo + 35 * i,
    salida: { x: 0, y: 0 },
    control: { x: 0, y: 0 },
  }));
  const aterriza = piezas[n - 1].llega; // entra la última
  const fiesta = aterriza + 300; // celebra con los brazos arriba
  const sale = fiesta + 120;
  const fin = sale + 220;

  const plan: Plan = {
    esfuerzo: e,
    dir,
    k,
    origen,
    ladoProducto,
    t: { aparecio, carga, envion, suelta, aterriza, fiesta, sale, fin },
    carrito: hasta,
    piezas,
    previa: sigue?.pose,
  };

  if (inicio) {
    // El producto, visto desde el torso (en reposo), y hasta dónde alcanzan
    // las manos para ir por él.
    const enU = {
      x: ANCHO_U / 2 + dir * ((inicio.x - origen.x) / k - ANCHO_U / 2),
      y: (inicio.y - origen.y) / k,
    };
    const dx = enU.x - SOSTENER.x;
    const dy = enU.y - SOSTENER.y;
    const largo = Math.hypot(dx, dy);
    const maximo = 78;
    const f = largo > maximo ? maximo / largo : 1;
    plan.alcance = { x: SOSTENER.x + dx * f, y: SOSTENER.y + dy * f };
  }

  // Cada producto sale de las manos justo cuando se despega; en el aire el
  // montón se abre un poco (arcos algo distintos) y no se sale por arriba.
  const altura = 40 + 160 * e;
  piezas.forEach((pz, i) => {
    pz.salida = enLasManos(plan, poseEn(plan, pz.sale), i);
    const abre = i === 0 ? 0 : (i % 2 ? -1 : 1) * 10 * Math.ceil(i / 2);
    pz.control = {
      x: (pz.salida.x + hasta.x) / 2 + abre,
      y: Math.min(pz.salida.y, hasta.y) - altura * (1 - 0.08 * i),
    };
    bajoElTecho(pz.salida, pz.control, hasta);
  });
  return plan;
}

/**
 * La parábola no se sale por arriba: si su punto más alto queda por encima
 * del techo, se baja el control lo justo.
 */
function bajoElTecho(salida: Punto, control: Punto, hasta: Punto, techo = 72) {
  for (let i = 0; i < 3; i++) {
    let minY = Infinity;
    let tMin = 0.5;
    for (let s = 0; s <= 1; s += 0.02) {
      const y = bezier(salida, control, hasta, s).y;
      if (y < minY) {
        minY = y;
        tMin = s;
      }
    }
    if (minY >= techo) break;
    control.y += (techo - minY) / Math.max(0.2, 2 * tMin * (1 - tMin));
  }
}

// --- Pose del muñequito -------------------------------------------------------

/** Centro del producto (marco del torso) mientras lo tiene en las manos. */
function centroEnManos(plan: Plan, t: number): Punto {
  const e = plan.esfuerzo;
  const { carga, envion, suelta } = plan.t;
  const atras: Punto = { x: 100 - 32 - 24 * e, y: 184 + 4 * e };
  const adelante: Punto = { x: 100 + 52 + 20 * e, y: 98 - 22 * e };
  if (t <= carga) return SOSTENER;
  if (t <= envion) return lerpP(SOSTENER, atras, suave(tramo(t, carga, envion)));
  // El envión pasa por abajo (un columpio) y sube hacia adelante.
  const bajo: Punto = { x: 112, y: 206 + 8 * e };
  return bezier(atras, bajo, adelante, acelera(tramo(t, envion, suelta)));
}

/** Medio ancho del montón en u, más un poco para que asomen las manos. */
const separacionManos = (plan: Plan) => {
  const lado = plan.ladoProducto / plan.k;
  return lado / 2 + 7 + (plan.piezas.length > 1 ? 0.3 * lado : 0);
};

/** Mezcla dos poses (f = 0: la primera; f = 1: la segunda). */
function mezclar(a: Pose, b: Pose, f: number): Pose {
  const r = { ...b } as Record<string, number | Punto>;
  (Object.keys(b) as (keyof Pose)[]).forEach(clave => {
    const va = a[clave];
    const vb = b[clave];
    r[clave] = typeof vb === 'number' ? lerp(va as number, vb, f) : lerpP(va as Punto, vb, f);
  });
  return r as unknown as Pose;
}

export function poseEn(plan: Plan, t: number): Pose {
  const pose = poseSola(plan, t);
  // Si venía de otro lanzamiento, pasa suave desde la pose que traía.
  if (plan.previa && t < MEZCLA) return mezclar(plan.previa, pose, suave(t / MEZCLA));
  return pose;
}

function poseSola(plan: Plan, t: number): Pose {
  const e = plan.esfuerzo;
  const { aparecio, carga, envion, suelta, aterriza, sale, fin } = plan.t;

  // Aparece creciendo desde los pies y se va igual (si ya estaba, no aparece).
  let aparece = plan.previa ? 1 : rebota(tramo(t, 0, aparecio));
  if (t > sale) {
    const s = tramo(t, sale, fin);
    aparece = s < 0.3 ? lerp(1, 1.08, s / 0.3) : lerp(1.08, 0, suave((s - 0.3) / 0.7));
  }

  // Inclinación: se agacha hacia adelante al cargar, se echa atrás al soltar
  // y vuelve a su sitio como un resorte (más tambaleo si el tiro fue largo).
  const haciaAdelante = 3 + 9 * e;
  const haciaAtras = -(4 + 11 * e);
  let inclina = 0;
  if (t > carga && t <= envion) {
    inclina = lerp(0, haciaAdelante, suave(tramo(t, carga, envion)));
  } else if (t > envion && t <= suelta) {
    inclina = lerp(haciaAdelante, haciaAtras, acelera(tramo(t, envion, suelta)));
  } else if (t > suelta) {
    const tau = t - suelta;
    inclina = haciaAtras * Math.exp(-tau / (150 + 90 * e)) * Math.cos(tau / (85 + 25 * e));
  }

  // Aplastamiento (con volumen constante, a lo dibujo animado).
  let altoTorso = 1;
  const agachado = 1 - (0.05 + 0.12 * e);
  const estirado = 1.05 + 0.05 * e;
  if (t > carga && t <= envion) {
    altoTorso = lerp(1, agachado, suave(tramo(t, carga, envion)));
  } else if (t > envion && t <= suelta) {
    altoTorso = lerp(agachado, estirado, frena(tramo(t, envion, suelta)));
  } else if (t > suelta) {
    altoTorso = lerp(estirado, 1, frena(tramo(t, suelta, suelta + 200)));
  }

  // Saltico al soltar (más alto si el carrito está lejos) y otro de alegría.
  const durSalto = 220 + 180 * e;
  const inicioSalto = suelta - 40;
  const sSalto = tramo(t, inicioSalto, inicioSalto + durSalto);
  let salto = t > inicioSalto && sSalto < 1 ? -(5 + 34 * e) * 4 * sSalto * (1 - sSalto) : 0;
  const sFiesta = tramo(t, aterriza + 30, aterriza + 280);
  if (sFiesta > 0 && sFiesta < 1) salto -= 12 * 4 * sFiesta * (1 - sFiesta);
  // Al caer se aplasta un instante.
  const caida = tramo(t, inicioSalto + durSalto, inicioSalto + durSalto + 170);
  if (caida > 0 && caida < 1) altoTorso *= 1 - (0.03 + 0.07 * e) * campana(caida);
  const anchoTorso = 1 + (1 - altoTorso) * 0.6;

  // Piernas: se abren al agacharse y se van hacia atrás en el aire.
  let abre = 0;
  if (t > carga && t <= envion) abre = (4 + 10 * e) * suave(tramo(t, carga, envion));
  else if (t > envion && t <= suelta) abre = (4 + 10 * e) * (1 - frena(tramo(t, envion, suelta)));
  const patada = (5 + 13 * e) * (sSalto > 0 && sSalto < 1 ? campana(sSalto) : 0);
  const piernaI = -abre + patada;
  const piernaD = abre + patada;

  // Manos.
  let manoI: Punto;
  let manoD: Punto;
  if (t <= suelta) {
    let c = centroEnManos(plan, t);
    if (plan.alcance && t <= carga) {
      // Estira las manos hacia la tarjeta y trae el producto a la barriga.
      c = lerpP(plan.alcance, SOSTENER, suave(tramo(t, aparecio + 20, carga - 10)));
    }
    const h = separacionManos(plan);
    manoI = { x: c.x - h, y: c.y };
    manoD = { x: c.x + h, y: c.y };
    // Antes de agarrarlo, las manos llegan desde el reposo.
    const agarra = suave(tramo(t, 60, aparecio));
    manoI = lerpP(REPOSO_I, manoI, agarra);
    manoD = lerpP(REPOSO_D, manoD, agarra);
  } else {
    // Sigue el movimiento hacia arriba, baja las manos y luego celebra.
    const alSoltar = centroEnManos(plan, suelta);
    const h = separacionManos(plan);
    const sueltaI = { x: alSoltar.x - h, y: alSoltar.y };
    const sueltaD = { x: alSoltar.x + h, y: alSoltar.y };
    const arribaI = { x: 136 + 10 * e, y: 58 };
    const arribaD = { x: 192 + 10 * e, y: 66 };
    const sigue = frena(tramo(t, suelta, suelta + 150));
    const baja = suave(tramo(t, suelta + 150, suelta + 420));
    manoI = lerpP(lerpP(sueltaI, arribaI, sigue), REPOSO_I, baja);
    manoD = lerpP(lerpP(sueltaD, arribaD, sigue), REPOSO_D, baja);
    // ¡Entró! Brazos arriba.
    const celebra = campana(tramo(t, aterriza, sale + 80));
    manoI = lerpP(manoI, { x: 34, y: 54 }, celebra);
    manoD = lerpP(manoD, { x: 166, y: 54 }, celebra);
  }
  const bI = brazo(HOMBRO_I, manoI);
  const bD = brazo(HOMBRO_D, manoD);

  // Ojos: parpadea al agarrar, mira al carrito y aprieta los ojos si cuesta.
  const parpado = 1 - 0.9 * campana(tramo(t, aparecio - 10, aparecio + 100));
  let miraX = lerp(0, 3, suave(tramo(t, aparecio, carga)));
  let miraY = 0;
  if (t > suelta) {
    // Sigue el producto con la mirada.
    const v = suave(tramo(t, suelta, aterriza));
    miraX = lerp(3, 4, v);
    miraY = lerp(-2, 3, v);
  }
  const fuerza = sat((e - 0.4) / 0.3);
  const aprieta = fuerza * suave(tramo(t, carga + 40, carga + 160)) * (1 - suave(tramo(t, suelta + 60, suelta + 200)));

  // Gota de sudor en los tiros largos: aparece al cargar y sale volando.
  const conGota = sat((e - 0.55) / 0.2);
  const vuela = tramo(t, suelta - 40, suelta + 260);
  const gota = conGota * suave(tramo(t, carga + 80, envion)) * (1 - vuela);
  const gotaX = 40 - 50 * frena(vuela);
  const gotaY = 22 - 34 * frena(vuela) + 30 * vuela * vuela;

  // La cabeza compensa un poco la inclinación (sigue mirando el carrito).
  const cabeza = -0.35 * inclina + (t > envion && t <= suelta + 120 ? 2 * e : 0);

  return {
    salto,
    aparece,
    inclina,
    anchoTorso,
    altoTorso,
    cabeza,
    piernaI,
    piernaD,
    manoI,
    manoD,
    brazoI: bI.giro,
    estiraI: bI.estira,
    brazoD: bD.giro,
    estiraD: bD.estira,
    miraX,
    miraY,
    parpado,
    aprieta,
    gotaX,
    gotaY,
    gota,
  };
}

/**
 * Lleva un punto del marco del torso (u) al overlay (px), con las mismas
 * transformaciones que aplica la vista: aplastar y girar el torso sobre la
 * cadera, saltar y crecer desde los pies, y voltear si el carrito está a la
 * izquierda.
 */
export function aPantalla(plan: Plan, pose: Pose, p: Punto): Punto {
  const { x: px, y: py } = PIVOTE_TORSO;
  // 1) Aplastar alrededor de la cadera.
  let x = px + (p.x - px) * pose.anchoTorso;
  let y = py + (p.y - py) * pose.altoTorso;
  // 2) Girar (horario positivo, eje Y hacia abajo).
  const a = (pose.inclina * Math.PI) / 180;
  const dx = x - px;
  const dy = y - py;
  x = px + dx * Math.cos(a) - dy * Math.sin(a);
  y = py + dx * Math.sin(a) + dy * Math.cos(a);
  // 3) Crecer desde los pies y saltar.
  x = PIES.x + (x - PIES.x) * pose.aparece;
  y = PIES.y + (y - PIES.y) * pose.aparece + pose.salto;
  // 4) Voltear y pasar a px.
  return {
    x: plan.origen.x + (ANCHO_U / 2 + plan.dir * (x - ANCHO_U / 2)) * plan.k,
    y: plan.origen.y + y * plan.k,
  };
}

/** Dónde va la pieza `i` del montón mientras está en las manos (px). */
function enLasManos(plan: Plan, pose: Pose, i: number): Punto {
  const centro = lerpP(pose.manoI, pose.manoD, 0.5);
  const off = plan.piezas[i].off;
  return aPantalla(plan, pose, { x: centro.x + off.x, y: centro.y + off.y });
}

export function productoEn(plan: Plan, pose: Pose, t: number, i = 0): PoseProducto {
  const { aparecio } = plan.t;
  const pz = plan.piezas[i];
  if (t <= pz.sale) {
    const p = enLasManos(plan, pose, i);
    if (pz.inicio) {
      // Sale de la foto de la tarjeta (o del toque) y llega a las manos
      // cuando lo agarra; en el montón llegan uno tras otro.
      const toma = suave(tramo(t, 25 * i, aparecio + 20 + 25 * i));
      const q = lerpP(pz.inicio, p, toma);
      return {
        x: q.x,
        y: q.y,
        escala: lerp(1.5, 1, toma),
        giro: plan.dir * pose.inclina * 0.8,
        opacidad: sat((t - 25 * i) / 70),
      };
    }
    return {
      x: p.x,
      y: p.y,
      escala: rebota(tramo(t, 40 + 45 * i, aparecio + 40 + 45 * i)),
      giro: plan.dir * pose.inclina * 0.8,
      opacidad: 1,
    };
  }
  const s = tramo(t, pz.sale, pz.llega);
  const p = bezier(pz.salida, pz.control, plan.carrito, s);
  return {
    x: p.x,
    y: p.y,
    escala: lerp(1, 0.5, s),
    // Arranca con el giro que traía en las manos y da vueltas en el aire.
    giro: plan.dir * (-0.8 * (4 + 11 * plan.esfuerzo) + (200 + 340 * plan.esfuerzo - 40 * i) * s),
    opacidad: s < 0.88 ? 1 : 1 - (s - 0.88) / 0.12,
  };
}

/** `producto[i]` son las muestras de la pieza `i` del montón. */
export type Muestras = { tiempos: number[]; pose: Pose[]; producto: PoseProducto[][] };

/** Muestrea la coreografía completa cada `paso` ms (más los momentos clave). */
export function muestrear(plan: Plan, paso = 16): Muestras {
  const claves = [...Object.values(plan.t), ...plan.piezas.flatMap(pz => [pz.sale, pz.llega])];
  const set = new Set<number>(claves);
  for (let t = 0; t < plan.t.fin; t += paso) set.add(Math.round(t));
  const tiempos = [...set].sort((a, b) => a - b);
  const pose = tiempos.map(t => poseEn(plan, t));
  const producto = plan.piezas.map((_, i) => tiempos.map((t, j) => productoEn(plan, pose[j], t, i)));
  return { tiempos, pose, producto };
}

// --- Celebración (al entregarse un pedido) -------------------------------------

/** Cuándo empieza a saltar y cada salto: lo que dura (ms) y lo que sube (u). */
const PRIMER_SALTO = 420;
const SALTOS = [
  { dura: 440, sube: 52 },
  { dura: 390, sube: 40 },
  { dura: 280, sube: 18 },
];
/** Cuando termina queda quieto, con los brazos arriba (ms). */
export const FIN_CELEBRACION = PRIMER_SALTO + SALTOS.reduce((s, x) => s + x.dura, 0) + 420;

/** Aparece creciendo, se agacha para tomar impulso y salta tres veces con los brazos arriba. */
export function poseCelebrando(t: number): Pose {
  let salto = 0;
  let abre = 0;
  let inclina = 0;
  let aprieta = 0;
  let altoTorso = 1 - 0.13 * campana(tramo(t, PRIMER_SALTO - 190, PRIMER_SALTO + 40));
  let inicio = PRIMER_SALTO;
  SALTOS.forEach(({ dura, sube }, i) => {
    const s = tramo(t, inicio, inicio + dura);
    if (s > 0 && s < 1) {
      salto = -sube * 4 * s * (1 - s);
      abre = (sube / 3) * campana(s);
      inclina = (i % 2 ? -1 : 1) * (sube / 8) * campana(s);
      aprieta = i < 2 ? sat(campana(s) * 3) : 0;
    }
    inicio += dura;
    // Al caer se aplasta un instante.
    altoTorso -= (sube / 450) * campana(tramo(t, inicio - 30, inicio + 130));
  });
  const arriba = suave(tramo(t, PRIMER_SALTO - 60, PRIMER_SALTO + 130));
  // En el aire agita las manos.
  const agita = 9 * Math.sin((t - PRIMER_SALTO) / 55) * suave(tramo(t, PRIMER_SALTO, PRIMER_SALTO + 150)) * (1 - tramo(t, inicio - 200, inicio + 200));
  const manoI = lerpP(REPOSO_I, { x: 26 + agita, y: 56 }, arriba);
  const manoD = lerpP(REPOSO_D, { x: 174 + agita, y: 56 }, arriba);
  const bI = brazo(HOMBRO_I, manoI);
  const bD = brazo(HOMBRO_D, manoD);
  return {
    salto, aparece: rebota(tramo(t, 0, 240)), inclina, altoTorso, anchoTorso: 1 + (1 - altoTorso) * 0.6, cabeza: -0.4 * inclina,
    piernaI: abre, piernaD: -abre, manoI, manoD,
    brazoI: bI.giro, estiraI: bI.estira, brazoD: bD.giro, estiraD: bD.estira,
    miraX: 0, miraY: -3 * arriba, parpado: 1 - 0.9 * campana(tramo(t, inicio + 200, inicio + 340)), aprieta,
    gotaX: 0, gotaY: 0, gota: 0,
  };
}

export function muestrearCelebracion(paso = 16): Pick<Muestras, 'tiempos' | 'pose'> {
  const tiempos: number[] = [];
  for (let t = 0; t < FIN_CELEBRACION; t += paso) tiempos.push(t);
  tiempos.push(FIN_CELEBRACION);
  return { tiempos, pose: tiempos.map(poseCelebrando) };
}

// --- Brinco (al sumar en el carrito) --------------------------------------------

export const FIN_BRINCO = 640;

/** Se agacha, brinca una vez con los brazos arriba y vuelve a la pose en que empezó. */
export function poseBrincando(t: number): Pose {
  const s = tramo(t, 110, 500);
  const vuelo = s > 0 && s < 1 ? 4 * s * (1 - s) : 0;
  const altoTorso = 1 - 0.12 * campana(tramo(t, 0, 150)) - 0.09 * campana(tramo(t, 480, FIN_BRINCO));
  const arriba = suave(tramo(t, 60, 220)) * (1 - suave(tramo(t, 430, FIN_BRINCO)));
  const agita = 8 * Math.sin(t / 45) * vuelo;
  const manoI = lerpP(REPOSO_I, { x: 26 + agita, y: 56 }, arriba);
  const manoD = lerpP(REPOSO_D, { x: 174 + agita, y: 56 }, arriba);
  const bI = brazo(HOMBRO_I, manoI);
  const bD = brazo(HOMBRO_D, manoD);
  return {
    salto: -40 * vuelo, aparece: 1, inclina: 0, altoTorso, anchoTorso: 1 + (1 - altoTorso) * 0.6, cabeza: 5 * Math.sin(2 * Math.PI * s),
    piernaI: 12 * vuelo, piernaD: -12 * vuelo, manoI, manoD,
    brazoI: bI.giro, estiraI: bI.estira, brazoD: bD.giro, estiraD: bD.estira,
    // En reposo mira hacia abajo, al total.
    miraX: 0, miraY: 4 * (1 - arriba), parpado: 1, aprieta: sat(vuelo * 2.5),
    gotaX: 0, gotaY: 0, gota: 0,
  };
}

export function muestrearBrinco(paso = 16): Pick<Muestras, 'tiempos' | 'pose'> {
  const tiempos: number[] = [];
  for (let t = 0; t < FIN_BRINCO; t += paso) tiempos.push(t);
  tiempos.push(FIN_BRINCO);
  return { tiempos, pose: tiempos.map(poseBrincando) };
}

// --- No hay nada (pantallas vacías) ----------------------------------------------

/** Lo que dura una vuelta: empieza y termina en reposo, para repetirse sin salto. */
export const FIN_VACIO = 5200;
/** Con «Reducir movimiento» queda quieto en este momento: encogido de hombros. */
export const QUIETO_VACIO = 3300;

/**
 * Busca y no encuentra: con un objeto al lado (a la derecha) se inclina a mirar
 * dentro con la mano de visera; sin él mira a un lado y al otro. Luego se encoge
 * de hombros con las manos abiertas.
 */
export function poseVacio(t: number, conObjeto: boolean): Pose {
  const busca = suave(tramo(t, 350, 850)) * (1 - suave(tramo(t, 2350, 2800)));
  const encoge = suave(tramo(t, 2850, 3080)) * (1 - suave(tramo(t, 3900, 4300)));
  const vaiven = Math.sin(((t - 350) / 2450) * 2 * Math.PI) * busca;
  const inclina = conObjeto ? 13 * busca : 4 * vaiven;
  const altoTorso = 1 - (conObjeto ? 0.05 * busca : 0) + 0.04 * encoge;
  const visera = conObjeto ? { x: 156, y: 44 } : { x: 160, y: 50 };
  const manoI = lerpP(REPOSO_I, { x: 8, y: 92 }, encoge);
  const manoD = lerpP(lerpP(REPOSO_D, visera, busca), { x: 192, y: 92 }, encoge);
  const bI = brazo(HOMBRO_I, manoI);
  const bD = brazo(HOMBRO_D, manoD);
  const parpadea = campana(tramo(t, 2780, 2920)) + campana(tramo(t, 4500, 4640));
  return {
    salto: 0, aparece: 1, inclina, altoTorso, anchoTorso: 1 + (1 - altoTorso) * 0.6,
    cabeza: (conObjeto ? 7 * busca : 3 * vaiven) - 9 * encoge,
    piernaI: 0, piernaD: 0, manoI, manoD,
    brazoI: bI.giro, estiraI: bI.estira, brazoD: bD.giro, estiraD: bD.estira,
    miraX: conObjeto ? 7 * busca + 2 * vaiven : 9 * vaiven, miraY: (conObjeto ? 6 : 1) * busca - 2 * encoge,
    parpado: 1 - 0.9 * parpadea, aprieta: 0,
    gotaX: 0, gotaY: 0, gota: 0,
  };
}

export function muestrearVacio(conObjeto: boolean, paso = 25): Pick<Muestras, 'tiempos' | 'pose'> {
  const tiempos: number[] = [];
  for (let t = 0; t < FIN_VACIO; t += paso) tiempos.push(t);
  tiempos.push(FIN_VACIO);
  return { tiempos, pose: tiempos.map(t => poseVacio(t, conObjeto)) };
}

// --- Cable desconectado (algo no cargó) --------------------------------------------

export const FIN_DESCONECTADO = 5000;
/** Con «Reducir movimiento» queda quieto en este momento: mostrando las dos puntas. */
export const QUIETO_DESCONECTADO = 3300;
/** Cuándo se tocan las puntas (ms): dos intentos. */
const CONTACTOS = [950, 1750];

/**
 * Con una punta del cable en cada mano: las junta dos veces, rebotan con una
 * chispa, y las levanta para mostrarlas ladeando la cabeza. El torso no se
 * mueve, así las puntas siguen a las manos sin más cuentas.
 */
export function poseDesconectado(t: number): Pose {
  // Se acercan despacio y el corrientazo las separa de una.
  const junta = CONTACTOS.reduce((v, k) => v + acelera(tramo(t, k - 380, k)) * (1 - frena(tramo(t, k, k + 200))), 0);
  const susto = CONTACTOS.reduce((v, k) => v + campana(tramo(t, k, k + 320)), 0);
  const muestra = suave(tramo(t, 2500, 2850)) * (1 - suave(tramo(t, 4000, 4450)));
  const mira = suave(tramo(t, 150, 500)) * (1 - suave(tramo(t, 2350, 2650)));
  const manoI = { x: 56 + 12 * junta - 6 * susto - 10 * muestra, y: 158 - 16 * muestra };
  const manoD = { x: 144 - 12 * junta + 6 * susto + 10 * muestra, y: 158 - 16 * muestra };
  const bI = brazo(HOMBRO_I, manoI);
  const bD = brazo(HOMBRO_D, manoD);
  return {
    salto: 0, aparece: 1, inclina: 0, altoTorso: 1, anchoTorso: 1,
    cabeza: 4 * mira - 5 * susto - 9 * muestra,
    piernaI: 0, piernaD: 0, manoI, manoD,
    brazoI: bI.giro, estiraI: bI.estira, brazoD: bD.giro, estiraD: bD.estira,
    miraX: 0, miraY: 7 * mira - 2 * muestra,
    parpado: 1 - 0.9 * (campana(tramo(t, 2380, 2520)) + campana(tramo(t, 4500, 4640))),
    aprieta: sat(susto * 2),
    gotaX: 0, gotaY: 0, gota: 0,
  };
}

/** `chispa` es cuánto se ve la chispa (0 a 1) en cada momento. */
export function muestrearDesconectado(paso = 20): Pick<Muestras, 'tiempos' | 'pose'> & { chispa: number[] } {
  const tiempos: number[] = [];
  for (let t = 0; t < FIN_DESCONECTADO; t += paso) tiempos.push(t);
  tiempos.push(FIN_DESCONECTADO);
  return {
    tiempos,
    pose: tiempos.map(poseDesconectado),
    chispa: tiempos.map(t => CONTACTOS.reduce((v, k) => v + campana(tramo(t, k - 30, k + 260)), 0)),
  };
}
