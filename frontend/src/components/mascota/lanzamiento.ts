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
  salida: Punto;
  control: Punto;
  carrito: Punto;
  /** Centro de la foto de la tarjeta (px): de ahí toma el producto. */
  inicio?: Punto;
  /** Hasta dónde estira las manos para tomarlo (u, marco del torso). */
  alcance?: Punto;
};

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

export function planearLanzamiento({
  desde,
  hasta,
  ancho,
  alto,
  tarjeta,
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
  k?: number;
  ladoProducto?: number;
}): Plan {
  const anchoPx = ANCHO_U * k;
  const margen = 8;
  // Sin tarjeta, sostiene el producto donde tocó el cliente.
  let deseado = { x: desde.x - SOSTENER.x * k, y: desde.y - SOSTENER.y * k };
  let inicio: Punto | undefined;
  if (tarjeta && tarjeta.w > 0) {
    // Al lado de la tarjeta, del lado del centro de la pantalla, a la altura
    // de la foto (el cuadro de arriba de la tarjeta).
    const centro = tarjeta.x + tarjeta.w / 2;
    const foto = Math.min(tarjeta.w, tarjeta.h);
    inicio = { x: centro, y: tarjeta.y + foto / 2 };
    const pegado = MARGEN_DIBUJO_U * k - 2;
    deseado = {
      x: centro < ancho / 2 ? tarjeta.x + tarjeta.w - pegado : tarjeta.x - anchoPx + pegado,
      y: inicio.y - SOSTENER.y * k,
    };
  }
  const origen = {
    x: Math.min(Math.max(deseado.x, margen), Math.max(margen, ancho - anchoPx - margen)),
    y: Math.min(Math.max(deseado.y, 56), Math.max(56, alto - ALTO_U * k - margen)),
  };
  const centroX = origen.x + (ANCHO_U / 2) * k;
  const dir: 1 | -1 = hasta.x >= centroX ? 1 : -1;
  const manos = { x: centroX, y: origen.y + SOSTENER.y * k };
  const e = esfuerzoPorDistancia(Math.hypot(hasta.x - manos.x, hasta.y - manos.y));

  const aparecio = 220;
  // Si lo toma de la tarjeta, le da tiempo de traerlo a la barriga.
  const carga = aparecio + (inicio ? 230 : 90) + 50 * e; // lo sostiene y mira el carrito
  const envion = carga + 230 + 380 * e; // se agacha con el producto atrás
  const suelta = envion + 130 + 70 * e; // lo sube de un envión y lo suelta
  const aterriza = suelta + 340 + 420 * e; // el producto vuela al carrito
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
    salida: { x: 0, y: 0 },
    control: { x: 0, y: 0 },
    carrito: hasta,
    inicio,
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

  // El producto sale de las manos justo en el momento de soltar.
  plan.salida = productoEnManos(plan, poseEn(plan, suelta));
  const altura = 40 + 160 * e;
  plan.control = {
    x: (plan.salida.x + hasta.x) / 2,
    y: Math.min(plan.salida.y, hasta.y) - altura,
  };
  // La parábola no se sale por arriba: si su punto más alto queda por encima
  // del techo, se baja el control lo justo.
  const techo = 72;
  for (let i = 0; i < 3; i++) {
    let minY = Infinity;
    let tMin = 0.5;
    for (let s = 0; s <= 1; s += 0.02) {
      const y = bezier(plan.salida, plan.control, hasta, s).y;
      if (y < minY) {
        minY = y;
        tMin = s;
      }
    }
    if (minY >= techo) break;
    plan.control.y += (techo - minY) / Math.max(0.2, 2 * tMin * (1 - tMin));
  }
  return plan;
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

/** Medio lado del producto en u, más un poco para que asomen las manos. */
const separacionManos = (plan: Plan) => plan.ladoProducto / 2 / plan.k + 7;

export function poseEn(plan: Plan, t: number): Pose {
  const e = plan.esfuerzo;
  const { aparecio, carga, envion, suelta, aterriza, sale, fin } = plan.t;

  // Aparece creciendo desde los pies y se va igual.
  let aparece = rebota(tramo(t, 0, aparecio));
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

function productoEnManos(plan: Plan, pose: Pose): Punto {
  return aPantalla(plan, pose, lerpP(pose.manoI, pose.manoD, 0.5));
}

export function productoEn(plan: Plan, pose: Pose, t: number): PoseProducto {
  const { aparecio, suelta, aterriza } = plan.t;
  if (t <= suelta) {
    const p = productoEnManos(plan, pose);
    if (plan.inicio) {
      // Sale de la foto de la tarjeta y llega a las manos cuando lo agarra.
      const toma = suave(tramo(t, 0, aparecio + 20));
      const q = lerpP(plan.inicio, p, toma);
      return {
        x: q.x,
        y: q.y,
        escala: lerp(1.5, 1, toma),
        giro: plan.dir * pose.inclina * 0.8,
        opacidad: sat(t / 70),
      };
    }
    return {
      x: p.x,
      y: p.y,
      escala: rebota(tramo(t, 40, aparecio + 40)),
      giro: plan.dir * pose.inclina * 0.8,
      opacidad: 1,
    };
  }
  const s = tramo(t, suelta, aterriza);
  const p = bezier(plan.salida, plan.control, plan.carrito, s);
  return {
    x: p.x,
    y: p.y,
    escala: lerp(1, 0.5, s),
    // Arranca con el giro que traía en las manos y da vueltas en el aire.
    giro: plan.dir * (-0.8 * (4 + 11 * plan.esfuerzo) + (200 + 340 * plan.esfuerzo) * s),
    opacidad: s < 0.88 ? 1 : 1 - (s - 0.88) / 0.12,
  };
}

export type Muestras = { tiempos: number[]; pose: Pose[]; producto: PoseProducto[] };

/** Muestrea la coreografía completa cada `paso` ms (más los momentos clave). */
export function muestrear(plan: Plan, paso = 16): Muestras {
  const claves = Object.values(plan.t);
  const set = new Set<number>(claves);
  for (let t = 0; t < plan.t.fin; t += paso) set.add(Math.round(t));
  const tiempos = [...set].sort((a, b) => a - b);
  const pose = tiempos.map(t => poseEn(plan, t));
  const producto = tiempos.map((t, i) => productoEn(plan, pose[i], t));
  return { tiempos, pose, producto };
}
